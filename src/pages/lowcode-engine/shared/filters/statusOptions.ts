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
import type { WorkflowDocFilters } from '../../engine/serviceContract';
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

export interface StatusFilterOption {
  value: ID;
  label: string;
}

function withDistinctSourceNames(
  entries: Array<{
    optionId: ID;
    label: string;
    sourceName: string;
  }>,
): StatusFilterOption[] {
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

/** 台账列表「流程状态」筛选候选：汇总状态类字典的选项。 */
function buildOptionsFromSources(
  optionSources: OptionSource[],
  statusSourceId?: ID,
): StatusFilterOption[] {
  const sources = optionSources.filter((source) =>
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
  return withDistinctSourceNames(entries);
}

/** 流程审批集中页「流程状态」筛选候选：按已有筛选结果解析并区分同名标签。 */
function buildOptionsFromStatuses(
  statuses: WorkflowDocFilters['statuses'],
  optionSources: OptionSource[],
): StatusFilterOption[] {
  const entries = statuses.map((item) => {
    const option = resolveStatusOption(item.optionId, { optionSources });
    return {
      optionId: item.optionId,
      label:
        optionSources.length > 0 ? (option?.label ?? item.label) : item.label,
      sourceName: option?.sourceName ?? '',
    };
  });
  return withDistinctSourceNames(entries);
}

/**
 * 状态筛选候选（Q06-3），同名标签统一追加「 · 字典名」区分：
 * - 台账列表：传 `(optionSources, statusSourceId?)`，汇总全部状态字典；
 * - 流程审批集中页：传 `(statuses, optionSources)`，按选项所属字典解析。
 */
export function buildStatusFilterOptions(
  first?: OptionSource[] | WorkflowDocFilters['statuses'] | null,
  second?: ID | OptionSource[] | null,
): StatusFilterOption[] {
  if (Array.isArray(second)) {
    return buildOptionsFromStatuses(
      (first ?? []) as WorkflowDocFilters['statuses'],
      second,
    );
  }
  return buildOptionsFromSources(
    (first ?? []) as OptionSource[],
    second as ID | undefined,
  );
}
