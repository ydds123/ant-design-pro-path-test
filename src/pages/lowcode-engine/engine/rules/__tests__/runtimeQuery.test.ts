import { deepClone } from '../../clone';
import { ledgerService } from '../../service';
import { __resetStoreForTest, getState, updateState } from '../../store';
import type {
  FormConfig,
  LedgerFunction,
  LedgerRecord,
  NumberField,
} from '../../types';
import { allowedOps, canEnterLedger, canSeeRecord } from '../dataScope';
import { compareRecords, matchFilter } from '../recordQuery';

const NAME = 'fld-l1-name';
const AREA = 'fld-l1-area';
const START = 'fld-l1-start';

function l1(): LedgerFunction {
  const ledger = getState().ledgers.find((item) => item.id === 'L1');
  if (!ledger) {
    throw new Error('L1 不存在');
  }
  return ledger;
}

function l1Form(): FormConfig {
  const ledger = l1();
  const version = ledger.versions.find(
    (item) => item.version === ledger.currentVersion,
  );
  if (!version) {
    throw new Error('L1 没有正式版本');
  }
  return deepClone(version.snapshot.form);
}

function records(): LedgerRecord[] {
  return getState().records.filter((record) => record.ledgerId === 'L1');
}

function currentUserRecord(): void {
  updateState((draft) => {
    draft.demo.currentUserId = 'u-zhangsan';
  });
}

beforeEach(() => {
  __resetStoreForTest();
  currentUserRecord();
});

describe('dataScope（PRD 2.4）', () => {
  it('张三对 L1 有 add、batchEdit、view、edit、delete；王五只有 view；赵六进不去', () => {
    const ledger = l1();
    expect(canEnterLedger(getState(), ledger, 'web')).toBe(true);
    expect(allowedOps(getState(), ledger, 'web')).toEqual([
      'add',
      'batchEdit',
      'view',
      'edit',
      'delete',
    ]);

    updateState((draft) => {
      draft.demo.currentUserId = 'u-wangwu';
    });
    expect(canEnterLedger(getState(), ledger, 'web')).toBe(true);
    expect(allowedOps(getState(), ledger, 'web')).toEqual(['view']);

    updateState((draft) => {
      draft.demo.currentUserId = 'u-zhaoliu';
    });
    expect(canEnterLedger(getState(), ledger, 'web')).toBe(false);
  });

  it('Web 菜单停用后张三也进不去', () => {
    const ledger = l1();
    updateState((draft) => {
      const menu = draft.platform.menus.find(
        (item) => item.id === 'w-inspect-ledger',
      );
      if (menu) {
        menu.status = 'disabled';
      }
    });
    expect(canEnterLedger(getState(), ledger, 'web')).toBe(false);
  });

  it('种子 L1 开启表单批量操作：张三 Web 与 APP 的 allowedOps 都含 batchEdit（FX3 第 3 节）', async () => {
    const ledger = l1();
    const version = ledger.versions.find(
      (item) => item.version === ledger.currentVersion,
    );
    const cycle = 'fld-l1-cycle';
    const start = 'fld-l1-start';
    expect(version?.snapshot.list.toolbarOps).toContainEqual({
      key: 'batchEdit',
      enabled: true,
    });
    expect(version?.snapshot.list.batchWhitelist).toEqual({
      web: [cycle, start],
      app: [cycle, start],
    });

    const web = await ledgerService.getRuntimeMeta('LDG0001', 'web');
    expect(web.allowedOps).toContain('batchEdit');
    const app = await ledgerService.getRuntimeMeta('LDG0001', 'app');
    expect(app.allowedOps).toContain('batchEdit');
  });

  it('正式版关闭删除后张三没有 delete', () => {
    updateState((draft) => {
      const ledger = draft.ledgers.find((item) => item.id === 'L1');
      const version = ledger?.versions.find(
        (item) => item.version === ledger.currentVersion,
      );
      const deleteSwitch = version?.snapshot.list.rowOps.find(
        (item) => item.key === 'delete',
      );
      if (deleteSwitch) {
        deleteSwitch.enabled = false;
      }
    });
    expect(allowedOps(getState(), l1(), 'web')).not.toContain('delete');
  });

  it('王五只看到创建部门为动力车间的 8 条记录', () => {
    updateState((draft) => {
      draft.demo.currentUserId = 'u-wangwu';
    });
    const visible = records().filter((record) =>
      canSeeRecord(getState(), record),
    );
    expect(visible).toHaveLength(8);
    for (const record of visible) {
      expect(record.sys.createDeptId).toBe('d-power');
    }
  });
});

