/**
 * 节点默认值与节点隐藏选项（契约 v2.2）：纯函数，Web 与 APP 共用。
 * - applyNodeDefaults：打开新增/审批表单时，给本节点可编辑且为空的字段按来源赋值；
 * - visibleOptionsForNode：按节点的 hiddenOptionIds 过滤候选选项。
 */
import type {
  FieldConfig,
  FieldRef,
  FormConfig,
  ID,
  NodeFieldPermission,
  SelectField,
  ValueAssignment,
  WorkflowNode,
} from '../types';
import {
  isEditableField,
  isVisibleField,
  visibleFormLayout,
} from './formValues';
import type { SelectSourceCtx } from './selectSource';
import { resolveValueSource, type ValueSourceCtx } from './valueSource';

function permissionFieldId(form: FormConfig, ref: FieldRef): ID | null {
  if (ref.kind === 'field') {
    return form.fields[ref.fieldId] ? ref.fieldId : null;
  }
  const match = Object.values(form.fields).find(
    (field) => field.type === 'system' && field.systemKey === ref.key,
  );
  return match ? match.id : null;
}

function permissionMap(
  form: FormConfig,
  permissions: readonly NodeFieldPermission[],
): Map<ID, NodeFieldPermission> {
  const map = new Map<ID, NodeFieldPermission>();
  for (const permission of permissions) {
    const fieldId = permissionFieldId(form, permission.ref);
    if (fieldId) {
      map.set(fieldId, permission);
    }
  }
  return map;
}

function visibleCanvasFields(form: FormConfig): FieldConfig[] {
  const fields: FieldConfig[] = [];
  for (const item of visibleFormLayout(form)) {
    const list = item.kind === 'group' ? item.fields : [item.field];
    fields.push(...list);
  }
  return fields;
}

/** 本节点「表单内容」里可编辑的字段 id，按画布顺序。 */
export function nodeEditableFieldIds(
  form: FormConfig,
  permissions: readonly NodeFieldPermission[],
): ID[] {
  const map = permissionMap(form, permissions);
  return visibleCanvasFields(form)
    .filter((field) => {
      const permission = map.get(field.id);
      return (
        isEditableField(field) &&
        permission?.visible === true &&
        permission.editable === true
      );
    })
    .map((field) => field.id);
}

/** 节点默认值弹窗的目标候选：本节点可编辑的字段。 */
export function nodeDefaultTargetFields(
  form: FormConfig,
  permissions: readonly NodeFieldPermission[],
): FieldConfig[] {
  const editable = new Set(nodeEditableFieldIds(form, permissions));
  return visibleCanvasFields(form).filter((field) => editable.has(field.id));
}

function isEmptyValue(value: unknown): boolean {
  if (value === null || value === undefined) {
    return true;
  }
  if (typeof value === 'string') {
    return value.trim().length === 0;
  }
  if (Array.isArray(value)) {
    return value.length === 0;
  }
  return false;
}

export interface ApplyNodeDefaultsInput {
  form: FormConfig;
  values: Record<ID, unknown>;
  assignments: readonly ValueAssignment[];
  editableFieldIds: readonly ID[];
  ctx: Omit<ValueSourceCtx, 'form' | 'values'>;
}

/**
 * 节点默认值：只给本节点可编辑且为空的字段赋值，已有值不覆盖；
 * 来源为空、类型不兼容或不在候选范围内的不写。
 */
export function applyNodeDefaults<T extends Record<ID, unknown>>(
  input: ApplyNodeDefaultsInput,
): T {
  const editable = new Set(input.editableFieldIds);
  let next = { ...input.values } as T;
  for (const assignment of input.assignments) {
    const target = input.form.fields[assignment.targetFieldId];
    if (!target || !editable.has(target.id)) {
      continue;
    }
    if (!isEmptyValue(next[target.id])) {
      continue;
    }
    const resolved = resolveValueSource(assignment.source, target, {
      ...input.ctx,
      form: input.form,
      values: next as ValueSourceCtx['values'],
    });
    if (resolved === undefined) {
      continue;
    }
    next = { ...next, [target.id]: resolved };
  }
  return next;
}

/** 该字段是否提供节点隐藏选项（仅 custom、dict 选择器且节点可编辑时生效）。 */
export function supportsHiddenOptions(
  field: FieldConfig,
): field is SelectField {
  return (
    field.type === 'select' &&
    (field.sourceType === 'custom' || field.sourceType === 'dict')
  );
}

/** 当前节点各字段的隐藏选项 id（只收集可编辑且配置了隐藏选项的 custom/dict 选择器）。 */
export function hiddenOptionIdsForNode(
  form: FormConfig,
  permissions: readonly NodeFieldPermission[],
): Record<ID, ID[]> {
  const result: Record<ID, ID[]> = {};
  for (const permission of permissions) {
    if (permission.visible !== true || permission.editable !== true) {
      continue;
    }
    const hidden = permission.hiddenOptionIds;
    if (!hidden || hidden.length === 0) {
      continue;
    }
    const fieldId = permissionFieldId(form, permission.ref);
    if (!fieldId) {
      continue;
    }
    const field = form.fields[fieldId];
    if (!field || !supportsHiddenOptions(field)) {
      continue;
    }
    result[fieldId] = [...new Set(hidden)];
  }
  return result;
}

export interface VisibleOptionsResult {
  field: FieldConfig;
  selectCtx: SelectSourceCtx;
}

/**
 * 按节点隐藏选项过滤当前字段的候选：
 * - custom 选择器从 customOptions 去掉隐藏项；
 * - dict 选择器从对应字典的 items 去掉隐藏项（非自定义/字典或无隐藏项时原样返回）。
 * 记录里已有的值不在这里处理，仍按原值回显。
 */
export function visibleOptionsForNode(
  field: FieldConfig,
  hiddenOptionIds: readonly ID[] | undefined,
  selectCtx: SelectSourceCtx,
): VisibleOptionsResult {
  if (
    !hiddenOptionIds ||
    hiddenOptionIds.length === 0 ||
    !supportsHiddenOptions(field)
  ) {
    return { field, selectCtx };
  }
  const hidden = new Set(hiddenOptionIds);
  if (field.sourceType === 'custom') {
    return {
      field: {
        ...field,
        customOptions: field.customOptions.filter(
          (option) => !hidden.has(option.id),
        ),
      },
      selectCtx,
    };
  }
  if (field.sourceType === 'dict' && field.sourceId) {
    const dictId = field.sourceId;
    return {
      field,
      selectCtx: {
        ...selectCtx,
        optionSources: selectCtx.optionSources.map((source) =>
          source.id === dictId
            ? {
                ...source,
                items: source.items.filter((item) => !hidden.has(item.id)),
              }
            : source,
        ),
      },
    };
  }
  return { field, selectCtx };
}

/** 开始节点（没有时返回 null）。 */
export function startNodeOf(
  nodes: readonly WorkflowNode[],
): Extract<WorkflowNode, { kind: 'start' }> | null {
  return (
    nodes.find(
      (node): node is Extract<WorkflowNode, { kind: 'start' }> =>
        node.kind === 'start',
    ) ?? null
  );
}

/** 字段在当前节点是否可见且可编辑（按节点权限直接判断，供发布校验）。 */
export function isFieldEditableInNode(
  form: FormConfig,
  permissions: readonly NodeFieldPermission[],
  fieldId: ID,
): boolean {
  const field = form.fields[fieldId];
  if (!field || !isVisibleField(field) || !isEditableField(field)) {
    return false;
  }
  const permission = permissionMap(form, permissions).get(fieldId);
  return permission?.visible === true && permission.editable === true;
}
