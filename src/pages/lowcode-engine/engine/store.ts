import { message } from 'antd';
import { useSyncExternalStore } from 'react';
import { deepClone } from './clone';
import { STORAGE_KEY } from './constants';
import { createSeedState } from './seed';
import {
  createMemoryStorage,
  createStorage,
  type KeyValueStorage,
} from './storage';
import type { DemoState } from './types';

/**
 * demo 的唯一状态容器：内存里持有一份 DemoState，负责读、写、持久化与订阅。
 * 只通过 storage.ts 访问存储；页面不得直接使用本模块（外壳除外）。
 */

/** 当前种子数据的结构版本；与本地存量不一致时重置（契约 v1.2 起为 2）。 */
const SCHEMA_VERSION = 2;

const RESET_NOTICE = '演示数据结构已更新，已重置为最新种子';

let storage: KeyValueStorage = createStorage();
let state: DemoState = loadState();
const listeners = new Set<() => void>();

function loadState(): DemoState {
  const raw = storage.getItem(STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<DemoState> | null;
      if (parsed && parsed.schemaVersion === SCHEMA_VERSION) {
        return parsed as DemoState;
      }
    } catch {
      // 数据库损坏：按首次加载处理
    }
    // 结构不兼容：直接用新种子，并提示已重置。
    const seed = createSeedState();
    storage.setItem(STORAGE_KEY, JSON.stringify(seed));
    setTimeout(() => {
      message.info(RESET_NOTICE);
    }, 0);
    return seed;
  }
  const seed = createSeedState();
  storage.setItem(STORAGE_KEY, JSON.stringify(seed));
  return seed;
}

function persist(): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function notify(): void {
  listeners.forEach((listener) => {
    listener();
  });
}

/** 当前状态，只读使用。需要修改一律走 updateState。 */
export function getState(): DemoState {
  return state;
}

/**
 * 以「深拷贝 → 修改 → 写回 → 替换引用 → 通知」的方式更新状态。
 * 拷贝保证调用方拿不到 store 内部引用。
 */
export function updateState(mutator: (draft: DemoState) => void): DemoState {
  const draft = deepClone(state);
  mutator(draft);
  state = draft;
  persist();
  notify();
  return state;
}

/** 用种子数据重建并持久化。 */
export function resetState(): DemoState {
  state = createSeedState();
  persist();
  notify();
  return state;
}

/** 订阅状态变化，返回取消订阅函数。 */
export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * 基于 useSyncExternalStore 的读取 hook。
 * 只允许 shell/ 下的组件使用（感知菜单、角色、当前用户的变化），业务页面走 service。
 */
export function useDemoState<T>(selector: (current: DemoState) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => selector(state),
    () => selector(state),
  );
}

/** 测试用：换一套全新的内存存储并重建 store。 */
export function __resetStoreForTest(nextStorage?: KeyValueStorage): void {
  storage = nextStorage ?? createMemoryStorage();
  state = loadState();
  notify();
}
