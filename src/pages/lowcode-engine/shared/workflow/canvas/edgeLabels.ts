/**
 * 连线标签几何（纯函数）：
 * - 标签尺寸按 12px 字号估算（中文/全角 12px，其他 7px），排版与画布绘制共用；
 * - 优先使用 elkjs 排版算出的标签位置（按「连线 id + 折点」在内存中登记，
 *   避免改动 WorkflowEdge 契约）；
 * - 手动布局时放在最长水平线段中点上方 4px；没有水平线段（如审批后生效的竖直连线）
 *   放在最长线段中点的右侧 4px；
 * - 标签框与节点外框 / 条件节点名称相交时，沿线段往终点方向挪动，直到不相交。
 */
import type {
  CanvasPosition,
  FormConfig,
  ID,
  WorkflowConfig,
  WorkflowEdge,
  WorkflowNode,
} from '../../../engine/types';
import {
  autoRouteWaypoints,
  BPMN_TYPE_BY_KIND,
  shapeSizeForType,
} from './convert';
import { type EdgeDisplayKind, edgeDisplayOf } from './edgeSemantics';

export const EDGE_LABEL_FONT_SIZE = 12;
export const EDGE_LABEL_HEIGHT = 18;
export const EDGE_LABEL_PADDING_X = 10;
export const EDGE_LABEL_MANUAL_GAP = 4;
export const EDGE_LABEL_SLIDE_STEP = 4;
/** 条件节点名称（显示在菱形上方）的排版参数。 */
export const CONDITION_NAME_FONT_SIZE = 15;
export const CONDITION_NAME_MAX_WIDTH = 120;
export const NODE_NAME_MAX_WIDTH = 140;
export const CONDITION_NAME_LINE_HEIGHT = 18;
export const CONDITION_NAME_PADDING_X = 4;
export const CONDITION_NAME_PADDING_Y = 2;
export const CONDITION_NAME_GAP = 6;

const EPSILON = 1e-6;

export interface Point {
  x: number;
  y: number;
}

export interface LabelRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LabelBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** 按 12px 字号估算文字宽度：中文与全角字符 12px，其余 7px。 */
export function estimateEdgeLabelTextWidth(text: string): number {
  let width = 0;
  for (const char of Array.from(text)) {
    width += /[\u2e80-\u9fff\uff00-\uffef]/u.test(char) ? 12 : 7;
  }
  return width;
}

export function edgeLabelSize(label: string): {
  width: number;
  height: number;
} {
  return {
    width: estimateEdgeLabelTextWidth(label) + EDGE_LABEL_PADDING_X,
    height: EDGE_LABEL_HEIGHT,
  };
}

export function segmentIntersectsRect(
  start: Point,
  end: Point,
  rect: LabelRect,
): boolean {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  let t0 = 0;
  let t1 = 1;
  const clip = (p: number, q: number): boolean => {
    if (Math.abs(p) < EPSILON) {
      return q >= -EPSILON;
    }
    const ratio = q / p;
    if (p < 0) {
      if (ratio > t1) {
        return false;
      }
      if (ratio > t0) {
        t0 = ratio;
      }
    } else {
      if (ratio < t0) {
        return false;
      }
      if (ratio < t1) {
        t1 = ratio;
      }
    }
    return true;
  };
  return (
    clip(-dx, start.x - rect.x) &&
    clip(dx, rect.x + rect.width - start.x) &&
    clip(-dy, start.y - rect.y) &&
    clip(dy, rect.y + rect.height - start.y) &&
    t0 <= t1 + EPSILON
  );
}

function waypointKey(points: readonly Point[]): string {
  return points
    .map((point) => `${Math.round(point.x)},${Math.round(point.y)}`)
    .join(';');
}

const elkLabelRects = new Map<string, LabelRect>();

function registryKey(edgeId: ID, points: readonly Point[]): string {
  return `${edgeId}|${waypointKey(points)}`;
}

/** 登记 elkjs 算出的连线标签框（左上角 x/y + 宽高）。 */
export function registerElkEdgeLabelRect(
  edgeId: ID,
  points: readonly Point[],
  rect: LabelRect,
): void {
  elkLabelRects.set(registryKey(edgeId, points), { ...rect });
}

