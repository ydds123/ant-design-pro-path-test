import { SYSTEM_FIELDS } from '../../../engine/constants';
import type {
  FieldConfig,
  FieldRef,
  FormConfig,
  SystemFieldKey,
} from '../../../engine/types';
import type { FilterKind } from '../filterSpec';
import { filterSpecOf } from '../filterSpec';

function baseField(id: string, name: string) {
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

function buildForm(): FormConfig {
  const fields: Record<string, FieldConfig> = {
    'f-text': {
      ...baseField('f-text', '巡检点名称'),
      type: 'text',
      maxLength: 32,
      defaultValue: '',
      unique: false,
    },
    'f-textarea': {
      ...baseField('f-textarea', '备注'),
      type: 'textarea',
      maxLength: 512,
      defaultValue: '',
      unique: false,
    },
    'f-number': {
      ...baseField('f-number', '温度'),
      type: 'number',
      intDigits: 10,
      unit: '℃',
      allowDecimal: true,
      allowNegative: true,
      defaultValue: null,
    },
    'f-date': {
      ...baseField('f-date', '启用日期'),
      type: 'datetime',
      format: 'date',
      range: { min: null, max: null },
      rangeMessage: '',
      defaultValue: null,
      valueDefault: { mode: 'manual', nodeId: null },
    },
    'f-datetime': {
      ...baseField('f-datetime', '检查时刻'),
      type: 'datetime',
      format: 'datetime',
      range: { min: null, max: null },
      rangeMessage: '',
      defaultValue: null,
      valueDefault: { mode: 'manual', nodeId: null },
    },
    'f-select': {
      ...baseField('f-select', '所属区域'),
      type: 'select',
      sourceType: 'dict',
      sourceId: 'src-area',
      customOptions: [],
      personRange: null,
      deptRange: null,
      selectMode: 'single',
      defaultOptionIds: [],
      conditionalDefaults: [],
      logicRules: [],
      optionRules: [],
      valueDefault: { mode: 'manual', nodeId: null },
    },
    'f-category': {
      ...baseField('f-category', '分类'),
      type: 'categoryTree',
      nodes: [],
      defaultOptionIds: [],
      conditionalDefaults: [],
      requiredLockedByCategory: false,
      requiredBeforeLock: false,
    },
    'f-attachment': {
      ...baseField('f-attachment', '现场照片'),
      type: 'attachment',
      maxCount: 10,
      accept: [],
      forcePhoto: false,
      displayImages: true,
    },
    'f-richtext': {
      ...baseField('f-richtext', '说明'),
      type: 'richText',
    },
  };
  return {
    canvas: [
      {
        kind: 'group',
        id: 'grp-filter',
        name: '基本信息',
        fieldIds: Object.keys(fields),
      },
    ],
    fields,
  };
}

const SYSTEM_CASES: Record<
  SystemFieldKey,
  { kind: FilterKind; placeholder: string | [string, string] }
> = {
  id: { kind: 'exactText', placeholder: '请输入完整记录 ID' },
  createDept: { kind: 'dept', placeholder: '请选择创建部门' },
  createBy: { kind: 'user', placeholder: '请选择创建人' },
  updateDept: { kind: 'dept', placeholder: '请选择修改部门' },
  updateBy: { kind: 'user', placeholder: '请选择修改人' },
  createTime: {
    kind: 'dateTimeRange',
    placeholder: ['开始时间', '结束时间'],
  },
  updateTime: {
    kind: 'dateTimeRange',
    placeholder: ['开始时间', '结束时间'],
  },
  businessNo: { kind: 'containsText', placeholder: '请输入全部或部分编号' },
  status: { kind: 'enum', placeholder: '请选择流程状态' },
  taskNodeName: {
    kind: 'containsText',
    placeholder: '请输入当前节点关键词',
  },
  taskAssignee: { kind: 'user', placeholder: '请选择当前办理人' },
  version: { kind: 'none', placeholder: '' },
};

describe('字段 → 筛选控件规格（PRD 2.7）', () => {
  it('6. 系统字段逐行匹配映射表，标签取 2.6 的字段名称（v2.5 统一为流程状态/当前节点）', () => {
    const form = buildForm();
    for (const meta of SYSTEM_FIELDS) {
      const expected = SYSTEM_CASES[meta.key];
      const spec = filterSpecOf({ kind: 'system', key: meta.key }, form);
      expect(spec).toEqual({
        kind: expected.kind,
        label: meta.label,
        placeholder: expected.placeholder,
      });
    }
  });

  it('6. 业务字段逐行匹配映射表，{字段名称} 替换为字段名称', () => {
    const form = buildForm();
    expect(filterSpecOf({ kind: 'field', fieldId: 'f-text' }, form)).toEqual({
      kind: 'containsText',
      label: '巡检点名称',
      placeholder: '请输入巡检点名称关键词',
    });
    expect(
      filterSpecOf({ kind: 'field', fieldId: 'f-textarea' }, form),
    ).toEqual({
      kind: 'containsText',
      label: '备注',
      placeholder: '请输入备注关键词',
    });
    expect(filterSpecOf({ kind: 'field', fieldId: 'f-number' }, form)).toEqual({
      kind: 'numberRange',
      label: '温度',
      placeholder: ['请输入最小值', '请输入最大值'],
    });
    // 年月日与年月日时分用不同控件与引导文案。
    expect(filterSpecOf({ kind: 'field', fieldId: 'f-date' }, form)).toEqual({
      kind: 'dateRange',
      label: '启用日期',
      placeholder: ['开始日期', '结束日期'],
    });
    expect(
      filterSpecOf({ kind: 'field', fieldId: 'f-datetime' }, form),
    ).toEqual({
      kind: 'dateTimeRange',
      label: '检查时刻',
      placeholder: ['开始时间', '结束时间'],
    });
    expect(filterSpecOf({ kind: 'field', fieldId: 'f-select' }, form)).toEqual({
      kind: 'options',
      label: '所属区域',
      placeholder: '请选择所属区域',
      fieldId: 'f-select',
    });
    expect(
      filterSpecOf({ kind: 'field', fieldId: 'f-category' }, form),
    ).toEqual({
      kind: 'options',
      label: '分类',
      placeholder: '请选择分类',
      fieldId: 'f-category',
    });
    // 附件为文本框，按文件名包含关键字匹配。
    expect(
      filterSpecOf({ kind: 'field', fieldId: 'f-attachment' }, form),
    ).toEqual({
      kind: 'containsText',
      label: '现场照片',
      placeholder: '请输入现场照片关键词',
    });
    // 富文本没有筛选控件。
    expect(
      filterSpecOf({ kind: 'field', fieldId: 'f-richtext' }, form).kind,
    ).toBe('none');
  });

  it('6. 字段不存在时返回无筛选控件，避免页面崩溃', () => {
    const form = buildForm();
    const ref: FieldRef = { kind: 'field', fieldId: 'f-not-exists' };
    expect(filterSpecOf(ref, form)).toEqual({
      kind: 'none',
      label: '—',
      placeholder: '',
    });
  });
});
