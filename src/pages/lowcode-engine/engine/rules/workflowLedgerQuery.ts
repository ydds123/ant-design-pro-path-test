/**
 * 台账内审批列表（v2.4）的查询参数组装与筛选判断（纯函数，供 Web/APP 与测试复用）。
 * 台账筛选、分类树、排序作用于本台账；流程筛选三项（发起人、当前节点、流程状态）同集中页。
 */
import type {
  FilterValue,
  RecordQuery,
  WorkflowDocQuery,
  WorkflowDocTab,
} from '../serviceContract';
import type { ID, Terminal } from '../types';

export interface WorkflowFlowFilters {
  keyword?: string;
  initiatorId?: ID;
  nodeName?: string;
  statusOptionIds: ID[];
}

export const EMPTY_WORKFLOW_FLOW_FILTERS: WorkflowFlowFilters = {
  statusOptionIds: [],
};

/** 是否填写了任一流程筛选条件（空值/空字符串视为未填）。 */
export function hasWorkflowFlowFilters(filters: WorkflowFlowFilters): boolean {
  return (
    (filters.keyword?.trim().length ?? 0) > 0 ||
    Boolean(filters.initiatorId) ||
    Boolean(filters.nodeName) ||
    filters.statusOptionIds.length > 0
  );
}

export interface BuildWorkflowLedgerQueryInput {
  tab: WorkflowDocTab;
  terminal: Terminal;
  ledgerId: ID;
  category?: string;
  filters?: Record<string, FilterValue>;
  sort?: RecordQuery['sort'];
  flowFilters?: WorkflowFlowFilters;
  page: number;
  pageSize: number;
}

/**
 * 台账内审批列表请求参数：
 * - ledgerId 限定本台账，filters/category/sort 仅在有值时传入；
 * - 流程筛选三项按集中页既有字段名传递；
 * - keyword 仅当调用方填写时传入。
 */
export function buildWorkflowLedgerQuery({
  tab,
  terminal,
  ledgerId,
  category,
  filters,
  sort,
  flowFilters,
  page,
  pageSize,
}: BuildWorkflowLedgerQueryInput): WorkflowDocQuery {
  const flow = flowFilters ?? EMPTY_WORKFLOW_FLOW_FILTERS;
  const keyword = flow.keyword?.trim() ?? '';
  const ledgerFilters = filters ?? {};
  const hasLedgerFilters = Object.keys(ledgerFilters).length > 0;
  return {
    tab,
    terminal,
    keyword: keyword.length > 0 ? keyword : undefined,
    initiatorIds: flow.initiatorId ? [flow.initiatorId] : undefined,
    nodeNames: flow.nodeName ? [flow.nodeName] : undefined,
    statusOptionIds:
      flow.statusOptionIds.length > 0 ? [...flow.statusOptionIds] : undefined,
    ledgerId,
    filters: hasLedgerFilters ? { ...ledgerFilters } : undefined,
    category: category && category.length > 0 ? category : undefined,
    sort,
    page,
    pageSize,
  };
}

/** 页签/角标计数：超过 999 显示 999+。 */
export function formatWorkflowCount(count: number): string {
  return count > 999 ? '999+' : String(count);
}

/** `?tab=` 参数规范化：缺省或非法值回到「我的待办」。 */
export function normalizeWorkflowTab(
  raw: string | null | undefined,
): WorkflowDocTab {
  const valid: WorkflowDocTab[] = ['draft', 'started', 'todo', 'done', 'all'];
  if (raw && (valid as string[]).includes(raw)) {
    return raw as WorkflowDocTab;
  }
  return 'todo';
}
