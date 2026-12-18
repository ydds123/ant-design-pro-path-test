import type { DateTimeField, FormConfig } from '../../../../engine/types';
import {
  autoRangeMessage,
  boundReferenceOptions,
  isBoundReferenceInvalid,
  rangeWarning,
} from '../dateRangeConfig';

const BASE = {
  status: 'enabled' as const,
  pendingDelete: false,
  removedFromCanvas: false,
  required: false,
  widthRatio: 50 as const,
  tipHtml: '',
  createdAt: '2026-12-18 09:00:00',
  binding: {
    kind: 'column' as const,
    column: '',
    columnStatus: 'ready' as const,
  },
};

function dateField(
  id: string,
  name: string,
  overrides: Partial<DateTimeField> = {},
): DateTimeField {
  return {
    ...BASE,
    id,
    type: 'datetime',
    name,
    format: 'datetime',
    range: { min: null, max: null },
    rangeMessage: '',
    defaultValue: null,
    valueDefault: { mode: 'manual', nodeId: null },
    ...overrides,
  };
}

function formOf(...fields: DateTimeField[]): FormConfig {
  return {
    canvas: [
      {
        kind: 'group',
        id: 'grp-date-config',
        name: '时间',
        fieldIds: fields.map((field) => field.id),
      },
    ],
    fields: Object.fromEntries(fields.map((field) => [field.id, field])),
  };
}

describe('日期范围编辑界面文案（DateTimeProps）', () => {
  it('留空时生成 72 小时边界对应的占位文案', () => {
    const start = dateField('fld-start', '开始作业时间');
    const delay = dateField('fld-delay', '延期结束时间', {
      range: {
        min: { kind: 'now' },
        max: {
          kind: 'field',
          fieldId: 'fld-start',
          offset: { value: 72, unit: 'hour' },
        },
      },
    });
    const form = formOf(start, delay);
    expect(autoRangeMessage(delay, form)).toBe(
      '延期结束时间不能早于当前时间，不能晚于开始作业时间后 72 小时',
    );
    const noRange = dateField('fld-none', '备注日期');
    expect(autoRangeMessage(noRange, formOf(noRange))).toBe(
      '请输入超出范围提示',
    );
  });

  it('参照字段被删除后提示不可用，并保留失效项供重选', () => {
    const start = dateField('fld-start', '开始作业时间');
    const delay = dateField('fld-delay', '延期结束时间', {
      range: {
        min: null,
        max: {
          kind: 'field',
          fieldId: 'fld-missing',
          offset: { value: 0, unit: 'hour' },
        },
      },
    });
    const form = formOf(start, delay);
    const bound = delay.range.max;
    expect(isBoundReferenceInvalid(delay, form, bound)).toBe(true);
    expect(rangeWarning(delay, form)).toBe(
      '参考日期字段已不可用，请重选参考字段或修改取值范围',
    );
    const options = boundReferenceOptions(delay, form, bound);
    expect(options.some((option) => option.value === 'fld-start')).toBe(true);
    expect(
      options.some(
        (option) => option.value === 'fld-missing' && option.disabled,
      ),
    ).toBe(true);
  });
});