/** 读取 elkjs 为这条连线算出的标签框；折点变化（手动拖动）后自动失效。 */
export function lookupElkEdgeLabelRect(
  edgeId: ID,
  points: readonly Point[],
): LabelRect | null {
  const rect = elkLabelRects.get(registryKey(edgeId, points));
  return rect ? { ...rect } : null;
}

/** 仅测试用：清空内存中的 elkjs 标签位置。 */
export function clearElkEdgeLabelRects(): void {
  elkLabelRects.clear();
}

export function nodeLabelRect(node: WorkflowNode): LabelRect {
  const size = shapeSizeForType(BPMN_TYPE_BY_KIND[node.kind]);
  return {
    x: node.position.x,
    y: node.position.y,
    width: size.width,
    height: size.height,
  };
}

export function nodeRectsOf(workflow: WorkflowConfig): LabelRect[] {
  return workflow.nodes.map(nodeLabelRect);
}

function conditionNameCharWidth(char: string): number {
  return /[\u2e80-\u9fff\uff00-\uffef]/u.test(char)
    ? CONDITION_NAME_FONT_SIZE
    : Math.round(CONDITION_NAME_FONT_SIZE * 0.55);
}

export interface ConditionLabelLayout {
  lines: string[];
  width: number;
  height: number;
}

function wrapNodeName(name: string, maxWidth: number): ConditionLabelLayout {
  const lines: string[] = [];
  let current = '';
  let currentWidth = 0;
  for (const char of Array.from(name)) {
    const charWidth = conditionNameCharWidth(char);
    if (current.length > 0 && currentWidth + charWidth > maxWidth) {
      lines.push(current);
      current = '';
      currentWidth = 0;
    }
    current += char;
    currentWidth += charWidth;
  }
  if (current.length > 0 || lines.length === 0) {
    lines.push(current);
  }
  const maxLineWidth = Math.max(
    1,
    ...lines.map((line) =>
      Array.from(line).reduce(
        (sum, char) => sum + conditionNameCharWidth(char),
        0,
      ),
    ),
  );
  return {
    lines,
    width: maxLineWidth + CONDITION_NAME_PADDING_X * 2,
    height:
      lines.length * CONDITION_NAME_LINE_HEIGHT + CONDITION_NAME_PADDING_Y * 2,
  };
}

/** 条件节点名称排版：按 15px 字号折行，最多 120px 宽，画布与避让共用。 */
export function conditionLabelLayout(name: string): ConditionLabelLayout {
  return wrapNodeName(name, CONDITION_NAME_MAX_WIDTH);
}

/** 条件 / 开始 / 结束节点的外置名称排版（任务 / 抄送名称在图形内部）。 */
export function nodeLabelLayoutFor(
  kind: WorkflowNode['kind'],
  name: string,
): ConditionLabelLayout | null {
  if (kind === 'condition') {
    return wrapNodeName(name, CONDITION_NAME_MAX_WIDTH);
  }
  if (kind === 'start' || kind === 'end') {
    return wrapNodeName(name, NODE_NAME_MAX_WIDTH);
  }
  return null;
}

export function nodeExternalLabelLayout(
  node: WorkflowNode,
): ConditionLabelLayout | null {
  return nodeLabelLayoutFor(node.kind, node.name);
}

/** 条件节点名称显示在菱形上方（自绘标签），返回其占位外框。 */
export function conditionNameRect(node: WorkflowNode): LabelRect | null {
  if (node.kind !== 'condition') {
    return null;
  }
  const size = shapeSizeForType(BPMN_TYPE_BY_KIND[node.kind]);
  const layout = conditionLabelLayout(node.name);
  return {
    x: node.position.x + size.width / 2 - layout.width / 2,
    y: node.position.y - layout.height - CONDITION_NAME_GAP,
    width: layout.width,
    height: layout.height,
  };
}

export function conditionNameRects(workflow: WorkflowConfig): LabelRect[] {
  const result: LabelRect[] = [];
  for (const node of workflow.nodes) {
    const rect = conditionNameRect(node);
    if (rect) {
      result.push(rect);
    }
  }
  return result;
}

