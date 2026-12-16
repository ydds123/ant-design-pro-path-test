/**
 * 流程状态的展示规则（契约 v2.0）：标签文字与颜色来自状态字典（默认 os-wf-status）。
 * 纯函数，供 Web/APP 的 StatusTag 与测试复用。
 */
import {
  DEFAULT_WORKFLOW_STATUS_LABELS,
  WORKFLOW_STATUS_DICT_ID,
  WORKFLOW_STATUS_OPTION_IDS,
} from '../../engine/constants';
import type { ID, OptionSource } from '../../engine/types';

export type StatusTagColor =
  | 'default'
  | 'processing'
  | 'success'
  | 'warning'
  | 'error';

export interface StatusTagInfo {
  label: string;
  color: StatusTagColor;
}

const DEFAULT_STATUS_COLORS: Record<string, StatusTagColor> = {
  [WORKFLOW_STATUS_OPTION_IDS.draft]: 'default',
  [WORKFLOW_STATUS_OPTION_IDS.pending]: 'warning',
  [WORKFLOW_STATUS_OPTION_IDS.processing]: 'processing',
  [WORKFLOW_STATUS_OPTION_IDS.approved]: 'success',
  [WORKFLOW_STATUS_OPTION_IDS.rejected]: 'error',
  [WORKFLOW_STATUS_OPTION_IDS.withdrawn]: 'default',
  [WORKFLOW_STATUS_OPTION_IDS.terminated]: 'error',
};

/** 状态字典选项的标签与颜色；空值返回 null（界面显示「—」）。 */
export function statusTagOf(
  status: ID | null | undefined,
  optionSources?: OptionSource[],
  statusSourceId?: ID,
): StatusTagInfo | null {
  if (!status) {
    return null;
  }
  const source = optionSources?.find(
    (item) => item.id === (statusSourceId ?? WORKFLOW_STATUS_DICT_ID),
  );
  const option = source?.items.find((item) => item.id === status);
  if (option) {
    return {
      label: option.label,
      color: option.color ?? 'default',
    };
  }
  const label = DEFAULT_WORKFLOW_STATUS_LABELS[status];
  if (!label) {
    return { label: status, color: 'default' };
  }
  return {
    label,
    color: DEFAULT_STATUS_COLORS[status] ?? 'default',
  };
}
