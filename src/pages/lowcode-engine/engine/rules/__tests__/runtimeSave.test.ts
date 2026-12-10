import { deepClone } from '../../clone';
import { ledgerService } from '../../service';
import type { ServiceError } from '../../serviceContract';
import { __resetStoreForTest, getState, updateState } from '../../store';
import type { LedgerRecord, User } from '../../types';
import { runRulePipeline, runSaveRules } from '../recordSave';
import type { RecordSaveContext } from '../recordSave/types';

const NAME = 'fld-l1-name';
const AREA = 'fld-l1-area';
const CYCLE = 'fld-l1-cycle';
const START = 'fld-l1-start';

function record(id: string): LedgerRecord {
  const found = getState().records.find((item) => item.id === id);
  if (!found) {
    throw new Error(`记录 ${id} 不存在`);
  }
  return found;
}

function l1() {
  const ledger = getState().ledgers.find((item) => item.id === 'L1');
  if (!ledger) {
    throw new Error('L1 不存在');
  }
  return ledger;
}

function currentSnapshot() {
  const ledger = l1();
  const version = ledger.versions.find(
    (item) => item.version === ledger.currentVersion,
  );
  if (!version) {
    throw new Error('L1 没有正式版本');
  }
  return version.snapshot;
}

function createValues() {
  return {
    [NAME]: '新增巡检点',
    [AREA]: [{ sourceId: 'src-area', id: 'oi-area-lng', label: 'LNG罐区' }],
    [CYCLE]: [{ sourceId: 'src-cycle', id: 'oi-cycle-day', label: '每日' }],
    [START]: '2026-12-10',
  };
}

function capture(promise: Promise<unknown>): Promise<ServiceError> {
  return promise.then(
    () => {
      throw new Error('应当抛出 ServiceError');
    },
    (error: ServiceError) => error,
  );
}

beforeEach(() => {
  __resetStoreForTest();
  updateState((draft) => {
    draft.demo.currentUserId = 'u-zhangsan';
  });
});

describe('runSaveRules 流水线（T10 扩展点）', () => {
  function context(): RecordSaveContext {
    const state = getState();
    const ledger = l1();
    const user = state.platform.users.find(
      (item) => item.id === 'u-zhangsan',
    ) as User;
    return {
      state,
      ledger,
      form: currentSnapshot().form,
      mode: 'create',
      values: {},
      existing: null,
      user,
      now: '2026-12-10 10:00:00',
    };
  }

  it('三个空规则返回空结果', () => {
    expect(runSaveRules(context())).toEqual({
      fieldErrors: {},
      sysPatch: {},
      counterPatch: {},
    });
  });

  it('有字段错误时不跑写值规则', () => {
    const write = jest.fn(() => ({ sysPatch: { businessNo: 'X' } }));
    const result = runRulePipeline(
      context(),
      [() => ({ fieldErrors: { [NAME]: '名称重复' } })],
      [write],
    );
    expect(write).not.toHaveBeenCalled();
    expect(result.fieldErrors).toEqual({ [NAME]: '名称重复' });
    expect(result.sysPatch).toEqual({});
  });

  it('error 立即返回，后续规则不执行', () => {
    const second = jest.fn(() => ({ sysPatch: { businessNo: 'X' } }));
    const error = new Error('取号失败') as ServiceError;
    const result = runRulePipeline(context(), [], [() => ({ error }), second]);
    expect(result.error).toBe(error);
    expect(second).not.toHaveBeenCalled();
  });
});

