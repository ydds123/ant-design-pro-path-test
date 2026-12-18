/**
 * 审批表单本地暂存缓存：
 * 用户填写过程中每次变更即写入浏览器本地存储，覆盖意外关闭弹窗/刷新/崩溃等
 * 未点击「暂存」就退出的场景；重新打开同一任务时恢复可编辑字段。
 * 成功暂存或完成审批动作后清除。
 */
import { createStorage, type KeyValueStorage } from '../../engine/storage';
import type { FieldValue, ID, Terminal } from '../../engine/types';

export interface ApprovalDraftCacheInput {
  taskId: ID;
  recordId: ID;
  terminal: Terminal;
  userId: ID;
}

export interface ApprovalDraftCacheEntry extends ApprovalDraftCacheInput {
  values: Record<ID, FieldValue>;
  savedAt: number;
}

interface CacheStore {
  version: 1;
  entries: Record<string, ApprovalDraftCacheEntry>;
}

export const APPROVAL_DRAFT_CACHE_KEY = 'lowcode:approval-draft-cache:v1';
const MAX_ENTRIES = 30;

let storage: KeyValueStorage | null = null;

function getStorage(): KeyValueStorage {
  if (storage === null) {
    storage = createStorage();
  }
  return storage;
}

/** 仅供测试替换存储实现；传 null 恢复默认浏览器存储。 */
export function __setApprovalDraftCacheStorageForTest(
  next: KeyValueStorage | null,
): void {
  storage = next;
}

function entryKey(
  input: Pick<ApprovalDraftCacheInput, 'taskId' | 'terminal' | 'userId'>,
): string {
  return `${input.terminal}::${input.userId}::${input.taskId}`;
}

function readStore(): CacheStore {
  try {
    const raw = getStorage().getItem(APPROVAL_DRAFT_CACHE_KEY);
    if (!raw) {
      return { version: 1, entries: {} };
    }
    const parsed = JSON.parse(raw) as Partial<CacheStore> | null;
    if (
      !parsed ||
      parsed.version !== 1 ||
      !parsed.entries ||
      typeof parsed.entries !== 'object' ||
      Array.isArray(parsed.entries)
    ) {
      return { version: 1, entries: {} };
    }
    return {
      version: 1,
      entries: { ...parsed.entries } as Record<string, ApprovalDraftCacheEntry>,
    };
  } catch {
    return { version: 1, entries: {} };
  }
}

function writeStore(store: CacheStore): void {
  try {
    getStorage().setItem(APPROVAL_DRAFT_CACHE_KEY, JSON.stringify(store));
  } catch {
    // 隐私模式或配额不足时放弃本地缓存，不阻塞表单填写。
  }
}

export function readApprovalDraftCache(
  input: Pick<ApprovalDraftCacheInput, 'taskId' | 'terminal' | 'userId'>,
): ApprovalDraftCacheEntry | null {
  const entry = readStore().entries[entryKey(input)];
  if (
    !entry ||
    entry.taskId !== input.taskId ||
    entry.terminal !== input.terminal ||
    entry.userId !== input.userId ||
    !entry.values ||
    typeof entry.values !== 'object' ||
    Array.isArray(entry.values)
  ) {
    return null;
  }
  return entry;
}

export function writeApprovalDraftCache(
  input: ApprovalDraftCacheInput & { values: Record<ID, FieldValue> },
): void {
  const store = readStore();
  store.entries[entryKey(input)] = { ...input, savedAt: Date.now() };
  const entries = Object.entries(store.entries);
  if (entries.length > MAX_ENTRIES) {
    const ranked = entries
      .map(([key, entry], index) => ({ key, entry, index }))
      .sort(
        (a, b) =>
          (b.entry.savedAt ?? 0) - (a.entry.savedAt ?? 0) || b.index - a.index,
      )
      .slice(0, MAX_ENTRIES);
    store.entries = Object.fromEntries(
      ranked.map(({ key, entry }) => [key, entry]),
    );
  }
  writeStore(store);
}

export function clearApprovalDraftCache(
  input: Pick<ApprovalDraftCacheInput, 'taskId' | 'terminal' | 'userId'>,
): void {
  const store = readStore();
  const key = entryKey(input);
  if (!(key in store.entries)) {
    return;
  }
  delete store.entries[key];
  writeStore(store);
}

export function clearAllApprovalDraftCaches(): void {
  try {
    getStorage().removeItem(APPROVAL_DRAFT_CACHE_KEY);
  } catch {
    // 存储不可用时忽略。
  }
}
