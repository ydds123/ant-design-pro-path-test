/**
 * 按节点表单内容得到的生效表单（契约 v2.0，Q-通用说明决定 3）：
 * 涉及审批的台账，字段的显示、可编辑、必填由流程节点决定；
 * 分类来源字段在所有节点强制可见、必填。
 * 纯函数，不依赖 React 与 store。
 */
import { deepClone } from '../../clone';
import type { ConfigSnapshot, FormConfig, ID } from '../../types';
import { effectivePermissions } from '../workflowPermissions';

export interface EffectiveFormOptions {
  /**
   * 暂存（保存记录 / 审批暂存）不校验必填：
   * 除分类来源字段外，其余字段的 required 一律置为 false；
   * 格式与唯一性校验仍按可见字段执行。
   */
  relaxRequired?: boolean;
}

export interface EffectiveFormResult {
  form: FormConfig;
  visibleFieldIds: ID[];
  editableFieldIds: ID[];
  requiredFieldIds: ID[];
}

/**
 * 生成节点生效的表单：画布只保留可见字段，字段 required 按节点权限覆盖；
 * 返回可见 / 可编辑 / 必填字段 id，供服务与界面复用。
 */
export function effectiveFormFor(
  snapshot: ConfigSnapshot,
  nodeId: ID | 'start',
  options: EffectiveFormOptions = {},
): EffectiveFormResult {
  const permissions = effectivePermissions(snapshot, nodeId);
  const byFieldId = new Map(
    permissions.map((permission) => [permission.fieldId, permission]),
  );
  const categoryFieldId = snapshot.list.category?.fieldId ?? null;
  const visibleFieldIds: ID[] = [];
  const editableFieldIds: ID[] = [];
  const requiredFieldIds: ID[] = [];

  const form = deepClone(snapshot.form);
  for (const field of Object.values(form.fields)) {
    const permission = byFieldId.get(field.id);
    if (!permission?.visible) {
      field.required = false;
      continue;
    }
    visibleFieldIds.push(field.id);
    if (permission.editable) {
      editableFieldIds.push(field.id);
    }
    const isCategory = categoryFieldId === field.id;
    const required = options.relaxRequired
      ? isCategory
      : permission.required || isCategory;
    field.required = required;
    if (required) {
      requiredFieldIds.push(field.id);
    }
  }

  const visibleSet = new Set(visibleFieldIds);
  const canvas: FormConfig['canvas'] = [];
  for (const node of form.canvas) {
    if (node.kind === 'standalone') {
      if (visibleSet.has(node.fieldId)) {
        canvas.push(node);
      }
      continue;
    }
    const fieldIds = node.fieldIds.filter((fieldId) => visibleSet.has(fieldId));
    if (fieldIds.length > 0) {
      canvas.push({ ...node, fieldIds });
    }
  }
  form.canvas = canvas;

  return { form, visibleFieldIds, editableFieldIds, requiredFieldIds };
}

/** 只保留允许提交的字段值（不可编辑 / 不可见字段不写入）。 */
export function pickEditableByPermission(
  values: Record<ID, unknown>,
  editableFieldIds: Iterable<ID>,
): Record<ID, unknown> {
  const allowed = new Set(editableFieldIds);
  const result: Record<ID, unknown> = {};
  for (const [fieldId, value] of Object.entries(values)) {
    if (allowed.has(fieldId)) {
      result[fieldId] = value;
    }
  }
  return result;
}