const nodeLabelRects = new Map<string, LabelRect>();

function nodeLabelKey(nodeId: ID, x: number, y: number, name: string): string {
  return `${nodeId}|${Math.round(x)},${Math.round(y)}|${name}`;
}

/** 窄屏排版登记的节点外置名称位置（条件 / 开始 / 结束）。 */
export function registerNodeLabelRect(
  node: WorkflowNode,
  rect: LabelRect,
): void {
  nodeLabelRects.set(
    nodeLabelKey(node.id, node.position.x, node.position.y, node.name),
    { ...rect },
  );
}

export function lookupNodeLabelRect(
  nodeId: ID,
  node: Pick<WorkflowNode, 'position' | 'name'>,
): LabelRect | null {
  const rect = nodeLabelRects.get(
    nodeLabelKey(nodeId, node.position.x, node.position.y, node.name),
  );
  return rect ? { ...rect } : null;
}

/** 仅测试用：清空内存中的节点名称位置。 */
export function clearNodeLabelRects(): void {
  nodeLabelRects.clear();
}

function edgeSegmentsOf(workflow: WorkflowConfig): Segment[] {
  const nodeRects = new Map<ID, LabelRect>(
    workflow.nodes.map((node) => [node.id, nodeLabelRect(node)]),
  );
  const result: Segment[] = [];
  for (const edge of workflow.edges) {
    const points = edgePointsOf(edge, nodeRects);
    if (points.length >= 2) {
      result.push(...segmentsOf(points));
    }
  }
  return result;
}

interface EndNodeLabelCandidates {
  above: LabelRect;
  below: LabelRect;
}

/** 结束节点名称候选框：默认在结束节点下方，冲突时换到上方。 */
export function endNodeLabelCandidates(
  node: WorkflowNode,
): EndNodeLabelCandidates | null {
  if (node.kind !== 'end') {
    return null;
  }
  const layout = nodeLabelLayoutFor('end', node.name);
  if (!layout) {
    return null;
  }
  const size = shapeSizeForType(BPMN_TYPE_BY_KIND[node.kind]);
  const centerX = node.position.x + size.width / 2;
  const x = centerX - layout.width / 2;
  return {
    above: {
      x,
      y: node.position.y - layout.height - CONDITION_NAME_GAP,
      width: layout.width,
      height: layout.height,
    },
    below: {
      x,
      y: node.position.y + size.height + CONDITION_NAME_GAP,
      width: layout.width,
      height: layout.height,
    },
  };
}

/**
 * 结束节点名称避让（FX14）：优先放在结束节点下方；与连线、连线标签或节点名称相交时
 * 换到结束节点上方。连线标签本身也会把结束节点名称当作障碍，因此两者不会互相压住。
 */
export function endNodeLabelRect(
  node: WorkflowNode,
  workflow: WorkflowConfig,
  placedLabels: readonly LabelRect[] = [],
): LabelRect | null {
  const candidates = endNodeLabelCandidates(node);
  if (!candidates) {
    return null;
  }
  const otherNodeRects = workflow.nodes
    .filter((item) => item.id !== node.id)
    .map(nodeLabelRect);
  const segments = edgeSegmentsOf(workflow);
  const obstacles = [...otherNodeRects, ...placedLabels];
  const collides = (rect: LabelRect): boolean =>
    intersectsAny(rect, obstacles) ||
    segments.some((segment) =>
      segmentIntersectsRect(segment.start, segment.end, rect),
    );
  if (!collides(candidates.below)) {
    return candidates.below;
  }
  if (!collides(candidates.above)) {
    return candidates.above;
  }
  return candidates.below;
}

