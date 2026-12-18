import type { DateTimeField, FormConfig } from '../../../engine/types';
import {
  dateRangeValueError,
  disabledHoursByRange,
  disabledMinutesByRange,
  isDateDisabledByRange,
  resolveDateRangeLimits,
  shanghaiParts,
} from '../dateRange';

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

function startField(): DateTimeField {
  return {
    ...BASE,
    id: 'fld-start',
    type: 'datetime',
    name: '开始作业时间',
    format: 'datetime',
    range: { min: null, max: null },
    rangeMessage: '',
    defaultValue: null,
    valueDefault: { mode: 'manual', nodeId: null },
  };
}

function delayField(overrides: Partial<DateTimeField> = {}): DateTimeField {
  return {
    ...BASE,
    id: 'fld-delay',
    type: 'datetime',
    name: '延期结束时间',
    format: 'datetime',
    range: {
      min: { kind: 'now' },
      max: {
        kind: 'field',
        fieldId: 'fld-start',
        offset: { value: 72, unit: 'hour' },
      },
    },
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
        id: 'grp-date',
        name: '作业时间',
        fieldIds: fields.map((field) => field.id),
      },
    ],
    fields: Object.fromEntries(fields.map((field) => [field.id, field])),
  };
}

const NOW = '2026-12-20 08:00:00';
const START = '2026-12-20 08:00:00';

describe('日期范围置灰与校验（72 小时边界，边界含等于）', () => {
  it('解析最早/最晚边界并换算成业务时区时间', () => {
    const start = startField();
    const delay = delayField();
    const limits = resolveDateRangeLimits(delay, { 'fld-start': START }, NOW);
    expect(limits.minMs).not.toBeNull();
    expect(limits.maxMs).not.toBeNull();
    expect(shanghaiParts(limits.minMs as number)).toEqual({
      date: '2026-12-20',
      hour: 8,
      minute: 0,
    });
    expect(shanghaiParts(limits.maxMs as number)).toEqual({
      date: '2026-12-23',
      hour: 8,
      minute: 0,
    });
    void start;
  });

  it('范围外的日期置灰，边界当天可选', () => {
    const limits = resolveDateRangeLimits(
      delayField(),
      { 'fld-start': START },
      NOW,
    );
    expect(isDateDisabledByRange(limits, '2026-12-19')).toBe(true);
    expect(isDateDisabledByRange(limits, '2026-12-20')).toBe(false);
    expect(isDateDisabledByRange(limits, '2026-12-23')).toBe(false);
    expect(isDateDisabledByRange(limits, '2026-12-24')).toBe(true);
  });

  it('正好 72 小时（08:00）可以选，72 小时 1 分（08:01）置灰', () => {
    const limits = resolveDateRangeLimits(
      delayField(),
      { 'fld-start': START },
      NOW,
    );
    const disabledHours = disabledHoursByRange(limits, '2026-12-23');
    expect(disabledHours).not.toContain(8);
    expect(disabledHours).toContain(9);
    const disabledMinutes = disabledMinutesByRange(limits, '2026-12-23', 8);
    expect(disabledMinutes).not.toContain(0);
    expect(disabledMinutes).toContain(1);
    expect(disabledMinutes).toContain(59);
    // 当天更早的时间不受最晚边界限制
    expect(disabledMinutesByRange(limits, '2026-12-23', 7)).toEqual([]);
    // 最早边界当天 08:00 之前置灰，08:00 整点可选
    expect(disabledHoursByRange(limits, '2026-12-20')).toContain(7);
    expect(disabledHoursByRange(limits, '2026-12-20')).not.toContain(8);
    expect(disabledMinutesByRange(limits, '2026-12-20', 8)).toEqual([]);
  });

  it('手输超限值：正好 72 小时通过，72 小时 1 分被拦截并给出自动文案', () => {
    const start = startField();
    const delay = delayField();
    const form = formOf(delay, start);
    const values = { 'fld-start': START };
    expect(
      dateRangeValueError(delay, form, values, NOW, '2026-12-23 08:00:00'),
    ).toBeUndefined();
    expect(
      dateRangeValueError(delay, form, values, NOW, '2026-12-23 08:01:00'),
    ).toBe('延期结束时间不能晚于开始作业时间后 72 小时');
    expect(
      dateRangeValueError(delay, form, values, NOW, '2026-12-20 07:59:00'),
    ).toBe('延期结束时间不能早于当前时间');
  });

  it('自定义超出范围提示优先；参照字段未填时提示先填参照字段', () => {
    const start = startField();
    const delay = delayField({
      rangeMessage: '作业延期时间不能超过开始作业时间后 72 小时',
    });
    const form = formOf(delay, start);
    expect(
      dateRangeValueError(
        delay,
        form,
        { 'fld-start': START },
        NOW,
        '2026-12-23 08:01:00',
      ),
    ).toBe('作业延期时间不能超过开始作业时间后 72 小时');
    expect(
      dateRangeValueError(delay, form, {}, NOW, '2026-12-23 08:00:00'),
    ).toBe('请先填写开始作业时间');
  });

  it('按日期精度（年月日）比较边界', () => {
    const start = startField();
    const delay = delayField({
      format: 'date',
      range: {
        min: null,
        max: {
          kind: 'field',
          fieldId: 'fld-start',
          offset: { value: 72, unit: 'hour' },
        },
      },
    });
    const form = formOf(delay, start);
    const values = { 'fld-start': '2026-12-20 08:00:00' };
    expect(
      isDateDisabledByRange(
        resolveDateRangeLimits(delay, values, NOW),
        '2026-12-23',
      ),
    ).toBe(false);
    expect(
      isDateDisabledByRange(
        resolveDateRangeLimits(delay, values, NOW),
        '2026-12-24',
      ),
    ).toBe(true);
    expect(
      dateRangeValueError(delay, form, values, NOW, '2026-12-23 00:00:00'),
    ).toBeUndefined();
    expect(
      dateRangeValueError(delay, form, values, NOW, '2026-12-24 00:00:00'),
    ).toBe('延期结束时间不能晚于开始作业时间后 72 小时');
  });
});
