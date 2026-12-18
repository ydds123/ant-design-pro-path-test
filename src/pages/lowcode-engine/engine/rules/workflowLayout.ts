/**
 * 流程画布自动布局（契约 v2.0）：
 * - autoLayout：按从开始节点出发的层次排布（种子数据与迁移使用的同步旧算法）；
 * - autoLayoutWorkflow：「一键整理」使用 elkjs layered 分层布局（异步，从左到右、正交走线）。
 * 纯函数，返回新的流程配置。
 */
import ELK, {
  type ElkExtendedEdge,
  type ElkNode,
  type LayoutOptions,
} from 'elkjs/lib/elk.bundled.js';
import {
  autoRouteWaypoints,
  BPMN_TYPE_BY_KIND,
  shapeSizeForType,
} from '../../shared/workflow/canvas/convert';
import {
  CONDITION_NAME_GAP,
  edgeLabelSize,
  type LabelRect,
  nodeExternalLabelLayout,
  nodeExternalLabelRectOf,
  nodeExternalLabelRects,
  nodeRectsOf,
  placeEdgeLabel,
  rectsIntersect,
  registerElkEdgeLabelRect,
  registerNodeLabelRect,
  workflowBaseBounds,
} from '../../shared/workflow/canvas/edgeLabels';
import { edgeDisplayOf } from '../../shared/workflow/canvas/edgeSemantics';
import { deepClone } from '../clone';
import type {
  CanvasPosition,
  FormConfig,
  ID,
  WorkflowConfig,
  WorkflowEdge,
  WorkflowNode,
} from '../types';

export const LAYOUT_START_X = 80;
export const LAYOUT_START_Y = 200;
export const LAYOUT_LEVEL_STEP = 220;
export const LAYOUT_ROW_STEP = 140;

/** elkjs 分层布局参数（规格 UX4）。 */
export const ELK_LAYER_GAP = 80;
export const ELK_NODE_GAP = 48;

