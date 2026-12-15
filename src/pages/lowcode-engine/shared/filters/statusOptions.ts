/**
 * 状态系统字段的枚举选项（契约 v1.3 六种界面文字）。
 */
import { WORKFLOW_STATUS_LABELS } from '../../engine/constants';
import type { WorkflowStatusKey } from '../../engine/types';

export const WORKFLOW_STATUS_ORDER: WorkflowStatusKey[] = [
  'draft',
  'waiting',
  'back',
  'cancel',
  'finish',
  'termination',
];

export const WORKFLOW_STATUS_FILTER_OPTIONS = WORKFLOW_STATUS_ORDER.map(
  (value) => ({
    value,
    label: WORKFLOW_STATUS_LABELS[value],
  }),
);
