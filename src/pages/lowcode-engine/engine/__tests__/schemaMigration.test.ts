import { message } from 'antd';
import { STORAGE_KEY } from '../constants';
import { migrateState } from '../migrations';
import { createSeedState } from '../seed';
import type { KeyValueStorage } from '../storage';
import { __resetStoreForTest, getState, readBackupText } from '../store';

/** 内存存储：模拟浏览器里已有的 localStorage 数据。 */
function memoryStorage(initial: Record<string, string>): KeyValueStorage & {
  dump: () => Record<string, string>;
} {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

const UPGRADE_NOTICE = '演示数据已升级到最新结构，原有台账和记录已保留';
const RESET_NOTICE =
  '本地演示数据无法升级，已重置为最新种子；原数据已备份，可在演示面板导出';

describe('演示数据的结构版本迁移（契约 v1.3 / FX4）', () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('schemaVersion 为 3 时沿用本地已存数据，不写备份、不提示', () => {
    const seed = createSeedState();
    const custom = { ...seed, ledgers: seed.ledgers.slice(0, 1) };
    const storage = memoryStorage({ [STORAGE_KEY]: JSON.stringify(custom) });
    const infoSpy = jest.spyOn(message, 'info').mockReturnValue({} as never);
    __resetStoreForTest(storage);
    expect(getState().schemaVersion).toBe(3);
    expect(getState().ledgers).toHaveLength(1);
    expect(readBackupText()).toBeNull();
    expect(infoSpy).not.toHaveBeenCalled();
  });

  it('schemaVersion 为 2 时迁移保留台账并写备份，提示已升级', () => {
    const v2 = {
      schemaVersion: 2,
      platform: {
        menus: [],
        icons: [],
        optionSources: [],
        businessData: {},
        depts: [],
        users: [],
        roles: [],
      },
      ledgers: [],
      records: [],
      detailRows: [],
      serialCounters: {},
      sequences: { recordId: 10025, ledgerCode: 3, generic: 0 },
      demo: { currentUserId: 'u-zhangsan', latencyMs: [0, 0], faults: [] },
    };
    const raw = JSON.stringify(v2);
    const storage = memoryStorage({ [STORAGE_KEY]: raw });
    const infoSpy = jest.spyOn(message, 'info').mockReturnValue({} as never);
    jest.useFakeTimers();
    __resetStoreForTest(storage);
    jest.runAllTimers();
    expect(getState().schemaVersion).toBe(3);
    expect(getState().ledgers).toHaveLength(2);
    const stored = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}') as {
      schemaVersion?: number;
    };
    expect(stored.schemaVersion).toBe(3);
    expect(readBackupText()).toBe(raw);
    expect(infoSpy).toHaveBeenCalledWith(UPGRADE_NOTICE);
  });

  it('schemaVersion 为 1 时先备份再用最新种子重置，并提示', () => {
    const raw = JSON.stringify({ schemaVersion: 1, ledgers: [] });
    const storage = memoryStorage({ [STORAGE_KEY]: raw });
    const infoSpy = jest.spyOn(message, 'info').mockReturnValue({} as never);
    jest.useFakeTimers();
    __resetStoreForTest(storage);
    jest.runAllTimers();
    expect(getState().schemaVersion).toBe(3);
    expect(getState().ledgers).toHaveLength(5);
    expect(readBackupText()).toBe(raw);
    expect(infoSpy).toHaveBeenCalledWith(RESET_NOTICE);
  });

  it('缺少版本号或 JSON 损坏时 migrateState 返回 null，loadState 备份后重置', () => {
    expect(migrateState({ foo: 1 })).toBeNull();
    expect(migrateState({ schemaVersion: 2 })).toBeNull();
    for (const raw of ['{"foo":1}', '{oops']) {
      const storage = memoryStorage({ [STORAGE_KEY]: raw });
      const infoSpy = jest.spyOn(message, 'info').mockReturnValue({} as never);
      jest.useFakeTimers();
      __resetStoreForTest(storage);
      jest.runAllTimers();
      expect(getState().schemaVersion).toBe(3);
      expect(getState().ledgers).toHaveLength(5);
      expect(readBackupText()).toBe(raw);
      expect(infoSpy).toHaveBeenCalledWith(RESET_NOTICE);
      jest.useRealTimers();
      infoSpy.mockRestore();
    }
  });
});
