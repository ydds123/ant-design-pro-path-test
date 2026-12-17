/**
 * 节点操作纯函数（契约 v2.3）：下一级节点、审批后生效目标、正常出线与退回默认目标。
 * 配置端、发布校验与运行端共用；不依赖 React 与 store。
 */
import type {
  ApprovalNode,
  ID,
  NodeOperation,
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
 * 运行端按钮分组（FX12）：主要操作最多 2 个（按列表顺序取前两个），
 * 其余（含溢出的主要操作）收进「更多」。
 * 返回的 primary 是「从左到右的显示顺序」：列表里第一个主要操作显示为最右侧的主按钮，
 * 第二个主要操作在它左边，「更多」在最左；默认「审批、暂存」→「更多 / 暂存 / 审批」。
 */
export function approvalActionLayout(operations: NodeOperation[]): {
  primary: NodeOperation[];
  other: NodeOperation[];
} {
  const primary: NodeOperation[] = [];
  const other: NodeOperation[] = [];
  for (const operation of operations) {
    if (operation.category === 'primary' && primary.length < 2) {
      primary.push(operation);
    } else {
      other.push(operation);
    }
  }
  return { primary: primary.reverse(), other };
}

/** 某个操作是否开启了「审批后生效」。 */
export function operationEffectEnabled(
  operations: NodeOperation[],
  key: NodeOperationKey,
): boolean {
  return operations.some(
    (operation) =>
      operation.key === key && operation.effectAfterNodeId !== null,
  );
}

/**
 * 当前节点实际开放的操作：审批后生效的审批目标节点只保留审批和退回。
 */
export function effectiveOperations(
  node: ApprovalNode,
  pendingOperation: WorkflowInstance['pendingOperation'],
): NodeOperation[] {
  if (pendingOperation && pendingOperation.approvalNodeId === node.id) {
    return node.operations.filter(
      (operation) => operation.key === 'approve' || operation.key === 'back',
    );
  }
  return node.operations;
}

const WORKFLOW_ACTION_LABELS: Record<WorkflowAction['action'], string> = {
  submit: '提交',
  request: '申请',
  approve: '同意',
  back: '退回',
  withdraw: '撤回',
  terminate: '终止',
  transfer: '转办',
  cc: '抄送',
};

/** 流转记录的动作中文：申请动作按 requestedOperation 显示「申请终止」「申请转办」。 */
export function workflowActionLabel(
  action: Pick<WorkflowAction, 'action' | 'requestedOperation'>,
): string {
  if (action.action === 'request') {
    if (action.requestedOperation === 'terminate') {
      return '申请终止';
    }
    if (action.requestedOperation === 'transfer') {
      return '申请转办';
    }
  }
  return WORKFLOW_ACTION_LABELS[action.action];
}

/** 集中页、详情页当前节点名后的待生效 Tag 文案。 */
export function pendingOperationTagLabel(
  key: 'terminate' | 'transfer',
): string {
  return key === 'terminate' ? '申请终止中' : '申请转办中';
}

/** 某条记录最近一次运行中实例的待生效操作（用于集中页/详情页 Tag）。 */
export function pendingOperationOf(
  instances: WorkflowInstance[],
  ledgerId: ID,
  recordId: ID,
): NonNullable<WorkflowInstance['pendingOperation']> | null {
  let latest: WorkflowInstance | null = null;
  for (const instance of instances) {
    if (
      instance.ledgerId !== ledgerId ||
      instance.recordId !== recordId ||
      instance.status !== 'running' ||
      !instance.pendingOperation
    ) {
      continue;
    }
    if (latest === null || instance.startedAt >= latest.startedAt) {
      latest = instance;
    }
  }
  return latest?.pendingOperation ?? null;
}

/** 审批后生效目标节点顶部的提示文案。 */
export function pendingOperationAlertText(
  pending: NonNullable<WorkflowInstance['pendingOperation']>,
  userNameOf: (userId: ID) => string,
): string {
  const requester = userNameOf(pending.requestedBy);
  const reason = pending.comment;
  if (pending.key === 'transfer') {
    const target = pending.targetUserId ? userNameOf(pending.targetUserId) : '';
    return `${requester} 申请转办（转办给 ${target}），原因：${reason}。同意即生效，退回即作废。`;
  }
  return `${requester} 申请终止，原因：${reason}。同意即生效，退回即作废。`;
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
