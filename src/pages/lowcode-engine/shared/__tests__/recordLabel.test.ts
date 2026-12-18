import type { DisplayCtx } from '../../engine/rules/fieldDisplay';
import type { LedgerRecord, TextField } from '../../engine/types';
import { type LabelSource, labelOfId, recordLabel } from '../recordLabel';

const CTX: DisplayCtx = { users: [], depts: [], currentVersion: 1 };

const FIELD: TextField = {
  id: 'fld-name',
  type: 'text',
  name: '设备名称',
  status: 'enabled',
  pendingDelete: false,
  removedFromCanvas: false,
  required: true,
  widthRatio: 50,
  tipHtml: '',
  createdAt: '2026-01-01 00:00:00',
  binding: { kind: 'column', column: 'f_name', columnStatus: 'ready' },
  maxLength: 32,
  defaultValue: '',
  unique: false,
};

const SOURCE: LabelSource = {
  form: {
    canvas: [
      { kind: 'group', id: 'grp-1', name: '基本信息', fieldIds: [FIELD.id] },
    ],
    fields: { [FIELD.id]: FIELD },
  },
  list: {
    columns: [
      {
        ref: { kind: 'field', fieldId: FIELD.id },
        width: 160,
        filterable: false,
        appStyle: 'title',
      },
    ],
    rowOpsWidth: 160,
    pageSize: 50,
    fixFirstColumn: true,
    defaultSort: { ref: { kind: 'system', key: 'updateTime' }, order: 'desc' },
    toolbarOps: [],
    rowOps: [],
    batchWhitelist: { web: [], app: [] },
    category: null,
  },
};

function record(
  id: string,
  businessNo: string | null,
  name: string,
): LedgerRecord {
  return {
    id,
    ledgerId: 'L1',
    values: { [FIELD.id]: name },
    sys: {
      createDeptId: 'd1',
      createBy: 'u1',
      updateDeptId: 'd1',
      updateBy: 'u1',
      createTime: '2026-01-01 00:00:00',
      updateTime: '2026-01-01 00:00:00',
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

describe('批量对象标识（R2-C R-20、R-21）', () => {
  it('优先业务编号', () => {
    expect(recordLabel(record('10001', 'XJ-001', '空压机A'), SOURCE, CTX)).toBe(
      'XJ-001',
    );
  });

  it('没有业务编号时用列表首列的值', () => {
    expect(recordLabel(record('10002', null, '空压机B'), SOURCE, CTX)).toBe(
      '空压机B',
    );
  });

  it('结果项把业务标识放在前面，记录 ID 只作补充', () => {
    const records = [record('10001', 'XJ-001', '空压机A')];
    const text = labelOfId('10001', records, SOURCE, CTX);
    expect(text.startsWith('XJ-001')).toBe(true);
    expect(text).toContain('10001');
  });

  it('找不到对象时回退到记录 ID', () => {
    expect(labelOfId('10009', [], SOURCE, CTX)).toBe('记录 ID：10009');
  });
});
