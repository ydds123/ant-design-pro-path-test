/**
 * 日期取值范围规则（契约 v3.0，替换 v2 的 logic / refFieldId）：纯函数。
 * - 每个日期字段有最早（min）和最晚（max）两个边界，均可为 null（不限）；
 * - 边界为「当前时间」或「参照字段 + 偏移（小时/天）」，边界一律含等于；
 * - 超出范围的提示可自定义（rangeMessage），空串按契约自动生成；
 * - 参照字段未填 → 「请先填写{参照字段}」。
 * 前端录入校验与保存、提交、审批的后端校验共用本文件。
 */
import type {
  DateBound,
  DateTimeField,
  DateTimeStr,
  FormConfig,
  ID,
} from '../types';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const MINUTE_MS = 60 * 1000;

/** 可见日期字段：已启用、未待删除、在画布上。 */
function visibleDateFields(form: FormConfig): DateTimeField[] {
  const fields: DateTimeField[] = [];
  for (const node of form.canvas) {
    const fieldIds = node.kind === 'group' ? node.fieldIds : [node.fieldId];
    for (const fieldId of fieldIds) {
      const field = form.fields[fieldId];
      if (
        field &&
        field.type === 'datetime' &&
        field.status === 'enabled' &&
        !field.pendingDelete &&
        !field.removedFromCanvas
      ) {
        fields.push(field);
      }
    }
  }
  return fields;
}

function isFilled(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/** 业务时区（Asia/Shanghai）下解析日期时间字符串为毫秒时间戳；无法解析返回 null。 */
export function parseDateTimeMs(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  let normalized = trimmed.replace(' ', 'T');
  if (/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    normalized = `${normalized}T00:00:00`;
  } else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(normalized)) {
    normalized = `${normalized}:00`;
  }
  const ms = Date.parse(`${normalized}+08:00`);
  return Number.isNaN(ms) ? null : ms;
}

function unitLabel(unit: 'hour' | 'day'): string {
  return unit === 'hour' ? '小时' : '天';
}

/** 参照字段是否可作边界来源（存在、启用、未删除、在画布上）。 */
function referenceField(
  field: DateTimeField,
  form: FormConfig,
  bound: Extract<DateBound, { kind: 'field' }>,
): DateTimeField | null {
  const reference = form.fields[bound.fieldId];
  if (
    !reference ||
    reference.type !== 'datetime' ||
    reference.status !== 'enabled' ||
    reference.pendingDelete ||
    reference.removedFromCanvas
  ) {
    return null;
  }
  void field;
  return reference;
}

/** 自动生成提示文案里的边界文字，如「当前时间」「开始作业时间后 72 小时」。 */
export function dateBoundText(bound: DateBound, form: FormConfig): string {
  if (bound.kind === 'now') {
    return '当前时间';
  }
  const name = form.fields[bound.fieldId]?.name ?? bound.fieldId;
  if (bound.offset.value === 0) {
    return name;
  }
  const direction = bound.offset.value > 0 ? '后' : '前';
  return `${name}${direction} ${Math.abs(bound.offset.value)} ${unitLabel(bound.offset.unit)}`;
}

/** 属性面板只读摘要用的边界文字，如「当前时间」「开始作业时间 + 72 小时」。 */
export function dateBoundSummary(bound: DateBound, form: FormConfig): string {
  if (bound.kind === 'now') {
    return '当前时间';
  }
  const name = form.fields[bound.fieldId]?.name ?? bound.fieldId;
  if (bound.offset.value === 0) {
    return name;
  }
  const sign = bound.offset.value > 0 ? '+' : '-';
  return `${name} ${sign} ${Math.abs(bound.offset.value)} ${unitLabel(bound.offset.unit)}`;
}

/** 属性面板「逻辑取值」只读显示的范围摘要，如「最早：当前时间；最晚：开始作业时间 + 72 小时」。 */
export function dateRangeSummary(
  field: DateTimeField,
  form: FormConfig,
): string {
  const min = field.range.min
    ? dateBoundSummary(field.range.min, form)
    : '不限';
  const max = field.range.max
    ? dateBoundSummary(field.range.max, form)
    : '不限';
  return `最早：${min}；最晚：${max}`;
}

