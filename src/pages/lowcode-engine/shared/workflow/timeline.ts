/**
 * 审批进度展示常量（契约 v2.0）。纯常量，供 Web/APP 与测试复用。
 */
import { WORKFLOW_STATUS_OPTION_IDS } from '../../engine/constants';
import type { WorkflowAction, WorkflowInstance } from '../../engine/types';

export const WORKFLOW_ACTION_LABELS: Record<WorkflowAction['action'], string> =
  {
    submit: '提交',
    request: '申请',
    approve: '同意',
    back: '退回',
    withdraw: '撤回',
    terminate: '终止',
    transfer: '转办',
    cc: '抄送',
  };

/** 实例状态映射到默认状态字典选项（分组标题上的 StatusTag 兜底）。 */
export const INSTANCE_STATUS_KEY: Record<WorkflowInstance['status'], string> = {
  running: WORKFLOW_STATUS_OPTION_IDS.processing,
  approved: WORKFLOW_STATUS_OPTION_IDS.approved,
  back: WORKFLOW_STATUS_OPTION_IDS.rejected,
  withdrawn: WORKFLOW_STATUS_OPTION_IDS.withdrawn,
  terminated: WORKFLOW_STATUS_OPTION_IDS.terminated,
};

export type ProgressNodeKey = 'done' | 'active' | 'pending' | 'skipped';

export const NODE_PROGRESS_LABELS: Record<ProgressNodeKey, string> = {
  done: '已完成',
  active: '进行中',
  pending: '未完成',
  skipped: '未经过',
};

export const NODE_PROGRESS_COLORS: Record<ProgressNodeKey, string> = {
  done: 'green',
  active: 'orange',
  pending: 'gray',
  skipped: 'default',
};
