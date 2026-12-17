import { deepClone } from '../../clone';
import { __resetStoreForTest, getState, updateState } from '../../store';
import type {
  FormConfig,
  LedgerRecord,
  SerialNoField,
  User,
} from '../../types';
import { serialNoRule } from '../recordSave/serialNo';
import type { RecordSaveContext } from '../recordSave/types';
import { serialCounterKey, serialPeriod } from '../serialNo';

const FIELD_ID = 'fld-serial';

const BASE = {
  id: FIELD_ID,
  type: 'serialNo' as const,
  name: '单据编号',
  status: 'enabled' as const,
  pendingDelete: false,
  removedFromCanvas: false,
  required: true,
  widthRatio: 50 as const,
  tipHtml: '',
  createdAt: '2026-11-01 09:00:00',
  binding: { kind: 'system' as const, systemKey: 'businessNo' as const },
  prefix: '',
  suffix: '',
  vars: ['Y', 'M', 'D', 'SEQ'] as SerialNoField['vars'],
  ruleSource: 'createTime' as const,
};

function serialForm(overrides: Partial<SerialNoField> = {}): FormConfig {
  const field: SerialNoField = { ...BASE, ...overrides };
  return {
    canvas: [
      {
        kind: 'group',
        id: 'grp-serial',
        name: '基本信息',
        fieldIds: [FIELD_ID],
      },
    ],
    fields: { [FIELD_ID]: field },
  };
}

function recordWithBusinessNo(businessNo: string): LedgerRecord {
  return {
    id: '10099',
    ledgerId: 'L1',
    values: {},
    sys: {
      createDeptId: 'd-equip',
      createBy: 'u-lisi',
      updateDeptId: 'd-equip',
      updateBy: 'u-lisi',
      createTime: '2026-11-24 08:00:00',
      updateTime: '2026-11-24 08:00:00',
      businessNo,
      version: 1,
      status: null,
      taskNodeName: null,
      taskAssignee: null,
      workflowInstanceId: null,
    },
    deleted: false,
    rev: 1,
  };
}

function context(options: {
  form?: FormConfig;
  mode?: 'create' | 'edit';
  now?: string;
  records?: LedgerRecord[];
  counters?: Record<string, number>;
}): RecordSaveContext {
  const state = deepClone(getState());
  state.records = options.records ?? [];
  state.serialCounters = options.counters ?? {};
  const ledger = deepClone(getState().ledgers[0]);
  const user = getState().platform.users[0] as User;
  return {
    state,
    ledger,
    form: options.form ?? serialForm(),
    mode: options.mode ?? 'create',
    values: {},
    existing: null,
    user,
    now: options.now ?? '2026-11-24 10:00:00',
  };
}

/** 模拟 service：把计数写入状态，供下一次取号。 */
function runRule(ctx: RecordSaveContext) {
  const result = serialNoRule(ctx);
  Object.assign(ctx.state.serialCounters, result.counterPatch ?? {});
  return result;
}

function key(period: string): string {
  return serialCounterKey('L1', FIELD_ID, period);
}

beforeEach(() => {
  __resetStoreForTest();
});

describe('serialPeriod / serialCounterKey（PRD 5.2）', () => {
  const date = { year: 2026, month: 11, day: 24 };

  it('全选日期变量拼接为 20261124；只选年为 2026；只选月为 11', () => {
    expect(serialPeriod(['Y', 'M', 'D', 'SEQ'], date)).toBe('20261124');
    expect(serialPeriod(['Y', 'SEQ'], date)).toBe('2026');
    expect(serialPeriod(['M', 'SEQ'], date)).toBe('11');
    expect(serialPeriod(['D', 'SEQ'], date)).toBe('24');
  });

  it('计数键为 台账:字段:周期片段', () => {
    expect(serialCounterKey('L1', FIELD_ID, '20261124')).toBe(
      `L1:${FIELD_ID}:20261124`,
    );
  });
});

describe('serialNoRule（PRD 5.2）', () => {
  it('同一天连续两次新增得到 …001、…002', () => {
    const ctx = context({});
    expect(runRule(ctx).sysPatch).toEqual({ businessNo: '20261124001' });
    expect(runRule(ctx).sysPatch).toEqual({ businessNo: '20261124002' });
    expect(ctx.state.serialCounters[key('20261124')]).toBe(2);
  });

  it('第二天从 001 开始', () => {
    const ctx = context({});
    runRule(ctx);
    const nextDay: RecordSaveContext = {
      ...ctx,
      now: '2026-11-25 09:00:00',
    };
    expect(runRule(nextDay).sysPatch).toEqual({ businessNo: '20261125001' });
  });

  it('只选「月」时不同年份同月续号：11001、11002', () => {
    const form = serialForm({ vars: ['M', 'SEQ'] });
    const first = context({ form, now: '2026-11-05 10:00:00' });
    expect(runRule(first).sysPatch).toEqual({ businessNo: '11001' });
    const second: RecordSaveContext = {
      ...first,
      now: '2027-11-05 10:00:00',
    };
    expect(runRule(second).sysPatch).toEqual({ businessNo: '11002' });
  });

  it('已有记录占用 …003 时跳到 …004', () => {
    const ctx = context({
      counters: { [key('20261124')]: 2 },
      records: [recordWithBusinessNo('20261124003')],
    });
    const result = runRule(ctx);
    expect(result.sysPatch).toEqual({ businessNo: '20261124004' });
    expect(result.counterPatch).toEqual({ [key('20261124')]: 4 });
  });

  it('取号失败且必填：FAILED，文案按 5.2 原文', () => {
    updateState((draft) => {
      draft.demo.faults = [
        {
          id: 'fault-serial',
          op: 'assignSerialNo',
          mode: 'fail',
          message: '编号服务不可用',
          once: false,
        },
      ];
    });
    const ctx = context({ form: serialForm({ required: true }) });
    const result = serialNoRule(ctx);
    expect(result.error).toMatchObject({
      code: 'FAILED',
      message:
        '业务编号生成失败：编号服务不可用。请稍后重试后再次点击『保存』。',
    });
  });

  it('取号失败且不必填：businessNo 为 null，记录照常保存', () => {
    updateState((draft) => {
      draft.demo.faults = [
        {
          id: 'fault-serial',
          op: 'assignSerialNo',
          mode: 'fail',
          message: '编号服务不可用',
          once: false,
        },
      ];
    });
    const ctx = context({ form: serialForm({ required: false }) });
    expect(serialNoRule(ctx)).toEqual({
      sysPatch: { businessNo: null },
    });
  });

  it('编辑返回空结果，保留原编号', () => {
    const ctx = context({ mode: 'edit' });
    expect(serialNoRule(ctx)).toEqual({});
  });

  it('正式版没有可见单据编号字段时返回空结果', () => {
    const ctx = context({
      form: {
        canvas: [],
        fields: {},
      },
    });
    expect(serialNoRule(ctx)).toEqual({});
  });
});
