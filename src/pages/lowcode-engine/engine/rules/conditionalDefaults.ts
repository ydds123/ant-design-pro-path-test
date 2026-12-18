/**
 * 条件默认（PRD 5.4）：目标/来源候选、保存校验、发布提醒与运行时赋值。
 * 契约 v2.2：赋值项使用 ValueAssignment（source 为 ValueSource），
 * 客户端按选项触发、服务端落库前再整体执行一遍。纯函数，不依赖 React 与 store。
 */
import { SYSTEM_FIELDS } from '../constants';
import type { ValidationIssue } from '../serviceContract';
import type {
  CategoryTreeField,
  ConditionalDefaultRule,
  FieldConfig,
  FieldRef,
  FieldValue,
  FormConfig,
  ID,
  SelectField,
  SystemFieldKey,
  ValueAssignment,
  ValueSource,
} from '../types';
import { canvasFieldIds } from './canvasOps';
import { type FormValues, isVisibleField } from './formValues';
import { type SelectSourceCtx, selectCandidates } from './selectSource';
import {
  fieldRefLabel,
  resolveValueSource,
  sameFieldRef,
  sourceCandidates,
  VALUE_SOURCE_KIND_LABELS,
  type ValueSourceCtx,
  valueSourceCandidates,
} from './valueSource';

export { sourceCandidates } from './valueSource';

export type ConditionalDefaultsField = SelectField | CategoryTreeField;

/** 可作为赋值目标的字段类型：非系统、非单据编号、非自定义表格、非附件、非富文本、非地图、非分类树。 */
const TARGET_TYPES = new Set<FieldConfig['type']>([
  'text',
  'textarea',
  'number',
  'datetime',
  'select',
]);

function isConditionalOwner(
  field: FieldConfig,
): field is ConditionalDefaultsField {
  return field.type === 'select' || field.type === 'categoryTree';
}

/** 画布顺序上的全部字段（含系统字段），已剔除不存在的引用。 */
function canvasFields(form: FormConfig): FieldConfig[] {
  const fields: FieldConfig[] = [];
  for (const fieldId of canvasFieldIds(form)) {
    const field = form.fields[fieldId];
    if (field) {
      fields.push(field);
    }
  }
  return fields;
}

/** 目标候选：可见、可录入的字段，排除规则所在字段，按画布顺序。 */
export function targetCandidates(
  form: FormConfig,
  ownerFieldId: ID,
): FieldConfig[] {
  return canvasFields(form).filter(
    (field) =>
      field.id !== ownerFieldId &&
      isVisibleField(field) &&
      TARGET_TYPES.has(field.type),
  );
}

export function systemFieldLabel(key: SystemFieldKey): string {
  return SYSTEM_FIELDS.find((item) => item.key === key)?.label ?? key;
}

function allConditionalRules(
  form: FormConfig,
): Array<{ owner: ConditionalDefaultsField; rule: ConditionalDefaultRule }> {
  const result: Array<{
    owner: ConditionalDefaultsField;
    rule: ConditionalDefaultRule;
  }> = [];
  for (const field of Object.values(form.fields)) {
    if (
      isConditionalOwner(field) &&
      !field.pendingDelete &&
      field.conditionalDefaults.length > 0
    ) {
      for (const rule of field.conditionalDefaults) {
        result.push({ owner: field, rule });
      }
    }
  }
  return result;
}

/** 找出来源→目标边上的环：返回处在环上的字段 id。 */
function cyclicFieldIds(edges: Array<{ source: ID; target: ID }>): Set<ID> {
  const adjacency = new Map<ID, ID[]>();
  const nodes = new Set<ID>();
  for (const edge of edges) {
    nodes.add(edge.source);
    nodes.add(edge.target);
    const list = adjacency.get(edge.source) ?? [];
    list.push(edge.target);
    adjacency.set(edge.source, list);
  }

  const cyclic = new Set<ID>();
  for (const start of nodes) {
    const visited = new Set<ID>();
    const stack = [...(adjacency.get(start) ?? [])];
    while (stack.length > 0) {
      const next = stack.pop() as ID;
      if (next === start) {
        cyclic.add(start);
        break;
      }
      if (visited.has(next)) {
        continue;
      }
      visited.add(next);
      stack.push(...(adjacency.get(next) ?? []));
    }
  }
  return cyclic;
}

