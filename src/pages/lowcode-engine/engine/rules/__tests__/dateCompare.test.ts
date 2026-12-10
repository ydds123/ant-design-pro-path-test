import type { DateTimeField, FieldConfig, FormConfig } from '../../types';
import { checkDateCompare } from '../dateCompare';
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
    logic: 'normal',
    refFieldId: null,
    defaultValue: null,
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

const NOW = '2026-12-10 10:00:00';

describe('checkDateCompare（PRD 5.4 VR-01、VR-02）', () => {
  it('之后：目标须严格晚于参考；相等与更早都报错', () => {
    const form = formOf([
      datetimeField({ id: 'fld-register', name: '登记日期' }),
      datetimeField({
        id: 'fld-rectify',
        name: '整改日期',
        logic: 'after',
        refFieldId: 'fld-register',
      }),
    ]);
    expect(
      checkDateCompare(
        form,
        { 'fld-register': '2026-12-10', 'fld-rectify': '2026-12-09' },
        NOW,
      ),
    ).toEqual({ 'fld-rectify': '整改日期须晚于登记日期' });
    expect(
      checkDateCompare(
        form,
        { 'fld-register': '2026-12-10', 'fld-rectify': '2026-12-10' },
        NOW,
      ),
    ).toEqual({ 'fld-rectify': '整改日期须晚于登记日期' });
    expect(
      checkDateCompare(
        form,
        { 'fld-register': '2026-12-10', 'fld-rectify': '2026-12-11' },
        NOW,
      ),
    ).toEqual({});
  });

  it('之前：目标须严格早于参考', () => {
    const form = formOf([
      datetimeField({ id: 'fld-start', name: '开始日期' }),
      datetimeField({
        id: 'fld-end',
        name: '结束日期',
        logic: 'before',
        refFieldId: 'fld-start',
      }),
    ]);
    expect(
      checkDateCompare(
        form,
        { 'fld-start': '2026-12-10', 'fld-end': '2026-12-10' },
        NOW,
      ),
    ).toEqual({ 'fld-end': '结束日期须早于开始日期' });
    expect(
      checkDateCompare(
        form,
        { 'fld-start': '2026-12-10', 'fld-end': '2026-12-11' },
        NOW,
      ),
    ).toEqual({ 'fld-end': '结束日期须早于开始日期' });
    expect(
      checkDateCompare(
        form,
        { 'fld-start': '2026-12-10', 'fld-end': '2026-12-09' },
        NOW,
      ),
    ).toEqual({});
  });

  it('参考为空提示「请先填写{参考字段名称}」', () => {
    const form = formOf([
      datetimeField({ id: 'fld-register', name: '登记日期' }),
      datetimeField({
        id: 'fld-rectify',
        name: '整改日期',
        logic: 'after',
        refFieldId: 'fld-register',
      }),
    ]);
    expect(
      checkDateCompare(form, { 'fld-rectify': '2026-12-10' }, NOW),
    ).toEqual({ 'fld-rectify': '请先填写登记日期' });
  });

  it('两个字段都是年月日时分按分钟比较，否则按自然日', () => {
    const dateForm = formOf([
      datetimeField({ id: 'fld-register', name: '登记日期' }),
      datetimeField({
        id: 'fld-rectify',
        name: '整改日期',
        logic: 'after',
        refFieldId: 'fld-register',
      }),
    ]);
    // 同一天但时分更晚：按自然日比较仍报错。
    expect(
      checkDateCompare(
        dateForm,
        {
          'fld-register': '2026-12-10 09:00:00',
          'fld-rectify': '2026-12-10 18:00:00',
        },
        NOW,
      ),
    ).toEqual({ 'fld-rectify': '整改日期须晚于登记日期' });

    const minuteForm = formOf([
      datetimeField({
        id: 'fld-register',
        name: '登记时间',
        format: 'datetime',
      }),
      datetimeField({
        id: 'fld-rectify',
        name: '整改时间',
        format: 'datetime',
        logic: 'after',
        refFieldId: 'fld-register',
      }),
    ]);
    expect(
      checkDateCompare(
        minuteForm,
        {
          'fld-register': '2026-12-10 09:00:00',
          'fld-rectify': '2026-12-10 09:01:00',
        },
        NOW,
      ),
    ).toEqual({});
    expect(
      checkDateCompare(
        minuteForm,
        {
          'fld-register': '2026-12-10 09:00:00',
          'fld-rectify': '2026-12-10 09:00:00',
        },
        NOW,
      ),
    ).toEqual({ 'fld-rectify': '整改时间须晚于登记时间' });
  });

  it('不小于当前：相等通过；按日与按分钟分别提示日期或时间', () => {
    const dateForm = formOf([
      datetimeField({
        id: 'fld-date',
        name: '登记日期',
        logic: 'notBeforeNow',
      }),
    ]);
    expect(
      checkDateCompare(dateForm, { 'fld-date': '2026-12-10' }, NOW),
    ).toEqual({});
    expect(
      checkDateCompare(dateForm, { 'fld-date': '2026-12-09' }, NOW),
    ).toEqual({
      'fld-date': '登记日期不能早于当前日期，请重新选择',
    });

    const minuteForm = formOf([
      datetimeField({
        id: 'fld-time',
        name: '登记时间',
        format: 'datetime',
        logic: 'notBeforeNow',
      }),
    ]);
    expect(
      checkDateCompare(minuteForm, { 'fld-time': '2026-12-10 10:00:00' }, NOW),
    ).toEqual({});
    expect(
      checkDateCompare(minuteForm, { 'fld-time': '2026-12-10 09:59:00' }, NOW),
    ).toEqual({
      'fld-time': '登记时间不能早于当前时间，请重新选择',
    });
  });

  it('目标为空跳过；参考字段停用或不在表单中跳过', () => {
    const form = formOf([
      datetimeField({ id: 'fld-register', name: '登记日期' }),
      datetimeField({
        id: 'fld-rectify',
        name: '整改日期',
        logic: 'after',
        refFieldId: 'fld-register',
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
        logic: 'after',
        refFieldId: 'fld-register',
      }),
    ]);
    expect(
      checkDateCompare(disabledRef, { 'fld-rectify': '2026-12-10' }, NOW),
    ).toEqual({});
  });

  it('validateFormValues 末尾合并日期比较结果', () => {
    const form = formOf([
      datetimeField({ id: 'fld-register', name: '登记日期' }),
      datetimeField({
        id: 'fld-rectify',
        name: '整改日期',
        logic: 'after',
        refFieldId: 'fld-register',
      }),
    ]);
    const errors = validateFormValues(
      form,
      { 'fld-register': '2026-12-10', 'fld-rectify': '2026-12-01' },
      { mode: 'create', optionSources: [], now: NOW },
    );
    expect(errors['fld-rectify']).toBe('整改日期须晚于登记日期');
  });
});
