import { deepClone } from '../../clone';
import { ledgerService } from '../../service';
import { __resetStoreForTest, getState, updateState } from '../../store';
import type {
  CustomTableField,
  DetailColumn,
  LedgerRecord,
  OptionRef,
} from '../../types';

const NAME = 'fld-l1-name';
const AREA = 'fld-l1-area';
const CYCLE = 'fld-l1-cycle';
const START = 'fld-l1-start';

const TABLE = 'fld-l1-detail-table';
const COL_ITEM = 'dc-item';
const COL_RESULT = 'dc-result';

const PERMISSION_MESSAGE = '当前无权修改此项，请重新选择可处理的记录';
const FIELD_MESSAGE = '所选字段已不可修改，请重新选择字段';

function cycleOption(): OptionRef[] {
  return [{ sourceId: 'src-cycle', id: 'oi-cycle-month', label: '每月' }];
}

function recordById(id: string): LedgerRecord {
  const found = getState().records.find((item) => item.id === id);
  if (!found) {
    throw new Error(`记录 ${id} 不存在`);
  }
  return found;
}

function currentVersion(): number {
  const ledger = getState().ledgers.find((item) => item.id === 'L1');
  if (!ledger) {
    throw new Error('L1 不存在');
  }
  return ledger.currentVersion;
}

async function publishBatch(
  options: {
    whitelist?: string[];
    cycleDisabled?: boolean;
    startLogic?: 'normal' | 'notBeforeNow';
  } = {},
): Promise<void> {
  const data = await ledgerService.openWorkbench({
    mode: 'edit',
    ledgerId: 'L1',
  });
  const snapshot = deepClone(data.snapshot);
  snapshot.list.toolbarOps = snapshot.list.toolbarOps.map((op) =>
    op.key === 'batchEdit' ? { ...op, enabled: true } : op,
  );
  snapshot.list.batchWhitelist = {
    web: options.whitelist ?? [CYCLE, START],
    app: [],
  };
  if (options.cycleDisabled) {
    const field = snapshot.form.fields[CYCLE];
    if (field) {
      field.status = 'disabled';
    }
  }
  if (options.startLogic) {
    const field = snapshot.form.fields[START];
    if (field && field.type === 'datetime') {
      field.range =
        options.startLogic === 'notBeforeNow'
          ? { min: { kind: 'now' }, max: null }
          : { min: null, max: null };
    }
  }
  const saved = await ledgerService.saveDraft({
    ledgerId: 'L1',
    snapshot,
    baseDraftRev: data.draftRev,
  });
  await ledgerService.publish({
    ledgerId: 'L1',
    baseDraftRev: saved.ledger.draftRev,
    note: '',
  });
}

/** 给王五的本部门只读角色补上批量与编辑按钮，用于验证数据范围外失败。 */
function allowWangwuBatch(): void {
  updateState((draft) => {
    const role = draft.platform.roles.find((item) => item.id === 'r-biz-dept');
    if (!role) {
      return;
    }
    for (const permKey of ['ledger:LDG0001:edit', 'ledger:LDG0001:batchEdit']) {
      if (!role.buttonPermKeys.includes(permKey)) {
        role.buttonPermKeys.push(permKey);
      }
    }
  });
}

function switchUser(userId: string): void {
  updateState((draft) => {
    draft.demo.currentUserId = userId;
  });
}

