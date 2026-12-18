/**
 * 流程审批列表行的状态解析：按选项 id 所属字典取标签与颜色，
 * 避免切换字典后回退成默认标签（Q06-3）。
 */
import {
  TERMINATED_STATUS_COLOR,
  TERMINATED_STATUS_LABEL,
} from '../../engine/rules/displayStatus';
import { resolveStatusOption } from '../../engine/rules/workflowStatus';
import type { WorkflowDocRow } from '../../engine/serviceContract';
import type { OptionSource } from '../../engine/types';
import type { StatusTagInfo } from '../workflow/status';

export function resolveRowStatus(
  status: WorkflowDocRow['status'],
  optionSources: OptionSource[],
): StatusTagInfo | null {
  if (!status) {
    return null;
  }
  // 契约 v3.0：实例终止时统一的灰色「已终止」不能被 optionId 按字典解析回原状态。
  if (
    status.label === TERMINATED_STATUS_LABEL &&
    status.color === TERMINATED_STATUS_COLOR
  ) {
    return { label: status.label, color: status.color };
  }
  if (optionSources.length === 0) {
    return { label: status.label, color: status.color };
  }
  const resolved = resolveStatusOption(status.optionId, { optionSources });
  return resolved
    ? { label: resolved.label, color: resolved.color }
    : { label: status.label, color: status.color };
}
