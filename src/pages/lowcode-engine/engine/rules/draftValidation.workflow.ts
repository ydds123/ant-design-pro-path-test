/**
 * 流程与审批的保存 / 发布校验（PRD 5.1 延伸到流程，契约 v1.3）。
 * - 保存草稿：结构 save 级问题阻止保存；
 * - 发布：结构 publish 级问题 + 字段引用失效（节点字段权限、出线条件、办理人规则）；
 * - 引用的字段待删除不拦截：发布时自动裁剪，但裁剪后导致分支条件为空或节点无办理人时拦截。
 * 纯函数，不依赖 React 与 store。
 */
import type { ValidationIssue } from '../serviceContract';
import type {
  AssigneeRule,
  ConfigSnapshot,
  FieldRef,
  FormConfig,
  ID,
  WorkflowNode,
} from '../types';
import { canvasFieldIds } from './canvasOps';
import { fieldName } from './listColumns';
import { isApprovalInvolved, validateWorkflowStructure } from './workflow';

/** 字段引用失效文案（PRD 5.1 延伸，任务 P03 规格原文）。 */
export function fieldPermissionRefMessage(
  nodeName: string,
  name: string,
): string {
  return `${nodeName}的字段权限引用了${name}，该字段已不可用，请重新选择或移除`;
}

export function conditionRefMessage(nodeName: string, name: string): string {
  return `${nodeName}的分支条件引用了${name}，该字段已不可用，请重新选择`;
}

export function assigneeRefMessage(nodeName: string, name: string): string {
  return `${nodeName}的办理人引用了${name}，该字段已不可用，请重新选择`;
}

/** 引用的字段待删除、裁剪后分支条件为空（非默认出线）。 */
export function pendingDeleteConditionMessage(nodeName: string): string {
  return `${nodeName}的分支条件引用了待删除字段，请调整条件`;
}

/** 引用的字段待删除、裁剪后节点没有办理人规则。 */
export function noAssigneeMessage(nodeName: string): string {
  return `${nodeName}未配置办理人`;
}

interface RefState {
  available: boolean;
  pendingDelete: boolean;
  /** 失效时用于文案的字段名称；字段不存在时退回 fieldId */
  name: string;
}

const AVAILABLE: RefState = {
  available: true,
  pendingDelete: false,
  name: '',
};

function inspectFieldId(
  fieldId: ID,
  form: FormConfig,
  canvas: Set<ID>,
): RefState {
  const field = form.fields[fieldId];
  if (!field) {
    return { available: false, pendingDelete: false, name: fieldId };
  }
  if (field.pendingDelete) {
    return { available: false, pendingDelete: true, name: field.name };
  }
  if (field.status !== 'enabled' || !canvas.has(fieldId)) {
    return { available: false, pendingDelete: false, name: field.name };
  }
  return AVAILABLE;
}

/** 系统字段由平台提供，始终可用；自定义字段按存在、启用、在画布判断。 */
function inspectRef(
  ref: FieldRef,
  form: FormConfig,
  canvas: Set<ID>,
): RefState {
  if (ref.kind === 'system') {
    return AVAILABLE;
  }
  return inspectFieldId(ref.fieldId, form, canvas);
}

/** 办理人规则引用的表单字段：仅「表单字段取人」与「部门负责人取字段」两类。 */
function assigneeRuleFieldId(rule: AssigneeRule): ID | null {
  if (rule.kind === 'formField') {
    return rule.fieldId.trim().length > 0 ? rule.fieldId : null;
  }
  if (rule.kind === 'deptLeader' && rule.from === 'formField') {
    return rule.fieldId && rule.fieldId.trim().length > 0 ? rule.fieldId : null;
  }
  return null;
}

function assigneeIssues(
  node: WorkflowNode,
  rules: AssigneeRule[],
  form: FormConfig,
  canvas: Set<ID>,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  let pendingDeleteHit = false;
  // 发布写入只裁剪待删除字段的规则；其它规则（含失效引用）仍保留。
  let keptAfterTrim = 0;
  for (const rule of rules) {
    const fieldId = assigneeRuleFieldId(rule);
    if (!fieldId) {
      // 未选字段等参数缺失由结构校验负责。
      keptAfterTrim += 1;
      continue;
    }
    const state = inspectFieldId(fieldId, form, canvas);
    if (state.available) {
      keptAfterTrim += 1;
      continue;
    }
    if (state.pendingDelete) {
      pendingDeleteHit = true;
      continue;
    }
    keptAfterTrim += 1;
    issues.push({
      tab: 'workflow',
      target: node.id,
      message: assigneeRefMessage(node.name, state.name),
    });
  }
  if (pendingDeleteHit && keptAfterTrim === 0 && rules.length > 0) {
    issues.push({
      tab: 'workflow',
      target: node.id,
      message: noAssigneeMessage(node.name),
    });
  }
  return issues;
}