describe('matchFilter（PRD 2.7）', () => {
  it('文本包含：去除首尾空白后按一个关键词匹配', () => {
    const [record] = records();
    expect(
      matchFilter(
        record,
        `f:${NAME}`,
        { kind: 'text', keyword: '  LNG罐区东侧  ' },
        l1Form(),
      ),
    ).toBe(true);
    expect(
      matchFilter(
        record,
        `f:${NAME}`,
        { kind: 'text', keyword: '不存在的关键词' },
        l1Form(),
      ),
    ).toBe(false);
  });

  it('记录 ID 精确匹配', () => {
    const [record] = records();
    expect(
      matchFilter(
        record,
        'sys:id',
        { kind: 'exact', value: ' 10001 ' },
        l1Form(),
      ),
    ).toBe(true);
    expect(
      matchFilter(record, 'sys:id', { kind: 'exact', value: '1000' }, l1Form()),
    ).toBe(false);
  });

  it('数值范围：可单填、含边界、0 是有效值', () => {
    const form = l1Form();
    const field: NumberField = {
      id: 'fld-num',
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
      unit: '',
      allowDecimal: false,
      allowNegative: false,
      defaultValue: null,
    };
    form.fields[field.id] = field;
    const record = deepClone(records()[0]);
    record.values[field.id] = 0;
    expect(
      matchFilter(
        record,
        `f:${field.id}`,
        { kind: 'numberRange', min: 0, max: 0 },
        form,
      ),
    ).toBe(true);
    expect(
      matchFilter(
        record,
        `f:${field.id}`,
        { kind: 'numberRange', min: 1 },
        form,
      ),
    ).toBe(false);
    expect(
      matchFilter(
        record,
        `f:${field.id}`,
        { kind: 'numberRange', max: 0 },
        form,
      ),
    ).toBe(true);
  });

  it('年月日按日：结束日含 23:59:59', () => {
    const [record] = records();
    expect(
      matchFilter(
        record,
        `f:${START}`,
        {
          kind: 'dateRange',
          start: '2026-09-01 00:00:00',
          end: '2026-09-01 23:59:59',
        },
        l1Form(),
      ),
    ).toBe(true);
    expect(
      matchFilter(
        record,
        `f:${START}`,
        { kind: 'dateRange', end: '2026-08-31 23:59:59' },
        l1Form(),
      ),
    ).toBe(false);
  });

  it('年月日时分按分钟：结束分钟含第 59 秒', () => {
    const [record] = records();
    const minute = record.sys.updateTime.slice(0, 16);
    expect(
      matchFilter(
        record,
        'sys:updateTime',
        { kind: 'dateRange', end: `${minute}:59` },
        l1Form(),
      ),
    ).toBe(true);
    expect(
      matchFilter(
        record,
        'sys:updateTime',
        { kind: 'dateRange', end: `${minute}:00` },
        l1Form(),
      ),
    ).toBe(true);
  });

  it('选择器按标识命中任一，选父不含子；空值记录不匹配', () => {
    const form = l1Form();
    const [record] = records();
    expect(
      matchFilter(
        record,
        `f:${AREA}`,
        { kind: 'options', ids: ['oi-area-lng'] },
        form,
      ),
    ).toBe(true);
    expect(
      matchFilter(
        record,
        `f:${AREA}`,
        { kind: 'options', ids: ['oi-area-prod'] },
        form,
      ),
    ).toBe(false);
    const uncategorized = records().find((item) => item.values[AREA] === null);
    expect(uncategorized).toBeDefined();
    if (uncategorized) {
      expect(
        matchFilter(
          uncategorized,
          `f:${AREA}`,
          { kind: 'options', ids: ['oi-area-lng'] },
          form,
        ),
      ).toBe(false);
    }
  });

  it('状态、当前任务节点名称、办理人填任何条件都无匹配', () => {
    const [record] = records();
    const form = l1Form();
    expect(
      matchFilter(record, 'sys:status', { kind: 'options', ids: ['x'] }, form),
    ).toBe(false);
    expect(
      matchFilter(
        record,
        'sys:taskNodeName',
        { kind: 'text', keyword: '审批' },
        form,
      ),
    ).toBe(false);
    expect(
      matchFilter(
        record,
        'sys:taskAssignee',
        { kind: 'options', ids: ['u-lisi'] },
        form,
      ),
    ).toBe(false);
  });

  it('部门和人员条件按标识命中', () => {
    const [record] = records();
    expect(
      matchFilter(
        record,
        'sys:createDept',
        { kind: 'options', ids: ['d-equip'] },
        l1Form(),
      ),
    ).toBe(true);
    expect(
      matchFilter(
        record,
        'sys:createBy',
        { kind: 'options', ids: ['u-lisi'] },
        l1Form(),
      ),
    ).toBe(true);
  });
});

