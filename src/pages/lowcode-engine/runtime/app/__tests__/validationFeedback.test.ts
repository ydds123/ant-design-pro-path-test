import type { FormConfig, TextField } from '../../../engine/types';
import {
  FIELD_ANCHOR_PREFIX,
  summarizeValidationErrors,
} from '../validationFeedback';

function textField(id: string, name: string): TextField {
  return {
    id,
    type: 'text',
    name,
    status: 'enabled',
    pendingDelete: false,
    removedFromCanvas: false,
    required: true,
    widthRatio: 50,
    tipHtml: '',
    createdAt: '2026-01-01 00:00:00',
    binding: { kind: 'column', column: `f_${id}`, columnStatus: 'ready' },
    maxLength: 32,
    defaultValue: '',
    unique: false,
  };
}

/** 画布顺序：巡检点名称 → 所属区域 → 备注；后两个是后加的字段。 */
const form: FormConfig = {
  canvas: [
    {
      kind: 'group',
      id: 'grp-1',
      name: '基本信息',
      fieldIds: ['fld-name', 'fld-area', 'fld-note'],
    },
  ],
  fields: {
    'fld-name': textField('fld-name', '巡检点名称'),
    'fld-area': textField('fld-area', '所属区域'),
    'fld-note': textField('fld-note', '备注'),
  },
};

describe('summarizeValidationErrors（R2-D A-01）', () => {
  it('没有错误时不提示、不定位', () => {
    expect(summarizeValidationErrors(form, {})).toEqual({
      count: 0,
      firstFieldId: null,
      anchorId: null,
      message: null,
    });
  });

  it('按画布顺序定位第一个出错字段，而不是按对象键顺序', () => {
    // 对象键顺序把 fld-note 放在前面；画布上 fld-area 更靠前。
    const feedback = summarizeValidationErrors(form, {
      'fld-note': '请输入备注',
      'fld-area': '请输入所属区域',
    });
    expect(feedback.count).toBe(2);
    expect(feedback.firstFieldId).toBe('fld-area');
    expect(feedback.anchorId).toBe(`${FIELD_ANCHOR_PREFIX}fld-area`);
    expect(feedback.message).toContain('2');
  });

  it('第一个出错字段就是锚点 id 对应的表单字段（滚动目标约定）', () => {
    const feedback = summarizeValidationErrors(form, {
      'fld-name': '请输入巡检点名称',
    });
    expect(feedback.firstFieldId).toBe('fld-name');
    expect(feedback.anchorId).toBe('field-fld-name');
  });

  it('错误字段都不在画布上时仍提示数量，只是不滚动', () => {
    const feedback = summarizeValidationErrors(form, {
      'fld-removed': '请输入内容',
    });
    expect(feedback.count).toBe(1);
    expect(feedback.firstFieldId).toBeNull();
    expect(feedback.anchorId).toBeNull();
    expect(feedback.message).not.toBeNull();
  });
});
