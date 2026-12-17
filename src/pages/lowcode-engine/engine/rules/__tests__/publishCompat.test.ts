import { deepClone } from '../../clone';
import { ledgerService } from '../../service';
import type { ServiceError } from '../../serviceContract';
import { __resetStoreForTest, getState, updateState } from '../../store';
import type {
  ConfigSnapshot,
  LedgerFunction,
  LedgerRecord,
  NumberField,
} from '../../types';
import { fieldHasRecordValues, validatePublishCompat } from '../publishCompat';

const NUMBER_ID = 'fld-l1-number';

function l1(): LedgerFunction {
  const ledger = getState().ledgers.find((item) => item.id === 'L1');
  if (!ledger) {
    throw new Error('L1 不存在');
  }
  return ledger;
}

function l1Snapshot(): ConfigSnapshot {
  const ledger = l1();
  const version = ledger.versions.find(
    (item) => item.version === ledger.currentVersion,
  );
  if (!version) {
    throw new Error('L1 没有正式版本');
  }
  return deepClone(version.snapshot);
}

function numberField(unit: string): NumberField {
  return {
    id: NUMBER_ID,
    type: 'number',
    name: '巡检次数',
    status: 'enabled',
    pendingDelete: false,
    removedFromCanvas: false,
    required: false,
    widthRatio: 50,
    tipHtml: '',
    createdAt: '2026-12-10 10:00:00',
    binding: {
      kind: 'column',
      column: 'f_123456_1765000000000',
      columnStatus: 'ready',
    },
    intDigits: 2,
    unit,
    allowDecimal: false,
    allowNegative: false,
    defaultValue: null,
  };
}

/** 在快照里加入数值字段（画布 + 字段表）。 */
function withNumberField(
  snapshot: ConfigSnapshot,
  unit: string,
): ConfigSnapshot {
  snapshot.form.fields[NUMBER_ID] = numberField(unit);
  const group = snapshot.form.canvas[0];
  if (group?.kind === 'group') {
    group.fieldIds.push(NUMBER_ID);
  }
  return snapshot;
}

function recordWithValue(value: number | null): LedgerRecord {
  const source = getState().records.find((item) => item.ledgerId === 'L1');
  if (!source) {
    throw new Error('L1 没有记录');
  }
  const record = deepClone(source);
  record.values[NUMBER_ID] = value;
  return record;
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

describe('fieldHasRecordValues（删除字段前判断是否有值）', () => {
  it('空串、纯空格、空数组都算没有值', () => {
    const empty = recordWithValue(null);
    empty.values['fld-text'] = '   ';
    empty.values['fld-select'] = [];
    expect(fieldHasRecordValues(NUMBER_ID, [empty])).toBe(false);
    expect(fieldHasRecordValues('fld-text', [empty])).toBe(false);
    expect(fieldHasRecordValues('fld-select', [empty])).toBe(false);
  });

  it('0、非空字符串、非空数组算有值', () => {
    expect(fieldHasRecordValues(NUMBER_ID, [recordWithValue(0)])).toBe(true);
    const filled = recordWithValue(null);
    filled.values['fld-text'] = '有值';
    filled.values['fld-select'] = [
      { sourceId: 'custom:fld-select', id: 'opt-1', label: '选项1' },
    ];
    expect(fieldHasRecordValues('fld-text', [filled])).toBe(true);
    expect(fieldHasRecordValues('fld-select', [filled])).toBe(true);
  });

  it('已删除记录里的值不算', () => {
    const deleted = recordWithValue(5);
    deleted.deleted = true;
    expect(fieldHasRecordValues(NUMBER_ID, [deleted])).toBe(false);
  });
});

describe('validatePublishCompat（PRD 5.1、VR-06）', () => {
  it('有值的数值字段改单位时报错', () => {
    const published = withNumberField(l1Snapshot(), '次/月');
    const draft = withNumberField(l1Snapshot(), '箱/月');
    expect(
      validatePublishCompat(draft, published, [recordWithValue(5)]),
    ).toEqual([
      {
        tab: 'form',
        target: NUMBER_ID,
        message: '巡检次数已有数据，不能修改或清除单位，请新建字段',
      },
    ]);
  });

  it('无值时不报，首发不报', () => {
    const published = withNumberField(l1Snapshot(), '次/月');
    const draft = withNumberField(l1Snapshot(), '箱/月');
    expect(
      validatePublishCompat(draft, published, [recordWithValue(null)]),
    ).toEqual([]);
    expect(validatePublishCompat(draft, null, [recordWithValue(5)])).toEqual(
      [],
    );
  });

  it('清空单位同样报错', () => {
    const published = withNumberField(l1Snapshot(), '次/月');
    const draft = withNumberField(l1Snapshot(), '');
    expect(
      validatePublishCompat(draft, published, [recordWithValue(0)]),
    ).toHaveLength(1);
  });
});

describe('publish 集成（PRD 5.1）', () => {
  it('修改有值字段的单位后发布返回 VALIDATION', async () => {
    const published = withNumberField(l1Snapshot(), '次/月');
    const draft = withNumberField(l1Snapshot(), '箱/月');
    let baseDraftRev = 0;
    updateState((state) => {
      const ledger = state.ledgers.find((item) => item.id === 'L1');
      if (!ledger) {
        throw new Error('L1 不存在');
      }
      const version = ledger.versions.find(
        (item) => item.version === ledger.currentVersion,
      );
      if (version) {
        version.snapshot = published;
      }
      const record = state.records.find((item) => item.ledgerId === 'L1');
      if (record) {
        record.values[NUMBER_ID] = 5;
      }
      ledger.draft = draft;
      ledger.draftRev += 1;
      baseDraftRev = ledger.draftRev;
    });
    const error = await capture(
      ledgerService.publish({ ledgerId: 'L1', baseDraftRev, note: '' }),
    );
    expect(error.code).toBe('VALIDATION');
    expect(error.issues).toContainEqual({
      tab: 'form',
      target: NUMBER_ID,
      message: '巡检次数已有数据，不能修改或清除单位，请新建字段',
    });
  });
});