function fieldCopyRef(source: ValueSource): FieldRef | null {
  return source.kind === 'field' ? source.ref : null;
}

/**
 * 保存草稿校验（PRD 5.4 异常）：
 * - 同一条规则里同一目标出现两次；
 * - 全表所有规则的「来源→目标」边形成环。
 */
export function validateConditionalDefaultsForSave(
  form: FormConfig,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const rules = allConditionalRules(form);

  for (const { owner, rule } of rules) {
    const seen = new Set<ID>();
    const duplicated = new Set<ID>();
    for (const assignment of rule.assignments) {
      if (seen.has(assignment.targetFieldId)) {
        duplicated.add(assignment.targetFieldId);
      }
      seen.add(assignment.targetFieldId);
    }
    if (duplicated.size > 0) {
      issues.push({
        tab: 'form',
        target: owner.id,
        message: '同一条件不能重复写同一目标，请调整目标字段',
      });
    }
  }

  const edges: Array<{ source: ID; target: ID }> = [];
  for (const { rule } of rules) {
    for (const assignment of rule.assignments) {
      const ref = fieldCopyRef(assignment.source);
      if (ref && ref.kind === 'field') {
        edges.push({ source: ref.fieldId, target: assignment.targetFieldId });
      }
    }
  }
  const cyclic = cyclicFieldIds(edges);
  if (cyclic.size > 0) {
    const reported = new Set<ID>();
    for (const { owner, rule } of rules) {
      if (reported.has(owner.id)) {
        continue;
      }
      const participates = rule.assignments.some((assignment) => {
        if (cyclic.has(assignment.targetFieldId)) {
          return true;
        }
        const ref = fieldCopyRef(assignment.source);
        return Boolean(ref && ref.kind === 'field' && cyclic.has(ref.fieldId));
      });
      if (participates) {
        reported.add(owner.id);
        issues.push({
          tab: 'form',
          target: owner.id,
          message: '条件默认形成循环引用，请调整目标或来源字段',
        });
      }
    }
  }
  return issues;
}

/** 触发选项在规则所在字段当前来源里是否仍有效。 */
function isTriggerOptionValid(
  field: ConditionalDefaultsField,
  optionId: ID,
  selectCtx: SelectSourceCtx,
): boolean {
  if (field.type === 'categoryTree') {
    return field.nodes.some((node) => node.id === optionId);
  }
  return selectCandidates(field, selectCtx).items.some(
    (item) => item.id === optionId,
  );
}

function sourceUnavailableMessage(
  source: ValueSource,
  form: FormConfig,
): string {
  if (source.kind === 'field') {
    return `条件默认引用的${fieldRefLabel(source.ref, form)}已不可用，请重新选择或取消该规则`;
  }
  return `条件默认引用的${VALUE_SOURCE_KIND_LABELS[source.kind]}与目标字段类型不兼容，请重新选择或取消该规则`;
}

/**
 * 发布提醒（PRD 5.4 异常）：触发选项失效；目标或来源字段停用、移出画布、
 * 待删除或类型已不相容。返回文案列表。
 */
export function validateConditionalDefaultsForPublish(
  field: ConditionalDefaultsField,
  form: FormConfig,
  selectCtx: SelectSourceCtx,
): string[] {
  const messages: string[] = [];
  const targets = targetCandidates(form, field.id);
  for (const rule of field.conditionalDefaults) {
    if (!isTriggerOptionValid(field, rule.triggerOptionId, selectCtx)) {
      messages.push('触发选项已失效，请重新选择或移除该规则');
    }
    for (const assignment of rule.assignments) {
      const target = form.fields[assignment.targetFieldId];
      if (!target || !targets.some((item) => item.id === target.id)) {
        messages.push(
          `条件默认引用的${target?.name ?? assignment.targetFieldId}已不可用，请重新选择或取消该规则`,
        );
        continue;
      }
      const source = assignment.source;
      if (source.kind === 'field') {
        const candidates = sourceCandidates(form, target);
        if (
          !candidates.some((candidate) => sameFieldRef(candidate, source.ref))
        ) {
          messages.push(sourceUnavailableMessage(source, form));
        }
        continue;
      }
      if (!valueSourceCandidates(target, form).kinds.includes(source.kind)) {
        messages.push(sourceUnavailableMessage(source, form));
      }
    }
  }
  return [...new Set(messages)];
}

