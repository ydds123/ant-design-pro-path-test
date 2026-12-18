import type {
  DateBound,
  DateTimeField,
  FieldConfig,
  FormConfig,
} from '../../types';
import { checkDateCompare, dateRangeSummary } from '../dateCompare';
import { validateFormValues } from '../formValues';

const BASE = {
  name: '日期',
  status: 'enabled' as const,
  pendingDelete: false,
  removedFromCanvas: false,
  required: false,
  widthRatio: 50 as const,
  tipHtml: '',
  createdAt: '2026-12-01 09:00:00',
  binding: {
    kind: 'column' as const,
    column: '',
    columnStatus: 'pending' as const,
  },
};

function datetimeField(overrides: Partial<DateTimeField>): DateTimeField {
  return {
    ...BASE,
    id: 'fld-date',
    type: 'datetime',
    format: 'date',
    range: { min: null, max: null },
    rangeMessage: '',
    defaultValue: null,
    valueDefault: { mode: 'manual', nodeId: null },
    ...overrides,
  };
}

function formOf(fields: FieldConfig[]): FormConfig {
  const form: FormConfig = {
    canvas: [
      {
        kind: 'group',
        id: 'grp-date',
        name: '基本信息',
        fieldIds: fields.map((field) => field.id),
      },
    ],
    fields: {},
  };
  for (const field of fields) {
    form.fields[field.id] = field;
  }
  return form;
}

function fieldBound(
  fieldId: string,
  value = 0,
  unit: 'hour' | 'day' = 'day',
): DateBound {
  return {
    kind: 'field',
    fieldId,
    offset: { value, unit },
  };
}

const NOW = '2026-12-10 10:00:00';

