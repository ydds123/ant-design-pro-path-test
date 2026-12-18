import { deepClone } from '../../clone';
import { SYSTEM_FIELDS } from '../../constants';
import { createSeedState } from '../../seed';
import type {
  ConfigSnapshot,
  FieldConfig,
  FieldRef,
  FormConfig,
  ListConfig,
} from '../../types';
import {
  applyColumnSelection,
  isColumnSourceValid,
  listCandidates,
  normalizeSort,
  refKey,
  sortCandidates,
} from '../listColumns';

const L1_NAME = 'fld-l1-name';
const L1_AREA = 'fld-l1-area';
const L1_CYCLE = 'fld-l1-cycle';
const L1_START = 'fld-l1-start';
const L1_NOTE = 'fld-l1-note';

function l1Snapshot(): ConfigSnapshot {
  const ledger = createSeedState().ledgers.find((item) => item.id === 'L1');
  const version = ledger?.versions.find((item) => item.version === 2);
  if (!version) {
    throw new Error('种子缺少 L1 的 V2 版本');
  }
  return deepClone(version.snapshot);
}

function refName(ref: FieldRef): string {
  return ref.kind === 'system' ? `sys:${ref.key}` : `f:${ref.fieldId}`;
}

interface FieldBaseValues {
  id: string;
  name: string;
}

/** 测试用字段公共属性：默认可加入列表且已建列。 */
function baseField({ id, name }: FieldBaseValues) {
  return {
    id,
    name,
    status: 'enabled' as const,
    pendingDelete: false,
    removedFromCanvas: false,
    required: false,
    widthRatio: 50 as const,
    tipHtml: '',
    createdAt: '2026-01-01 00:00:00',
    binding: {
      kind: 'column' as const,
      column: `f_${id}`,
      columnStatus: 'ready' as const,
    },
  };
}

/** 构造只含一个分组的表单，附带各类不可加入列表的字段。 */
function extendedForm(): FormConfig {
  const fields: Record<string, FieldConfig> = {
    'f-ok': {
      ...baseField({ id: 'f-ok', name: '正常文本' }),
      type: 'text',
      maxLength: 32,
      defaultValue: '',
      unique: false,
    },
    'f-rich': {
      ...baseField({ id: 'f-rich', name: '富文本说明' }),
      type: 'richText',
    },
    'f-map': {
      ...baseField({ id: 'f-map', name: '位置标点' }),
      type: 'map',
      enablePoint: true,
      enableArea: false,
    },
    'f-table': {
      ...baseField({ id: 'f-table', name: '明细表格' }),
      type: 'customTable',
      columns: [],
      presetRows: [],
    },
    'f-serial': {
      ...baseField({ id: 'f-serial', name: '单据编号' }),
      type: 'serialNo',
      prefix: '',
      suffix: '',
      vars: ['Y'],
      ruleSource: 'createTime',
    },
    'f-deleted': {
      ...baseField({ id: 'f-deleted', name: '待删除字段' }),
      type: 'text',
      pendingDelete: true,
      maxLength: 32,
      defaultValue: '',
      unique: false,
    },
    'f-disabled': {
      ...baseField({ id: 'f-disabled', name: '停用字段' }),
      type: 'text',
      status: 'disabled',
      maxLength: 32,
      defaultValue: '',
      unique: false,
    },
    'f-pending': {
      ...baseField({ id: 'f-pending', name: '未建列字段' }),
      type: 'text',
      binding: { kind: 'column', column: 'f_pending', columnStatus: 'pending' },
      maxLength: 32,
      defaultValue: '',
      unique: false,
    },
  };
  return {
    canvas: [
      {
        kind: 'group',
        id: 'grp-extended',
        name: '扩展分组',
        fieldIds: Object.keys(fields),
      },
    ],
    fields,
  };
}