describe('batchUpdateRecords（PRD 5.7）', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('两条成功一条无权：结果顺序与输入一致，成功项写系统字段，空值不写入', async () => {
    await publishBatch();
    await allowWangwuBatch();
    switchUser('u-wangwu');

    const wangwuRecords = getState()
      .records.filter(
        (record) =>
          record.ledgerId === 'L1' &&
          record.sys.createBy === 'u-wangwu' &&
          !record.deleted,
      )
      .slice(0, 2);
    const outOfScope = getState().records.find(
      (record) =>
        record.ledgerId === 'L1' &&
        record.sys.createBy !== 'u-wangwu' &&
        !record.deleted,
    );
    if (wangwuRecords.length !== 2 || !outOfScope) {
      throw new Error('种子数据缺少用于本用例的记录');
    }
    const before = new Map(
      [...wangwuRecords, outOfScope].map((record) => [
        record.id,
        deepClone(record),
      ]),
    );
    const startValues = new Map(
      wangwuRecords.map((record) => [record.id, record.values[START]]),
    );

    const order = [wangwuRecords[0].id, outOfScope.id, wangwuRecords[1].id];
    const results = await ledgerService.batchUpdateRecords({
      ledgerId: 'L1',
      terminal: 'web',
      recordIds: order,
      values: {
        [CYCLE]: cycleOption(),
        // 空值字段不写入（勾选未填）。
        [START]: null,
      },
    });

    expect(results.map((item) => item.targetId)).toEqual(order);
    expect(results.map((item) => item.ok)).toEqual([true, false, true]);
    expect(results[1].message).toBe(PERMISSION_MESSAGE);

    const version = currentVersion();
    for (const record of wangwuRecords) {
      const after = recordById(record.id);
      const original = before.get(record.id);
      if (!original) {
        throw new Error('缺少原始记录');
      }
      expect(after.values[CYCLE]).toEqual(cycleOption());
      expect(after.values[START]).toEqual(startValues.get(record.id));
      expect(after.sys.updateTime).not.toBe(original.sys.updateTime);
      expect(after.sys.updateBy).toBe('u-wangwu');
      expect(after.sys.updateDeptId).toBe('d-power');
      expect(after.sys.version).toBe(version);
      expect(after.sys.businessNo).toBe(original.sys.businessNo);
      expect(after.rev).toBe(original.rev + 1);
    }

    // 数据范围外的记录保持原样。
    expect(recordById(outOfScope.id)).toEqual(before.get(outOfScope.id));
  });

  it('批量值与现值相同不算实际变更：数据版本、最近编辑时间与 rev 不变', async () => {
    await publishBatch({ whitelist: [NAME] });
    const record = getState().records.find(
      (item) =>
        item.ledgerId === 'L1' &&
        !item.deleted &&
        typeof item.values[NAME] === 'string' &&
        String(item.values[NAME]).length > 0,
    );
    if (!record) {
      throw new Error('种子数据缺少带巡检点名称的记录');
    }
    const before = deepClone(record);

    const results = await ledgerService.batchUpdateRecords({
      ledgerId: 'L1',
      terminal: 'web',
      recordIds: [record.id],
      values: { [NAME]: record.values[NAME] },
    });

    expect(results).toEqual([{ targetId: record.id, ok: true }]);
    expect(recordById(record.id)).toEqual(before);
  });

  it('字段在提交前被停用并发布：所选字段已不可修改', async () => {
    await publishBatch();
    await publishBatch({ cycleDisabled: true });
    const record = getState().records.find(
      (item) => item.ledgerId === 'L1' && !item.deleted,
    );
    if (!record) {
      throw new Error('缺少 L1 记录');
    }
    const before = deepClone(record);

    const results = await ledgerService.batchUpdateRecords({
      ledgerId: 'L1',
      terminal: 'web',
      recordIds: [record.id],
      values: { [CYCLE]: cycleOption() },
    });

    expect(results).toEqual([
      { targetId: record.id, ok: false, message: FIELD_MESSAGE },
    ]);
    expect(recordById(record.id)).toEqual(before);
  });

  it('日期比较失败返回 5.4 文案', async () => {
    await publishBatch({ whitelist: [START], startLogic: 'notBeforeNow' });
    const record = getState().records.find(
      (item) => item.ledgerId === 'L1' && !item.deleted,
    );
    if (!record) {
      throw new Error('缺少 L1 记录');
    }

    const results = await ledgerService.batchUpdateRecords({
      ledgerId: 'L1',
      terminal: 'web',
      recordIds: [record.id],
      values: { [START]: '2000-01-01' },
    });

    expect(results).toEqual([
      {
        targetId: record.id,
        ok: false,
        message: '启用日期不能早于当前时间',
      },
    ]);
  });
  it('所选项已失效：逐条返回「选项已失效」，不写入（FX3 第 1 节）', async () => {
    await publishBatch();
    const records = getState()
      .records.filter((record) => record.ledgerId === 'L1' && !record.deleted)
      .slice(0, 2);
    const before = records.map((record) => deepClone(record));

    const results = await ledgerService.batchUpdateRecords({
      ledgerId: 'L1',
      terminal: 'web',
      recordIds: records.map((record) => record.id),
      values: {
        [CYCLE]: [
          { sourceId: 'src-cycle', id: 'oi-cycle-gone', label: '已停用' },
        ],
      },
    });

    expect(results).toEqual(
      records.map((record) => ({
        targetId: record.id,
        ok: false,
        message: '巡检周期的选项已失效，请重新选择',
      })),
    );
    records.forEach((record, index) => {
      expect(recordById(record.id)).toEqual(before[index]);
    });
  });
});

function detailColumn(
  id: string,
  name: string,
  overrides: Partial<DetailColumn> = {},
): DetailColumn {
  return {
    id,
    name,
    type: 'text',
    appPosition: 'detail',
    required: false,
    editable: true,
    batchEditable: false,
    removed: false,
    ...overrides,
  };
}

