/**
 * 逻辑表单（契约 v1.2，PRD 3.3「是否逻辑表单」）：纯函数。
 * - 被任一规则指向的目标字段默认隐藏；任一指向它的规则命中则显示；
 * - 多选时规则里的指定选项须全部选中才算命中；规则之间为「或」。
 */
import type {
  CategoryTreeField,
  FieldConfig,
  FieldValue,
  FormConfig,
  ID,
  SelectField,
} from '../types';
import type { FormValues } from './formValues';
import { fieldDefaultValue } from './formValues';
import { canHaveRules, type SelectSourceCtx } from './selectSource';

type LogicOwner = SelectField | CategoryTreeField;

/** 参与逻辑表单的字段：画布上、启用、未待删除、允许配逻辑表单的选择器或分类树。 */
function logicOwnerFields(form: FormConfig): LogicOwner[] {
  const result: LogicOwner[] = [];
  for (const node of form.canvas) {
    const fieldIds = node.kind === 'group' ? node.fieldIds : [node.fieldId];
    for (const fieldId of fieldIds) {
      const field = form.fields[fieldId];
      const logicAllowed =
        field?.type === 'categoryTree' ||
        (field?.type === 'select' && canHaveRules(field.sourceType));
      if (
        field &&
        logicAllowed &&
        field.status === 'enabled' &&
        !field.pendingDelete &&
        !field.removedFromCanvas &&
        (field.logicRules?.length ?? 0) > 0
      ) {
        result.push(field as LogicOwner);
      }
    }
  }
  return result;
}

/** 选择器的值转为已选选项 id 集合。 */
function selectedOptionIds(value: FieldValue | undefined): Set<ID> {
  const ids = new Set<ID>();
  if (!Array.isArray(value)) {
    return ids;
  }
  for (const item of value) {
    if (
      typeof item === 'object' &&
      item !== null &&
      'id' in item &&
      typeof item.id === 'string'
    ) {
      ids.add(item.id);
    }
  }
  return ids;
}

/**
 * 计算每个字段当前是否被逻辑表单隐藏：
 * 被任一规则指向的字段默认隐藏；任一指向它的规则命中则显示。
 */
export function hiddenByLogic(form: FormConfig, values: FormValues): Set<ID> {
  const referenced = new Set<ID>();
  const hit = new Set<ID>();
  for (const owner of logicOwnerFields(form)) {
    const selected = selectedOptionIds(values[owner.id]);
    for (const rule of owner.logicRules ?? []) {
      const matched =
        rule.triggerOptionIds.length > 0 &&
        rule.triggerOptionIds.every((optionId) => selected.has(optionId));
      for (const targetId of rule.targetFieldIds) {
        referenced.add(targetId);
        if (matched) {
          hit.add(targetId);
        }
      }
    }
  }
  const hidden = new Set<ID>();
  for (const targetId of referenced) {
    if (!hit.has(targetId)) {
      hidden.add(targetId);
    }
  }
  return hidden;
}

/** 值变化后：新隐藏的目标字段清空值并回填其默认值（initialValues 的单字段版本）。 */
export function applyLogicVisibility(
  form: FormConfig,
  prev: FormValues,
  next: FormValues,
  ctx: SelectSourceCtx,
): FormValues {
  const before = hiddenByLogic(form, prev);
  const after = hiddenByLogic(form, next);
  const newlyHidden = [...after].filter((fieldId) => !before.has(fieldId));
  if (newlyHidden.length === 0) {
    return next;
  }
  const result: FormValues = { ...next };
  for (const fieldId of newlyHidden) {
    const field = form.fields[fieldId];
    if (!field) {
      continue;
    }
    result[fieldId] = fieldDefaultValue(field, ctx);
  }
  return result;
}

/** 画布上可作为逻辑表单目标的字段：启用、未待删除、可录入（非系统字段、非单据编号）。 */
export function logicTargetCandidates(
  form: FormConfig,
  selfFieldId: ID,
): FieldConfig[] {
  const result: FieldConfig[] = [];
  for (const node of form.canvas) {
    const fieldIds = node.kind === 'group' ? node.fieldIds : [node.fieldId];
    for (const fieldId of fieldIds) {
      const field = form.fields[fieldId];
      if (
        field &&
        field.id !== selfFieldId &&
        field.status === 'enabled' &&
        !field.pendingDelete &&
        !field.removedFromCanvas &&
        field.type !== 'system' &&
        field.type !== 'serialNo'
      ) {
        result.push(field);
      }
    }
  }
  return result;
}

/** 谁在用逻辑表单控制这个字段：字段名、第几条规则。画布标记与悬浮说明使用。 */
export function logicControllers(
  form: FormConfig,
  fieldId: ID,
): Array<{ ownerId: ID; ownerName: string; ruleIndex: number }> {
  const result: Array<{ ownerId: ID; ownerName: string; ruleIndex: number }> =
    [];
  for (const owner of logicOwnerFields(form)) {
    (owner.logicRules ?? []).forEach((rule, index) => {
      if (rule.targetFieldIds.includes(fieldId)) {
        result.push({
          ownerId: owner.id,
          ownerName: owner.name,
          ruleIndex: index + 1,
        });
      }
    });
  }
  return result;
}
