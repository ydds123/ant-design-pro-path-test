import { deepClone } from '../../clone';
import { ledgerService } from '../../service';
import type { ServiceError } from '../../serviceContract';
import { __resetStoreForTest, getState, updateState } from '../../store';
import type { FieldValue, LedgerRecord, ListColumn, User } from '../../types';
import { runSaveRules } from '../recordSave';
import type { RecordSaveContext } from '../recordSave/types';
import { uniquenessRule } from '../recordSave/uniqueness';
import { dedupeColumns, groupDuplicates, uniqueKey } from '../uniqueness';

const NAME = 'fld-l1-name';
const AREA = 'fld-l1-area';
const CYCLE = 'fld-l1-cycle';
const NOTE = 'fld-l1-note';
const DUPLICATED_NAME = '3号罐区东侧巡检点';

function l1() {
  const ledger = getState().ledgers.find((item) => item.id === 'L1');
  if (!ledger) {
    throw new Error('L1 不存在');
  }
  return ledger;
}

function formalSnapshot() {
  const ledger = l1();
  const version = ledger.versions.find(
    (item) => item.version === ledger.currentVersion,
  );
  if (!version) {
    throw new Error('L1 没有正式版本');
  }
  return version.snapshot;
}

function record(id: string): LedgerRecord {
  const found = getState().records.find((item) => item.id === id);
  if (!found) {
    throw new Error(`记录 ${id} 不存在`);
  }
  return found;
}

/** 在正式版里把「巡检点名称」的唯一性开关设为 unique。 */
function setFormalUnique(unique: boolean): void {
  updateState((draft) => {
    const ledger = draft.ledgers.find((item) => item.id === 'L1');
    const version = ledger?.versions.find(
      (item) => item.version === ledger.currentVersion,
    );
    const field = version?.snapshot.form.fields[NAME];
    if (field && (field.type === 'text' || field.type === 'textarea')) {
      field.unique = unique;
    }
  });
}

function currentUser(id: string): User {
  const found = getState().platform.users.find((item) => item.id === id);
  if (!found) {
    throw new Error(`用户 ${id} 不存在`);
  }
  return found;
}

