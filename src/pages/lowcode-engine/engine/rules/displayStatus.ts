/**
 * 流程状态的展示规则（契约 v3.0）：纯函数，列表、集中页、详情、APP 卡片共用。
 * 实例状态为 terminated 时，流程状态一律显示灰色的「已终止」；
 * 其余情况按记录的 sys.status 在状态字典里解析标签与颜色。
 */
import type { LedgerRecord, OptionSource, WorkflowInstance } from '../types';
import {
  type ResolvedStatusOption,
  resolveStatusOption,
  type StatusPlatform,
} from './workflowStatus';

export const TERMINATED_STATUS_LABEL = '已终止';
/** 灰色：StatusTag 的 default 色板使用次要文字色与中性底，不写死色值。 */
export const TERMINATED_STATUS_COLOR: ResolvedStatusOption['color'] = 'default';

export type DisplayStatusSource =
  | StatusPlatform
  | OptionSource
  | null
  | undefined;

function isOptionSource(value: unknown): value is OptionSource {
  return (
    typeof value === 'object' &&
    value !== null &&
    'items' in value &&
    Array.isArray((value as OptionSource).items)
  );
}

/**
 * 记录显示用的流程状态。
 * - instance 为终止的实例 → 返回灰色的「已终止」；
 * - 否则按 record.sys.status 解析（空值返回 null，界面显示「—」）。
 */
export function displayStatus(
  record: Pick<LedgerRecord, 'sys'>,
  instance: Pick<WorkflowInstance, 'status'> | null | undefined,
  statusSource?: DisplayStatusSource,
): ResolvedStatusOption | null {
  if (instance?.status === 'terminated') {
    return {
      optionId: record.sys.status ?? '',
      label: TERMINATED_STATUS_LABEL,
      color: TERMINATED_STATUS_COLOR,
      sourceId: '',
      sourceName: '',
    };
  }
  if (isOptionSource(statusSource)) {
    const optionId = record.sys.status;
    if (!optionId) {
      return null;
    }
    const option = statusSource.items.find((item) => item.id === optionId);
    if (option) {
      return {
        optionId,
        label: option.label,
        color: option.color ?? 'default',
        sourceId: statusSource.id,
        sourceName: statusSource.name,
      };
    }
    return resolveStatusOption(optionId, [statusSource]);
  }
  return resolveStatusOption(record.sys.status, statusSource);
}
