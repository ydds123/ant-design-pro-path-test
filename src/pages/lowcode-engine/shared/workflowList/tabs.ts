/**
 * 流程审批页签常量与计数格式化（集中页与台账内审批列表共用）。
 */
import type {
  WorkflowDocPage,
  WorkflowDocTab,
} from '../../engine/serviceContract';

export const WORKFLOW_TABS: Array<{ key: WorkflowDocTab; label: string }> = [
  { key: 'draft', label: '我的暂存' },
  { key: 'started', label: '我发起的' },
  { key: 'todo', label: '我的待办' },
  { key: 'done', label: '我的已办' },
  { key: 'all', label: '全部' },
];

export const EMPTY_TAB_COUNTS: WorkflowDocPage['tabCounts'] = {
  draft: 0,
  started: 0,
  todo: 0,
  done: 0,
  all: 0,
};

/** 页签/角标计数：超过 999 显示 999+。 */
export function formatCount(count: number): string {
  return count > 999 ? '999+' : String(count);
}
