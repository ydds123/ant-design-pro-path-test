import { ATTACHMENT_EXTS } from '../../constants';
import type { FieldType } from '../../types';
import {
  createField,
  createFieldId,
  createGroupId,
  createSystemField,
  defaultFieldName,
  FIELD_TYPE_LABELS,
} from '../fieldFactory';

const NOW = '2026-12-10 10:00:00';

function base(id: string, name: string) {
  return {
    id,
    name,
    status: 'enabled',
    pendingDelete: false,
    removedFromCanvas: false,
    required: false,
    widthRatio: 50,
    tipHtml: '',
    createdAt: NOW,
  };
}

describe('字段工厂（PRD 3.3「字段类型与组件」初值）', () => {
  it('1. 11 种自定义/组件类型的新字段初值逐项符合规格', () => {
    const cases: Array<{
      type: Exclude<FieldType, 'system'>;
      expected: Record<string, unknown>;
    }> = [
      {
        type: 'text',
        expected: {
          ...base('fld-text', '单行文本'),
          type: 'text',
          binding: { kind: 'column', column: '', columnStatus: 'pending' },
          maxLength: 32,
          defaultValue: '',
          unique: false,
        },
      },
      {
        type: 'textarea',
        expected: {
          ...base('fld-textarea', '多行文本'),
          type: 'textarea',
          binding: { kind: 'column', column: '', columnStatus: 'pending' },
          maxLength: 512,
          defaultValue: '',
          unique: false,
        },
      },
      {
        type: 'number',
        expected: {
          ...base('fld-number', '数值录入'),
          type: 'number',
          binding: { kind: 'column', column: '', columnStatus: 'pending' },
          intDigits: 10,
          unit: '',
          allowDecimal: false,
          allowNegative: true,
          defaultValue: null,
        },
      },
      {
        type: 'datetime',
        expected: {
          ...base('fld-datetime', '日期时间'),
          type: 'datetime',
          binding: { kind: 'column', column: '', columnStatus: 'pending' },
          format: 'date',
          range: { min: null, max: null },
          rangeMessage: '',
          defaultValue: null,
          valueDefault: { mode: 'manual', nodeId: null },
        },
      },
      {
        type: 'serialNo',
        expected: {
          ...base('fld-serialNo', '单据编号'),
          type: 'serialNo',
          binding: { kind: 'system', systemKey: 'businessNo' },
          prefix: '',
          suffix: '',
          vars: ['Y', 'M', 'D', 'SEQ'],
          ruleSource: 'createTime',
        },
      },
      {
        type: 'select',
        expected: {
          ...base('fld-select', '选择器'),
          type: 'select',
          binding: { kind: 'column', column: '', columnStatus: 'pending' },
          sourceType: null,
          sourceId: null,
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
      },
      {
        type: 'categoryTree',
        expected: {
          ...base('fld-categoryTree', '分类树'),
          type: 'categoryTree',
          binding: { kind: 'column', column: '', columnStatus: 'pending' },
          nodes: [],
          defaultOptionIds: [],
          conditionalDefaults: [],
          logicRules: [],
          requiredLockedByCategory: false,
          requiredBeforeLock: false,
        },
      },
      {
        type: 'attachment',
        expected: {
          ...base('fld-attachment', '附件上传'),
          type: 'attachment',
          binding: { kind: 'column', column: '', columnStatus: 'pending' },
          maxCount: 10,
          accept: [...ATTACHMENT_EXTS],
          forcePhoto: false,
          displayImages: true,
        },
      },
      {
        type: 'richText',
        expected: {
          ...base('fld-richText', '富文本'),
          type: 'richText',
          binding: { kind: 'column', column: '', columnStatus: 'pending' },
        },
      },
      {
        type: 'customTable',
        expected: {
          ...base('fld-customTable', '自定义表格'),
          type: 'customTable',
          binding: { kind: 'none' },
          widthRatio: 100,
          columns: [],
          presetRows: [],
        },
      },
      {
        type: 'map',
        expected: {
          ...base('fld-map', '地图标点'),
          type: 'map',
          binding: { kind: 'column', column: '', columnStatus: 'pending' },
          widthRatio: 100,
          enablePoint: false,
          enableArea: false,
        },
      },
    ];

    for (const item of cases) {
      const id = `fld-${item.type}`;
      const field = createField(item.type, {
        id,
        name: FIELD_TYPE_LABELS[item.type],
        now: NOW,
      });
      expect(field).toEqual(item.expected);
    }
  });

  it('系统默认字段引用原字段、只读绑定，名称取 2.6 表', () => {
    const field = createSystemField('createBy', {
      id: 'fld-sys-createBy',
      now: NOW,
    });
    expect(field).toEqual({
      ...base('fld-sys-createBy', '创建人'),
      type: 'system',
      binding: { kind: 'system', systemKey: 'createBy' },
      systemKey: 'createBy',
    });
  });

  it('2. 默认名称同名时依次追加序号', () => {
    expect(defaultFieldName('text', ['单行文本', '单行文本2'])).toBe(
      '单行文本3',
    );
    expect(defaultFieldName('text', [])).toBe('单行文本');
    expect(defaultFieldName('customTable', ['自定义表格'])).toBe('自定义表格2');
  });

  it('字段与分组 ID 形如 fld-/grp-<13 位时间戳>-<4 位随机> 且避让已有 ID', () => {
    const existing = 'fld-1764900000000-0000';
    const generated = createFieldId([existing], 1764900000000);
    expect(generated).toMatch(/^fld-\d{13}-\d{4}$/);
    expect(generated).not.toBe(existing);

    const groupId = createGroupId([], 1764900000000);
    expect(groupId).toMatch(/^grp-17649000000\d\d-\d{4}$/);
  });
});