describe('saveRecord（PRD 2.6、4.1）', () => {
  it('新增写入全部系统字段，version 为当前正式版本', async () => {
    const values = createValues();
    const saved = await ledgerService.saveRecord({
      ledgerId: 'L1',
      values,
      terminal: 'web',
    });
    expect(saved.id).toBe('10026');
    expect(saved.values[NAME]).toBe('新增巡检点');
    expect(saved.sys.createDeptId).toBe('d-it');
    expect(saved.sys.updateDeptId).toBe('d-it');
    expect(saved.sys.createBy).toBe('u-zhangsan');
    expect(saved.sys.updateBy).toBe('u-zhangsan');
    expect(saved.sys.createTime).toMatch(
      /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/,
    );
    expect(saved.sys.updateTime).toBe(saved.sys.createTime);
    expect(saved.sys.businessNo).toBeNull();
    expect(saved.sys.version).toBe(2);
    expect(saved.deleted).toBe(false);
    expect(saved.rev).toBe(1);
    expect(getState().sequences.recordId).toBe(10026);
  });

  it('编辑一个字段后更新 updateBy、updateTime、version、rev，createTime 不变', async () => {
    const before = deepClone(record('10001'));
    const saved = await ledgerService.saveRecord({
      ledgerId: 'L1',
      recordId: '10001',
      baseRev: before.rev,
      values: { [NAME]: '改名后的巡检点' },
      terminal: 'web',
    });
    expect(saved.values[NAME]).toBe('改名后的巡检点');
    expect(saved.sys.createTime).toBe(before.sys.createTime);
    expect(saved.sys.updateTime).not.toBe(before.sys.updateTime);
    expect(saved.sys.updateBy).toBe('u-zhangsan');
    expect(saved.sys.updateDeptId).toBe('d-it');
    expect(saved.sys.version).toBe(2);
    expect(saved.rev).toBe(before.rev + 1);
  });

  it('编辑不改任何值时系统字段保持不变', async () => {
    const before = deepClone(record('10001'));
    const saved = await ledgerService.saveRecord({
      ledgerId: 'L1',
      recordId: '10001',
      baseRev: before.rev,
      values: deepClone(before.values),
      terminal: 'web',
    });
    expect(saved.rev).toBe(before.rev);
    expect(saved.sys.updateTime).toBe(before.sys.updateTime);
    expect(saved.sys.updateBy).toBe(before.sys.updateBy);
    expect(saved.sys.version).toBe(before.sys.version);
  });

  it('baseRev 落后时 CONFLICT', async () => {
    const error = await capture(
      ledgerService.saveRecord({
        ledgerId: 'L1',
        recordId: '10001',
        baseRev: 0,
        values: { [NAME]: '冲突' },
        terminal: 'web',
      }),
    );
    expect(error.code).toBe('CONFLICT');
    expect(error.message).toBe('记录已更新，请刷新并核对后再保存');
  });

  it('王五新增返回 FORBIDDEN', async () => {
    updateState((draft) => {
      draft.demo.currentUserId = 'u-wangwu';
    });
    const error = await capture(
      ledgerService.saveRecord({
        ledgerId: 'L1',
        values: createValues(),
        terminal: 'web',
      }),
    );
    expect(error.code).toBe('FORBIDDEN');
    expect(error.message).toBe('当前无权执行此操作，请返回并刷新列表');
  });

  it('必填为空返回 VALIDATION，issue 定位到字段', async () => {
    const error = await capture(
      ledgerService.saveRecord({
        ledgerId: 'L1',
        values: {},
        terminal: 'web',
      }),
    );
    expect(error.code).toBe('VALIDATION');
    expect(error.issues).toEqual([
      { tab: 'form', target: NAME, message: `请输入${'巡检点名称'}` },
    ]);
  });

  it('停用字段的原值在编辑后保留', async () => {
    const before = deepClone(record('10001'));
    updateState((draft) => {
      const ledger = draft.ledgers.find((item) => item.id === 'L1');
      const version = ledger?.versions.find(
        (item) => item.version === ledger.currentVersion,
      );
      const field = version?.snapshot.form.fields[CYCLE];
      if (field) {
        field.status = 'disabled';
      }
    });
    const saved = await ledgerService.saveRecord({
      ledgerId: 'L1',
      recordId: '10001',
      baseRev: before.rev,
      values: { [NAME]: '改名保留停用字段' },
      terminal: 'web',
    });
    expect(saved.values[CYCLE]).toEqual(before.values[CYCLE]);
  });
});

describe('deleteRecord（PRD 4.1）', () => {
  it('删除后查询不到，getRecord 返回 NOT_FOUND', async () => {
    await ledgerService.deleteRecord('L1', '10001');
    const page = await ledgerService.queryRecords({
      ledgerId: 'L1',
      terminal: 'web',
      category: 'all',
      filters: {},
      sort: { refKey: 'sys:updateTime', order: 'desc' },
      page: 1,
      pageSize: 50,
    });
    expect(page.total).toBe(24);
    const error = await capture(ledgerService.getRecord('L1', '10001'));
    expect(error.code).toBe('NOT_FOUND');
    expect(error.message).toBe('记录已删除');
  });
});
