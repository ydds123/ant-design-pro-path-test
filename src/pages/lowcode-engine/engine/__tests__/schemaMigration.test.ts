import { STORAGE_KEY } from '../constants';
import { createSeedState } from '../seed';
import type { KeyValueStorage } from '../storage';
import { __resetStoreForTest, getState } from '../store';

/** 内存存储：模拟浏览器里已有的 localStorage 数据。 */
function memoryStorage(initial: Record<string, string>): KeyValueStorage {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

describe('演示数据的结构版本迁移（契约 v1.2）', () => {
  it('本地 schemaVersion 为 1 时直接用新种子重置', () => {
    const storage = memoryStorage({
      [STORAGE_KEY]: JSON.stringify({ schemaVersion: 1, ledgers: [] }),
    });
    __resetStoreForTest(storage);
    expect(getState().schemaVersion).toBe(2);
    expect(getState().ledgers).toHaveLength(3);
    expect(getState().platform.businessData.area.length).toBeGreaterThan(0);
    const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}');
    expect(saved.schemaVersion).toBe(2);
  });

  it('schemaVersion 为 2 时沿用本地已存数据', () => {
    const seed = createSeedState();
    const custom = {
      ...seed,
      ledgers: seed.ledgers.slice(0, 1),
    };
    const storage = memoryStorage({
      [STORAGE_KEY]: JSON.stringify(custom),
    });
    __resetStoreForTest(storage);
    expect(getState().schemaVersion).toBe(2);
    expect(getState().ledgers).toHaveLength(1);
  });
});