function computeNodeExternalLabels(
  workflow: WorkflowConfig,
): Map<ID, LabelRect> {
  const result = new Map<ID, LabelRect>();
  for (const node of workflow.nodes) {
    if (node.kind === 'condition') {
      const registered = lookupNodeLabelRect(node.id, node);
      const rect = registered ?? conditionNameRect(node);
      if (rect) {
        result.set(node.id, rect);
      }
    } else if (node.kind === 'start') {
      const registered = lookupNodeLabelRect(node.id, node);
      if (registered) {
        result.set(node.id, registered);
      }
    }
  }
  for (const node of workflow.nodes) {
    if (node.kind !== 'end') {
      continue;
    }
    const registered = lookupNodeLabelRect(node.id, node);
    if (registered) {
      result.set(node.id, registered);
      continue;
    }
    const rect = endNodeLabelRect(node, workflow, [...result.values()]);
    if (rect) {
      result.set(node.id, rect);
    }
  }
  return result;
}

/**
 * 节点外置名称外框：优先取排版登记的位置；否则条件节点沿用“菱形上方”估算，
 * 结束节点按避让规则计算（下方优先，与连线冲突时换到上方）；开始节点未登记时返回空。
 */
export function nodeExternalLabelRects(workflow: WorkflowConfig): LabelRect[] {
  const labels = computeNodeExternalLabels(workflow);
  const result: LabelRect[] = [];
  for (const node of workflow.nodes) {
    const rect = labels.get(node.id);
    if (rect) {
      result.push(rect);
    }
  }
  return result;
}

/** 某个节点的外置名称外框（FlowCanvas 定位结束节点名称时复用同一套避让规则）。 */
export function nodeExternalLabelRectOf(
  workflow: WorkflowConfig,
  nodeId: ID,
): LabelRect | null {
  return computeNodeExternalLabels(workflow).get(nodeId) ?? null;
}

/** 连线标签需要避让的外框：所有节点外框 + 节点外置名称外框。 */
export function edgeLabelObstacleRects(workflow: WorkflowConfig): LabelRect[] {
  return [...nodeRectsOf(workflow), ...nodeExternalLabelRects(workflow)];
}

export function rectsIntersect(a: LabelRect, b: LabelRect): boolean {
  const overlapWidth =
    Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const overlapHeight =
    Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return overlapWidth > EPSILON && overlapHeight > EPSILON;
}

function intersectsAny(
  rect: LabelRect,
  obstacles: readonly LabelRect[],
): boolean {
  return obstacles.some((obstacle) => rectsIntersect(rect, obstacle));
}

interface Segment {
  index: number;
  start: Point;
  end: Point;
  length: number;
  horizontal: boolean;
  vertical: boolean;
}

function segmentsOf(points: readonly Point[]): Segment[] {
  const result: Segment[] = [];
  for (let index = 1; index < points.length; index += 1) {
    const start = points[index - 1];
    const end = points[index];
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const length = Math.hypot(dx, dy);
    result.push({
      index: index - 1,
      start,
      end,
      length,
      horizontal: Math.abs(dy) <= 0.5 && Math.abs(dx) > 0.5,
      vertical: Math.abs(dx) <= 0.5 && Math.abs(dy) > 0.5,
    });
  }
  return result;
}

function longestSegment(
  segments: readonly Segment[],
  predicate: (segment: Segment) => boolean,
): Segment | null {
  let best: Segment | null = null;
  for (const segment of segments) {
    if (!predicate(segment) || segment.length <= EPSILON) {
      continue;
    }
    if (!best || segment.length > best.length) {
      best = segment;
    }
  }
  return best;
}

function boxAtSegment(
  segment: Segment,
  size: { width: number; height: number },
  distanceFromStart: number,
): LabelRect {
  const ratio = Math.max(
    0,
    Math.min(1, distanceFromStart / Math.max(segment.length, EPSILON)),
  );
  const baseX = segment.start.x + (segment.end.x - segment.start.x) * ratio;
  const baseY = segment.start.y + (segment.end.y - segment.start.y) * ratio;
  if (segment.horizontal) {
    return {
      x: baseX - size.width / 2,
      y: segment.start.y - size.height - EDGE_LABEL_MANUAL_GAP,
      width: size.width,
      height: size.height,
    };
  }
  if (segment.vertical) {
    return {
      x: segment.start.x + EDGE_LABEL_MANUAL_GAP,
      y: baseY - size.height / 2,
      width: size.width,
      height: size.height,
    };
  }
  return {
    x: baseX - size.width / 2,
    y: baseY - size.height - EDGE_LABEL_MANUAL_GAP,
    width: size.width,
    height: size.height,
  };
}

