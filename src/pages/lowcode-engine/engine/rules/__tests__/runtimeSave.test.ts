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
    expect(saved.id).toBe('10240');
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
    expect(getState().sequences.recordId).toBe(10240);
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

describe('saveRecord 的选择器候选校验（FX3 第 1 节、契约 v1.2 第 5 节）', () => {
  const CONTRACTOR = 'fld-l1-contractor';
  const CONTRACTOR_NAME = '承包商公司';

  /** 在 L1 正式版表单里加一个「承包商公司」来源的选择器字段。 */
  function addContractorField(): void {
    updateState((draft) => {
      const ledger = draft.ledgers.find((item) => item.id === 'L1');
      const version = ledger?.versions.find(
        (item) => item.version === ledger.currentVersion,
      );
      if (!version) {
        throw new Error('L1 没有正式版本');
      }
      version.snapshot.form.fields[CONTRACTOR] = {
        id: CONTRACTOR,
        type: 'select',
        name: CONTRACTOR_NAME,
        status: 'enabled',
        pendingDelete: false,
        removedFromCanvas: false,
        required: false,
        widthRatio: 50,
        tipHtml: '',
        createdAt: '2026-12-12 09:00:00',
        binding: {
          kind: 'column',
          column: 'f_9f0c12_1765000000000',
          columnStatus: 'ready',
        },
        sourceType: 'contractorCompany',
        sourceId: null,
        customOptions: [],
        personRange: null,
        deptRange: null,
        selectMode: 'single',
        defaultOptionIds: [],
        conditionalDefaults: [],
        logicRules: [],
        optionRules: [],
        valueDefault: { mode: 'manual', nodeId: null },
      };
      const group = version.snapshot.form.canvas.find(
        (node) => node.kind === 'group',
      );
      if (group && group.kind === 'group') {
        group.fieldIds.push(CONTRACTOR);
      }
    });
  }

  function firstContractorId(): string {
    const item = getState().platform.businessData.contractorCompany[0];
    if (!item) {
      throw new Error('种子缺少承包商公司数据');
    }
    return item.id;
  }

  it('已停用或不存在于业务数据的选项：VALIDATION 并定位到字段', async () => {
    addContractorField();
    const error = await capture(
      ledgerService.saveRecord({
        ledgerId: 'L1',
        values: {
          ...createValues(),
          [CONTRACTOR]: [
            {
              sourceId: 'contractorCompany',
              id: 'bd-contractor-company-gone',
              label: '已注销的承包商',
            },
          ],
        },
        terminal: 'web',
      }),
    );
    expect(error.code).toBe('VALIDATION');
    expect(error.issues).toEqual([
      {
        tab: 'form',
        target: CONTRACTOR,
        message: `${CONTRACTOR_NAME}的选项已失效，请重新选择`,
      },
    ]);
  });

  it('业务数据里被停用的选项同样被拒', async () => {
    addContractorField();
    const disabledId = firstContractorId();
    updateState((draft) => {
      const item = draft.platform.businessData.contractorCompany.find(
        (option) => option.id === disabledId,
      );
      if (item) {
        item.enabled = false;
      }
    });
    const error = await capture(
      ledgerService.saveRecord({
        ledgerId: 'L1',
        values: {
          ...createValues(),
          [CONTRACTOR]: [
            {
              sourceId: 'contractorCompany',
              id: disabledId,
              label: '已停用公司',
            },
          ],
        },
        terminal: 'web',
      }),
    );
    expect(error.code).toBe('VALIDATION');
    expect(error.issues?.[0]?.target).toBe(CONTRACTOR);
  });

  it('有效选项正常保存', async () => {
    addContractorField();
    const saved = await ledgerService.saveRecord({
      ledgerId: 'L1',
      values: {
        ...createValues(),
        [CONTRACTOR]: [
          {
            sourceId: 'contractorCompany',
            id: firstContractorId(),
            label: '宁波安达工程有限公司',
          },
        ],
      },
      terminal: 'web',
    });
    expect(saved.values[CONTRACTOR]).toEqual([
      {
        sourceId: 'contractorCompany',
        id: firstContractorId(),
        label: '宁波安达工程有限公司',
      },
    ]);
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
