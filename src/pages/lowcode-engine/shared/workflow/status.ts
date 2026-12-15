/**
 * 流程状态的展示规则（契约 v1.3）：颜色与文字。
 * 纯函数，供 Web/APP 的 StatusTag 与测试复用。
 */
import { WORKFLOW_STATUS_LABELS } from '../../engine/constants';
import type { WorkflowStatusKey } from '../../engine/types';

export type StatusTagColor =
  | 'default'
  | 'processing'
  | 'warning'
  | 'success'
  | 'error';

export interface StatusTagInfo {
  label: string;
  color: StatusTagColor;
}

const STATUS_TAG_COLORS: Record<WorkflowStatusKey, StatusTagColor> = {
  draft: 'default',
  waiting: 'processing',
  back: 'warning',
  cancel: 'default',
  finish: 'success',
  termination: 'error',
};

/** 六种流程状态的标签文字与颜色；空值返回 null（界面显示「—」）。 */
export function statusTagOf(
  status: WorkflowStatusKey | null | undefined,
): StatusTagInfo | null {
  if (!status) {
    return null;
  }
  return {
    label: WORKFLOW_STATUS_LABELS[status],
    color: STATUS_TAG_COLORS[status],
  };
}
