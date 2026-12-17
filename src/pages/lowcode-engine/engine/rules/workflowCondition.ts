/**
 * 出线条件摘要（纯函数）：表单字段名 + 条件运算符 + 值文案。
 * 配置端连线面板、画布连线标签与只读流程图共用。
 */
import { SYSTEM_FIELDS } from '../constants';
import type { FieldRef, FieldValue, FormConfig, WorkflowEdge } from '../types';

export const CONDITION_OP_LABELS: Record<'eq' | 'ne', string> = {
  eq: '等于',
  ne: '不等于',
};

export function isOptionRefLike(
  item: unknown,
): item is { id: string; label: string; sourceId?: string } {
  return (
    typeof item === 'object' && item !== null && 'label' in item && 'id' in item
  );
}

export function fieldNameByRef(
  form: FormConfig | null | undefined,
  ref: FieldRef,
): string {
  if (ref.kind === 'field') {
    return form?.fields[ref.fieldId]?.name ?? ref.fieldId;
  }
  const systemField = form
    ? Object.values(form.fields).find(
        (field) => field.type === 'system' && field.systemKey === ref.key,
      )
    : undefined;
  if (systemField) {
    return systemField.name;
  }
  return SYSTEM_FIELDS.find((item) => item.key === ref.key)?.label ?? ref.key;
}

function conditionValueLabel(value: FieldValue): string {
  if (value === null || value === undefined) {
    return '（空）';
  }
  if (typeof value === 'string') {
    return value.length > 0 ? value : '（空）';
  }
  if (typeof value === 'number') {
    return String(value);
  }
  if (Array.isArray(value)) {
    const labels = value
      .map((item) => {
        if (isOptionRefLike(item)) {
          return item.label;
        }
        if (typeof item === 'string') {
          return item;
        }
        return '';
      })
      .filter((label) => label.length > 0);
    return labels.length > 0 ? labels.join('、') : '（空）';
  }
  return '（不可比较的值）';
}

export function conditionSummary(
  edge: WorkflowEdge,
  form: FormConfig | null | undefined,
): string {
  if (edge.isDefault) {
    return '默认出线';
  }
  const condition = edge.condition;
  if (!condition || condition.rules.length === 0) {
    return '无条件';
  }
  const joiner = condition.match === 'all' ? ' 并且 ' : ' 或者 ';
  return condition.rules
    .map(
      (rule) =>
        `${fieldNameByRef(form, rule.ref)} ${CONDITION_OP_LABELS[rule.op]} ${conditionValueLabel(rule.value)}`,
    )
    .join(joiner);
}
