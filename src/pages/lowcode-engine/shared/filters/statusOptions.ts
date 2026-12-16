/**
 * 状态系统字段的筛选选项：默认状态字典 os-wf-status 的七个选项 id 与文字。
 * 换用其他状态字典的台账由 Q04 的集中页/列表按台账配置动态读取；
 * Q06-3 起筛选候选统一用 resolveStatusOption 按选项所属字典取标签，
 * 同名标签追加「 · 字典名」。
 */
import {
  DEFAULT_WORKFLOW_STATUS_LABELS,
  WORKFLOW_STATUS_DICT_ID,
  WORKFLOW_STATUS_OPTION_IDS,
} from '../../engine/constants';
import { resolveStatusOption } from '../../engine/rules/workflowStatus';
import type { ID, OptionSource } from '../../engine/types';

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

function isStatusSource(source: OptionSource, statusSourceId?: ID): boolean {
  return (
    source.id === WORKFLOW_STATUS_DICT_ID ||
    source.id === statusSourceId ||
    source.items.some((item) => item.color !== undefined) ||
    source.name.includes('状态')
  );
}

/**
 * 台账列表「流程状态」筛选候选（Q06-3）：
 * 汇总状态类字典的选项，用 resolveStatusOption 取标签；
 * 同名标签追加「 · 字典名」区分；没有平台字典数据时退回默认七项。
 */
export function buildStatusFilterOptions(
  optionSources?: OptionSource[] | null,
  statusSourceId?: ID,
): Array<{ value: ID; label: string }> {
  const sources = (optionSources ?? []).filter((source) =>
    isStatusSource(source, statusSourceId),
  );
  if (sources.length === 0) {
    return WORKFLOW_STATUS_FILTER_OPTIONS;
  }
  const entries: Array<{
    optionId: ID;
    label: string;
    sourceName: string;
  }> = [];
  const seen = new Set<ID>();
  for (const source of sources) {
    for (const item of source.items) {
      if (seen.has(item.id)) {
        continue;
      }
      seen.add(item.id);
      const resolved = resolveStatusOption(item.id, {
        optionSources: sources,
      });
      entries.push({
        optionId: item.id,
        label: resolved?.label ?? item.label,
        sourceName: resolved?.sourceName ?? source.name,
      });
    }
  }
  const labelCounts = new Map<string, number>();
  for (const entry of entries) {
    labelCounts.set(entry.label, (labelCounts.get(entry.label) ?? 0) + 1);
  }
  return entries.map((entry) => ({
    value: entry.optionId,
    label:
      (labelCounts.get(entry.label) ?? 0) > 1 && entry.sourceName.length > 0
        ? `${entry.label} · ${entry.sourceName}`
        : entry.label,
  }));
}
