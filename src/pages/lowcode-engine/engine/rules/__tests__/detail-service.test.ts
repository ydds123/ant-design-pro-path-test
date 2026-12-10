import { deepClone } from '../../clone';
import { ledgerService } from '../../service';
import type { ServiceError } from '../../serviceContract';
import { __resetStoreForTest, getState, updateState } from '../../store';
import type {
  CustomTableField,
  DetailColumn,
  DetailRow,
  FaultRule,
  LedgerFunction,
} from '../../types';

const NAME = 'fld-l1-name';
const AREA = 'fld-l1-area';
const CYCLE = 'fld-l1-cycle';
const START = 'fld-l1-start';

const TABLE = 'fld-l1-detail-table';
const COL_ITEM = 'dc-item';
const COL_STD = 'dc-std';
const COL_RESULT = 'dc-result';
const COL_EXTRA = 'dc-extra';

function column(
  id: string,
  overrides: Partial<DetailColumn> = {},
): DetailColumn {
  return {
    id,
    name: id,
    type: 'text',
    appPosition: 'detail',
    required: false,
    editable: true,
    batchEditable: false,
    removed: false,
    ...overrides,
  };
}

function baseColumns(): DetailColumn[] {
  return [
    column(COL_ITEM, { name: '检查项目', required: true }),
    column(COL_STD, { name: '标准值', type: 'number' }),
    column(COL_RESULT, {
      name: '结果',
      type: 'select',
      sourceId: 'src-equip-status',
    }),
  ];
}

function presetRows(): Array<Record<string, unknown>> {
  return [
    {
      [COL_ITEM]: '出口压力',
      [COL_STD]: 0.6,
      [COL_RESULT]: {
        sourceId: 'src-equip-status',
        id: 'oi-es-normal',
        label: '正常',
      },
    },
    { [COL_ITEM]: '电机温度', [COL_STD]: 75 },
  ];
}

function customTable(
  columns: DetailColumn[],
  rows: Array<Record<string, unknown>>,
): CustomTableField {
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
    columns,
    presetRows: rows,
  };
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

function l1(): LedgerFunction {
  const ledger = getState().ledgers.find((item) => item.id === 'L1');
  if (!ledger) {
    throw new Error('L1 不存在');
  }
  return ledger;
}

async function publishL1CustomTable(): Promise<void> {
  const data = await ledgerService.openWorkbench({
    mode: 'edit',
    ledgerId: 'L1',
  });
  const snapshot = deepClone(data.snapshot);
  const field = customTable(baseColumns(), presetRows());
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

async function republishL1Columns(columns: DetailColumn[]): Promise<void> {
  const data = await ledgerService.openWorkbench({
    mode: 'edit',
    ledgerId: 'L1',
  });
  const snapshot = deepClone(data.snapshot);
  const field = snapshot.form.fields[TABLE];
  if (!field || field.type !== 'customTable') {
    throw new Error('找不到自定义表格字段');
  }
  field.columns = columns;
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
  const saved = await ledgerService.saveRecord({
    ledgerId: 'L1',
    values: createValues(),
    terminal: 'web',
  });
  const rows = await ledgerService.listDetailRows(saved.id, TABLE);
  return { record: saved, rows };
}

beforeEach(() => {
  __resetStoreForTest();
  updateState((draft) => {
    draft.demo.currentUserId = 'u-zhangsan';
  });
});

describe('saveRecord 初始化明细（PRD 5.6）', () => {
  it('新增记录时按正式版模板生成 2 条明细', async () => {
    await publishL1CustomTable();
    const { record, rows } = await createRecordWithDetails();
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.order)).toEqual([0, 1]);
    expect(rows[0]).toMatchObject({
      recordId: record.id,
      fieldId: TABLE,
      deleted: false,
      cells: { [COL_ITEM]: '出口压力', [COL_STD]: 0.6 },
    });
    expect(rows[1].cells).toEqual({ [COL_ITEM]: '电机温度', [COL_STD]: 75 });
  });

  it('initDetailRows 注入失败：返回 5.6 文案，记录、明细与记录 ID 序列都不变', async () => {
    await publishL1CustomTable();
    const before = {
      records: getState().records.length,
      details: getState().detailRows.length,
      recordId: getState().sequences.recordId,
    };
    const rule: FaultRule = {
      id: 'fault-init-detail',
      op: 'initDetailRows',
      mode: 'fail',
      message: '注入失败',
      once: true,
    };
    await ledgerService.demoSetFaults([rule]);
    const error = await capture(
      ledgerService.saveRecord({
        ledgerId: 'L1',
        values: createValues(),
        terminal: 'web',
      }),
    );
    expect(error.code).toBe('FAILED');
    expect(error.message).toBe('明细初始化失败，本条记录未创建，请重新保存。');
    expect(getState().records.length).toBe(before.records);
    expect(getState().detailRows.length).toBe(before.details);
    expect(getState().sequences.recordId).toBe(before.recordId);

    // 重试成功只生成一条主记录和 2 条明细。
    const saved = await ledgerService.saveRecord({
      ledgerId: 'L1',
      values: createValues(),
      terminal: 'web',
    });
    expect(saved.id).toBe(String(before.recordId + 1));
    expect(
      getState().detailRows.filter((row) => row.recordId === saved.id),
    ).toHaveLength(2);
  });
});