/** 把值按字段精度截断：日期按天，日期时间按分钟（含等于）。 */
function truncateMs(ms: number, format: DateTimeField['format']): number {
  if (format === 'date') {
    return Math.floor((ms + 8 * HOUR_MS) / DAY_MS) * DAY_MS - 8 * HOUR_MS;
  }
  return Math.floor(ms / MINUTE_MS) * MINUTE_MS;
}

interface BoundResolution {
  /** undefined 表示该边界不可用（参照字段配置失效时跳过） */
  ms: number | null | undefined;
  reference: DateTimeField | null;
  missingReference: boolean;
}

function resolveBound(
  field: DateTimeField,
  bound: DateBound | null,
  form: FormConfig,
  values: Record<ID, unknown>,
  now: DateTimeStr,
): BoundResolution {
  if (!bound) {
    return { ms: null, reference: null, missingReference: false };
  }
  if (bound.kind === 'now') {
    const ms = parseDateTimeMs(now);
    return {
      ms: ms === null ? undefined : truncateMs(ms, field.format),
      reference: null,
      missingReference: false,
    };
  }
  const reference = referenceField(field, form, bound);
  if (!reference) {
    return { ms: undefined, reference: null, missingReference: false };
  }
  const referenceValue = values[reference.id];
  if (!isFilled(referenceValue)) {
    return { ms: null, reference, missingReference: true };
  }
  const referenceMs = parseDateTimeMs(referenceValue);
  if (referenceMs === null) {
    return { ms: null, reference, missingReference: true };
  }
  const offsetMs =
    bound.offset.unit === 'hour'
      ? bound.offset.value * HOUR_MS
      : bound.offset.value * DAY_MS;
  return {
    ms: truncateMs(referenceMs + offsetMs, field.format),
    reference,
    missingReference: false,
  };
}

function rangeErrorText(
  field: DateTimeField,
  form: FormConfig,
  bound: DateBound,
  kind: 'min' | 'max',
): string {
  const custom = field.rangeMessage.trim();
  if (custom.length > 0) {
    return custom;
  }
  const comparator = kind === 'min' ? '不能早于' : '不能晚于';
  return `${field.name}${comparator}${dateBoundText(bound, form)}`;
}

/**
 * 对可见、已启用的日期字段做取值范围校验（边界含等于）。
 * now 为业务时区当前时间（YYYY-MM-DD HH:mm:ss）。
 * 返回 fieldId → 错误文案；参照字段不可用时跳过（发布校验已拦截该配置）。
 */
export function checkDateCompare(
  form: FormConfig,
  values: Record<ID, unknown>,
  now: DateTimeStr,
): Record<ID, string> {
  const errors: Record<ID, string> = {};
  for (const field of visibleDateFields(form)) {
    const value = values[field.id];
    if (!isFilled(value)) {
      continue;
    }
    const targetMs = parseDateTimeMs(value);
    if (targetMs === null) {
      continue;
    }
    const target = truncateMs(targetMs, field.format);
    const bounds: Array<{ kind: 'min' | 'max'; bound: DateBound | null }> = [
      { kind: 'min', bound: field.range.min },
      { kind: 'max', bound: field.range.max },
    ];
    for (const { kind, bound } of bounds) {
      if (!bound) {
        continue;
      }
      const resolved = resolveBound(field, bound, form, values, now);
      if (resolved.missingReference && resolved.reference) {
        errors[field.id] = `请先填写${resolved.reference.name}`;
        break;
      }
      if (resolved.ms === undefined || resolved.ms === null) {
        continue;
      }
      const outOfRange =
        kind === 'min' ? target < resolved.ms : target > resolved.ms;
      if (outOfRange) {
        errors[field.id] = rangeErrorText(field, form, bound, kind);
        break;
      }
    }
  }
  return errors;
}
