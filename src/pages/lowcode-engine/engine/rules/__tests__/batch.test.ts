import type {
  AttachmentField,
  DateTimeField,
  FieldConfig,
  FormConfig,
  NumberField,
  SystemField,
  TextField,
} from '../../types';
import {
  batchConfigCandidates,
  effectiveBatchFields,
  validateBatchValues,
} from '../batch';
import { createEmptySnapshot } from '../draftDefaults';

const BASE = {
  status: 'enabled' as const,
  pendingDelete: false,
  removedFromCanvas: false,
  required: false,
  widthRatio: 50 as const,
  tipHtml: '',
  createdAt: '2026-12-01 10:00:00',
};

interface TextOptions {
  unique?: boolean;
  columnStatus?: 'pending' | 'ready' | 'failed';
  status?: 'enabled' | 'disabled';
  pendingDelete?: boolean;
}

function textField(
  id: string,
  name: string,
  options: TextOptions = {},
): TextField {
  return {
    ...BASE,
    id,
    type: 'text',
    name,
    status: options.status ?? 'enabled',
    pendingDelete: options.pendingDelete ?? false,
    binding: {
      kind: 'column',
      column: `c_${id}`,
      columnStatus: options.columnStatus ?? 'ready',
    },
    maxLength: 32,
    defaultValue: '',
    unique: options.unique ?? false,
  };
}

function numberField(id: string, name: string): NumberField {
  return {
    ...BASE,
    id,
    type: 'number',
    name,
    binding: { kind: 'column', column: `c_${id}`, columnStatus: 'ready' },
    intDigits: 4,
    unit: '',
    allowDecimal: false,
    allowNegative: true,
    defaultValue: null,
  };
}

function dateField(
  id: string,
  name: string,
  notBeforeNow = false,
): DateTimeField {
  return {
    ...BASE,
    id,
    type: 'datetime',
    name,
    binding: { kind: 'column', column: `c_${id}`, columnStatus: 'ready' },
    format: 'date',
    range: notBeforeNow
      ? { min: { kind: 'now' }, max: null }
      : { min: null, max: null },
    rangeMessage: '',
    defaultValue: null,
    valueDefault: { mode: 'manual', nodeId: null },
  };
}

function attachmentField(
  id: string,
  name: string,
  columnStatus: 'pending' | 'ready' | 'failed' = 'ready',
): AttachmentField {
  return {
    ...BASE,
    id,
    type: 'attachment',
    name,
    binding: { kind: 'column', column: `c_${id}`, columnStatus },
    maxCount: 10,
    accept: ['PDF'],
    forcePhoto: false,
    displayImages: true,
  };
}

function systemField(id: string): SystemField {
  return {
    ...BASE,
    id,
    type: 'system',
    name: '版本',
    widthRatio: 100,
    binding: { kind: 'system', systemKey: 'version' },
    systemKey: 'version',
  };
}

describe('batchConfigCandidates（PRD 3.4）', () => {
  it('系统字段为 system；停用 disabled；唯一文本 unique；附件 unsupported；普通字段 available', () => {
    const fields: Record<string, FieldConfig> = {
      'f-text': textField('f-text', '普通文本'),
      'f-unique': textField('f-unique', '唯一文本', { unique: true }),
      'f-attach': attachmentField('f-attach', '附件'),
      'f-disabled': textField('f-disabled', '停用文本', { status: 'disabled' }),
      'f-pending': textField('f-pending', '未建列', {
        columnStatus: 'pending',
      }),
      'f-number': numberField('f-number', '数值'),
      'f-sys': systemField('f-sys'),
    };
    const form: FormConfig = {
      canvas: [
        {
          kind: 'group',
          id: 'g-basic',
          name: '基本信息',
          fieldIds: [
            'f-text',
            'f-unique',
            'f-attach',
            'f-disabled',
            'f-pending',
            'f-number',
            'f-sys',
          ],
        },
      ],
      fields,
    };

    const groups = batchConfigCandidates(form);
    expect(groups[0].group).toBe('系统默认字段');
    expect(groups[0].items).toHaveLength(12);
    expect(groups[0].items.every((item) => item.state === 'system')).toBe(true);

    const basic = groups.find((group) => group.group === '基本信息');
    expect(basic).toBeDefined();
    const stateOf = (name: string) =>
      basic?.items.find((item) => item.name === name)?.state;
    expect(stateOf('普通文本')).toBe('available');
    expect(stateOf('唯一文本')).toBe('unique');
    expect(stateOf('附件')).toBe('unsupported');
    expect(stateOf('停用文本')).toBe('disabled');
    expect(stateOf('未建列')).toBe('noColumn');
    expect(stateOf('数值')).toBe('available');
    // 拖入画布的系统字段归系统组，不在表单分组里重复出现。
    expect(stateOf('版本')).toBeUndefined();
  });
});

describe('effectiveBatchFields（PRD 5.7 第 1 条）', () => {
  function formWithFields(): FormConfig {
    return {
      canvas: [
        {
          kind: 'group',
          id: 'g1',
          name: '基本信息',
          fieldIds: ['f-a', 'f-b', 'f-c', 'f-d', 'f-e'],
        },
        { kind: 'standalone', fieldId: 'f-table' },
      ],
      fields: {
        'f-a': textField('f-a', 'A'),
        'f-b': textField('f-b', 'B', { pendingDelete: true }),
        'f-c': textField('f-c', 'C', { unique: true }),
        'f-d': textField('f-d', 'D', { status: 'disabled' }),
        'f-e': numberField('f-e', 'E'),
      },
    };
  }

  it('排除停用、唯一、待删除字段，顺序按正式表单；APP 端单独计算', () => {
    const form = formWithFields();
    const list = createEmptySnapshot(null).list;
    const webList = {
      ...list,
      batchWhitelist: { web: ['f-a', 'f-b', 'f-c', 'f-d', 'f-e'], app: [] },
    };
    expect(
      effectiveBatchFields(form, webList, 'web').map((field) => field.id),
    ).toEqual(['f-a', 'f-e']);

    const appList = {
      ...list,
      batchWhitelist: { web: [], app: ['f-e', 'f-a'] },
    };
    expect(
      effectiveBatchFields(form, appList, 'app').map((field) => field.id),
    ).toEqual(['f-a', 'f-e']);
    expect(effectiveBatchFields(form, appList, 'web')).toEqual([]);
  });
});

describe('validateBatchValues（PRD 5.7 第 2 条）', () => {
  it('必填字段留空不报错；超长报错；日期比较不在本函数内执行', () => {
    const form: FormConfig = {
      canvas: [
        {
          kind: 'group',
          id: 'g1',
          name: '基本信息',
          fieldIds: ['f-required', 'f-date'],
        },
      ],
      fields: {
        'f-required': {
          ...textField('f-required', '必填文本'),
          required: true,
          maxLength: 5,
        },
        'f-date': dateField('f-date', '启用日期', true),
      },
    };

    expect(validateBatchValues(form, { 'f-required': '' }, [])).toEqual({});
    expect(validateBatchValues(form, { 'f-required': 'abcdef' }, [])).toEqual({
      'f-required': '必填文本最多 5 个字符',
    });
    // 日期先后关系由 service 按合并后的整条记录校验，这里不报。
    expect(validateBatchValues(form, { 'f-date': '2000-01-01' }, [])).toEqual(
      {},
    );
  });
});