/**
 * 字段引用失效校验（任务规格第 2 节）：
 * 字段权限、出线条件、办理人规则引用的字段不存在、已停用或不在画布 → 拦截；
 * 引用待删除字段不拦截，但裁剪后分支条件为空（非默认出线）或节点没有办理人 → 拦截。
 */
export function workflowFieldRefIssues(
  snapshot: ConfigSnapshot,
): ValidationIssue[] {
  const { workflow: config, form } = snapshot;
  if (!isApprovalInvolved(snapshot)) {
    return [];
  }
  const canvas = new Set(canvasFieldIds(form));
  const nodeById = new Map(config.nodes.map((node) => [node.id, node]));
  const issues: ValidationIssue[] = [];

  for (const node of config.nodes) {
    if (node.kind === 'approval') {
      for (const permission of node.fieldPermissions) {
        const state = inspectRef(permission.ref, form, canvas);
        if (state.available || state.pendingDelete) {
          continue;
        }
        const name =
          permission.ref.kind === 'field'
            ? state.name
            : fieldName(permission.ref, form);
        issues.push({
          tab: 'workflow',
          target: node.id,
          message: fieldPermissionRefMessage(node.name, name),
        });
      }
      issues.push(...assigneeIssues(node, node.assigneeRules, form, canvas));
    } else if (node.kind === 'cc') {
      issues.push(...assigneeIssues(node, node.recipients, form, canvas));
    }
  }

  for (const edge of config.edges) {
    const condition = edge.condition;
    if (!condition || condition.rules.length === 0) {
      continue;
    }
    const sourceName = nodeById.get(edge.sourceId)?.name ?? edge.sourceId;
    let pendingDeleteHit = false;
    // 发布写入只裁剪待删除字段的条件行；其它行仍保留。
    let keptAfterTrim = 0;
    for (const rule of condition.rules) {
      const state = inspectRef(rule.ref, form, canvas);
      if (state.available) {
        keptAfterTrim += 1;
        continue;
      }
      if (state.pendingDelete) {
        pendingDeleteHit = true;
        continue;
      }
      keptAfterTrim += 1;
      const name =
        rule.ref.kind === 'field' ? state.name : fieldName(rule.ref, form);
      issues.push({
        tab: 'workflow',
        target: edge.id,
        message: conditionRefMessage(sourceName, name),
      });
    }
    if (pendingDeleteHit && keptAfterTrim === 0 && !edge.isDefault) {
      issues.push({
        tab: 'workflow',
        target: edge.id,
        message: pendingDeleteConditionMessage(sourceName),
      });
    }
  }

  return issues;
}

function issueKey(issue: ValidationIssue): string {
  return `${issue.tab ?? ''}|${issue.target}|${issue.message}`;
}

/** 保存草稿校验：结构 save 级问题（不涉及审批时返回空）。 */
export function validateWorkflowForSave(
  snapshot: ConfigSnapshot,
): ValidationIssue[] {
  return validateWorkflowStructure(
    snapshot.workflow,
    snapshot.form,
    isApprovalInvolved(snapshot),
  ).save;
}

/**
 * 发布校验：结构 publish 级（去掉保存校验已报过的重复项）+ 字段引用失效。
 * 调用方 validateForPublish 已先收集保存校验（含流程 save 级问题）。
 */
export function validateWorkflowForPublish(
  snapshot: ConfigSnapshot,
): ValidationIssue[] {
  if (!isApprovalInvolved(snapshot)) {
    return [];
  }
  const { save, publish } = validateWorkflowStructure(
    snapshot.workflow,
    snapshot.form,
    isApprovalInvolved(snapshot),
  );
  const saveKeys = new Set(save.map(issueKey));
  const structureIssues = publish.filter(
    (issue) => !saveKeys.has(issueKey(issue)),
  );
  const combined = [...structureIssues, ...workflowFieldRefIssues(snapshot)];
  const seen = new Set<string>();
  return combined.filter((issue) => {
    const key = issueKey(issue);
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}
