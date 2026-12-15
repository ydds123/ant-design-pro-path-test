/**
 * 审批记录与流程进度的纯函数（P05 WorkflowTimeline 与测试复用）。
 */

import type { WorkflowDetail } from '../../engine/serviceContract';
import type {
  DateTimeStr,
  ID,
  WorkflowAction,
  WorkflowConfig,
  WorkflowInstance,
  WorkflowNode,
  WorkflowStatusKey,
  WorkflowTask,
} from '../../engine/types';

export const WORKFLOW_ACTION_LABELS: Record<WorkflowAction['action'], string> =
  {
    submit: '提交',
    approve: '同意',
    back: '退回',
    withdraw: '撤回',
    terminate: '终止',
    cc: '抄送',
  };

/** 实例状态映射到记录流程状态，用于在分组标题上复用 StatusTag。 */
export const INSTANCE_STATUS_KEY: Record<
  WorkflowInstance['status'],
  WorkflowStatusKey
> = {
  running: 'waiting',
  approved: 'finish',
  back: 'back',
  withdrawn: 'cancel',
  terminated: 'termination',
};

export type NodeProgressKey =
  | 'notStarted'
  | 'inProgress'
  | 'passed'
  | 'returned'
  | 'terminated';

export const NODE_PROGRESS_LABELS: Record<NodeProgressKey, string> = {
  notStarted: '未开始',
  inProgress: '进行中',
  passed: '已通过',
  returned: '已退回',
  terminated: '已终止',
};

export const NODE_PROGRESS_COLORS: Record<NodeProgressKey, string> = {
  notStarted: 'gray',
  inProgress: 'blue',
  passed: 'green',
  returned: 'orange',
  terminated: 'red',
};

export interface NodeProgressItem {
  nodeId: ID;
  nodeName: string;
  status: NodeProgressKey;
  assigneeIds: ID[];
  /** 完成、退回或终止的时间；未开始与进行中为 null */
  time: DateTimeStr | null;
}

function latestById<T extends { createdAt: DateTimeStr; id: ID }>(
  items: T[],
): T | undefined {
  if (items.length === 0) {
    return undefined;
  }
  return items.reduce((latest, item) => {
    if (item.createdAt !== latest.createdAt) {
      return item.createdAt > latest.createdAt ? item : latest;
    }
    return item.id >= latest.id ? item : latest;
  });
}

/**
 * 按实例启动版本的节点顺序（仅审批节点）计算每个节点的进度：
 * 进行中（存在待办任务）→ 已通过（最近有已完成任务）→ 已退回（发生过退回）→
 * 已终止（终止动作所在节点）→ 未开始。
 */
export function buildNodeProgress(
  instance: WorkflowInstance,
  definition: WorkflowConfig,
  tasks: WorkflowTask[],
  actions: WorkflowAction[],
): NodeProgressItem[] {
  const nodes = definition.nodes.filter(
    (node): node is Extract<WorkflowNode, { kind: 'approval' }> =>
      node.kind === 'approval',
  );
  return nodes.map((node) => {
    const nodeTasks = tasks.filter(
      (task) => task.instanceId === instance.id && task.nodeId === node.id,
    );
    const nodeActions = actions.filter(
      (action) =>
        action.instanceId === instance.id && action.nodeId === node.id,
    );
    const pending = nodeTasks.find((task) => task.status === 'pending');
    const completed = nodeTasks.filter((task) => task.status === 'completed');
    const latestCompleted = latestById(completed);
    const backAction = latestById(
      nodeActions.filter((action) => action.action === 'back'),
    );
    const terminateAction = latestById(
      nodeActions.filter((action) => action.action === 'terminate'),
    );
    const latestTask = latestById(nodeTasks);

    if (pending) {
      return {
        nodeId: node.id,
        nodeName: node.name,
        status: 'inProgress',
        assigneeIds: pending.assigneeIds,
        time: null,
      };
    }
    if (latestCompleted) {
      return {
        nodeId: node.id,
        nodeName: node.name,
        status: 'passed',
        assigneeIds: latestCompleted.assigneeIds,
        time: latestCompleted.completedAt,
      };
    }
    if (terminateAction) {
      return {
        nodeId: node.id,
        nodeName: node.name,
        status: 'terminated',
        assigneeIds: latestTask?.assigneeIds ?? [],
        time: terminateAction.createdAt,
      };
    }
    if (backAction) {
      return {
        nodeId: node.id,
        nodeName: node.name,
        status: 'returned',
        assigneeIds: latestTask?.assigneeIds ?? [],
        time: backAction.createdAt,
      };
    }
    return {
      nodeId: node.id,
      nodeName: node.name,
      status: 'notStarted',
      assigneeIds: [],
      time: null,
    };
  });
}

export interface InstanceGroup {
  instance: WorkflowInstance;
  tasks: WorkflowTask[];
  actions: WorkflowAction[];
  definition: WorkflowConfig;
}

/** 多次提交按实例分组，最近的在上；组内任务/审批记录按时间升序（提交在前）。 */
export function groupWorkflowInstances(
  detail: WorkflowDetail,
): InstanceGroup[] {
  const indexed = detail.instances.map((instance, index) => ({
    instance,
    index,
  }));
  indexed.sort((left, right) => {
    if (left.instance.startedAt !== right.instance.startedAt) {
      return left.instance.startedAt < right.instance.startedAt ? 1 : -1;
    }
    return right.index - left.index;
  });
  return indexed.map(({ instance }) => ({
    instance,
    tasks: detail.tasks.filter((task) => task.instanceId === instance.id),
    actions: detail.actions.filter(
      (action) => action.instanceId === instance.id,
    ),
    definition: detail.definitions[instance.id] ?? { nodes: [], edges: [] },
  }));
}
