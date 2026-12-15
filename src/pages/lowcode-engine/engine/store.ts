import { message } from 'antd';
import { useSyncExternalStore } from 'react';
import { deepClone } from './clone';
import { STORAGE_KEY } from './constants';
import { CURRENT_SCHEMA_VERSION, migrateState } from './migrations';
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

/** 当前种子数据的结构版本（契约 v1.3 起为 3）；与本地存量不一致时逐级迁移。 */
const SCHEMA_VERSION = CURRENT_SCHEMA_VERSION;

/** 迁移/重置前把原始字符串备份到的最新一份。 */
const BACKUP_KEY = `${STORAGE_KEY}:backup`;

const UPGRADE_NOTICE = '演示数据已升级到最新结构，原有台账和记录已保留';
const RESET_NOTICE =
  '本地演示数据无法升级，已重置为最新种子；原数据已备份，可在演示面板导出';
const UNRECOGNIZED_FILE = '文件不是可识别的演示数据';

let storage: KeyValueStorage = createStorage();
let state: DemoState = loadState();
const listeners = new Set<() => void>();

function notifyLater(text: string): void {
  setTimeout(() => {
    message.info(text);
  }, 0);
}

/** 备份原始数据（只保留最近一份）；写入失败时忽略。 */
function writeBackup(raw: string): void {
  try {
    storage.setItem(BACKUP_KEY, raw);
  } catch {
    // 配额不足或隐私模式下写不了备份，忽略即可
  }
}

function loadState(): DemoState {
  const raw = storage.getItem(STORAGE_KEY);
  if (!raw) {
    const seed = createSeedState();
    storage.setItem(STORAGE_KEY, JSON.stringify(seed));
    return seed;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = undefined;
  }
  const migrated = parsed === undefined ? null : migrateState(parsed);
  if (migrated && migrated.from === SCHEMA_VERSION) {
    return migrated.state;
  }
  // 版本升级或无法迁移：先备份原始字符串。
  writeBackup(raw);
  if (migrated) {
    storage.setItem(STORAGE_KEY, JSON.stringify(migrated.state));
    notifyLater(UPGRADE_NOTICE);
    return migrated.state;
  }
  const seed = createSeedState();
  storage.setItem(STORAGE_KEY, JSON.stringify(seed));
  notifyLater(RESET_NOTICE);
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

/** 导出当前演示数据 JSON（只给 shell 演示面板用）。 */
export function exportStateText(): string {
  return JSON.stringify(state, null, 2);
}

/** 读取最近一份迁移/重置前备份的原始字符串；没有备份时返回 null。 */
export function readBackupText(): string | null {
  return storage.getItem(BACKUP_KEY);
}

/**
 * 导入演示数据文本：走 migrateState 迁移后替换当前状态并持久化。
 * 无法识别时抛出「文件不是可识别的演示数据」。
 */
export function importStateText(text: string): DemoState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(UNRECOGNIZED_FILE);
  }
  const migrated = migrateState(parsed);
  if (!migrated) {
    throw new Error(UNRECOGNIZED_FILE);
  }
  state = migrated.state;
  storage.setItem(STORAGE_KEY, JSON.stringify(state));
  notify();
  return state;
}

/** 测试用：换一套全新的内存存储并重建 store。 */
export function __resetStoreForTest(nextStorage?: KeyValueStorage): void {
  storage = nextStorage ?? createMemoryStorage();
  state = loadState();
  notify();
}
