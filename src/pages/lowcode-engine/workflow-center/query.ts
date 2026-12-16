/**
 * 流程审批集中页的页签与查询参数（纯函数，供页面与测试复用）。
 */
import { resolveStatusOption } from '../engine/rules/workflowStatus';
import type {
  WorkflowDocFilters,
  WorkflowDocQuery,
  WorkflowDocRow,
  WorkflowDocTab,
} from '../engine/serviceContract';
import type { ID, OptionSource } from '../engine/types';
import type { StatusTagInfo } from '../shared/workflow/status';

export const WORKFLOW_TABS: Array<{ key: WorkflowDocTab; label: string }> = [
  { key: 'draft', label: '我的暂存' },
  { key: 'started', label: '我发起的' },
  { key: 'todo', label: '我的待办' },
  { key: 'done', label: '我的已办' },
  { key: 'all', label: '全部' },
];

export interface WorkflowCenterFilters {
  keyword: string;
  initiatorId?: ID;
  nodeName?: string;
  statusOptionIds: ID[];
}

export const EMPTY_WORKFLOW_CENTER_FILTERS: WorkflowCenterFilters = {
  keyword: '',
  statusOptionIds: [],
};

export interface BuildWorkflowDocQueryInput {
  tab: WorkflowDocTab;
  page: number;
  pageSize: number;
  filters: WorkflowCenterFilters;
}

export function buildWorkflowDocQuery({
  tab,
  page,
  pageSize,
  filters,
}: BuildWorkflowDocQueryInput): WorkflowDocQuery {
  const keyword = filters.keyword.trim();
  return {
    tab,
    terminal: 'web',
    keyword: keyword.length > 0 ? keyword : undefined,
    initiatorIds: filters.initiatorId ? [filters.initiatorId] : undefined,
    nodeNames: filters.nodeName ? [filters.nodeName] : undefined,
    statusOptionIds:
      filters.statusOptionIds.length > 0
        ? [...filters.statusOptionIds]
        : undefined,
    page,
    pageSize,
  };
}

/** 页签/角标计数：超过 999 显示 999+。 */
export function formatCount(count: number): string {
  return count > 999 ? '999+' : String(count);
}

export interface StatusFilterOption {
  value: ID;
  label: string;
}

/**
 * 集中页「流程状态」筛选候选（Q06-3）：
 * 用 resolveStatusOption 在全部字典里按选项所属字典取标签；
 * 候选里出现同名标签时追加「（字典名）」区分。
 */
export function buildStatusFilterOptions(
  statuses: WorkflowDocFilters['statuses'],
  optionSources: OptionSource[],
): StatusFilterOption[] {
  const resolved = statuses.map((item) => {
    const option = resolveStatusOption(item.optionId, { optionSources });
    return {
      optionId: item.optionId,
      label:
        optionSources.length > 0 ? (option?.label ?? item.label) : item.label,
      sourceName: option?.sourceName ?? '',
    };
  });
  const labelCounts = new Map<string, number>();
  for (const item of resolved) {
    labelCounts.set(item.label, (labelCounts.get(item.label) ?? 0) + 1);
  }
  return resolved.map((item) => ({
    value: item.optionId,
    label:
      (labelCounts.get(item.label) ?? 0) > 1 && item.sourceName.length > 0
        ? `${item.label}（${item.sourceName}）`
        : item.label,
  }));
}

/** 行状态按选项 id 所属字典解析，避免切换字典后回退成默认标签（Q06-3）。 */
export function resolveRowStatus(
  status: WorkflowDocRow['status'],
  optionSources: OptionSource[],
): StatusTagInfo | null {
  if (!status) {
    return null;
  }
  if (optionSources.length === 0) {
    return { label: status.label, color: status.color };
  }
  const resolved = resolveStatusOption(status.optionId, { optionSources });
  return resolved
    ? { label: resolved.label, color: resolved.color }
    : { label: status.label, color: status.color };
}