describe('checkDateCompare（契约 v3.0 日期取值范围）', () => {
  it('最晚边界：晚于边界报错，等于边界通过（含等于）', () => {
    const form = formOf([
      datetimeField({
        id: 'fld-start',
        name: '开始作业时间',
        format: 'datetime',
      }),
      datetimeField({
        id: 'fld-delay',
        name: '作业延期时间',
        format: 'datetime',
        range: {
          min: { kind: 'now' },
          max: fieldBound('fld-start', 72, 'hour'),
        },
      }),
    ]);
    const base = { 'fld-start': '2026-12-10 08:00:00' };
    expect(
      checkDateCompare(
        form,
        { ...base, 'fld-delay': '2026-12-13 09:00:00' },
        NOW,
      ),
    ).toEqual({
      'fld-delay': '作业延期时间不能晚于开始作业时间后 72 小时',
    });
    // 等于边界通过。
    expect(
      checkDateCompare(
        form,
        { ...base, 'fld-delay': '2026-12-13 08:00:00' },
        NOW,
      ),
    ).toEqual({});
    expect(
      checkDateCompare(
        form,
        { ...base, 'fld-delay': '2026-12-12 09:00:00' },
        NOW,
      ),
    ).toEqual({});
  });

  it('最早边界：早于边界报错，等于边界通过；默认文案按契约生成', () => {
    const form = formOf([
      datetimeField({ id: 'fld-register', name: '登记日期' }),
      datetimeField({
        id: 'fld-rectify',
        name: '整改日期',
        range: { min: fieldBound('fld-register'), max: null },
      }),
    ]);
    expect(
      checkDateCompare(
        form,
        { 'fld-register': '2026-12-10', 'fld-rectify': '2026-12-09' },
        NOW,
      ),
    ).toEqual({ 'fld-rectify': '整改日期不能早于登记日期' });
    expect(
      checkDateCompare(
        form,
        { 'fld-register': '2026-12-10', 'fld-rectify': '2026-12-10' },
        NOW,
      ),
    ).toEqual({});
  });

  it('自定义超出范围提示优先于自动生成', () => {
    const form = formOf([
      datetimeField({ id: 'fld-register', name: '登记日期' }),
      datetimeField({
        id: 'fld-rectify',
        name: '整改日期',
        rangeMessage: '整改日期不能早于登记日期，请调整',
        range: { min: fieldBound('fld-register'), max: null },
      }),
    ]);
    expect(
      checkDateCompare(
        form,
        { 'fld-register': '2026-12-10', 'fld-rectify': '2026-12-09' },
        NOW,
      ),
    ).toEqual({ 'fld-rectify': '整改日期不能早于登记日期，请调整' });
  });

  it('参考字段未填提示「请先填写{参照字段}」', () => {
    const form = formOf([
      datetimeField({ id: 'fld-register', name: '登记日期' }),
      datetimeField({
        id: 'fld-rectify',
        name: '整改日期',
        range: { min: fieldBound('fld-register'), max: null },
      }),
    ]);
    expect(
      checkDateCompare(form, { 'fld-rectify': '2026-12-10' }, NOW),
    ).toEqual({ 'fld-rectify': '请先填写登记日期' });
  });

  it('不小于当前时间：日期按日、日期时间按分钟，相等通过', () => {
    const dateForm = formOf([
      datetimeField({
        id: 'fld-date',
        name: '登记日期',
        range: { min: { kind: 'now' }, max: null },
      }),
    ]);
    expect(
      checkDateCompare(dateForm, { 'fld-date': '2026-12-10' }, NOW),
    ).toEqual({});
    expect(
      checkDateCompare(dateForm, { 'fld-date': '2026-12-09' }, NOW),
    ).toEqual({
      'fld-date': '登记日期不能早于当前时间',
    });

    const minuteForm = formOf([
      datetimeField({
        id: 'fld-time',
        name: '登记时间',
        format: 'datetime',
        range: { min: { kind: 'now' }, max: null },
      }),
    ]);
    expect(
      checkDateCompare(minuteForm, { 'fld-time': '2026-12-10 10:00:00' }, NOW),
    ).toEqual({});
    expect(
      checkDateCompare(minuteForm, { 'fld-time': '2026-12-10 09:59:00' }, NOW),
    ).toEqual({ 'fld-time': '登记时间不能早于当前时间' });
  });

  it('支持负数偏移；日期按自然日比较', () => {
    const form = formOf([
      datetimeField({ id: 'fld-start', name: '开始日期' }),
      datetimeField({
        id: 'fld-end',
        name: '结束日期',
        range: { min: null, max: fieldBound('fld-start', -1, 'day') },
      }),
    ]);
    expect(
      checkDateCompare(
        form,
        { 'fld-start': '2026-12-10', 'fld-end': '2026-12-09' },
        NOW,
      ),
    ).toEqual({});
    expect(
      checkDateCompare(
        form,
        { 'fld-start': '2026-12-10', 'fld-end': '2026-12-10' },
        NOW,
      ),
    ).toEqual({ 'fld-end': '结束日期不能晚于开始日期前 1 天' });
  });

  it('目标为空跳过；参考字段停用或不在表单中跳过', () => {
    const form = formOf([
      datetimeField({ id: 'fld-register', name: '登记日期' }),
      datetimeField({
        id: 'fld-rectify',
        name: '整改日期',
        range: { min: fieldBound('fld-register'), max: null },
      }),
    ]);
    expect(checkDateCompare(form, {}, NOW)).toEqual({});

    const disabledRef = formOf([
      datetimeField({
        id: 'fld-register',
        name: '登记日期',
        status: 'disabled',
      }),
      datetimeField({
        id: 'fld-rectify',
        name: '整改日期',
        range: { min: fieldBound('fld-register'), max: null },
      }),
    ]);
    expect(
      checkDateCompare(disabledRef, { 'fld-rectify': '2026-12-10' }, NOW),
    ).toEqual({});
  });

  it('validateFormValues 末尾合并日期范围结果', () => {
    const form = formOf([
      datetimeField({ id: 'fld-register', name: '登记日期' }),
      datetimeField({
        id: 'fld-rectify',
        name: '整改日期',
        range: { min: fieldBound('fld-register'), max: null },
      }),
    ]);
    const errors = validateFormValues(
      form,
      { 'fld-register': '2026-12-10', 'fld-rectify': '2026-12-01' },
      { mode: 'create', optionSources: [], now: NOW },
    );
    expect(errors['fld-rectify']).toBe('整改日期不能早于登记日期');
  });

  it('属性面板范围摘要文字', () => {
    const field = datetimeField({
      id: 'fld-delay',
      name: '作业延期时间',
      range: {
        min: { kind: 'now' },
        max: fieldBound('fld-start', 72, 'hour'),
      },
    });
    const form = formOf([
      datetimeField({ id: 'fld-start', name: '开始作业时间' }),
      field,
    ]);
    expect(dateRangeSummary(field, form)).toBe(
      '最早：当前时间；最晚：开始作业时间 + 72 小时',
    );
  });
});