describe('compareRecords（PRD 3.4）', () => {
  function fake(id: string, updateTime: string): LedgerRecord {
    return {
      id,
      ledgerId: 'L1',
      values: {},
      sys: {
        createDeptId: 'd-it',
        createBy: 'u-zhangsan',
        updateDeptId: 'd-it',
        updateBy: 'u-zhangsan',
        createTime: updateTime,
        updateTime,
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

  it('空值在升序、降序都排最后', () => {
    const form = l1Form();
    const empty = fake('9001', '');
    const filled = fake('9002', '2026-01-01 00:00:00');
    const sort = { refKey: 'sys:updateTime', order: 'asc' as const };
    expect(
      [empty, filled].sort((a, b) => compareRecords(a, b, sort, form)),
    ).toEqual([filled, empty]);
    const desc = { refKey: 'sys:updateTime', order: 'desc' as const };
    expect(
      [empty, filled].sort((a, b) => compareRecords(a, b, desc, form)),
    ).toEqual([filled, empty]);
  });

  it('同值（含都为空）按记录 ID 降序', () => {
    const form = l1Form();
    const a = fake('10001', '');
    const b = fake('10002', '');
    const sort = { refKey: 'sys:updateTime', order: 'asc' as const };
    expect(
      [a, b].sort((left, right) => compareRecords(left, right, sort, form)),
    ).toEqual([b, a]);
  });
});

describe('queryRecords / getCategoryCounts（PRD 4.1、5.5）', () => {
  const base = {
    ledgerId: 'L1',
    terminal: 'web' as const,
    category: 'all',
    filters: {},
    sort: { refKey: 'sys:updateTime', order: 'desc' as const },
    page: 1,
    pageSize: 50,
  };

  it('L1 全部 25 条；LNG罐区 5 条；未分类 5 条', async () => {
    const all = await ledgerService.queryRecords(base);
    expect(all.total).toBe(25);
    expect(all.rows).toHaveLength(25);
    const lng = await ledgerService.queryRecords({
      ...base,
      category: 'oi-area-lng',
    });
    expect(lng.total).toBe(5);
    const uncategorized = await ledgerService.queryRecords({
      ...base,
      category: 'uncategorized',
    });
    expect(uncategorized.total).toBe(5);
  });

  it('分类与巡检点名称关键词同时生效', async () => {
    const page = await ledgerService.queryRecords({
      ...base,
      category: 'oi-area-lng',
      filters: { [`f:${NAME}`]: { kind: 'text', keyword: 'LNG罐区' } },
    });
    expect(page.total).toBe(3);
  });

  it('分页第 2 页条数正确', async () => {
    const page = await ledgerService.queryRecords({
      ...base,
      page: 2,
      pageSize: 10,
    });
    expect(page.total).toBe(25);
    expect(page.rows).toHaveLength(10);
  });

  it('getCategoryCounts 不受字段条件影响', async () => {
    const filtered = await ledgerService.queryRecords({
      ...base,
      filters: { [`f:${NAME}`]: { kind: 'text', keyword: 'LNG罐区东侧' } },
    });
    expect(filtered.total).toBeLessThan(25);
    const counts = await ledgerService.getCategoryCounts({
      ledgerId: 'L1',
      terminal: 'web',
    });
    const byKey = new Map(counts.map((item) => [item.key, item.count]));
    expect(byKey.get('all')).toBe(25);
    expect(byKey.get('oi-area-lng')).toBe(5);
    expect(byKey.get('uncategorized')).toBe(5);
  });
});
