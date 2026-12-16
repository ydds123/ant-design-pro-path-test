/**
 * 节点字段权限（契约 v2.0，Q-通用说明决定 3）：
 * - 涉及审批时按节点「表单内容」；未列出的字段不可见；
 * - 分类来源字段在所有节点强制可见、必填；
 * - 不涉及审批时回退到字段属性（必填取字段原值）；
 * - 字段已停用、待删除或不在画布时排除。
 * 纯函数，不依赖 React 与 store。
 */
import type {
  ConfigSnapshot,
  FieldConfig,
  FieldRef,
  FormConfig,
  ID,
  WorkflowNode,
} from '../types';
import { isEditableField, visibleFormLayout } from './formValues';

export interface EffectiveFieldPermission {
  fieldId: ID;
  ref: FieldRef;
  visible: boolean;
  editable: boolean;
  required: boolean;
}

function refOfField(field: FieldConfig): FieldRef {
  return field.type === 'system'
    ? { kind: 'system', key: field.systemKey }
    : { kind: 'field', fieldId: field.id };
}

/** 画布上的可见字段（启用、未删除、未移出画布），按画布顺序。 */
function canvasFields(form: FormConfig): FieldConfig[] {
  const fields: FieldConfig[] = [];
  for (const item of visibleFormLayout(form)) {
    const list = item.kind === 'group' ? item.fields : [item.field];
    fields.push(...list);
  }
  return fields;
}

/** 权限引用对应的字段 id：系统字段按 systemKey 匹配表单里的系统字段。 */
function permissionFieldId(form: FormConfig, ref: FieldRef): ID | null {
  if (ref.kind === 'field') {
    return form.fields[ref.fieldId] ? ref.fieldId : null;
  }
  const match = Object.values(form.fields).find(
    (field) => field.type === 'system' && field.systemKey === ref.key,
  );
  return match ? match.id : null;
}

function isCategorySource(snapshot: ConfigSnapshot, fieldId: ID): boolean {
  return snapshot.list.category?.fieldId === fieldId;
}

function permissionNodeOf(
  snapshot: ConfigSnapshot,
  target: ID | 'start',
): Extract<WorkflowNode, { kind: 'start' | 'approval' }> | null {
  const nodes = snapshot.workflow.nodes;
  if (target === 'start') {
    return (
      nodes.find(
        (node): node is Extract<WorkflowNode, { kind: 'start' }> =>
          node.kind === 'start',
      ) ?? null
    );
  }
  const node = nodes.find((item) => item.id === target);
  if (node && (node.kind === 'start' || node.kind === 'approval')) {
    return node;
  }
  return null;
}

/**
 * 生效的字段权限列表（含画布上全部可用字段，不可见字段 visible=false）。
 * nodeId 为 'start' 或开始节点 id 时取开始节点的表单内容。
 */
export function effectivePermissions(
  snapshot: ConfigSnapshot,
  nodeId: ID | 'start',
): EffectiveFieldPermission[] {
  const fields = canvasFields(snapshot.form);
  const involved = snapshot.menu.involveApproval === true;

  if (!involved) {
    return fields.map((field) => {
      const category = isCategorySource(snapshot, field.id);
      const editable = isEditableField(field);
      return {
        fieldId: field.id,
        ref: refOfField(field),
        visible: true,
        editable,
        required: (field.required || category) && editable,
      };
    });
  }

  const node = permissionNodeOf(snapshot, nodeId);
  if (!node) {
    return fields.map((field) => ({
      fieldId: field.id,
      ref: refOfField(field),
      visible: false,
      editable: false,
      required: false,
    }));
  }

  const byFieldId = new Map<
    ID,
    { visible: boolean; editable: boolean; required: boolean }
  >();
  for (const permission of node.fieldPermissions) {
    const fieldId = permissionFieldId(snapshot.form, permission.ref);
    if (fieldId) {
      byFieldId.set(fieldId, {
        visible: permission.visible,
        editable: permission.editable,
        required: permission.required,
      });
    }
  }

  return fields.map((field) => {
    const perm = byFieldId.get(field.id);
    const editableField = isEditableField(field);
    const category = isCategorySource(snapshot, field.id);
    if (category) {
      return {
        fieldId: field.id,
        ref: refOfField(field),
        visible: true,
        editable: editableField,
        required: true,
      };
    }
    const visible = perm?.visible === true;
    const editable = visible && perm?.editable === true && editableField;
    return {
      fieldId: field.id,
      ref: refOfField(field),
      visible,
      editable,
      required: editable && perm?.required === true,
    };
  });
}