/** APP 完整流程窄屏排版：自上而下分层、更紧凑的间距，让整张图宽度能放下。 */
export const NARROW_LAYOUT_LAYER_GAP = 36;
export const NARROW_LAYOUT_NODE_GAP = 12;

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
  const effectSources = effectTargetSources(cloned);
  const levels = layoutLevels(cloned);
  const rowByLevel = new Map<number, number>();
  for (const node of cloned.nodes) {
    if (effectSources.has(node.id)) {
      continue;
    }
    const level = levels[node.id] ?? 0;
    const row = rowByLevel.get(level) ?? 0;
    rowByLevel.set(level, row + 1);
    node.position = {
      x: LAYOUT_START_X + level * LAYOUT_LEVEL_STEP,
      y: LAYOUT_START_Y + row * LAYOUT_ROW_STEP,
    };
  }
  const nodeById = new Map(
    cloned.nodes.map((node): [ID, WorkflowNode] => [node.id, node]),
  );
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
  for (const edge of cloned.edges) {
    if (effectSources.get(edge.targetId) !== edge.sourceId) {
      continue;
    }
    const source = nodeById.get(edge.sourceId);
    const target = nodeById.get(edge.targetId);
    if (!source || !target) {
      continue;
    }
    const sourceBounds = boundsOf(source);
    const targetBounds = boundsOf(target);
    const centerX = Math.round(sourceBounds.x + sourceBounds.width / 2);
    edge.waypoints = [
      { x: centerX, y: Math.round(sourceBounds.y + sourceBounds.height) },
      { x: centerX, y: Math.round(targetBounds.y) },
    ];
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

/**
 * 条件节点的出线按出线顺序排（配置 edges 中的顺序），默认出线放到最后；
 * 其他节点的出线保持原顺序，用于 elkjs 的模型顺序（从上到下）。
 */
function orderedEdgesForLayout(config: WorkflowConfig): WorkflowEdge[] {
  const conditionIds = new Set(
    config.nodes
      .filter((node) => node.kind === 'condition')
      .map((node) => node.id),
  );
  const groups = new Map<ID, WorkflowEdge[]>();
  for (const edge of config.edges) {
    const list = groups.get(edge.sourceId) ?? [];
    list.push(edge);
    groups.set(edge.sourceId, list);
  }
  const queues = new Map<ID, { items: WorkflowEdge[]; next: number }>();
  for (const [sourceId, list] of groups) {
    const items = list.map((edge, index) => ({ edge, index }));
    if (conditionIds.has(sourceId)) {
      items.sort((left, right) => {
        const leftDefault = left.edge.isDefault ? 1 : 0;
        const rightDefault = right.edge.isDefault ? 1 : 0;
        if (leftDefault !== rightDefault) {
          return leftDefault - rightDefault;
        }
        return left.index - right.index;
      });
    }
    queues.set(sourceId, {
      items: items.map((item) => item.edge),
      next: 0,
    });
  }
  const result: WorkflowEdge[] = [];
  for (const edge of config.edges) {
    const queue = queues.get(edge.sourceId);
    if (!queue || queue.next >= queue.items.length) {
      continue;
    }
    result.push(queue.items[queue.next]);
    queue.next += 1;
  }
  return result;
}

function elkEdgePoints(edge: ElkExtendedEdge): CanvasPosition[] {
  const points: CanvasPosition[] = [];
  for (const section of edge.sections ?? []) {
    if (points.length === 0) {
      points.push({
        x: section.startPoint.x,
        y: section.startPoint.y,
      });
    }
    for (const bend of section.bendPoints ?? []) {
      points.push({ x: bend.x, y: bend.y });
    }
    points.push({
      x: section.endPoint.x,
      y: section.endPoint.y,
    });
  }
  return points;
}

/**
 * 一键整理（配置端流程设计器）：
 * 1. 审批后生效目标节点不参与主线排版；
 * 2. 用 elkjs 的 layered 算法排版（从左到右、正交走线、层间距 80、节点间距 48、
 *    标签放连线中间并参与排版；条件节点出线按出线顺序、默认出线在最下面）；
 * 3. 读回每个节点位置与每条连线拐点，写回 position / waypoints，并登记 elk 标签位置；
 * 4. 审批后生效目标放在发起节点正下方（间距 120px），连线从发起节点底部垂直向下。
 * 纯函数：不修改入参，不依赖 React / store；结果确定可复现。
 */
export async function autoLayoutWorkflow(
  config: WorkflowConfig,
  form?: FormConfig | null,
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
  const mainEdges = next.edges.filter(
    (edge) => mainIds.has(edge.sourceId) && mainIds.has(edge.targetId),
  );
  const mainConfig: WorkflowConfig = {
    ...next,
    nodes: mainNodes,
    edges: mainEdges,
  };

  const layoutOptions: LayoutOptions = {
    'elk.algorithm': 'layered',
    'elk.direction': 'RIGHT',
    'elk.edgeRouting': 'ORTHOGONAL',
    'elk.layered.crossingMinimization.semiInteractive': 'false',
    'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
    'elk.layered.spacing.nodeNodeBetweenLayers': String(ELK_LAYER_GAP),
    'elk.spacing.nodeNode': String(ELK_NODE_GAP),
    'elk.edgeLabels.placement': 'CENTER',
  };

  const labelTextByEdgeId = new Map<ID, string>();
  const elkEdges: ElkExtendedEdge[] = orderedEdgesForLayout(mainConfig).map(
    (edge) => {
      const display = edgeDisplayOf(edge, next, form ?? null);
      const labels =
        display.label && display.fullLabel
          ? (() => {
              labelTextByEdgeId.set(edge.id, display.label);
              const size = edgeLabelSize(display.label);
              return [
                {
                  id: `${edge.id}_label`,
                  text: display.label,
                  width: size.width,
                  height: size.height,
                },
              ];
            })()
          : undefined;
      return {
        id: edge.id,
        sources: [edge.sourceId],
        targets: [edge.targetId],
        ...(labels ? { labels } : {}),
      };
    },
  );

  const graph: ElkNode = {
    id: 'lowcode-workflow-root',
    layoutOptions,
    children: mainNodes.map((node) => {
      const size = shapeSizeForType(BPMN_TYPE_BY_KIND[node.kind]);
      const labelLayout =
        node.kind === 'end' ? nodeExternalLabelLayout(node) : null;
      return {
        id: node.id,
        width: size.width,
        height: size.height,
        ...(labelLayout
          ? {
              labels: [
                {
                  id: `${node.id}__label`,
                  text: node.name,
                  width: labelLayout.width,
                  height: labelLayout.height,
                  layoutOptions: {
                    'elk.nodeLabels.placement': 'OUTSIDE, V_BOTTOM, H_CENTER',
                  },
                },
              ],
            }
          : {}),
      };
    }),
    edges: elkEdges,
  };

  const elk = new ELK();
  const laidOut = await elk.layout(graph);
  const outputEdgeById = new Map<ID, ElkExtendedEdge>();
  for (const edge of laidOut.edges ?? []) {
    if (edge.id) {
      outputEdgeById.set(edge.id, edge);
    }
  }
  const outputChildById = new Map<ID, { x?: number; y?: number }>();
  for (const child of laidOut.children ?? []) {
    if (child.id) {
      outputChildById.set(child.id, { x: child.x, y: child.y });
    }
  }

  const nodeById = new Map<ID, WorkflowNode>(
    next.nodes.map((node) => [node.id, node]),
  );
  for (const node of mainNodes) {
    const child = outputChildById.get(node.id);
    if (child && Number.isFinite(child.x) && Number.isFinite(child.y)) {
      node.position = {
        x: Math.round(child.x as number),
        y: Math.round(child.y as number),
      };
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
    const layoutEdge = bothMain ? outputEdgeById.get(edge.id) : undefined;
    const layoutPoints = layoutEdge ? elkEdgePoints(layoutEdge) : [];
    if (layoutPoints.length >= 2) {
      edge.waypoints = ensureOrthogonalWaypoints(layoutPoints);
    } else if (
      effectSources.get(edge.targetId) === edge.sourceId &&
      effectSources.has(edge.targetId)
    ) {
      const centerX = Math.round(sourceBounds.x + sourceBounds.width / 2);
      edge.waypoints = [
        { x: centerX, y: Math.round(sourceBounds.y + sourceBounds.height) },
        { x: centerX, y: Math.round(targetBounds.y) },
      ];
    } else {
      edge.waypoints = ensureOrthogonalWaypoints(
        autoRouteWaypoints(sourceBounds, targetBounds),
      );
    }

    // 登记 elkjs 算出的标签位置（只对主图连线；写回最终折点后登记，
    // 画布导入后的连接折点与这里一致，可命中缓存）。
    if (layoutEdge && labelTextByEdgeId.has(edge.id)) {
      const label = layoutEdge.labels?.[0];
      if (
        label &&
        Number.isFinite(label.x) &&
        Number.isFinite(label.y) &&
        Number.isFinite(label.width) &&
        Number.isFinite(label.height)
      ) {
        registerElkEdgeLabelRect(edge.id, edge.waypoints ?? [], {
          x: label.x as number,
          y: label.y as number,
          width: label.width as number,
          height: label.height as number,
        });
      }
    }
  }
  // 结束节点名称纳入排版（ELK 已按标签尺寸留出空间），按避让规则登记最终名称框。
  for (const node of next.nodes) {
    if (node.kind !== 'end') {
      continue;
    }
    const rect = nodeExternalLabelRectOf(next, node.id);
    if (rect) {
      registerNodeLabelRect(node, rect);
    }
  }
  return next;
}

/**
 * APP「查看完整流程」的窄屏排版（只用于只读展示，不写回流程配置）：
 * 用 elkjs layered 自上而下分层（宽度更窄），再按紧凑规则摆放名称与标签，
 * 使手机窄屏在按宽度适配时能完整放下整张图，且节点名称 / 条件名称字号可读。
 * 纯函数：不修改入参；名称与标签位置登记到内存缓存供画布渲染与内容外框计算使用。
 */
export async function layoutWorkflowForNarrowView(
  config: WorkflowConfig,
  form?: FormConfig | null,
): Promise<WorkflowConfig> {
  const next = deepClone(config);
  if (next.nodes.length === 0) {
    return next;
  }
  const nodeIds = new Set(next.nodes.map((node) => node.id));
  const narrowEdges = orderedEdgesForLayout(next).filter(
    (edge) => nodeIds.has(edge.sourceId) && nodeIds.has(edge.targetId),
  );
  const graph: ElkNode = {
    id: 'lowcode-workflow-narrow-root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'DOWN',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.layered.crossingMinimization.semiInteractive': 'false',
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
      'elk.layered.spacing.nodeNodeBetweenLayers': String(
        NARROW_LAYOUT_LAYER_GAP,
      ),
      'elk.spacing.nodeNode': String(NARROW_LAYOUT_NODE_GAP),
    },
    children: next.nodes.map((node) => {
      const size = shapeSizeForType(BPMN_TYPE_BY_KIND[node.kind]);
      return {
        id: node.id,
        width: size.width,
        height: size.height,
      };
    }),
    edges: narrowEdges.map((edge) => ({
      id: edge.id,
      sources: [edge.sourceId],
      targets: [edge.targetId],
    })),
  };

  const elk = new ELK();
  const laidOut = await elk.layout(graph);
  const outputChildById = new Map<ID, { x?: number; y?: number }>();
  for (const child of laidOut.children ?? []) {
    if (child.id) {
      outputChildById.set(child.id, { x: child.x, y: child.y });
    }
  }
  const outputEdgeById = new Map<ID, ElkExtendedEdge>();
  for (const edge of laidOut.edges ?? []) {
    if (edge.id) {
      outputEdgeById.set(edge.id, edge);
    }
  }
  const nodeById = new Map<ID, WorkflowNode>(
    next.nodes.map((node) => [node.id, node]),
  );
  for (const node of next.nodes) {
    const child = outputChildById.get(node.id);
    if (child && Number.isFinite(child.x) && Number.isFinite(child.y)) {
      node.position = {
        x: Math.round(child.x as number),
        y: Math.round(child.y as number),
      };
    }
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
    const layoutEdge =
      nodeIds.has(edge.sourceId) && nodeIds.has(edge.targetId)
        ? outputEdgeById.get(edge.id)
        : undefined;
    const layoutPoints = layoutEdge ? elkEdgePoints(layoutEdge) : [];
    if (layoutPoints.length >= 2) {
      edge.waypoints = ensureOrthogonalWaypoints(layoutPoints);
    } else {
      edge.waypoints = ensureOrthogonalWaypoints(
        autoRouteWaypoints(sourceBounds, targetBounds),
      );
    }
  }

  // 先为条件 / 开始 / 结束节点摆放外置名称，再摆放连线标签；
  // 所有标签都避开节点、节点名称与已经摆好的其它标签。
  const baseNodeRects = nodeRectsOf(next);
  const nodeLabelObstacles: LabelRect[] = [...baseNodeRects];
  const externalNodes = next.nodes.filter(
    (node) =>
      node.kind === 'condition' || node.kind === 'start' || node.kind === 'end',
  );
  const orderedLabelNodes = [
    ...externalNodes.filter((node) => node.kind === 'condition'),
    ...externalNodes.filter((node) => node.kind === 'start'),
    ...externalNodes.filter((node) => node.kind === 'end'),
  ];
  for (const node of orderedLabelNodes) {
    const layout = nodeExternalLabelLayout(node);
    if (!layout) {
      continue;
    }
    const size = shapeSizeForType(BPMN_TYPE_BY_KIND[node.kind]);
    const centerX = node.position.x + size.width / 2;
    const centerY = node.position.y + size.height / 2;
    const box = (x: number, y: number): LabelRect => ({
      x,
      y,
      width: layout.width,
      height: layout.height,
    });
    const above = box(
      centerX - layout.width / 2,
      node.position.y - layout.height - CONDITION_NAME_GAP,
    );
    const below = box(
      centerX - layout.width / 2,
      node.position.y + size.height + CONDITION_NAME_GAP,
    );
    const right = box(
      node.position.x + size.width + CONDITION_NAME_GAP,
      centerY - layout.height / 2,
    );
    const left = box(
      node.position.x - layout.width - CONDITION_NAME_GAP,
      centerY - layout.height / 2,
    );
    const candidates: LabelRect[] = [];
    if (node.kind === 'condition') {
      // 条件节点名称必须放在菱形上方；空间不足时微调水平位置。
      for (const dx of [0, -6, 6, -12, 12, -18, 18, -24, 24]) {
        candidates.push({ ...above, x: above.x + dx });
      }
    } else if (node.kind === 'start') {
      // 开始节点名称优先放右侧，减少窄屏首行上方的额外占高。
      candidates.push(right, left, above, below);
    } else {
      // 结束节点名称按需求只在结束节点上方或下方。
      candidates.push(above, below);
    }
    const chosen =
      candidates.find(
        (candidate) =>
          !nodeLabelObstacles.some((obstacle) =>
            rectsIntersect(candidate, obstacle),
          ),
      ) ?? above;
    registerNodeLabelRect(node, chosen);
    nodeLabelObstacles.push(chosen);
  }

  // 标签按紧凑模式顺序摆放：避开节点、节点名称以及已经摆好的其它连线标签，
  // 尽量留在节点 + 节点名称的范围内，让整图宽度保持窄屏可容纳。
  const baseBounds = workflowBaseBounds(next);
  const obstacles: LabelRect[] = [
    ...baseNodeRects,
    ...nodeExternalLabelRects(next),
  ];
  for (const edge of next.edges) {
    const display = edgeDisplayOf(edge, next, form ?? null);
    if (!display.label || !display.fullLabel) {
      continue;
    }
    const points = edge.waypoints ?? [];
    if (points.length < 2) {
      continue;
    }
    const placement = placeEdgeLabel({
      points,
      label: display.label,
      obstacles,
      bounds: baseBounds,
      compact: true,
    });
    registerElkEdgeLabelRect(edge.id, points, placement.rect);
    obstacles.push(placement.rect);
  }
  return next;
}
