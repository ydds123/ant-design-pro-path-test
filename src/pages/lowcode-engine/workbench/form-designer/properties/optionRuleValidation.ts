import {
  type SelectSourceCtx,
  selectCandidates,
} from '../../../engine/rules/selectSource';
import type { FormConfig, ID, SelectField } from '../../../engine/types';

/** 可作为逻辑选项「条件字段」的字段：本表单的自定义选项/数据字典选择器（不含自己）。 */
export function conditionFieldCandidates(
  form: FormConfig,
  selfId: ID,
): SelectField[] {
  const result: SelectField[] = [];
  for (const field of Object.values(form.fields)) {
    if (field.type !== 'select' || field.id === selfId) {
      continue;
    }
    if (
      field.status !== 'enabled' ||
      field.pendingDelete ||
      field.removedFromCanvas
    ) {
      continue;
    }
    if (field.sourceType !== 'custom' && field.sourceType !== 'dict') {
      continue;
    }
    result.push(field);
  }
  return result;
}

/**
 * 逻辑选项的发布前校验：
 * - 条件字段已被删除（不存在/待删除/停用/来源不再是自定义选项或数据字典）；
 * - 条件选项已被删除（不在该字段当前候选中），或条件未选选项；
 * - 规则对应的选项本身已删除、规则引用了自己。
 */
export function validateOptionRulesForPublish(
  field: SelectField,
  form: FormConfig,
  selectCtx: SelectSourceCtx,
): string[] {
  if (field.optionRules.length === 0) {
    return [];
  }
  const messages: string[] = [];
  const ownIds = new Set(
    selectCandidates(field, selectCtx).items.map((item) => item.id),
  );
  field.optionRules.forEach((rule, index) => {
    const prefix = `逻辑选项第 ${index + 1} 项`;
    if (!ownIds.has(rule.optionId)) {
      messages.push(`${prefix}对应的选项已删除，请重新选择`);
    }
    for (const condition of rule.conditions) {
      if (condition.fieldId === field.id) {
        messages.push(`${prefix}不能引用本字段作为条件字段`);
        continue;
      }
      const conditionField = form.fields[condition.fieldId];
      if (
        !conditionField ||
        conditionField.type !== 'select' ||
        conditionField.status !== 'enabled' ||
        conditionField.pendingDelete ||
        conditionField.removedFromCanvas ||
        (conditionField.sourceType !== 'custom' &&
          conditionField.sourceType !== 'dict')
      ) {
        messages.push('逻辑选项引用的条件字段已删除，请重新选择');
        continue;
      }
      if (condition.optionIds.length === 0) {
        messages.push('逻辑选项的条件未选择选项');
        continue;
      }
      const validIds = new Set(
        selectCandidates(conditionField, selectCtx).items.map(
          (item) => item.id,
        ),
      );
      if (condition.optionIds.some((id) => !validIds.has(id))) {
        messages.push('逻辑选项引用的条件选项已删除，请重新选择');
      }
    }
  });
  return [...new Set(messages)];
}

/** 属性面板入口的配置摘要文案。 */
export function optionRuleSummary(field: SelectField): string {
  const optionIds = new Set(
    field.optionRules
      .filter((rule) => rule.conditions.length > 0)
      .map((rule) => rule.optionId),
  );
  if (optionIds.size === 0) {
    return '暂未配置显示条件';
  }
  return `已为 ${optionIds.size} 个选项配置显示条件`;
}
