/**
 * 流程状态的展示规则（契约 v2.0）：标签文字与颜色来自状态字典（默认 os-wf-status）。
 * 纯函数，供 Web/APP 的 StatusTag 与测试复用。
 */
import {
  resolveStatusOption,
  type StatusOptionColor,
} from '../../engine/rules/workflowStatus';
import type { ID, OptionSource } from '../../engine/types';

export type StatusTagColor = StatusOptionColor;

export interface StatusTagInfo {
  label: string;
  color: StatusTagColor;
}

/**
 * 状态字典选项的标签与颜色；按选项所属字典解析（Q06-3），
 * 空值返回 null（界面显示「—」）。
 */
export function statusTagOf(
  status: ID | null | undefined,
  optionSources?: OptionSource[],
  _statusSourceId?: ID,
): StatusTagInfo | null {
  const resolved = resolveStatusOption(status, optionSources);
  if (!resolved) {
    return null;
  }
  return {
    label: resolved.label,
    color: resolved.color,
  };
}