/** 沿线段从当前位置往终点方向挪，返回第一个不与障碍相交的标签框。 */
function slideTowardTarget(
  segment: Segment,
  size: { width: number; height: number },
  obstacles: readonly LabelRect[],
  startDistance: number,
): LabelRect | null {
  const step = EDGE_LABEL_SLIDE_STEP;
  const distances: number[] = [];
  for (let d = startDistance; d < segment.length; d += step) {
    distances.push(d);
  }
  distances.push(segment.length);
  for (const distance of distances) {
    const candidate = boxAtSegment(segment, size, distance);
    if (!intersectsAny(candidate, obstacles)) {
      return candidate;
    }
  }
  return null;
}

export interface PlaceEdgeLabelInput {
  points: readonly Point[];
  label: string;
  elkRect?: LabelRect | null;
  obstacles?: readonly LabelRect[];
  /** 窄屏 / 紧凑排版：标签尽量留在给定的整图外框内，并避开已放置标签。 */
  bounds?: LabelBounds | null;
  compact?: boolean;
}

export interface EdgeLabelPlacement {
  rect: LabelRect;
  segmentIndex: number | null;
}

function rectInsideBounds(rect: LabelRect, bounds: LabelBounds): boolean {
  return (
    rect.x >= bounds.minX - EPSILON &&
    rect.y >= bounds.minY - EPSILON &&
    rect.x + rect.width <= bounds.maxX + EPSILON &&
    rect.y + rect.height <= bounds.maxY + EPSILON
  );
}

/** 紧凑模式：在线段上从中间向两端按步长找位置，优先整图外框内的位置。 */
function placeCompactEdgeLabel(
  points: readonly Point[],
  size: { width: number; height: number },
  obstacles: readonly LabelRect[],
  bounds: LabelBounds | null,
): LabelRect | null {
  const segments = segmentsOf(points)
    .filter((segment) => segment.length > EPSILON)
    .sort(
      (left, right) => right.length - left.length || left.index - right.index,
    );
  const accepts = (rect: LabelRect): boolean => {
    if (bounds && !rectInsideBounds(rect, bounds)) {
      return false;
    }
    return !intersectsAny(rect, obstacles);
  };
  for (const segment of segments) {
    const midpoint = segment.length / 2;
    const distances: number[] = [midpoint];
    for (
      let delta = EDGE_LABEL_SLIDE_STEP;
      delta < segment.length;
      delta += EDGE_LABEL_SLIDE_STEP
    ) {
      if (midpoint + delta <= segment.length) {
        distances.push(midpoint + delta);
      }
      if (midpoint - delta >= 0) {
        distances.push(midpoint - delta);
      }
    }
    distances.push(segment.length, 0);
    for (const distance of distances) {
      const ratio = Math.max(
        0,
        Math.min(1, distance / Math.max(segment.length, EPSILON)),
      );
      const baseX = segment.start.x + (segment.end.x - segment.start.x) * ratio;
      const baseY = segment.start.y + (segment.end.y - segment.start.y) * ratio;
      const candidates: LabelRect[] = [];
      if (segment.vertical) {
        candidates.push(
          {
            x: baseX - size.width / 2,
            y: baseY - size.height / 2,
            ...size,
          },
          {
            x: baseX + EDGE_LABEL_MANUAL_GAP,
            y: baseY - size.height / 2,
            ...size,
          },
          {
            x: baseX - EDGE_LABEL_MANUAL_GAP - size.width,
            y: baseY - size.height / 2,
            ...size,
          },
        );
      } else if (segment.horizontal) {
        candidates.push(
          {
            x: baseX - size.width / 2,
            y: segment.start.y - size.height - EDGE_LABEL_MANUAL_GAP,
            ...size,
          },
          {
            x: baseX - size.width / 2,
            y: segment.start.y + EDGE_LABEL_MANUAL_GAP,
            ...size,
          },
          {
            x: baseX - size.width / 2,
            y: baseY - size.height / 2,
            ...size,
          },
        );
      } else {
        candidates.push({
          x: baseX - size.width / 2,
          y: baseY - size.height / 2,
          ...size,
        });
      }
      for (const candidate of candidates) {
        if (accepts(candidate)) {
          return candidate;
        }
      }
    }
  }
  return null;
}

