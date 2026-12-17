/**
 * 流程参与人（契约 v2.1）：某条记录的参与人集合。
 * 参与人包括：
 * - 该记录任一实例的发起人；
 * - 任一任务里实际处理过的人（同意过，或做过动作的人）；
 * - 当前 pending 任务的办理人（openToAll 的任务不把所有人算进来）；
 * - 转办接收人；
 * - 被抄送人（抄送节点或审批时手动抄送）。
 * 纯函数，不依赖 React 与 store。
 */
import type {
  ID,
  WorkflowAction,
  WorkflowInstance,
  WorkflowTask,
} from '../types';

export function workflowParticipants(
  recordId: ID,
  instances: readonly WorkflowInstance[],
  tasks: readonly WorkflowTask[],
  actions: readonly WorkflowAction[],
): Set<ID> {
  const participants = new Set<ID>();
  const instanceIds = new Set<ID>();
  for (const instance of instances) {
    if (instance.recordId !== recordId) {
      continue;
    }
    instanceIds.add(instance.id);
    if (instance.startedBy.length > 0) {
      participants.add(instance.startedBy);
    }
  }

  for (const task of tasks) {
    if (!instanceIds.has(task.instanceId)) {
      continue;
    }
    for (const userId of task.approvedByIds) {
      participants.add(userId);
    }
    // openToAll 任务没有固定办理人，不把全部用户算作参与人；
    // 实际办理过的人已经在上面的 approvedByIds 或动作里计入。
    if (task.status === 'pending' && !task.openToAll) {
      for (const userId of task.assigneeIds) {
        participants.add(userId);
      }
    }
  }

  for (const action of actions) {
    if (action.recordId !== recordId && !instanceIds.has(action.instanceId)) {
      continue;
    }
    if (action.operatorId.length > 0) {
      participants.add(action.operatorId);
    }
    if (action.transferToId) {
      participants.add(action.transferToId);
    }
    for (const userId of action.ccUserIds) {
      participants.add(userId);
    }
  }
  return participants;
}
