/**
 * 条件默认（PRD 5.4）：目标/来源候选、保存校验、发布提醒与运行时赋值。
 * 纯函数，不依赖 React 与 store。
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
  OptionSource,
  SelectField,
  SystemFieldKey,
} from '../types';
import { canvasFieldIds } from './canvasOps';
import {
  type FormValues,
  isVisibleField,
  validOptionItems,
} from './formValues';

export type ConditionalDefaultsField = SelectField | CategoryTreeField;

/** 可作为赋值目标的字段类型：非系统、非单据编号、非自定义表格、非附件、非富文本、非地图、非分类树。 */
const TARGET_TYPES = new Set<FieldConfig['type']>([
  'text',
  'textarea',
  'number',
  'datetime',
  'select',
]);

/** 文本目标可用的系统字段：创建人、修改人（姓名）、创建部门、修改部门（名称）、业务编号。 */
const TEXT_SYSTEM_SOURCES: SystemFieldKey[] = [
  'createBy',
  'updateBy',
  'createDept',
  'updateDept',
  'businessNo',
];

/** 日期目标可用的系统字段：创建时间、最近更新时间。 */
const DATETIME_SYSTEM_SOURCES: SystemFieldKey[] = ['createTime', 'updateTime'];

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

function systemSourceKeys(target: FieldConfig): SystemFieldKey[] {
  if (target.type === 'text') {
    return TEXT_SYSTEM_SOURCES;
  }
  if (target.type === 'datetime') {
    return DATETIME_SYSTEM_SOURCES;
  }
  return [];
}

/** 自定义字段是否可作为目标的来源。 */
function isCompatibleCustomSource(
  target: FieldConfig,
  source: FieldConfig,
): boolean {
  if (source.id === target.id || !isVisibleField(source)) {
    return false;
  }
  switch (target.type) {
    case 'text':
      return source.type === 'text' || source.type === 'textarea';
    case 'textarea':
      return source.type === 'text' || source.type === 'textarea';
    case 'number':
      return source.type === 'number';
    case 'datetime':
      return source.type === 'datetime';
    case 'select':
      return (
        source.type === 'select' &&
        target.sourceId !== null &&
        source.sourceId === target.sourceId
      );
    default:
      return false;
  }
}

/**
 * 来源候选：与目标类型相容的自定义字段及系统字段，排除目标自身；
 * 自定义字段按画布顺序在前，系统字段按画布顺序在后。
 */
export function sourceCandidates(
  form: FormConfig,
  target: FieldConfig,
): FieldRef[] {
  if (!TARGET_TYPES.has(target.type)) {
    return [];
  }
  const custom: FieldRef[] = [];
  const system: FieldRef[] = [];
  const allowedSystemKeys = systemSourceKeys(target);
  for (const field of canvasFields(form)) {
    if (field.type === 'system') {
      if (
        isVisibleField(field) &&
        allowedSystemKeys.includes(field.systemKey)
      ) {
        system.push({ kind: 'system', key: field.systemKey });
      }
      continue;
    }
    if (isCompatibleCustomSource(target, field)) {
      custom.push({ kind: 'field', fieldId: field.id });
    }
  }
  return [...custom, ...system];
}

export function systemFieldLabel(key: SystemFieldKey): string {
  return SYSTEM_FIELDS.find((item) => item.key === key)?.label ?? key;
}

export function sourceRefLabel(ref: FieldRef, form: FormConfig): string {
  if (ref.kind === 'system') {
    return systemFieldLabel(ref.key);
  }
  return form.fields[ref.fieldId]?.name ?? ref.fieldId;
}

export function sameFieldRef(left: FieldRef, right: FieldRef): boolean {
  if (left.kind !== right.kind) {
    return false;
  }
  if (left.kind === 'system' && right.kind === 'system') {
    return left.key === right.key;
  }
  if (left.kind === 'field' && right.kind === 'field') {
    return left.fieldId === right.fieldId;
  }
  return false;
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

  const edges = rules.flatMap(({ rule }) =>
    rule.assignments
      .filter((assignment) => assignment.sourceRef.kind === 'field')
      .map((assignment) => ({
        source:
          assignment.sourceRef.kind === 'field'
            ? assignment.sourceRef.fieldId
            : '',
        target: assignment.targetFieldId,
      })),
  );
  const cyclic = cyclicFieldIds(edges);
  if (cyclic.size > 0) {
    const reported = new Set<ID>();
    for (const { owner, rule } of rules) {
      if (reported.has(owner.id)) {
        continue;
      }
      const participates = rule.assignments.some(
        (assignment) =>
          cyclic.has(assignment.targetFieldId) ||
          (assignment.sourceRef.kind === 'field' &&
            cyclic.has(assignment.sourceRef.fieldId)),
      );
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
  optionSources: OptionSource[],
): boolean {
  if (field.type === 'categoryTree') {
    return field.nodes.some((node) => node.id === optionId);
  }
  const source = field.sourceId
    ? optionSources.find((item) => item.id === field.sourceId)
    : undefined;
  if (!source) {
    return false;
  }
  return validOptionItems(source).some((item) => item.id === optionId);
}

/**
 * 发布提醒（PRD 5.4 异常）：触发选项失效；目标或来源字段停用、移出画布、
 * 待删除或类型已不相容。返回文案列表。
 */
export function validateConditionalDefaultsForPublish(
  field: ConditionalDefaultsField,
  form: FormConfig,
  optionSources: OptionSource[],
): string[] {
  const messages: string[] = [];
  const targets = targetCandidates(form, field.id);
  for (const rule of field.conditionalDefaults) {
    if (!isTriggerOptionValid(field, rule.triggerOptionId, optionSources)) {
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
      const candidates = sourceCandidates(form, target);
      if (
        !candidates.some((candidate) =>
          sameFieldRef(candidate, assignment.sourceRef),
        )
      ) {
        messages.push(
          `条件默认引用的${sourceRefLabel(assignment.sourceRef, form)}已不可用，请重新选择或取消该规则`,
        );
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

/**
 * 运行时赋值（PRD 5.4）：changedFieldId 的新值包含某规则的触发选项时，
 * 目标当前为空且来源有值 → 写入；只执行这一层，不连锁。
 */
export function applyConditionalDefaults(
  form: FormConfig,
  values: FormValues,
  changedFieldId: ID,
  sysValues: Partial<Record<SystemFieldKey, FieldValue>>,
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
      const sourceValue =
        assignment.sourceRef.kind === 'system'
          ? sysValues[assignment.sourceRef.key]
          : next[assignment.sourceRef.fieldId];
      if (sourceValue === null || sourceValue === undefined) {
        continue;
      }
      if (isEmptyValue(sourceValue)) {
        continue;
      }
      next[target.id] = sourceValue;
    }
  }
  return next;
}