export function placeEdgeLabel(input: PlaceEdgeLabelInput): EdgeLabelPlacement {
  const size = edgeLabelSize(input.label);
  const obstacles = input.obstacles ?? [];
  const points = input.points.filter(
    (point) => Number.isFinite(point.x) && Number.isFinite(point.y),
  );
  if (points.length === 0) {
    return {
      rect: { x: 0, y: 0, width: size.width, height: size.height },
      segmentIndex: null,
    };
  }
  if (points.length === 1) {
    return {
      rect: {
        x: points[0].x - size.width / 2,
        y: points[0].y - size.height / 2,
        width: size.width,
        height: size.height,
      },
      segmentIndex: null,
    };
  }
  const segments = segmentsOf(points);

  // 1. 优先使用 elkjs 算出的标签位置。
  if (input.elkRect) {
    const centerX = input.elkRect.x + input.elkRect.width / 2;
    const centerY = input.elkRect.y + input.elkRect.height / 2;
    const rect: LabelRect = {
      x: centerX - size.width / 2,
      y: centerY - size.height / 2,
      width: size.width,
      height: size.height,
    };
    if (!intersectsAny(rect, obstacles)) {
      return { rect, segmentIndex: null };
    }
  }

  if (input.compact) {
    const bounded = placeCompactEdgeLabel(
      points,
      size,
      obstacles,
      input.bounds ?? null,
    );
    if (bounded) {
      return { rect: bounded, segmentIndex: null };
    }
    const unbounded = placeCompactEdgeLabel(points, size, obstacles, null);
    if (unbounded) {
      return { rect: unbounded, segmentIndex: null };
    }
  }

  // 2. 手动布局：最长水平线段（没有水平线段时取最长线段）。
  const targetSegment =
    longestSegment(segments, (segment) => segment.horizontal) ??
    longestSegment(segments, () => true);
  if (!targetSegment) {
    const first = points[0];
    return {
      rect: {
        x: first.x - size.width / 2,
        y: first.y - size.height / 2,
        width: size.width,
        height: size.height,
      },
      segmentIndex: null,
    };
  }
  const midpoint = targetSegment.length / 2;
  const initial = boxAtSegment(targetSegment, size, midpoint);
  if (!intersectsAny(initial, obstacles)) {
    return { rect: initial, segmentIndex: targetSegment.index };
  }
  const slid = slideTowardTarget(targetSegment, size, obstacles, midpoint);
  if (slid) {
    return { rect: slid, segmentIndex: targetSegment.index };
  }

  // 3. 所选线段上无处可放时，按顺序尝试其它线段（仍朝各自终点方向）。
  for (const segment of segments) {
    if (segment === targetSegment) {
      continue;
    }
    const candidate = slideTowardTarget(
      segment,
      size,
      obstacles,
      segment.length / 2,
    );
    if (candidate) {
      return { rect: candidate, segmentIndex: segment.index };
    }
  }

  // 4. 线段两侧都被节点挤满（例如整理前相邻节点的短连线）：保持横向中点，
  //    逐步远离连线，直到不与节点外框相交。
  if (targetSegment.horizontal) {
    for (
      let extra = EDGE_LABEL_SLIDE_STEP;
      extra <= 160;
      extra += EDGE_LABEL_SLIDE_STEP
    ) {
      const above: LabelRect = {
        ...initial,
        y: initial.y - extra,
      };
      if (!intersectsAny(above, obstacles)) {
        return { rect: above, segmentIndex: targetSegment.index };
      }
      const below: LabelRect = {
        ...initial,
        y: initial.y + extra,
      };
      if (!intersectsAny(below, obstacles)) {
        return { rect: below, segmentIndex: targetSegment.index };
      }
    }
  } else if (targetSegment.vertical) {
    for (
      let extra = EDGE_LABEL_SLIDE_STEP;
      extra <= 160;
      extra += EDGE_LABEL_SLIDE_STEP
    ) {
      const right: LabelRect = { ...initial, x: initial.x + extra };
      if (!intersectsAny(right, obstacles)) {
        return { rect: right, segmentIndex: targetSegment.index };
      }
      const left: LabelRect = { ...initial, x: initial.x - extra };
      if (!intersectsAny(left, obstacles)) {
        return { rect: left, segmentIndex: targetSegment.index };
      }
    }
  }
  return { rect: initial, segmentIndex: targetSegment.index };
}

