/**
 * 节点相关的字段权限辅助（契约 v3.0 起节点默认值与节点隐藏选项已移除，
 * 运行时改为字段上的「节点取值」与「逻辑选项」；这里保留节点权限解析用的纯函数）。
 */
import type {
  FieldConfig,
  FieldRef,
  FormConfig,
  ID,
  NodeFieldPermission,
  WorkflowNode,
} from '../types';
import {
  isEditableField,
  isVisibleField,
  visibleFormLayout,
} from './formValues';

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
        permission?.editable === true
      );
    })
    .map((field) => field.id);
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
  return permission?.visible === true && permission?.editable === true;
}
