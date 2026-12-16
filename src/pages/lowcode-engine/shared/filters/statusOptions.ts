/**
 * 状态系统字段的筛选选项：默认状态字典 os-wf-status 的七个选项 id 与文字。
 * 换用其他状态字典的台账由 Q04 的集中页/列表按台账配置动态读取。
 */
import {
  DEFAULT_WORKFLOW_STATUS_LABELS,
  WORKFLOW_STATUS_OPTION_IDS,
} from '../../engine/constants';

export const WORKFLOW_STATUS_ORDER = [
  WORKFLOW_STATUS_OPTION_IDS.draft,
  WORKFLOW_STATUS_OPTION_IDS.pending,
  WORKFLOW_STATUS_OPTION_IDS.processing,
  WORKFLOW_STATUS_OPTION_IDS.approved,
  WORKFLOW_STATUS_OPTION_IDS.rejected,
  WORKFLOW_STATUS_OPTION_IDS.withdrawn,
  WORKFLOW_STATUS_OPTION_IDS.terminated,
];

export const WORKFLOW_STATUS_FILTER_OPTIONS = WORKFLOW_STATUS_ORDER.map(
  (value) => ({
    value,
    label: DEFAULT_WORKFLOW_STATUS_LABELS[value] ?? value,
  }),
);
