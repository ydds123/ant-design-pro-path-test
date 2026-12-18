/**
 * 流程审批集中页的页签与查询参数（纯函数，供页面与测试复用）。
 */
import type { WorkflowDocQuery } from '../engine/serviceContract';
import type { ID } from '../engine/types';

export { resolveRowStatus } from '../shared/workflowList/statusInfo';
export { formatCount, WORKFLOW_TABS } from '../shared/workflowList/tabs';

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
  tab: WorkflowDocQuery['tab'];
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
