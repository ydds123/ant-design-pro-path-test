/**
 * 日期比较规则（PRD 5.4 VR-01、VR-02）：纯函数。
 * 前端录入校验与保存记录的后端校验共用本文件。
 */
import type { DateTimeField, DateTimeStr, FormConfig, ID } from '../types';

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
  return typeof value === 'string' && value.length > 0;
}

/** 自然日键：YYYY-MM-DD。 */
function dayKey(value: string): string {
  return value.slice(0, 10);
}

/** 分钟键：YYYY-MM-DD HH:mm；不带时分的值按当天 00:00 处理。 */
function minuteKey(value: string): string {
  const day = dayKey(value);
  const time = value.length >= 16 ? value.slice(11, 16) : '00:00';
  return `${day} ${time}`;
}

/** PRD 5.4：两值均含时间按分钟比较，否则按自然日比较。 */
function compareKey(
  target: DateTimeField,
  reference: DateTimeField,
  value: string,
): string {
  return target.format === 'datetime' && reference.format === 'datetime'
    ? minuteKey(value)
    : dayKey(value);
}

/**
 * 对可见、已启用、逻辑为 after / before / notBeforeNow 的日期字段做比较。
 * now 为业务时区当前时间（YYYY-MM-DD HH:mm:ss）。
 * 返回 fieldId → 错误文案；参考字段不可用时跳过（发布校验已拦截该配置）。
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

    if (field.logic === 'after' || field.logic === 'before') {
      const reference = field.refFieldId
        ? form.fields[field.refFieldId]
        : undefined;
      if (
        !reference ||
        reference.type !== 'datetime' ||
        reference.status !== 'enabled' ||
        reference.pendingDelete ||
        reference.removedFromCanvas
      ) {
        continue;
      }
      const referenceValue = values[reference.id];
      if (!isFilled(referenceValue)) {
        errors[field.id] = `请先填写${reference.name}`;
        continue;
      }
      const targetKey = compareKey(field, reference, value);
      const referenceKey = compareKey(field, reference, referenceValue);
      if (field.logic === 'after' && targetKey <= referenceKey) {
        errors[field.id] = `${field.name}须晚于${reference.name}`;
      }
      if (field.logic === 'before' && targetKey >= referenceKey) {
        errors[field.id] = `${field.name}须早于${reference.name}`;
      }
      continue;
    }

    if (field.logic === 'notBeforeNow') {
      const targetKey =
        field.format === 'datetime' ? minuteKey(value) : dayKey(value);
      const nowKey = field.format === 'datetime' ? minuteKey(now) : dayKey(now);
      if (targetKey < nowKey) {
        const unit = field.format === 'datetime' ? '时间' : '日期';
        errors[field.id] = `${field.name}不能早于当前${unit}，请重新选择`;
      }
    }
  }
  return errors;
}
