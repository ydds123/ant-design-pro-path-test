/**
 * 流程与审批的保存 / 发布校验（契约 v2.0，Q01 第 4 节、Q03 第 4 节）。
 * 统一委托 validateWorkflowGraph；发布时传入平台数据做实体存在性校验。
 * 待删除字段被流程引用时，发布阶段会自动从节点表单内容、审批人员引用字段、
 * 连线条件中裁剪，因此校验时把这些字段视为仍可用，避免发布被自身裁剪逻辑拦截。
 * 纯函数，不依赖 React 与 store。
 */
import type { ValidationIssue } from '../serviceContract';
import type { ConfigSnapshot, FieldConfig, FormConfig, ID } from '../types';
import { isApprovalInvolved } from './workflow';
import {
  validateWorkflowGraph,
  type WorkflowPlatform,
} from './workflowValidate';

/** 校验前把待删除字段临时标记为可用（发布写入时会被裁剪掉）。 */
function maskPendingDeleteFields(form: FormConfig): FormConfig {
  let changed = false;
  const fields: Record<ID, FieldConfig> = {};
  for (const [fieldId, field] of Object.entries(form.fields)) {
    if (field.pendingDelete) {
      fields[fieldId] = { ...field, pendingDelete: false };
      changed = true;
    } else {
      fields[fieldId] = field;
    }
  }
  return changed ? { ...form, fields } : form;
}

/** 保存草稿校验：只做结构与字段引用校验（不涉及审批时返回空）。 */
export function validateWorkflowForSave(
  snapshot: ConfigSnapshot,
): ValidationIssue[] {
  if (!isApprovalInvolved(snapshot)) {
    return [];
  }
  return validateWorkflowGraph(
    snapshot.workflow,
    maskPendingDeleteFields(snapshot.form),
    {},
  );
}

/** 发布校验：结构、字段引用、字典选项与人员/部门/岗位/角色存在性。 */
export function validateWorkflowForPublish(
  snapshot: ConfigSnapshot,
  platform: WorkflowPlatform = {},
): ValidationIssue[] {
  if (!isApprovalInvolved(snapshot)) {
    return [];
  }
  return validateWorkflowGraph(
    snapshot.workflow,
    maskPendingDeleteFields(snapshot.form),
    platform,
  );
}
