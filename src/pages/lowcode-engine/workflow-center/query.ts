/**
 * 流程审批集中页的页签与查询参数（纯函数，供页面与测试复用）。
 */
import { resolveStatusOption } from '../engine/rules/workflowStatus';
import type {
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
