/**
 * Web 台账列表状态的保存与恢复（PRD 4.1「从详情或编辑返回，恢复仍有效的查询条件、
 * 分类、排序和页码」）。存 sessionStorage，读写都容错。
 */
import type { FilterValue, RecordQuery } from '../../engine/serviceContract';

export interface RuntimeListState {
  category: string;
  filters: Record<string, FilterValue>;
  sort: RecordQuery['sort'];
  page: number;
  pageSize: number;
  /** 「待我审批」筛选开关（P05） */
  todoOnly: boolean;
}

const KEY_PREFIX = 'lowcode-runtime:';

export function listStateKey(code: string): string {
  return `${KEY_PREFIX}${code}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 只接受结构完整的记录，损坏或旧格式按未保存处理。 */
function parseState(raw: string): RuntimeListState | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) {
      return null;
    }
    const { category, filters, sort, page, pageSize } = parsed;
    if (typeof category !== 'string' || !isRecord(filters) || !isRecord(sort)) {
      return null;
    }
    if (
      typeof sort.refKey !== 'string' ||
      (sort.order !== 'asc' && sort.order !== 'desc')
    ) {
      return null;
    }
    if (
      typeof page !== 'number' ||
      !Number.isFinite(page) ||
      typeof pageSize !== 'number' ||
      !Number.isFinite(pageSize)
    ) {
      return null;
    }
    return {
      category,
      filters: filters as Record<string, FilterValue>,
      sort: { refKey: sort.refKey, order: sort.order },
      page,
      pageSize,
      todoOnly: parsed.todoOnly === true,
    };
  } catch {
    return null;
  }
}

export function loadListState(code: string): RuntimeListState | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const raw = window.sessionStorage.getItem(listStateKey(code));
    return raw ? parseState(raw) : null;
  } catch {
    return null;
  }
}

export function saveListState(code: string, state: RuntimeListState): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.sessionStorage.setItem(listStateKey(code), JSON.stringify(state));
  } catch {
    // 隐私模式或配额不足时忽略，列表仍可正常使用。
  }
}
