import { ledgerService } from '../../service';
import { __resetStoreForTest } from '../../store';
import type { ConfigSnapshot, FieldConfig } from '../../types';
import {
  buildColumnName,
  createdTimestamp,
  hashFieldName,
  provisionColumns,
} from '../columns';
import { createField } from '../fieldFactory';

const NOW = '2026-11-10 09:10:00';

function textField(id: string, name: string, createdAt = NOW): FieldConfig {
  return createField('text', { id, name, now: createdAt });
}

function snapshotWith(fields: FieldConfig[]): ConfigSnapshot {
  const map: Record<string, FieldConfig> = {};
  for (const field of fields) {
    map[field.id] = field;
  }
  return {
    menu: {
      name: '设备管理台账',
      status: 'normal',
      supportApp: false,
      webParentId: 'w-equip-mgr',
      appParentId: null,
      webIcon: 'BuildOutlined',
      appIcon: null,
      involveApproval: false,
    },
    form: {
      canvas: [
        {
          kind: 'group',
          id: 'grp-1',
          name: '基本信息',
          fieldIds: fields.map((field) => field.id),
        },
      ],
      fields: map,
    },
    list: {
      columns: [],
      filters: [],
      pageSize: 50,
      fixFirstColumn: false,
      defaultSort: {
        ref: { kind: 'system', key: 'updateTime' },
        order: 'desc',
      },
      toolbarOps: [
        { key: 'add', enabled: true },
        { key: 'batchEdit', enabled: false },
      ],
      rowOps: [
        { key: 'view', enabled: true },
        { key: 'edit', enabled: true },
        { key: 'delete', enabled: true },
      ],
      batchWhitelist: { web: [], app: [] },
      category: null,
    },
    workflow: {
      statusSourceId: 'os-wf-status',
      actionStatus: {
        back: 'oi-wf-rejected',
        withdraw: 'oi-wf-withdrawn',
        terminate: 'oi-wf-terminated',
      },
      document: { titleFieldId: null, codeFieldId: null, deptFieldId: null },
      nodes: [],
      edges: [],
    },
  };
}

function columnOf(snapshot: ConfigSnapshot, fieldId: string): string {
  const binding = snapshot.form.fields[fieldId]?.binding;
  return binding?.kind === 'column' ? binding.column : '';
}

function statusOf(
  snapshot: ConfigSnapshot,
  fieldId: string,
): string | undefined {
  const binding = snapshot.form.fields[fieldId]?.binding;
  return binding?.kind === 'column' ? binding.columnStatus : undefined;
}

describe('建列（PRD 3.3「自定义字段命名与建列」）', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('哈希取 6 位十六进制，列名格式为 f_xxxxxx_<13 位时间戳>', () => {
    expect(hashFieldName('巡检点名称')).toMatch(/^[0-9a-f]{6}$/);
    expect(String(createdTimestamp(NOW))).toMatch(/^\d{13}$/);
    expect(buildColumnName('巡检点名称', createdTimestamp(NOW))).toMatch(
      /^f_[0-9a-f]{6}_\d{13}$/,
    );
  });

  it('11a. pending 字段生成列名并变为 ready；ready 列名不变；pendingDelete 不处理', async () => {
    const pending = textField('fld-pending', '巡检点名称');
    const ready = textField('fld-ready', '已有字段');
    ready.binding = {
      kind: 'column',
      column: 'f_abc123_1762390800000',
      columnStatus: 'ready',
    };
    const pendingDelete = textField('fld-delete', '待删除字段');
    pendingDelete.pendingDelete = true;

    const next = provisionColumns(
      snapshotWith([pending, ready, pendingDelete]),
    );

    expect(columnOf(next, 'fld-pending')).toMatch(/^f_[0-9a-f]{6}_\d{13}$/);
    expect(statusOf(next, 'fld-pending')).toBe('ready');
    expect(columnOf(next, 'fld-ready')).toBe('f_abc123_1762390800000');
    expect(statusOf(next, 'fld-delete')).toBe('pending');
    expect(columnOf(next, 'fld-delete')).toBe('');
  });

  it('11b. 同名同创建时间戳的两个字段生成不同列名', () => {
    const first = textField('fld-1', '保养周期', NOW);
    const second = textField('fld-2', '保养周期', NOW);
    const next = provisionColumns(snapshotWith([first, second]));
    const columnA = columnOf(next, 'fld-1');
    const columnB = columnOf(next, 'fld-2');
    expect(columnA).not.toBe(columnB);
    expect(columnA).toMatch(/^f_[0-9a-f]{6}_\d{13}$/);
    expect(columnB).toMatch(/^f_[0-9a-f]{6}_\d{13}$/);
  });

  it('11c. 注入 createColumn 失败（once）：第一个字段 failed，其余正常', async () => {
    await ledgerService.demoSetFaults([
      {
        id: 'fault-column',
        op: 'createColumn',
        mode: 'fail',
        message: '建列失败',
        once: true,
      },
    ]);
    const first = textField('fld-1', '字段一');
    const second = textField('fld-2', '字段二', '2026-11-10 09:11:00');
    const next = provisionColumns(snapshotWith([first, second]));

    expect(statusOf(next, 'fld-1')).toBe('failed');
    expect(columnOf(next, 'fld-1')).toBe('');
    expect(statusOf(next, 'fld-2')).toBe('ready');
    expect(columnOf(next, 'fld-2')).toMatch(/^f_[0-9a-f]{6}_\d{13}$/);
  });

  it('failed 的字段下次保存时重试成功', async () => {
    await ledgerService.demoSetFaults([
      {
        id: 'fault-column',
        op: 'createColumn',
        mode: 'fail',
        message: '建列失败',
        once: true,
      },
    ]);
    const field = textField('fld-1', '保养周期');
    const failed = provisionColumns(snapshotWith([field]));
    expect(statusOf(failed, 'fld-1')).toBe('failed');

    const retried = provisionColumns(failed);
    expect(statusOf(retried, 'fld-1')).toBe('ready');
    expect(columnOf(retried, 'fld-1')).toMatch(/^f_[0-9a-f]{6}_\d{13}$/);
  });

  it('不修改入参快照', () => {
    const field = textField('fld-1', '单行文本');
    const snapshot = snapshotWith([field]);
    const before = JSON.parse(JSON.stringify(snapshot)) as ConfigSnapshot;
    provisionColumns(snapshot);
    expect(snapshot).toEqual(before);
  });
});
