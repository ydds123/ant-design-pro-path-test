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

/** 条件节点名称排版：按 15px 字号折行，最多 120px 宽，画布与避让共用。 */
export function conditionLabelLayout(name: string): ConditionLabelLayout {
  const lines: string[] = [];
  let current = '';
  let currentWidth = 0;
  for (const char of Array.from(name)) {
    const charWidth = conditionNameCharWidth(char);
    if (
      current.length > 0 &&
      currentWidth + charWidth > CONDITION_NAME_MAX_WIDTH
    ) {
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

/** 连线标签需要避让的外框：所有节点外框 + 条件节点名称外框。 */
export function edgeLabelObstacleRects(workflow: WorkflowConfig): LabelRect[] {
  return [...nodeRectsOf(workflow), ...conditionNameRects(workflow)];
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
}

export interface EdgeLabelPlacement {
  rect: LabelRect;
  segmentIndex: number | null;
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

export type { EdgeDisplayKind };
