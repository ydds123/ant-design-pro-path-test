/**
 * 流程画布自动布局（契约 v2.0）：
 * 按从开始节点出发的层次排布：x = 80 + 层次 × 220，
 * 同一层次的节点 y 依次加 140，起点 y = 200。
 * 迁移与「整理布局」按钮共用；纯函数，返回新的流程配置。
 */
import { layoutProcess } from 'bpmn-auto-layout';
import {
  autoRouteWaypoints,
  BPMN_TYPE_BY_KIND,
  buildBpmnXml,
  shapeSizeForType,
} from '../../shared/workflow/canvas/convert';
import { deepClone } from '../clone';
import type {
  CanvasPosition,
  ID,
  WorkflowConfig,
  WorkflowNode,
} from '../types';

export const LAYOUT_START_X = 80;
export const LAYOUT_START_Y = 200;
export const LAYOUT_LEVEL_STEP = 220;
export const LAYOUT_ROW_STEP = 140;

/** 每个节点相对开始节点的层次（BFS 最短距离）；不可达节点排在最后。 */
export function layoutLevels(config: WorkflowConfig): Record<ID, number> {
  const levels: Record<ID, number> = {};
  const start = config.nodes.find((node) => node.kind === 'start');
  if (!start) {
    const result: Record<ID, number> = {};
    for (const node of config.nodes) {
      result[node.id] = 0;
    }
    return result;
  }
  const outgoing = new Map<ID, ID[]>();
  for (const node of config.nodes) {
    outgoing.set(node.id, []);
  }
  for (const edge of config.edges) {
    outgoing.get(edge.sourceId)?.push(edge.targetId);
  }
  const queue: ID[] = [start.id];
  levels[start.id] = 0;
  for (let index = 0; index < queue.length; index += 1) {
    const current = queue[index];
    const nextLevel = (levels[current] ?? 0) + 1;
    for (const target of outgoing.get(current) ?? []) {
      if (levels[target] === undefined) {
        levels[target] = nextLevel;
        queue.push(target);
      }
    }
  }
  const maxReachable = Math.max(0, ...Object.values(levels));
  for (const node of config.nodes) {
    if (levels[node.id] === undefined) {
      levels[node.id] = maxReachable + 1;
    }
  }
  return levels;
}

/** 返回节点坐标已按层次自动排布的新流程配置。 */
export function autoLayout(config: WorkflowConfig): WorkflowConfig {
  const cloned = deepClone(config);
  const levels = layoutLevels(cloned);
  const rowByLevel = new Map<number, number>();
  for (const node of cloned.nodes) {
    const level = levels[node.id] ?? 0;
    const row = rowByLevel.get(level) ?? 0;
    rowByLevel.set(level, row + 1);
    node.position = {
      x: LAYOUT_START_X + level * LAYOUT_LEVEL_STEP,
      y: LAYOUT_START_Y + row * LAYOUT_ROW_STEP,
    };
  }
  return cloned;
}

/** 审批后生效目标节点与发起节点的纵向间距（px）。 */
export const EFFECT_TARGET_GAP = 120;

/** 所有节点都没有位置（种子数据或旧迁移数据）：坐标均为 (0, 0)。 */
export function allNodesUnpositioned(config: WorkflowConfig): boolean {
  return (
    config.nodes.length > 0 &&
    config.nodes.every((node) => node.position.x === 0 && node.position.y === 0)
  );
}

/** 审批后生效目标节点 id → 发起节点 id（按节点、操作顺序取第一个）。 */
export function effectTargetSources(config: WorkflowConfig): Map<ID, ID> {
  const result = new Map<ID, ID>();
  for (const node of config.nodes) {
    if (node.kind !== 'approval' || !Array.isArray(node.operations)) {
      continue;
    }
    for (const operation of node.operations) {
      const targetId = operation.effectAfterNodeId;
      if (targetId && !result.has(targetId)) {
        result.set(targetId, node.id);
      }
    }
  }
  return result;
}

interface NodeBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

function boundsOf(node: WorkflowNode): NodeBounds {
  const size = shapeSizeForType(BPMN_TYPE_BY_KIND[node.kind]);
  return {
    x: node.position.x,
    y: node.position.y,
    width: size.width,
    height: size.height,
  };
}

function roundPoint(point: CanvasPosition): CanvasPosition {
  return { x: Math.round(point.x), y: Math.round(point.y) };
}

/** 保证折点每段横平竖直；斜段插入一个直角拐点补齐。 */
export function ensureOrthogonalWaypoints(
  points: CanvasPosition[],
): CanvasPosition[] {
  if (points.length < 2) {
    return points.map(roundPoint);
  }
  const result: CanvasPosition[] = [roundPoint(points[0])];
  for (let index = 1; index < points.length; index += 1) {
    const previous = result[result.length - 1];
    const next = roundPoint(points[index]);
    if (previous.x !== next.x && previous.y !== next.y) {
      const beforePrevious = result[result.length - 2];
      const previousHorizontal =
        !beforePrevious || beforePrevious.y === previous.y;
      result.push(
        previousHorizontal
          ? { x: next.x, y: previous.y }
          : { x: previous.x, y: next.y },
      );
    }
    if (
      result[result.length - 1].x !== next.x ||
      result[result.length - 1].y !== next.y
    ) {
      result.push(next);
    }
  }
  return result;
}

interface ParsedLayout {
  shapes: Map<ID, CanvasPosition>;
  edges: Map<ID, CanvasPosition[]>;
}

function childElements(element: Element): Element[] {
  const result: Element[] = [];
  for (let index = 0; index < element.childNodes.length; index += 1) {
    const child = element.childNodes[index];
    if (child.nodeType === 1) {
      result.push(child as Element);
    }
  }
  return result;
}

