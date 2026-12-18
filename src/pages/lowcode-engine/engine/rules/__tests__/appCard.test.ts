import type {
  FormConfig,
  ListColumn,
  ListConfig,
  PlatformMenu,
  TextField,
} from '../../types';
import { appCardColumns, appHomeGroups, appLedgerCode } from '../appCard';

function textField(
  id: string,
  name: string,
  overrides: Partial<TextField> = {},
): TextField {
  return {
    id,
    type: 'text',
    name,
    status: 'enabled',
    pendingDelete: false,
    removedFromCanvas: false,
    required: false,
    widthRatio: 50,
    tipHtml: '',
    createdAt: '2026-01-01 00:00:00',
    binding: { kind: 'column', column: `f_${id}`, columnStatus: 'ready' },
    maxLength: 32,
    defaultValue: '',
    unique: false,
    ...overrides,
  };
}

function formOf(fields: FormConfig['fields'], fieldIds: string[]): FormConfig {
  return {
    canvas: [{ kind: 'group', id: 'grp-1', name: '基本信息', fieldIds }],
    fields,
  };
}

function listOf(columns: ListColumn[]): ListConfig {
  return {
    columns,
    rowOpsWidth: 160,
    pageSize: 50,
    fixFirstColumn: true,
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
  };
}

function l1Form(): FormConfig {
  return formOf(
    {
      'fld-name': textField('fld-name', '巡检点名称'),
      'fld-area': textField('fld-area', '所属区域'),
      'fld-start': textField('fld-start', '启用日期'),
    },
    ['fld-name', 'fld-area', 'fld-start'],
  );
}

function l1List(): ListConfig {
  return listOf([
    {
      ref: { kind: 'field', fieldId: 'fld-name' },
      width: 160,
      filterable: false,
      appStyle: 'title',
    },
    {
      ref: { kind: 'field', fieldId: 'fld-area' },
      width: 160,
      filterable: false,
      appStyle: 'subtitle',
    },
    {
      ref: { kind: 'system', key: 'version' },
      width: 160,
      filterable: false,
      appStyle: 'subtitle',
    },
    {
      ref: { kind: 'field', fieldId: 'fld-start' },
      width: 160,
      filterable: false,
      appStyle: 'hidden',
    },
  ]);
}

describe('APP 卡片主副标题（PRD 4.2、3.4）', () => {
  it('主标题为巡检点名称，副标题按列序且包含「版本」', () => {
    const { title, subtitles } = appCardColumns(l1List(), l1Form());
    expect(title?.ref).toEqual({ kind: 'field', fieldId: 'fld-name' });
    expect(subtitles.map((column) => column.ref)).toEqual([
      { kind: 'field', fieldId: 'fld-area' },
      { kind: 'system', key: 'version' },
    ]);
  });

  it('主标题字段停用后 title 为 null，副标题跳过停用来源', () => {
    const form = l1Form();
    form.fields['fld-name'] = textField('fld-name', '巡检点名称', {
      status: 'disabled',
    });
    form.fields['fld-area'] = textField('fld-area', '所属区域', {
      status: 'disabled',
    });
    const { title, subtitles } = appCardColumns(l1List(), form);
    expect(title).toBeNull();
    expect(subtitles.map((column) => column.ref)).toEqual([
      { kind: 'system', key: 'version' },
    ]);
  });

  it('版本列即使被标为主标题也不会作为卡片主标题', () => {
    const list = l1List();
    list.columns = list.columns.map((column) => ({
      ...column,
      appStyle:
        column.ref.kind === 'system' && column.ref.key === 'version'
          ? 'title'
          : 'hidden',
    }));
    const { title, subtitles } = appCardColumns(list, l1Form());
    expect(title).toBeNull();
    expect(subtitles).toEqual([]);
  });

  it('appStyle=hidden 的列不出现在副标题里', () => {
    const { subtitles } = appCardColumns(l1List(), l1Form());
    const keys = subtitles.map((column) =>
      column.ref.kind === 'system'
        ? `sys:${column.ref.key}`
        : `f:${column.ref.fieldId}`,
    );
    expect(keys).not.toContain('f:fld-start');
  });
});

function menu(overrides: Partial<PlatformMenu>): PlatformMenu {
  return {
    id: 'menu',
    terminal: 'app',
    parentId: null,
    name: '菜单',
    order: 10,
    kind: 'menu',
    status: 'normal',
    maintainedBy: 'engine',
    allowChildLedger: true,
    ...overrides,
  };
}

describe('APP 首页入口（PRD 4.2）', () => {
  const inspectDirectory = menu({
    id: 'a-inspect',
    name: '智能巡检',
    order: 30,
    kind: 'directory',
    maintainedBy: 'hardcoded',
  });
  const ledgerMenu = menu({
    id: 'a-inspect-ledger',
    parentId: 'a-inspect',
    name: '巡检点台账',
    order: 20,
    icon: 'ScheduleOutlined',
    ledgerId: 'L1',
  });
  const viewButton = menu({
    id: 'a-inspect-ledger-view',
    parentId: 'a-inspect-ledger',
    name: '巡检点台账-查看',
    kind: 'button',
    allowChildLedger: false,
    permKey: 'ledger:LDG0001:app:view',
  });
  const hardcodedMenu = menu({
    id: 'a-inspect-task',
    parentId: 'a-inspect',
    name: '巡检任务管理',
    kind: 'menu',
    maintainedBy: 'hardcoded',
  });

  it('从 APP 按钮权限项解析台账功能编码', () => {
    expect(appLedgerCode(ledgerMenu, [ledgerMenu, viewButton])).toBe('LDG0001');
  });

  it('没有按钮权限项时用新注册菜单 id 兜底', () => {
    const registered = menu({ id: 'a-ledger-LDG0007', name: '设备点检' });
    expect(appLedgerCode(registered, [registered])).toBe('LDG0007');
  });

  it('按上级菜单分组，只保留引擎注册的台账菜单', () => {
    const groups = appHomeGroups(
      [inspectDirectory, ledgerMenu, hardcodedMenu],
      [ledgerMenu, viewButton, hardcodedMenu],
    );
    expect(groups).toHaveLength(1);
    expect(groups[0].name).toBe('智能巡检');
    expect(groups[0].items.map((item) => item.menu.id)).toEqual([
      'a-inspect-ledger',
    ]);
    expect(groups[0].items[0].code).toBe('LDG0001');
    expect(groups[0].items[0].menu.icon).toBe('ScheduleOutlined');
  });
});
