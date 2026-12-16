/**
 * 流程与审批的保存 / 发布校验（契约 v2.0，Q01 第 4 节）。
 * 统一委托 validateWorkflowGraph；发布时传入平台数据做实体存在性校验。
 * 纯函数，不依赖 React 与 store。
 */
import type { ValidationIssue } from '../serviceContract';
import type { ConfigSnapshot } from '../types';
import { isApprovalInvolved } from './workflow';
import {
  validateWorkflowGraph,
  type WorkflowPlatform,
} from './workflowValidate';

/** 保存草稿校验：只做结构与字段引用校验（不涉及审批时返回空）。 */
export function validateWorkflowForSave(
  snapshot: ConfigSnapshot,
): ValidationIssue[] {
  if (!isApprovalInvolved(snapshot)) {
    return [];
  }
  return validateWorkflowGraph(snapshot.workflow, snapshot.form, {});
}

/** 发布校验：结构、字段引用、字典选项与人员/部门/岗位/角色存在性。 */
export function validateWorkflowForPublish(
  snapshot: ConfigSnapshot,
  platform: WorkflowPlatform = {},
): ValidationIssue[] {
  if (!isApprovalInvolved(snapshot)) {
    return [];
  }
  return validateWorkflowGraph(snapshot.workflow, snapshot.form, platform);
}