describe('saveDetailRows / listDetailRows（PRD 5.6）', () => {
  it('新增、修改、逻辑删除各一行后列表正确，且主记录系统字段不变', async () => {
    await publishL1CustomTable();
    const { record, rows } = await createRecordWithDetails();
    expect(rows).toHaveLength(2);
    const beforeRecord = deepClone(
      getState().records.find((item) => item.id === record.id),
    );

    const modified: DetailRow = {
      ...rows[0],
      cells: {
        ...rows[0].cells,
        [COL_STD]: 0.8,
        [COL_RESULT]: {
          sourceId: 'src-equip-status',
          id: 'oi-es-normal',
          label: '正常',
        },
      },
    };
    const added: DetailRow = {
      id: 'client-new-row',
      recordId: record.id,
      fieldId: TABLE,
      cells: { [COL_ITEM]: '油位', [COL_STD]: 42 },
      order: 1,
      deleted: false,
      updatedAt: rows[1].updatedAt,
    };

    const saved = await ledgerService.saveDetailRows({
      recordId: record.id,
      fieldId: TABLE,
      rows: [modified, added],
    });
    expect(saved).toHaveLength(2);
    expect(saved[0].id).toBe(rows[0].id);
    expect(saved[0].cells[COL_STD]).toBe(0.8);
    expect(saved[0].order).toBe(0);
    expect(saved[1].id).toMatch(/^detail-\d+$/);
    expect(saved[1].order).toBe(1);

    const deletedRow = getState().detailRows.find(
      (row) => row.id === rows[1].id,
    );
    expect(deletedRow?.deleted).toBe(true);

    const listed = await ledgerService.listDetailRows(record.id, TABLE);
    expect(listed.map((row) => row.id)).toEqual([rows[0].id, saved[1].id]);

    const afterRecord = getState().records.find(
      (item) => item.id === record.id,
    );
    expect(afterRecord?.sys.updateTime).toBe(beforeRecord?.sys.updateTime);
    expect(afterRecord?.sys.version).toBe(beforeRecord?.sys.version);
    expect(afterRecord?.rev).toBe(beforeRecord?.rev);
  });

  it('明细校验失败：VALIDATION，issue target 为「行:列」', async () => {
    await publishL1CustomTable();
    const { record, rows } = await createRecordWithDetails();
    const error = await capture(
      ledgerService.saveDetailRows({
        recordId: record.id,
        fieldId: TABLE,
        rows: [{ ...rows[0], cells: { [COL_ITEM]: '  ' } }],
      }),
    );
    expect(error.code).toBe('VALIDATION');
    expect(error.issues).toEqual([
      { target: `${rows[0].id}:${COL_ITEM}`, message: '检查项目：请填写' },
    ]);
  });

  it('主记录已删除：读取 NOT_FOUND「记录已删除」，保存 NOT_FOUND 主记录文案', async () => {
    await publishL1CustomTable();
    const { record, rows } = await createRecordWithDetails();
    await ledgerService.deleteRecord('L1', record.id);
    const readError = await capture(
      ledgerService.listDetailRows(record.id, TABLE),
    );
    expect(readError.code).toBe('NOT_FOUND');
    expect(readError.message).toBe('记录已删除');

    const saveError = await capture(
      ledgerService.saveDetailRows({
        recordId: record.id,
        fieldId: TABLE,
        rows,
      }),
    );
    expect(saveError.code).toBe('NOT_FOUND');
    expect(saveError.message).toBe('主记录已删除，无法保存明细');
  });

  it('无编辑权限：王五保存返回 FORBIDDEN，读取只读可用', async () => {
    await publishL1CustomTable();
    await createRecordWithDetails();
    const wangwuRecord = getState().records.find(
      (record) => record.sys.createBy === 'u-wangwu',
    );
    if (!wangwuRecord) {
      throw new Error('缺少王五创建的记录');
    }
    await ledgerService.demoSwitchUser('u-wangwu');
    const rows = await ledgerService.listDetailRows(wangwuRecord.id, TABLE);
    expect(rows).toEqual([]);
    const error = await capture(
      ledgerService.saveDetailRows({
        recordId: wangwuRecord.id,
        fieldId: TABLE,
        rows: [],
      }),
    );
    expect(error.code).toBe('FORBIDDEN');
    expect(error.message).toBe('当前无权保存此明细，请核对权限');
  });

  it('主记录处于数据范围外：读取返回 FORBIDDEN', async () => {
    await publishL1CustomTable();
    const { record } = await createRecordWithDetails();
    await ledgerService.demoSwitchUser('u-wangwu');
    const error = await capture(ledgerService.listDetailRows(record.id, TABLE));
    expect(error.code).toBe('FORBIDDEN');
    expect(error.message).toBe('当前无权执行此操作，请返回并刷新列表');
  });
});

describe('表头改版与历史明细（PRD 5.6）', () => {
  it('移除列后旧行值仍在数据里，新增列在旧行中为空', async () => {
    await publishL1CustomTable();
    const { record } = await createRecordWithDetails();
    const before = await ledgerService.listDetailRows(record.id, TABLE);
    expect(before[0].cells[COL_RESULT]).toMatchObject({ id: 'oi-es-normal' });

    const nextColumns = baseColumns().map((item) =>
      item.id === COL_RESULT ? { ...item, removed: true } : item,
    );
    nextColumns.push(column(COL_EXTRA, { name: '新增列' }));
    await republishL1Columns(nextColumns);

    const after = await ledgerService.listDetailRows(record.id, TABLE);
    expect(after).toHaveLength(2);
    expect(after[0].cells[COL_ITEM]).toBe('出口压力');
    // 移除列只隐藏、保值（PRD 5.6）。
    expect(after[0].cells[COL_RESULT]).toMatchObject({
      id: 'oi-es-normal',
      label: '正常',
    });
    // 新增列在旧行中为空。
    expect(after[0].cells).not.toHaveProperty(COL_EXTRA);
  });
});
