/**
 * 流程审批集中页的页签与查询参数（纯函数，供页面与测试复用）。
 */
import type {
  WorkflowDocQuery,
  WorkflowDocTab,
} from '../engine/serviceContract';
import type { ID } from '../engine/types';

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
