/**
 * 节点操作纯函数（契约 v2.3）：下一级节点、审批后生效目标、正常出线与退回默认目标。
 * 配置端、发布校验与运行端共用；不依赖 React 与 store。
 */
import type {
  ApprovalNode,
  ID,
  NodeOperationKey,
  WorkflowAction,
  WorkflowConfig,
  WorkflowEdge,
  WorkflowInstance,
  WorkflowNode,
} from '../types';

/** 通用操作的名称（按钮文案默认值、校验文案用）。 */
export const NODE_OPERATION_NAMES: Record<NodeOperationKey, string> = {
  approve: '审批',
  draft: '暂存',
  transfer: '转办',
  terminate: '终止',
  back: '退回',
};

/** 新增操作的顺序：审批、暂存、转办、终止、退回。 */
export const NODE_OPERATION_ORDER: NodeOperationKey[] = [
  'approve',
  'draft',
  'transfer',
  'terminate',
  'back',
];

/** 支持「审批后生效」的操作。 */
export const EFFECT_AFTER_OPERATION_KEYS: ReadonlySet<NodeOperationKey> =
  new Set<NodeOperationKey>(['transfer', 'terminate']);

/** 审批节点是否包含指定操作项。 */
export function hasNodeOperation(
  node: ApprovalNode,
  key: NodeOperationKey,
): boolean {
  return node.operations.some((operation) => operation.key === key);
}

/**
 * 当前节点的下一级节点：当前节点出线直接指向的审批节点或条件节点，
 * 按出线顺序去重返回。
 */
export function nextLevelNodes(
  workflow: WorkflowConfig,
  nodeId: ID,
): WorkflowNode[] {
  const nodeById = new Map<ID, WorkflowNode>(
    workflow.nodes.map((node) => [node.id, node]),
  );
  const result: WorkflowNode[] = [];
  const seen = new Set<ID>();
  for (const edge of workflow.edges) {
    if (edge.sourceId !== nodeId || seen.has(edge.targetId)) {
      continue;
    }
    const target = nodeById.get(edge.targetId);
    if (target && (target.kind === 'approval' || target.kind === 'condition')) {
      seen.add(target.id);
      result.push(target);
    }
  }
  return result;
}

/** 本节点「审批后生效」的目标集合。 */
export function effectTargets(node: ApprovalNode): Set<ID> {
  const targets = new Set<ID>();
  for (const operation of node.operations) {
    if (operation.effectAfterNodeId) {
      targets.add(operation.effectAfterNodeId);
    }
  }
  return targets;
}

/**
 * 正常「审批」可走的出线：去掉指向本节点「审批后生效」目标的出线。
 * 非审批节点没有生效目标，返回全部出线。
 */
export function normalOutgoingEdges(
  workflow: WorkflowConfig,
  nodeId: ID,
): WorkflowEdge[] {
  const node = workflow.nodes.find((item) => item.id === nodeId);
  const targets =
    node?.kind === 'approval' ? effectTargets(node) : new Set<ID>();
  return workflow.edges.filter(
    (edge) => edge.sourceId === nodeId && !targets.has(edge.targetId),
  );
}

/** 正向流转到某节点的动作类型（提交、审批通过、待生效操作申请）。 */
const ROUTING_ACTIONS = new Set<WorkflowAction['action']>([
  'submit',
  'approve',
  'request',
]);

/**
 * 退回默认目标：把任务送到本节点的那个节点（上一节点），没有则为开始节点。
 * 通过实例流转记录从后往前找最近一个在其它节点发生的流转动作；
 * 开始节点取「提交」动作所在节点。
 */
export function defaultBackTarget(
  instance: WorkflowInstance,
  actions: WorkflowAction[],
  taskId: ID,
): ID {
  const instanceActions = actions.filter(
    (action) => action.instanceId === instance.id,
  );
  const submitAction = instanceActions.find(
    (action) => action.action === 'submit',
  );
  const startNodeId = submitAction?.nodeId ?? instance.currentNodeId ?? '';
  for (let index = instanceActions.length - 1; index >= 0; index -= 1) {
    const action = instanceActions[index];
    if (!ROUTING_ACTIONS.has(action.action)) {
      continue;
    }
    if (action.taskId === taskId) {
      continue;
    }
    if (action.nodeId === instance.currentNodeId) {
      continue;
    }
    return action.nodeId;
  }
  return startNodeId;
}
