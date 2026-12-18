/**
 * 逻辑选项（契约 v3.0）：按当前表单值判断选择器的哪些选项可见。
 * - 规则配在字段的 optionRules 上（仅 custom、dict 选择器）；
 * - 某选项配了规则时，只有它的 conditions 全部满足（且）才提供该选项；
 * - 条件字段只能是本表单的 custom、dict 选择器；op：in 等于任一，notIn 不等于任一；
 * - 不满足时候选里去掉，记录里已有的值照常回显（校验仍按全部候选）。
 * 纯函数，Web 与 APP 共用。
 */
import type { FieldValue, ID, SelectField } from '../types';

function isOptionRefLike(
  item: unknown,
): item is { id: ID; label?: unknown; sourceId?: ID } {
  return (
    typeof item === 'object' &&
    item !== null &&
    'id' in item &&
    typeof (item as { id?: unknown }).id === 'string'
  );
}

/** 取选择器当前值的选项 id 集合（单选/多选统一处理）。 */
export function selectedOptionIds(value: FieldValue | undefined): Set<ID> {
  const ids = new Set<ID>();
  if (Array.isArray(value)) {
    for (const item of value) {
      if (isOptionRefLike(item)) {
        ids.add(item.id);
      }
    }
    return ids;
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    ids.add(value);
  }
  return ids;
}

/** 某个选项在当前表单值下是否可见（没有规则或条件全部满足时可见）。 */
export function isOptionVisible(
  field: SelectField,
  optionId: ID,
  values: Record<ID, FieldValue | undefined | null>,
): boolean {
  const rules = field.optionRules.filter((rule) => rule.optionId === optionId);
  if (rules.length === 0) {
    return true;
  }
  return rules.every((rule) =>
    rule.conditions.every((condition) => {
      const selected = selectedOptionIds(values[condition.fieldId] ?? null);
      const hit = condition.optionIds.some((id) => selected.has(id));
      return condition.op === 'in' ? hit : !hit;
    }),
  );
}

/** 过滤候选项：返回在当前表单值下可见的选项。 */
export function filterVisibleOptions<T extends { id: ID }>(
  field: SelectField,
  items: readonly T[],
  values: Record<ID, FieldValue | undefined | null>,
): T[] {
  if (field.optionRules.length === 0) {
    return [...items];
  }
  return items.filter((item) => isOptionVisible(field, item.id, values));
}

/** 当前表单值下可见的选项 id 集合（供测试与调用方复用）。 */
export function visibleOptionIdSet(
  field: SelectField,
  items: readonly { id: ID }[],
  values: Record<ID, FieldValue | undefined | null>,
): Set<ID> {
  return new Set(
    filterVisibleOptions(field, items, values).map((item) => item.id),
  );
}