function edgePointsOf(
  edge: WorkflowEdge,
  nodeRects: ReadonlyMap<ID, LabelRect>,
): CanvasPosition[] {
  if (edge.waypoints && edge.waypoints.length >= 2) {
    return edge.waypoints;
  }
  const source = nodeRects.get(edge.sourceId);
  const target = nodeRects.get(edge.targetId);
  if (!source || !target) {
    return [];
  }
  return autoRouteWaypoints(source, target);
}

export interface EdgeLabelLayoutInfo {
  edgeId: ID;
  kind: EdgeDisplayKind;
  label: string;
  rect: LabelRect;
}

/**
 * 计算一张流程图上所有连线标签框（排版测试与画布绘制共用同一套几何）。
 * 标签文本用 edgeDisplayOf 的截断结果，尺寸按 12px 字号估算。
 */
export function edgeLabelRectsOf(
  workflow: WorkflowConfig,
  form: FormConfig | null | undefined,
): EdgeLabelLayoutInfo[] {
  const obstacles = edgeLabelObstacleRects(workflow);
  const bounds = new Map<ID, LabelRect>(
    workflow.nodes.map((node) => [node.id, nodeLabelRect(node)]),
  );
  const result: EdgeLabelLayoutInfo[] = [];
  for (const edge of workflow.edges) {
    const display = edgeDisplayOf(edge, workflow, form);
    if (!display.label || !display.fullLabel) {
      continue;
    }
    const points = edgePointsOf(edge, bounds);
    if (points.length < 2) {
      continue;
    }
    const elkRect = lookupElkEdgeLabelRect(edge.id, points);
    const placement = placeEdgeLabel({
      points,
      label: display.label,
      elkRect,
      obstacles,
    });
    result.push({
      edgeId: edge.id,
      kind: display.kind,
      label: display.label,
      rect: placement.rect,
    });
  }
  return result;
}

/** 整图节点 + 节点外置名称的外框（不含连线标签）。 */
export function workflowBaseBounds(
  workflow: WorkflowConfig,
): LabelBounds | null {
  const rects = [...nodeRectsOf(workflow), ...nodeExternalLabelRects(workflow)];
  if (rects.length === 0) {
    return null;
  }
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const rect of rects) {
    minX = Math.min(minX, rect.x);
    minY = Math.min(minY, rect.y);
    maxX = Math.max(maxX, rect.x + rect.width);
    maxY = Math.max(maxY, rect.y + rect.height);
  }
  return { minX, minY, maxX, maxY };
}

/**
 * 整张流程图（节点、条件名称、连线折点与连线标签）的外框。
 * 用于 APP 完整流程按宽度适配时把标签也完整放进画布。
 */
export function workflowContentBounds(
  workflow: WorkflowConfig,
  form: FormConfig | null | undefined,
): LabelBounds | null {
  const base = workflowBaseBounds(workflow);
  if (!base) {
    return null;
  }
  let minX = base.minX;
  let minY = base.minY;
  let maxX = base.maxX;
  let maxY = base.maxY;
  const include = (x: number, y: number): void => {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  };
  for (const edge of workflow.edges) {
    for (const point of edge.waypoints ?? []) {
      include(point.x, point.y);
    }
  }
  for (const label of edgeLabelRectsOf(workflow, form)) {
    include(label.rect.x, label.rect.y);
    include(label.rect.x + label.rect.width, label.rect.y + label.rect.height);
  }
  return { minX, minY, maxX, maxY };
}

export type { EdgeDisplayKind };