function localNameOf(element: Element): string {
  if (element.localName) {
    return element.localName;
  }
  const name = element.nodeName;
  const colon = name.indexOf(':');
  return colon >= 0 ? name.slice(colon + 1) : name;
}

function parseLayoutXml(xml: string): ParsedLayout {
  const parser = new DOMParser();
  const document = parser.parseFromString(xml, 'application/xml');
  if (document.getElementsByTagName('parsererror').length > 0) {
    throw new Error('自动整理解析排版结果失败');
  }
  const shapes = new Map<ID, CanvasPosition>();
  const edges = new Map<ID, CanvasPosition[]>();
  const all = Array.from(document.getElementsByTagName('*'));
  for (const element of all) {
    const name = localNameOf(element);
    if (name === 'BPMNShape') {
      const id = element.getAttribute('bpmnElement');
      if (!id) {
        continue;
      }
      const bounds = childElements(element).find(
        (child) => localNameOf(child) === 'Bounds',
      );
      if (!bounds) {
        continue;
      }
      const x = Number(bounds.getAttribute('x'));
      const y = Number(bounds.getAttribute('y'));
      if (Number.isFinite(x) && Number.isFinite(y)) {
        shapes.set(id, { x: Math.round(x), y: Math.round(y) });
      }
      continue;
    }
    if (name === 'BPMNEdge') {
      const id = element.getAttribute('bpmnElement');
      if (!id) {
        continue;
      }
      const waypoints: CanvasPosition[] = [];
      for (const child of childElements(element)) {
        if (localNameOf(child) !== 'waypoint') {
          continue;
        }
        const x = Number(child.getAttribute('x'));
        const y = Number(child.getAttribute('y'));
        if (Number.isFinite(x) && Number.isFinite(y)) {
          waypoints.push({ x: Math.round(x), y: Math.round(y) });
        }
      }
      if (waypoints.length >= 2) {
        edges.set(id, waypoints);
      }
    }
  }
  return { shapes, edges };
}

/**
 * 一键整理（配置端流程设计器）：
 * 1. 用 buildBpmnXml 生成 XML（审批后生效目标节点不参与主线排版）；
 * 2. 交给 bpmn-auto-layout 的 layoutProcess 排版（主线从左到右、分支上下展开）；
 * 3. 读回每个节点位置与每条连线拐点，写回 position / waypoints；
 * 4. 审批后生效目标放在发起节点正下方（间距 120px），连线从发起节点底部垂直向下。
 * 纯函数：不修改入参，不依赖 React / store；结果确定可复现。
 */
export async function autoLayoutWorkflow(
  config: WorkflowConfig,
): Promise<WorkflowConfig> {
  const next = deepClone(config);
  if (next.nodes.length === 0) {
    return next;
  }
  const effectSources = effectTargetSources(next);
  const mainNodes = next.nodes.filter((node) => !effectSources.has(node.id));
  if (mainNodes.length === 0) {
    return next;
  }
  const mainIds = new Set(mainNodes.map((node) => node.id));
  const mainConfig: WorkflowConfig = {
    ...next,
    nodes: mainNodes,
    edges: next.edges.filter(
      (edge) => mainIds.has(edge.sourceId) && mainIds.has(edge.targetId),
    ),
  };
  const xml = buildBpmnXml(mainConfig);
  const laidOutXml = await layoutProcess(xml);
  const parsed = parseLayoutXml(laidOutXml);

  const nodeById = new Map<ID, WorkflowNode>(
    next.nodes.map((node) => [node.id, node]),
  );
  for (const node of mainNodes) {
    const position = parsed.shapes.get(node.id);
    if (position) {
      node.position = position;
    }
  }

  // 审批后生效目标：放在发起节点正下方，间距 120px，水平居中。
  for (const [targetId, sourceId] of effectSources) {
    const target = nodeById.get(targetId);
    const source = nodeById.get(sourceId);
    if (!target || !source) {
      continue;
    }
    const sourceBounds = boundsOf(source);
    const targetBounds = boundsOf(target);
    target.position = {
      x: Math.round(
        sourceBounds.x + sourceBounds.width / 2 - targetBounds.width / 2,
      ),
      y: Math.round(sourceBounds.y + sourceBounds.height + EFFECT_TARGET_GAP),
    };
  }

  const finalBounds = new Map<ID, NodeBounds>();
  for (const node of next.nodes) {
    finalBounds.set(node.id, boundsOf(node));
  }
  for (const edge of next.edges) {
    const sourceBounds = finalBounds.get(edge.sourceId);
    const targetBounds = finalBounds.get(edge.targetId);
    if (!sourceBounds || !targetBounds) {
      continue;
    }
    const bothMain = mainIds.has(edge.sourceId) && mainIds.has(edge.targetId);
    const layoutWaypoints = bothMain ? parsed.edges.get(edge.id) : undefined;
    if (layoutWaypoints && layoutWaypoints.length >= 2) {
      edge.waypoints = ensureOrthogonalWaypoints(layoutWaypoints);
      continue;
    }
    if (
      effectSources.get(edge.targetId) === edge.sourceId &&
      effectSources.has(edge.targetId)
    ) {
      const centerX = Math.round(sourceBounds.x + sourceBounds.width / 2);
      edge.waypoints = [
        { x: centerX, y: Math.round(sourceBounds.y + sourceBounds.height) },
        { x: centerX, y: Math.round(targetBounds.y) },
      ];
      continue;
    }
    edge.waypoints = ensureOrthogonalWaypoints(
      autoRouteWaypoints(sourceBounds, targetBounds),
    );
  }
  return next;
}
