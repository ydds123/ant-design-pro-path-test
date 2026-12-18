import {
  createMemoryStorage,
  type KeyValueStorage,
} from '../../../engine/storage';
import {
  __setApprovalDraftCacheStorageForTest,
  APPROVAL_DRAFT_CACHE_KEY,
  clearAllApprovalDraftCaches,
  clearApprovalDraftCache,
  readApprovalDraftCache,
  writeApprovalDraftCache,
} from '../approvalDraftCache';

const IDENTITY = {
  taskId: 'wft-1',
  recordId: 'r-1',
  terminal: 'web' as const,
  userId: 'u-zhangsan',
};

let storage: KeyValueStorage;

beforeEach(() => {
  storage = createMemoryStorage();
  __setApprovalDraftCacheStorageForTest(storage);
});

afterAll(() => {
  __setApprovalDraftCacheStorageForTest(null);
});

describe('审批表单本地暂存缓存', () => {
  it('写入后可按同一任务/终端/用户读取，清理后不再返回', () => {
    writeApprovalDraftCache({
      ...IDENTITY,
      values: { 'fld-1': '未暂存内容' },
    });

    expect(readApprovalDraftCache(IDENTITY)).toMatchObject({
      ...IDENTITY,
      values: { 'fld-1': '未暂存内容' },
    });

    clearApprovalDraftCache(IDENTITY);
    expect(readApprovalDraftCache(IDENTITY)).toBeNull();
  });

  it('不同任务、终端或用户的缓存互不影响', () => {
    writeApprovalDraftCache({
      ...IDENTITY,
      values: { 'fld-1': 'web-张三' },
    });

    expect(readApprovalDraftCache({ ...IDENTITY, taskId: 'wft-2' })).toBeNull();
    expect(readApprovalDraftCache({ ...IDENTITY, terminal: 'app' })).toBeNull();
    expect(
      readApprovalDraftCache({ ...IDENTITY, userId: 'u-lisi' }),
    ).toBeNull();
  });

  it('存储内容损坏时忽略缓存而不是抛出异常', () => {
    storage.setItem(APPROVAL_DRAFT_CACHE_KEY, '{bad json');
    expect(readApprovalDraftCache(IDENTITY)).toBeNull();

    storage.setItem(
      APPROVAL_DRAFT_CACHE_KEY,
      JSON.stringify({ version: 2, entries: {} }),
    );
    expect(readApprovalDraftCache(IDENTITY)).toBeNull();
  });

  it('超过 30 条时保留最近写入的缓存，清除全部可一次清空', () => {
    for (let index = 0; index < 35; index += 1) {
      writeApprovalDraftCache({
        ...IDENTITY,
        taskId: `wft-${index}`,
        values: { 'fld-1': `value-${index}` },
      });
    }

    expect(readApprovalDraftCache({ ...IDENTITY, taskId: 'wft-0' })).toBeNull();
    expect(
      readApprovalDraftCache({ ...IDENTITY, taskId: 'wft-34' }),
    ).toMatchObject({ values: { 'fld-1': 'value-34' } });

    clearAllApprovalDraftCaches();
    expect(
      readApprovalDraftCache({ ...IDENTITY, taskId: 'wft-34' }),
    ).toBeNull();
  });
});