function isEmptyValue(value: FieldValue | undefined): boolean {
  if (value === null || value === undefined) {
    return true;
  }
  if (Array.isArray(value)) {
    return value.length === 0;
  }
  if (typeof value === 'string') {
    return value.trim().length === 0;
  }
  return false;
}

/** 选择器/分类树的值转为选项 id 列表。 */
function selectedOptionIds(value: FieldValue | undefined): ID[] {
  if (!Array.isArray(value)) {
    return typeof value === 'string' ? [value] : [];
  }
  const ids: ID[] = [];
  for (const item of value) {
    if (
      typeof item === 'object' &&
      item !== null &&
      'id' in item &&
      typeof item.id === 'string'
    ) {
      ids.push(item.id);
    }
  }
  return ids;
}

export type ConditionalDefaultsCtx = Omit<ValueSourceCtx, 'form' | 'values'>;

function applyAssignmentValue(
  assignment: ValueAssignment,
  target: FieldConfig,
  form: FormConfig,
  values: FormValues,
  ctx: ConditionalDefaultsCtx,
): FieldValue | undefined {
  return resolveValueSource(assignment.source, target, {
    ...ctx,
    form,
    values,
  });
}

/**
 * 客户端运行时赋值（PRD 5.4）：changedFieldId 的新值包含某规则的触发选项时，
 * 目标当前为空且来源有值 → 写入；只执行这一层，不连锁。
 */
export function applyConditionalDefaults(
  form: FormConfig,
  values: FormValues,
  changedFieldId: ID,
  ctx: ConditionalDefaultsCtx,
): FormValues {
  const owner = form.fields[changedFieldId];
  if (!owner || !isConditionalOwner(owner)) {
    return values;
  }
  if (owner.conditionalDefaults.length === 0) {
    return values;
  }
  const selected = selectedOptionIds(values[changedFieldId]);
  if (selected.length === 0) {
    return values;
  }

  const next: FormValues = { ...values };
  for (const rule of owner.conditionalDefaults) {
    if (!selected.includes(rule.triggerOptionId)) {
      continue;
    }
    for (const assignment of rule.assignments) {
      const target = form.fields[assignment.targetFieldId];
      if (!target || !isVisibleField(target)) {
        continue;
      }
      if (!isEmptyValue(next[target.id])) {
        continue;
      }
      const resolved = applyAssignmentValue(
        assignment,
        target,
        form,
        next,
        ctx,
      );
      if (resolved === undefined) {
        continue;
      }
      next[target.id] = resolved;
    }
  }
  return next;
}

/**
 * 服务端落库前的条件默认（契约 v2.2）：按本次保存后的值整体再执行一遍；
 * 目标在当前节点不可见或不可编辑也照写；只写空值，不连锁（来源取本次保存前的值）。
 * 调用方传入的快照表单应为完整表单（而不是按节点权限裁剪后的表单）。
 */
export function applyAllConditionalDefaults(
  form: FormConfig,
  values: FormValues,
  ctx: ConditionalDefaultsCtx,
): FormValues {
  const next: FormValues = { ...values };
  for (const { owner, rule } of allConditionalRules(form)) {
    const selected = selectedOptionIds(values[owner.id]);
    if (selected.length === 0 || !selected.includes(rule.triggerOptionId)) {
      continue;
    }
    for (const assignment of rule.assignments) {
      const target = form.fields[assignment.targetFieldId];
      if (!target || target.pendingDelete) {
        continue;
      }
      if (!isEmptyValue(next[target.id])) {
        continue;
      }
      const resolved = applyAssignmentValue(
        assignment,
        target,
        form,
        values,
        ctx,
      );
      if (resolved === undefined) {
        continue;
      }
      next[target.id] = resolved;
    }
  }
  return next;
}
