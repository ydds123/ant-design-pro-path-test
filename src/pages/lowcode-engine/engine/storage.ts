/**
 * 存储适配器。
 *
 * 规范：store 只通过本文件访问存储。浏览器的 localStorage 在隐私模式、配额已满或
 * 被测试环境替换成空实现时都不可靠，所以先探测再决定用哪个实现。
 */

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const PROBE_KEY = '__lowcode_demo_probe__';

function isUsable(
  candidate: KeyValueStorage | null | undefined,
): candidate is KeyValueStorage {
  if (!candidate) {
    return false;
  }
  try {
    candidate.setItem(PROBE_KEY, 'ok');
    const readBack = candidate.getItem(PROBE_KEY);
    candidate.removeItem(PROBE_KEY);
    return readBack === 'ok';
  } catch {
    return false;
  }
}

/** 内存实现：测试、隐私模式或 localStorage 写入失败时使用。 */
export function createMemoryStorage(): KeyValueStorage {
  const map = new Map<string, string>();
  return {
    getItem(key) {
      return map.has(key) ? (map.get(key) as string) : null;
    },
    setItem(key, value) {
      map.set(key, value);
    },
    removeItem(key) {
      map.delete(key);
    },
  };
}

function browserStorage(): KeyValueStorage | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * 探测 candidate 能否真正读写，可用就用它，否则退回内存实现。
 * 默认 candidate 为 window.localStorage。
 */
export function createStorage(
  candidate?: KeyValueStorage | null,
): KeyValueStorage {
  const target = candidate === undefined ? browserStorage() : candidate;
  return isUsable(target) ? target : createMemoryStorage();
}