function customTable(): CustomTableField {
  return {
    id: TABLE,
    type: 'customTable',
    name: '检查明细',
    status: 'enabled',
    pendingDelete: false,
    removedFromCanvas: false,
    required: false,
    widthRatio: 100,
    tipHtml: '',
    createdAt: '2026-12-01 10:00:00',
    binding: { kind: 'none' },
    columns: [
      detailColumn(COL_ITEM, '检查项目', { required: true }),
      detailColumn(COL_RESULT, '结果', {
        type: 'select',
        sourceId: 'src-equip-status',
        batchEditable: true,
      }),
    ],
    presetRows: [
      {
        [COL_ITEM]: '出口压力',
        [COL_RESULT]: {
          sourceId: 'src-equip-status',
          id: 'oi-es-normal',
          label: '正常',
        },
      },
      {
        [COL_ITEM]: '电机温度',
        [COL_RESULT]: {
          sourceId: 'src-equip-status',
          id: 'oi-es-off',
          label: '停用',
        },
      },
    ],
  };
}

async function publishCustomTable(): Promise<void> {
  const data = await ledgerService.openWorkbench({
    mode: 'edit',
    ledgerId: 'L1',
  });
  const snapshot = deepClone(data.snapshot);
  const field = customTable();
  snapshot.form.fields[field.id] = field;
  snapshot.form.canvas.push({ kind: 'standalone', fieldId: field.id });
  const saved = await ledgerService.saveDraft({
    ledgerId: 'L1',
    snapshot,
    baseDraftRev: data.draftRev,
  });
  await ledgerService.publish({
    ledgerId: 'L1',
    baseDraftRev: saved.ledger.draftRev,
    note: '',
  });
}

async function createRecordWithDetails() {
  const record = await ledgerService.saveRecord({
    ledgerId: 'L1',
    values: {
      [NAME]: '批量明细巡检点',
      [AREA]: [{ sourceId: 'src-area', id: 'oi-area-lng', label: 'LNG罐区' }],
      [CYCLE]: [{ sourceId: 'src-cycle', id: 'oi-cycle-day', label: '每日' }],
      [START]: '2026-12-10',
    },
    terminal: 'web',
  });
  const rows = await ledgerService.listDetailRows(record.id, TABLE);
  return { record, rows };
}

describe('batchUpdateDetailRows（PRD 5.7）', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('只改所选行，主记录不变；不可批改的列被拒', async () => {
    await publishCustomTable();
    const { record, rows } = await createRecordWithDetails();
    expect(rows).toHaveLength(2);
    const recordBefore = deepClone(recordById(record.id));

    const cells = {
      [COL_RESULT]: {
        sourceId: 'src-equip-status',
        id: 'oi-es-repair',
        label: '维修中',
      },
    };
    const results = await ledgerService.batchUpdateDetailRows({
      recordId: record.id,
      fieldId: TABLE,
      rowIds: [rows[1].id],
      cells,
      terminal: 'web',
    });
    expect(results).toEqual([{ targetId: rows[1].id, ok: true }]);

    const listed = await ledgerService.listDetailRows(record.id, TABLE);
    // 未选中的行保持原值，选中的行写入新值。
    expect(listed[0].cells[COL_RESULT]).toEqual(rows[0].cells[COL_RESULT]);
    expect(listed[1].cells[COL_RESULT]).toEqual(cells[COL_RESULT]);
    expect(listed[1].updatedAt >= rows[1].updatedAt).toBe(true);

    // 主记录的最近编辑时间、数据版本与 rev 都不变。
    const recordAfter = recordById(record.id);
    expect(recordAfter.sys.updateTime).toBe(recordBefore.sys.updateTime);
    expect(recordAfter.sys.version).toBe(recordBefore.sys.version);
    expect(recordAfter.rev).toBe(recordBefore.rev);

    // 不可批改的列（检查项目）被拒，且不写入。
    const rejected = await ledgerService.batchUpdateDetailRows({
      recordId: record.id,
      fieldId: TABLE,
      rowIds: [rows[0].id],
      cells: { [COL_ITEM]: '改项目' },
      terminal: 'web',
    });
    expect(rejected).toEqual([
      { targetId: rows[0].id, ok: false, message: FIELD_MESSAGE },
    ]);
    const afterReject = await ledgerService.listDetailRows(record.id, TABLE);
    expect(afterReject[0].cells[COL_ITEM]).toBe(rows[0].cells[COL_ITEM]);
  });
});