function context(
  mode: RecordSaveContext['mode'],
  values: Record<string, FieldValue>,
  existing: LedgerRecord | null,
): RecordSaveContext {
  return {
    state: getState(),
    ledger: l1(),
    form: formalSnapshot().form,
    mode,
    values,
    existing,
    user: currentUser('u-zhangsan'),
    now: '2026-12-10 10:00:00',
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

describe('uniqueKey（PRD 5.3 比较全文）', () => {
  it('忽略首尾空白、统一换行、区分大小写、保留内部空格', () => {
    expect(uniqueKey('  消防泵  ')).toBe('消防泵');
    expect(uniqueKey('a\r\nb')).toBe('a\nb');
    expect(uniqueKey('a\rb')).toBe('a\nb');
    expect(uniqueKey('A')).not.toBe(uniqueKey('a'));
    expect(uniqueKey('消防 泵')).toBe('消防 泵');
    expect(uniqueKey('消防\n泵')).toBe('消防\n泵');
  });

  it('空值、纯空白、非文本值返回 null', () => {
    expect(uniqueKey('   ')).toBeNull();
    expect(uniqueKey('')).toBeNull();
    expect(uniqueKey(null)).toBeNull();
    expect(uniqueKey(undefined)).toBeNull();
    expect(uniqueKey(12)).toBeNull();
  });
});

describe('groupDuplicates（PRD 5.3）', () => {
  function fakeRecord(id: string, name: FieldValue): LedgerRecord {
    return {
      id,
      ledgerId: 'L1',
      values: { [NAME]: name },
      sys: {
        createDeptId: 'd-it',
        createBy: 'u-zhangsan',
        updateDeptId: 'd-it',
        updateBy: 'u-zhangsan',
        createTime: '2026-12-01 10:00:00',
        updateTime: '2026-12-01 10:00:00',
        businessNo: null,
        version: 2,
        status: null,
        taskNodeName: null,
        taskAssignee: null,
        workflowInstanceId: null,
      },
      deleted: false,
      rev: 1,
    };
  }

  it('只返回 ≥2 条的组，比较键忽略首尾空白，空值不分组', () => {
    const groups = groupDuplicates(
      [
        fakeRecord('1', '甲'),
        fakeRecord('2', ' 甲 '),
        fakeRecord('3', '乙'),
        fakeRecord('4', '  '),
        fakeRecord('5', null),
      ],
      NAME,
    );
    expect(groups).toHaveLength(1);
    expect(groups[0].key).toBe('甲');
    expect(groups[0].records.map((item) => item.id)).toEqual(['1', '2']);
  });
});

describe('dedupeColumns（PRD 5.3 展示列）', () => {
  function refKeys(columns: ListColumn[]): string[] {
    return columns.map((column) =>
      column.ref.kind === 'system'
        ? `sys:${column.ref.key}`
        : `f:${column.ref.fieldId}`,
    );
  }

  it('沿用正式列表列序，记录 ID 与最近更新时间收尾且各一次', () => {
    const columns = dedupeColumns(formalSnapshot(), NAME);
    expect(refKeys(columns)).toEqual([
      `f:${NAME}`,
      `f:${AREA}`,
      `f:${CYCLE}`,
      'f:fld-l1-start',
      'sys:version',
      'sys:id',
      'sys:updateTime',
    ]);
  });

  it('查重字段不在展示列时补在首列', () => {
    const columns = dedupeColumns(formalSnapshot(), NOTE);
    expect(refKeys(columns)).toEqual([
      `f:${NOTE}`,
      `f:${NAME}`,
      `f:${AREA}`,
      `f:${CYCLE}`,
      'f:fld-l1-start',
      'sys:version',
      'sys:id',
      'sys:updateTime',
    ]);
  });

  it('来源字段停用的列不展示', () => {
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
    expect(refKeys(dedupeColumns(formalSnapshot(), NAME))).not.toContain(
      `f:${CYCLE}`,
    );
  });
});

describe('uniquenessRule（PRD 5.3 Web／APP 运行）', () => {
  it('正式版未开启唯一性时不查重', () => {
    const result = runSaveRules(
      context('create', { [NAME]: DUPLICATED_NAME }, null),
    );
    expect(result.fieldErrors).toEqual({});
  });

  it('新增时重复：报「{字段名称}与已有记录重复，请修改后再保存」', () => {
    setFormalUnique(true);
    const result = runSaveRules(
      context('create', { [NAME]: DUPLICATED_NAME }, null),
    );
    expect(result.fieldErrors).toEqual({
      [NAME]: '巡检点名称与已有记录重复，请修改后再保存',
    });
  });

  it('空值与纯空白不查重', () => {
    setFormalUnique(true);
    expect(uniquenessRule(context('create', { [NAME]: null }, null))).toEqual(
      {},
    );
    expect(uniquenessRule(context('create', { [NAME]: '   ' }, null))).toEqual(
      {},
    );
  });

  it('编辑未修改该文本时跳过查重（即使已有历史重复）', () => {
    setFormalUnique(true);
    const existing = deepClone(record('10013'));
    expect(existing.values[NAME]).toBe(DUPLICATED_NAME);
    const result = uniquenessRule(
      context(
        'edit',
        { [NAME]: DUPLICATED_NAME, [NOTE]: '只改备注' },
        existing,
      ),
    );
    expect(result).toEqual({});
  });

  it('编辑改成与别人相同：报重复', () => {
    setFormalUnique(true);
    const existing = deepClone(record('10001'));
    const result = uniquenessRule(
      context('edit', { [NAME]: DUPLICATED_NAME }, existing),
    );
    expect(result.fieldErrors).toEqual({
      [NAME]: '巡检点名称与已有记录重复，请修改后再保存',
    });
  });

  it('编辑改成与自己原值相同：排除当前记录，不报', () => {
    setFormalUnique(true);
    const existing = deepClone(record('10014'));
    const result = uniquenessRule(
      context('edit', { [NAME]: DUPLICATED_NAME }, existing),
    );
    expect(result).toEqual({});
  });
});

describe('saveRecord 唯一性集成（PRD 5.3 异常：并发写入同一有效值）', () => {
  it('新增重复值时 VALIDATION 定位到字段', async () => {
    setFormalUnique(true);
    const error = await capture(
      ledgerService.saveRecord({
        ledgerId: 'L1',
        values: {
          [NAME]: DUPLICATED_NAME,
          [AREA]: [
            { sourceId: 'src-area', id: 'oi-area-lng', label: 'LNG罐区' },
          ],
        },
        terminal: 'web',
      }),
    );
    expect(error.code).toBe('VALIDATION');
    expect(error.issues).toContainEqual({
      tab: 'form',
      target: NAME,
      message: '巡检点名称与已有记录重复，请修改后再保存',
    });
  });

  it('编辑历史重复记录只改备注：保存成功', async () => {
    setFormalUnique(true);
    const before = deepClone(record('10013'));
    const saved = await ledgerService.saveRecord({
      ledgerId: 'L1',
      recordId: '10013',
      baseRev: before.rev,
      values: { [NAME]: DUPLICATED_NAME, [NOTE]: '只改备注' },
      terminal: 'web',
    });
    expect(saved.values[NOTE]).toBe('只改备注');
    expect(saved.values[NAME]).toBe(DUPLICATED_NAME);
  });
});