describe('列表候选与增删列（PRD 3.4、2.6、2.7）', () => {
  it('1. L1 的 V2 表单：系统组 12 项按 2.6 顺序，表单组为基本信息下的 5 个已建列字段', () => {
    const form = l1Snapshot().form;
    const candidates = listCandidates(form);
    const system = candidates.filter(
      (candidate) => candidate.group.kind === 'system',
    );
    expect(system).toHaveLength(12);
    expect(system.map((candidate) => refName(candidate.ref))).toEqual(
      SYSTEM_FIELDS.map((meta) => `sys:${meta.key}`),
    );
    expect(system.map((candidate) => candidate.name)).toEqual([
      '记录 ID',
      '创建部门',
      '创建人',
      '修改部门',
      '修改人',
      '创建时间',
      '最近编辑时间',
      '业务编号',
      '流程状态',
      '当前节点',
      '当前办理人',
      '数据版本',
    ]);
    expect(system.every((candidate) => candidate.state === 'available')).toBe(
      true,
    );
    expect(
      system.every((candidate) => candidate.typeLabel === '系统字段'),
    ).toBe(true);

    const formGroup = candidates.filter(
      (candidate) => candidate.group.kind === 'form',
    );
    expect(formGroup.map((candidate) => candidate.name)).toEqual([
      '巡检点名称',
      '所属区域',
      '巡检周期',
      '启用日期',
      '备注',
    ]);
    expect(
      formGroup.every(
        (candidate) =>
          candidate.group.kind === 'form' &&
          candidate.group.groupName === '基本信息',
      ),
    ).toBe(true);
    expect(
      formGroup.every((candidate) => candidate.state === 'available'),
    ).toBe(true);
    expect(formGroup.map((candidate) => candidate.typeLabel)).toEqual([
      '单行文本',
      '选择器',
      '选择器',
      '日期时间',
      '多行文本',
    ]);
    // 画布上的系统字段「最近更新时间」不出现在表单组。
    expect(
      formGroup.some((candidate) => candidate.name === '最近更新时间'),
    ).toBe(false);
  });

  it('2. 富文本、地图标点、自定义表格、待删除字段都不在表单组；单据编号可作为列；停用与未建列各有状态', () => {
    const form = extendedForm();
    const candidates = listCandidates(form);
    const formGroup = candidates.filter(
      (candidate) => candidate.group.kind === 'form',
    );
    const names = formGroup.map((candidate) => candidate.name);
    expect(names).toEqual(['正常文本', '单据编号', '停用字段', '未建列字段']);
    expect(names).not.toContain('富文本说明');
    expect(names).not.toContain('位置标点');
    expect(names).not.toContain('明细表格');
    expect(names).not.toContain('待删除字段');
    expect(names).toContain('单据编号');

    const stateOf = (name: string) =>
      formGroup.find((candidate) => candidate.name === name)?.state;
    expect(stateOf('停用字段')).toBe('disabled');
    expect(stateOf('未建列字段')).toBe('noColumn');
    expect(stateOf('正常文本')).toBe('available');

    expect(isColumnSourceValid({ kind: 'field', fieldId: 'f-ok' }, form)).toBe(
      true,
    );
    expect(
      isColumnSourceValid({ kind: 'field', fieldId: 'f-disabled' }, form),
    ).toBe(false);
    expect(
      isColumnSourceValid({ kind: 'field', fieldId: 'f-pending' }, form),
    ).toBe(false);
    expect(
      isColumnSourceValid({ kind: 'field', fieldId: 'f-deleted' }, form),
    ).toBe(false);
    expect(
      isColumnSourceValid({ kind: 'field', fieldId: 'f-none' }, form),
    ).toBe(false);
    expect(isColumnSourceValid({ kind: 'system', key: 'version' }, form)).toBe(
      true,
    );
  });

  it('3. applyColumnSelection 保留原列设置、追加默认值、删除未勾选列、版本为副标题、31 个抛错', () => {
    const form = l1Snapshot().form;
    const list = l1Snapshot().list;
    list.columns = list.columns.slice(0, 5).map((column, index) => {
      if (index === 0) {
        return { ...column, width: 240 };
      }
      if (index === 1) {
        return { ...column, appStyle: 'hidden' as const };
      }
      return column;
    });

    const selected: FieldRef[] = [
      { kind: 'field', fieldId: L1_NAME },
      { kind: 'field', fieldId: L1_AREA },
      { kind: 'field', fieldId: L1_NOTE },
      { kind: 'system', key: 'version' },
    ];
    const next = applyColumnSelection(list, selected, form);
    expect(next.columns.map((column) => refKey(column.ref))).toEqual([
      `f:${L1_NAME}`,
      `f:${L1_AREA}`,
      `f:${L1_NOTE}`,
      'sys:version',
    ]);
    // 保留的列：列宽与 APP 样式不变。
    expect(next.columns[0].width).toBe(240);
    expect(next.columns[1].appStyle).toBe('hidden');
    // 新增的列：宽 160、APP 不展示。
    expect(next.columns[2].width).toBe(160);
    expect(next.columns[2].appStyle).toBe('hidden');
    // 「版本」新增时默认为副标题。
    expect(next.columns[3].appStyle).toBe('subtitle');
    // 取消勾选的列被删除。
    expect(next.columns.map((column) => refKey(column.ref))).not.toContain(
      `f:${L1_CYCLE}`,
    );

    // 31 列兜底：选中 32 个字段时抛错。
    const wideFields: Record<string, FieldConfig> = {};
    const fieldIds: string[] = [];
    for (let index = 0; index < 20; index += 1) {
      const id = `f-wide-${index}`;
      fieldIds.push(id);
      wideFields[id] = {
        ...baseField({ id, name: `宽字段${index}` }),
        type: 'text',
        maxLength: 32,
        defaultValue: '',
        unique: false,
      };
    }
    const wideForm: FormConfig = {
      canvas: [{ kind: 'group', id: 'grp-wide', name: '宽字段', fieldIds }],
      fields: wideFields,
    };
    const allRefs = listCandidates(wideForm).map((candidate) => candidate.ref);
    expect(allRefs.length).toBe(12 + 20);
    const emptyList: ListConfig = { ...l1Snapshot().list, columns: [] };
    expect(() => applyColumnSelection(emptyList, allRefs, wideForm)).toThrow();
  });

  it('4. 删除作为默认排序的日期列后，normalizeSort 回退到最近更新时间降序', () => {
    const form = l1Snapshot().form;
    const list = l1Snapshot().list;
    list.defaultSort = {
      ref: { kind: 'field', fieldId: L1_START },
      order: 'asc',
    };
    const before = normalizeSort(list, form);
    expect(before.changed).toBe(false);
    expect(before.list.defaultSort.order).toBe('asc');

    const removed = {
      ...before.list,
      columns: before.list.columns.filter(
        (column) => refKey(column.ref) !== `f:${L1_START}`,
      ),
    };
    const after = normalizeSort(removed, form);
    expect(after.changed).toBe(true);
    expect(after.list.defaultSort).toEqual({
      ref: { kind: 'system', key: 'updateTime' },
      order: 'desc',
    });
  });

  it('5. sortCandidates 先两项系统时间，再是已加入列表的表单日期字段', () => {
    const snapshot = l1Snapshot();
    const candidates = sortCandidates(snapshot.list, snapshot.form);
    expect(candidates.slice(0, 2)).toEqual([
      { kind: 'system', key: 'updateTime' },
      { kind: 'system', key: 'createTime' },
    ]);
    expect(candidates[2]).toEqual({ kind: 'field', fieldId: L1_START });
    expect(candidates).toHaveLength(3);

    // 未加入列表的日期字段不出现。
    const extraForm: FormConfig = deepClone(snapshot.form);
    const group = extraForm.canvas[0];
    if (group.kind !== 'group') {
      throw new Error('种子表单的第一个画布节点应为分组');
    }
    extraForm.fields['f-extra-date'] = {
      ...baseField({ id: 'f-extra-date', name: '额外日期' }),
      type: 'datetime',
      format: 'datetime',
      range: { min: null, max: null },
      rangeMessage: '',
      defaultValue: null,
      valueDefault: { mode: 'manual', nodeId: null },
    };
    group.fieldIds.push('f-extra-date');
    expect(
      sortCandidates(snapshot.list, extraForm).some(
        (ref) => ref.kind === 'field' && ref.fieldId === 'f-extra-date',
      ),
    ).toBe(false);
  });

  it('5b. sortCandidates 已加入列表的表单日期字段按画布顺序排列，与列表列序无关', () => {
    const snapshot = l1Snapshot();
    const form = snapshot.form;
    const dateField = (id: string, name: string) => ({
      ...baseField({ id, name }),
      type: 'datetime' as const,
      format: 'datetime' as const,
      range: { min: null, max: null },
      rangeMessage: '',
      defaultValue: null,
      valueDefault: { mode: 'manual' as const, nodeId: null },
    });
    form.fields['f-early'] = dateField('f-early', '更早日期');
    form.fields['f-late'] = dateField('f-late', '更晚日期');
    const group = form.canvas[0];
    if (group.kind !== 'group') {
      throw new Error('种子表单的第一个画布节点应为分组');
    }
    const startIndex = group.fieldIds.indexOf(L1_START);
    group.fieldIds.splice(startIndex, 0, 'f-early');
    group.fieldIds.splice(startIndex + 2, 0, 'f-late');

    // 列表列顺序故意与画布顺序相反。
    const listedDate = (fieldId: string) => ({
      ref: { kind: 'field' as const, fieldId },
      width: 160,
      filterable: false,
      appStyle: 'hidden' as const,
    });
    snapshot.list.columns = [
      ...snapshot.list.columns,
      listedDate('f-late'),
      listedDate('f-early'),
    ];

    const candidates = sortCandidates(snapshot.list, form);
    expect(candidates.slice(2)).toEqual([
      { kind: 'field', fieldId: 'f-early' },
      { kind: 'field', fieldId: L1_START },
      { kind: 'field', fieldId: 'f-late' },
    ]);
  });
});
