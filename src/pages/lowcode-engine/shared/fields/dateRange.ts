import { dateBoundText, parseDateTimeMs } from '../../engine/rules/dateCompare';
import type {
  DateBound,
  DateTimeField,
  DateTimeStr,
  FormConfig,
} from '../../engine/types';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const MINUTE_MS = 60 * 1000;
const SHANGHAI_OFFSET_MS = 8 * HOUR_MS;

/** 解析后的取值范围边界（毫秒时间戳）；null 表示不限或参照字段尚未填写。 */
export interface DateRangeLimits {
  minMs: number | null;
  maxMs: number | null;
}

function truncateToFormat(ms: number, format: DateTimeField['format']): number {
  if (format === 'date') {
    return (
      Math.floor((ms + SHANGHAI_OFFSET_MS) / DAY_MS) * DAY_MS -
      SHANGHAI_OFFSET_MS
    );
  }
  return Math.floor(ms / MINUTE_MS) * MINUTE_MS;
}

function boundLimitMs(
  field: DateTimeField,
  bound: DateBound | null,
  formValues: Record<string, unknown> | undefined,
  now: DateTimeStr,
): number | null {
  if (!bound) {
    return null;
  }
  if (bound.kind === 'now') {
    const ms = parseDateTimeMs(now);
    return ms === null ? null : truncateToFormat(ms, field.format);
  }
  const raw = formValues?.[bound.fieldId];
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return null;
  }
  const base = parseDateTimeMs(raw);
  if (base === null) {
    return null;
  }
  const offsetMs =
    bound.offset.unit === 'hour'
      ? bound.offset.value * HOUR_MS
      : bound.offset.value * DAY_MS;
  return truncateToFormat(base + offsetMs, field.format);
}

/**
 * 把字段的最早/最晚边界解析成可比较的时间戳（含等于）。
 * 参照字段未填或不可解析时该边界视为不限，不做置灰（保存/提交时再由引擎校验）。
 */
export function resolveDateRangeLimits(
  field: DateTimeField,
  formValues: Record<string, unknown> | undefined,
  now: DateTimeStr,
): DateRangeLimits {
  return {
    minMs: boundLimitMs(field, field.range.min, formValues, now),
    maxMs: boundLimitMs(field, field.range.max, formValues, now),
  };
}

export interface ShanghaiParts {
  date: string;
  hour: number;
  minute: number;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** 把毫秒时间戳拆成业务时区（Asia/Shanghai）下的日期与时分。 */
export function shanghaiParts(ms: number): ShanghaiParts {
  const date = new Date(ms + SHANGHAI_OFFSET_MS);
  return {
    date: `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`,
    hour: date.getUTCHours(),
    minute: date.getUTCMinutes(),
  };
}

/** 日历上的某一天（YYYY-MM-DD）是否超出范围。边界日期当天可选（边界含等于）。 */
export function isDateDisabledByRange(
  limits: DateRangeLimits,
  dateStr: string,
): boolean {
  if (limits.minMs !== null && dateStr < shanghaiParts(limits.minMs).date) {
    return true;
  }
  if (limits.maxMs !== null && dateStr > shanghaiParts(limits.maxMs).date) {
    return true;
  }
  return false;
}

/** 某一天里要置灰的小时。 */
export function disabledHoursByRange(
  limits: DateRangeLimits,
  dateStr: string,
): number[] {
  const min = limits.minMs === null ? null : shanghaiParts(limits.minMs);
  const max = limits.maxMs === null ? null : shanghaiParts(limits.maxMs);
  const disabled: number[] = [];
  for (let hour = 0; hour < 24; hour += 1) {
    const beforeMin = min !== null && dateStr === min.date && hour < min.hour;
    const afterMax = max !== null && dateStr === max.date && hour > max.hour;
    if (beforeMin || afterMax) {
      disabled.push(hour);
    }
  }
  return disabled;
}

/** 某天某小时里要置灰的分钟。 */
export function disabledMinutesByRange(
  limits: DateRangeLimits,
  dateStr: string,
  hour: number,
): number[] {
  const min = limits.minMs === null ? null : shanghaiParts(limits.minMs);
  const max = limits.maxMs === null ? null : shanghaiParts(limits.maxMs);
  const disabled: number[] = [];
  for (let minute = 0; minute < 60; minute += 1) {
    const beforeMin =
      min !== null &&
      dateStr === min.date &&
      hour === min.hour &&
      minute < min.minute;
    const afterMax =
      max !== null &&
      dateStr === max.date &&
      hour === max.hour &&
      minute > max.minute;
    if (beforeMin || afterMax) {
      disabled.push(minute);
    }
  }
  return disabled;
}

/**
 * 校验单个日期值是否超出范围（含等于）；返回错误文案，未超限返回 undefined。
 * 与引擎 checkDateCompare 的文案规则保持一致：优先用 rangeMessage，空串自动生成。
 */
export function dateRangeValueError(
  field: DateTimeField,
  form: FormConfig,
  formValues: Record<string, unknown> | undefined,
  now: DateTimeStr,
  value: string,
): string | undefined {
  if (value.trim().length === 0) {
    return undefined;
  }
  const parsed = parseDateTimeMs(value);
  if (parsed === null) {
    return undefined;
  }
  const target = truncateToFormat(parsed, field.format);
  const bounds: Array<{ kind: 'min' | 'max'; bound: DateBound | null }> = [
    { kind: 'min', bound: field.range.min },
    { kind: 'max', bound: field.range.max },
  ];
  for (const { kind, bound } of bounds) {
    if (!bound) {
      continue;
    }
    let limitMs: number | null;
    if (bound.kind === 'now') {
      limitMs = boundLimitMs(field, bound, formValues, now);
    } else {
      const reference = form.fields[bound.fieldId];
      if (
        !reference ||
        reference.type !== 'datetime' ||
        reference.status !== 'enabled' ||
        reference.pendingDelete ||
        reference.removedFromCanvas
      ) {
        // 参照字段配置失效时跳过（发布校验会拦截该配置）。
        continue;
      }
      const raw = formValues?.[bound.fieldId];
      if (typeof raw !== 'string' || raw.trim().length === 0) {
        return `请先填写${reference.name}`;
      }
      const base = parseDateTimeMs(raw);
      if (base === null) {
        return `请先填写${reference.name}`;
      }
      const offsetMs =
        bound.offset.unit === 'hour'
          ? bound.offset.value * HOUR_MS
          : bound.offset.value * DAY_MS;
      limitMs = truncateToFormat(base + offsetMs, field.format);
    }
    if (limitMs === null) {
      continue;
    }
    const outOfRange = kind === 'min' ? target < limitMs : target > limitMs;
    if (!outOfRange) {
      continue;
    }
    const custom = field.rangeMessage.trim();
    if (custom.length > 0) {
      return custom;
    }
    const comparator = kind === 'min' ? '不能早于' : '不能晚于';
    return `${field.name}${comparator}${dateBoundText(bound, form)}`;
  }
  return undefined;
}
