/**
 * 流程配置校验（契约 v2.0，Q01 第 4 节）：
 * 结构、字段引用、字典选项、岗位/部门/角色/人员是否存在且启用，
 * 以及引用表单字段维度的字段类型是否合法。纯函数，不依赖 React 与 store。
 */
import type { ValidationIssue } from '../serviceContract';
import type {
  AssigneeDimension,
  AssigneeSpec,
  Dept,
  FieldConfig,
  FieldRef,
  FormConfig,
  ID,
  NodeFieldPermission,
  OptionSource,
  Post,
  Role,
  User,
  WorkflowConfig,
  WorkflowNode,
} from '../types';
import { isFieldEditableInNode } from './nodeDefaults';
import { emptySelectSourceCtx, selectCandidates } from './selectSource';
import { checkValueAssignment } from './valueSource';
import {
  EFFECT_AFTER_OPERATION_KEYS,
  effectTargets,
  NODE_OPERATION_NAMES,
  nextLevelNodes,
  normalOutgoingEdges,
} from './workflowOperations';

export const WORKFLOW_CONDITION_MAX = 10;

export interface WorkflowPlatform {
  depts?: Dept[];
  users?: User[];
  posts?: Post[];
  roles?: Role[];
  optionSources?: OptionSource[];
}

function issue(target: ID, message: string): ValidationIssue {
  return { tab: 'workflow', target, message };
}

function fieldRefFieldId(
  ref: FieldRef,
  form: FormConfig,
): { fieldId: ID | null; field: FieldConfig | null } {
  if (ref.kind === 'field') {
    return { fieldId: ref.fieldId, field: form.fields[ref.fieldId] ?? null };
  }
  const match = Object.values(form.fields).find(
    (field) => field.type === 'system' && field.systemKey === ref.key,
  );
  return { fieldId: match?.id ?? null, field: match ?? null };
}

function refAvailable(ref: FieldRef, form: FormConfig): boolean {
  const { field } = fieldRefFieldId(ref, form);
  return Boolean(field && field.status === 'enabled' && !field.pendingDelete);
}

function fieldIdAvailable(fieldId: ID, form: FormConfig): boolean {
  const field = form.fields[fieldId];
  return Boolean(field && field.status === 'enabled' && !field.pendingDelete);
}

function isPersonField(field: FieldConfig): boolean {
  if (field.type === 'system') {
    return field.systemKey === 'createBy' || field.systemKey === 'updateBy';
  }
  if (field.type !== 'select') {
    return false;
  }
  return (
    field.sourceType === 'employee' ||
    field.sourceType === 'contractorPerson' ||
    field.sourceType === 'mixPerson'
  );
}

function isDeptField(field: FieldConfig): boolean {
  if (field.type === 'system') {
    return field.systemKey === 'createDept' || field.systemKey === 'updateDept';
  }
  if (field.type !== 'select') {
    return false;
  }
  return field.sourceType === 'dept' || field.sourceType === 'deptOrCompany';
}

function findCycleNode(config: WorkflowConfig): ID | null {
  const adjacency = new Map<ID, ID[]>();
  for (const node of config.nodes) {
    adjacency.set(node.id, []);
  }
  for (const edge of config.edges) {
    if (edge.sourceId === edge.targetId) {
      // 自环由单独的发布校验文案提示，不再重复报「流程存在循环」。
      continue;
    }
    adjacency.get(edge.sourceId)?.push(edge.targetId);
  }
  const state = new Map<ID, number>();
  let cycleNode: ID | null = null;
  const visit = (id: ID): boolean => {
    state.set(id, 1);
    for (const next of adjacency.get(id) ?? []) {
      const nextState = state.get(next) ?? 0;
      if (nextState === 1) {
        cycleNode = next;
        return true;
      }
      if (nextState === 0 && visit(next)) {
        return true;
      }
    }
    state.set(id, 2);
    return false;
  };
  for (const node of config.nodes) {
    if ((state.get(node.id) ?? 0) === 0 && visit(node.id)) {
      break;
    }
  }
  return cycleNode;
}

function reachableFromStart(config: WorkflowConfig, startIds: ID[]): Set<ID> {
  const adjacency = new Map<ID, ID[]>();
  for (const node of config.nodes) {
    adjacency.set(node.id, []);
  }
  for (const edge of config.edges) {
    adjacency.get(edge.sourceId)?.push(edge.targetId);
  }
  const visited = new Set<ID>(startIds);
  const stack = [...startIds];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) {
      continue;
    }
    for (const next of adjacency.get(current) ?? []) {
      if (!visited.has(next)) {
        visited.add(next);
        stack.push(next);
      }
    }
  }
  return visited;
}

function isIsolatedTerminatedEnd(
  node: WorkflowNode,
  config: WorkflowConfig,
): boolean {
  if (node.kind !== 'end' || node.result !== 'terminated') {
    return false;
  }
  return !config.edges.some(
    (edge) => edge.sourceId === node.id || edge.targetId === node.id,
  );
}

interface OptionChecks {
  dict: OptionSource | null;
  issues: ValidationIssue[];
}

function checkStatusOptions(
  config: WorkflowConfig,
  platform: WorkflowPlatform,
): OptionChecks {
  const issues: ValidationIssue[] = [];
  if (platform.optionSources === undefined) {
    return { dict: null, issues };
  }
  const dict = platform.optionSources.find(
    (source) => source.id === config.statusSourceId,
  );
  if (!dict) {
    issues.push(issue(config.statusSourceId, '状态字典不存在，请重新选择'));
    return { dict: null, issues };
  }
  if (!dict.enabled) {
    issues.push(issue(config.statusSourceId, '状态字典已停用，请重新选择'));
  }
  const itemExists = (optionId: ID | null): boolean => {
    if (optionId === null) {
      return true;
    }
    const item = dict.items.find((option) => option.id === optionId);
    return Boolean(item && item.enabled);
  };
  for (const node of config.nodes) {
    if (node.kind === 'approval' || node.kind === 'start') {
      if (node.statusOptionId !== null && !itemExists(node.statusOptionId)) {
        issues.push(issue(node.id, `${node.name}选择的节点状态不存在或已停用`));
      }
    } else if (node.kind === 'end') {
      if (node.statusOptionId !== null && !itemExists(node.statusOptionId)) {
        issues.push(issue(node.id, `${node.name}选择的结束状态不存在或已停用`));
      }
    }
  }
  const actionEntries: Array<
    [keyof WorkflowConfig['actionStatus'], ID | null]
  > = [
    ['back', config.actionStatus.back],
    ['withdraw', config.actionStatus.withdraw],
    ['terminate', config.actionStatus.terminate],
  ];
  for (const [, optionId] of actionEntries) {
    if (!itemExists(optionId)) {
      issues.push(issue('actionStatus', '动作状态不存在或已停用'));
    }
  }
  return { dict, issues };
}

function checkDocumentFields(
  config: WorkflowConfig,
  form: FormConfig,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const entries: Array<[string, ID | null]> = [
    ['titleFieldId', config.document.titleFieldId],
    ['codeFieldId', config.document.codeFieldId],
    ['deptFieldId', config.document.deptFieldId],
  ];
  for (const [key, fieldId] of entries) {
    if (fieldId !== null && !fieldIdAvailable(fieldId, form)) {
      issues.push(issue(`document.${key}`, '文档字段引用的字段不存在或已停用'));
    }
  }
  return issues;
}

function hasAssigneeSelection(spec: AssigneeSpec): boolean {
  return [spec.users, spec.depts, spec.posts, spec.roles].some((dimension) => {
    if (dimension.source === 'fixed') {
      return dimension.ids.length > 0;
    }
    if (dimension.source === 'formField') {
      return dimension.fieldIds.some((id) => id.trim().length > 0);
    }
    return false;
  });
}

function checkAssigneeSpec(
  target: ID,
  nodeName: string,
  spec: AssigneeSpec,
  form: FormConfig,
  platform: WorkflowPlatform,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const dimensionEntries: Array<[string, AssigneeDimension]> = [
    ['users', spec.users],
    ['depts', spec.depts],
    ['posts', spec.posts],
    ['roles', spec.roles],
  ];
  for (const [dimension, value] of dimensionEntries) {
    if (value.source === 'none') {
      continue;
    }
    if (value.source === 'fixed') {
      for (const id of value.ids) {
        if (dimension === 'users') {
          if (platform.users === undefined) {
            continue;
          }
          const user = platform.users.find((item) => item.id === id);
          if (user?.enabled !== true) {
            issues.push(
              issue(target, `${nodeName}办理人引用的用户不存在或已停用`),
            );
          }
        } else if (dimension === 'depts') {
          if (platform.depts === undefined) {
            continue;
          }
          const dept = platform.depts.find((item) => item.id === id);
          if (dept?.enabled !== true) {
            issues.push(
              issue(target, `${nodeName}办理人引用的部门不存在或已停用`),
            );
          }
        } else if (dimension === 'posts') {
          if (platform.posts === undefined) {
            continue;
          }
          const post = platform.posts.find((item) => item.id === id);
          if (post?.enabled !== true) {
            issues.push(
              issue(target, `${nodeName}办理人引用的岗位不存在或已停用`),
            );
          }
        } else if (dimension === 'roles') {
          if (platform.roles === undefined) {
            continue;
          }
          if (!platform.roles.some((role) => role.id === id)) {
            issues.push(issue(target, `${nodeName}办理人引用的角色不存在`));
          }
        }
      }
      continue;
    }
    // formField：岗位、角色维度不支持；人员/部门维度要求字段类型合法。
    if (dimension === 'posts' || dimension === 'roles') {
      issues.push(
        issue(
          target,
          `${nodeName}的${dimension === 'posts' ? '岗位' : '角色'}维度不支持引用表单字段`,
        ),
      );
      continue;
    }
    for (const fieldId of value.fieldIds) {
      if (fieldId.trim().length === 0) {
        continue;
      }
      const field = form.fields[fieldId];
      if (!field || field.status !== 'enabled' || field.pendingDelete) {
        issues.push(issue(target, `${nodeName}办理人引用的字段不存在或已停用`));
        continue;
      }
      const valid =
        dimension === 'users' ? isPersonField(field) : isDeptField(field);
      if (!valid) {
        issues.push(
          issue(
            target,
            `${nodeName}的${dimension === 'users' ? '人员' : '部门'}维度引用的字段类型不合法`,
          ),
        );
      }
    }
  }
  return issues;
}

function checkNodeOperations(
  node: Extract<WorkflowNode, { kind: 'approval' }>,
  config: WorkflowConfig,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const nodeName = node.name || '审批节点';
  if (!node.operations.some((operation) => operation.key === 'approve')) {
    issues.push(
      issue(node.id, `节点「${nodeName}」没有「审批」操作，流程无法继续`),
    );
  }
  const primaryCount = node.operations.filter(
    (operation) => operation.category === 'primary',
  ).length;
  if (primaryCount > 2) {
    issues.push(issue(node.id, `节点「${nodeName}」最多只能有 2 个主要操作`));
  }
  const nextLevel = nextLevelNodes(config, node.id);
  const nextLevelIds = new Set(nextLevel.map((item) => item.id));
  const nodeById = new Map<ID, WorkflowNode>(
    config.nodes.map((item) => [item.id, item]),
  );
  for (const operation of node.operations) {
    const operationName = NODE_OPERATION_NAMES[operation.key];
    const label = operation.label.trim();
    if (label.length === 0 || label.length > 6) {
      issues.push(
        issue(
          node.id,
          `节点「${nodeName}」的「${operationName}」按钮文案需为 1–6 个字`,
        ),
      );
    }
    if (operation.effectAfterNodeId === null) {
      continue;
    }
    const target = nodeById.get(operation.effectAfterNodeId);
    if (
      !EFFECT_AFTER_OPERATION_KEYS.has(operation.key) ||
      !nextLevelIds.has(operation.effectAfterNodeId) ||
      !target
    ) {
      issues.push(
        issue(
          node.id,
          `节点「${nodeName}」的「${operationName}」审批后生效只能选择当前节点的下一级节点`,
        ),
      );
      continue;
    }
    if (target.kind === 'condition') {
      const invalidBranch = config.edges.some((edge) => {
        if (edge.sourceId !== target.id) {
          return false;
        }
        const destination = nodeById.get(edge.targetId);
        return !destination || destination.kind !== 'approval';
      });
      if (invalidBranch) {
        issues.push(
          issue(
            node.id,
            `节点「${nodeName}」的「${operationName}」审批后生效目标「${target.name}」的分支必须都指向审批节点`,
          ),
        );
      }
    }
  }
  if (
    effectTargets(node).size > 0 &&
    normalOutgoingEdges(config, node.id).length === 0
  ) {
    issues.push(
      issue(
        node.id,
        '流程配置异常，当前节点的下一级节点中至少有一个不能被配置成审批后生效节点',
      ),
    );
  }
  return issues;
}

function hiddenOptionMessages(
  node: Extract<WorkflowNode, { kind: 'start' | 'approval' }>,
  permission: NodeFieldPermission,
  form: FormConfig,
  platform: WorkflowPlatform,
): string[] {
  const hidden = permission.hiddenOptionIds;
  if (
    !hidden ||
    hidden.length === 0 ||
    permission.visible !== true ||
    permission.editable !== true
  ) {
    return [];
  }
  const { field } = fieldRefFieldId(permission.ref, form);
  if (!field || field.type !== 'select') {
    return [];
  }
  if (field.sourceType !== 'custom' && field.sourceType !== 'dict') {
    return [];
  }
  const rawIds =
    field.sourceType === 'custom'
      ? new Set(field.customOptions.map((option) => option.id))
      : new Set(
          (platform.optionSources ?? [])
            .find((source) => source.id === field.sourceId)
            ?.items.map((option) => option.id) ?? [],
        );
  const messages: string[] = [];
  if (hidden.some((id) => !rawIds.has(id))) {
    messages.push(`${node.name}的隐藏选项引用了不存在的选项`);
  }
  const enabledItems = selectCandidates(
    field,
    emptySelectSourceCtx(platform.optionSources ?? []),
  ).items;
  if (
    enabledItems.length > 0 &&
    enabledItems.every((item) => hidden.includes(item.id))
  ) {
    messages.push(`${node.name}不能隐藏全部选项，至少保留一个可选选项`);
  }
  return messages;
}

function checkFieldPermissions(
  node: Extract<WorkflowNode, { kind: 'start' | 'approval' }>,
  form: FormConfig,
  platform: WorkflowPlatform,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  for (const permission of node.fieldPermissions) {
    if (!refAvailable(permission.ref, form)) {
      issues.push(
        issue(node.id, `${node.name}的字段权限引用了不存在或已停用的字段`),
      );
      continue;
    }
    for (const message of hiddenOptionMessages(
      node,
      permission,
      form,
      platform,
    )) {
      issues.push(issue(node.id, message));
    }
  }
  return issues;
}

function checkFieldDefaults(
  node: Extract<WorkflowNode, { kind: 'start' | 'approval' }>,
  form: FormConfig,
  platform: WorkflowPlatform,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const assignments = Array.isArray(node.fieldDefaults)
    ? node.fieldDefaults
    : [];
  for (const assignment of assignments) {
    for (const message of checkValueAssignment(assignment, form, platform)) {
      issues.push(issue(node.id, `${node.name}的默认值：${message}`));
    }
    const target = form.fields[assignment.targetFieldId];
    if (
      target &&
      target.status === 'enabled' &&
      !target.pendingDelete &&
      !target.removedFromCanvas &&
      !isFieldEditableInNode(form, node.fieldPermissions, target.id)
    ) {
      issues.push(
        issue(
          node.id,
          `${node.name}的默认值目标字段「${target.name}」在本节点不可编辑`,
        ),
      );
    }
  }
  return issues;
}

/**
 * 校验流程配置，返回问题清单（空数组表示通过）。
 * config 可以是草稿或正式版的 workflow；form 为同一快照的表单；
 * platform 为平台底座数据（部门、人员、岗位、角色、选项来源）。
 */
export function validateWorkflowGraph(
  config: WorkflowConfig,
  form: FormConfig,
  platform: WorkflowPlatform,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const nodeIds = new Set(config.nodes.map((node) => node.id));
  const nodeById = new Map<ID, WorkflowNode>(
    config.nodes.map((node) => [node.id, node]),
  );

  for (const edge of config.edges) {
    if (!nodeIds.has(edge.sourceId) || !nodeIds.has(edge.targetId)) {
      issues.push(issue(edge.id, '连线指向的节点已不存在'));
    }
    if (edge.sourceId === edge.targetId) {
      const node = nodeById.get(edge.sourceId);
      const nodeName = node?.name || edge.sourceId;
      issues.push(
        issue(
          edge.sourceId,
          `节点「${nodeName}」不能连回自己；退回请用节点操作配置里的「退回」`,
        ),
      );
    }
    if (
      edge.condition &&
      edge.condition.rules.length > WORKFLOW_CONDITION_MAX
    ) {
      issues.push(issue(edge.id, '条件最多 10 条'));
    }
  }

  const startNodes = config.nodes.filter((node) => node.kind === 'start');
  const endNodes = config.nodes.filter((node) => node.kind === 'end');
  if (startNodes.length !== 1) {
    issues.push(
      issue(
        startNodes.length > 1 ? startNodes[1].id : 'workflow',
        '流程须有且只有一个开始节点',
      ),
    );
  }
  if (endNodes.length === 0) {
    issues.push(issue('workflow', '流程至少需要一个结束节点'));
  }

  const outgoingByNode = new Map<ID, typeof config.edges>();
  for (const node of config.nodes) {
    outgoingByNode.set(
      node.id,
      config.edges.filter((edge) => edge.sourceId === node.id),
    );
  }

  const effectTargetIds = new Set<ID>();
  for (const node of config.nodes) {
    if (node.kind === 'approval') {
      for (const targetId of effectTargets(node)) {
        effectTargetIds.add(targetId);
      }
    }
  }
  const isEffectOnlyTargetApproval = (node: WorkflowNode): boolean =>
    node.kind === 'approval' && effectTargetIds.has(node.id);

  for (const node of config.nodes) {
    const outgoing = outgoingByNode.get(node.id) ?? [];
    if (
      node.kind !== 'end' &&
      outgoing.length === 0 &&
      !isEffectOnlyTargetApproval(node)
    ) {
      issues.push(issue(node.id, `${node.name}没有后续节点`));
    }
    if (node.kind === 'condition') {
      const defaults = outgoing.filter((edge) => edge.isDefault);
      if (outgoing.length < 2) {
        issues.push(
          issue(node.id, `${node.name}至少需要两条出线，并保留一条默认出线`),
        );
      } else if (defaults.length !== 1) {
        issues.push(issue(node.id, `${node.name}须保留恰好一条默认出线`));
      }
      const nonDefault = outgoing.filter((edge) => !edge.isDefault);
      if (
        nonDefault.some(
          (edge) =>
            edge.condition === null || edge.condition.rules.length === 0,
        )
      ) {
        issues.push(issue(node.id, `${node.name}的非默认出线须配置条件`));
      }
    }
  }

  if (startNodes.length > 0) {
    const reachable = reachableFromStart(
      config,
      startNodes.map((node) => node.id),
    );
    for (const node of config.nodes) {
      if (reachable.has(node.id)) {
        continue;
      }
      if (isIsolatedTerminatedEnd(node, config)) {
        continue;
      }
      if (isEffectOnlyTargetApproval(node)) {
        continue;
      }
      issues.push(issue(node.id, `${node.name}无法从开始节点到达`));
    }
  }

  const cycleNode = findCycleNode(config);
  if (cycleNode) {
    issues.push(issue(cycleNode, '流程存在循环，请调整连线'));
  }

  for (const node of config.nodes) {
    if (node.name.trim().length === 0) {
      issues.push(
        issue(
          node.id,
          node.kind === 'approval' ? '请输入审批节点名称' : '请输入节点名称',
        ),
      );
    }
    if (node.kind === 'approval') {
      if (node.statusOptionId === null) {
        issues.push(issue(node.id, `${node.name || '审批节点'}须选择节点状态`));
      }
      if (node.mode === 'ratio') {
        const ratio = node.ratio;
        if (
          typeof ratio !== 'number' ||
          Number.isNaN(ratio) ||
          ratio < 1 ||
          ratio > 100
        ) {
          issues.push(issue(node.id, '通过比例须为 1–100'));
        }
      }
      issues.push(...checkFieldPermissions(node, form, platform));
      issues.push(...checkFieldDefaults(node, form, platform));
      issues.push(...checkNodeOperations(node, config));
      issues.push(
        ...checkAssigneeSpec(node.id, node.name, node.assignee, form, platform),
      );
      if (!hasAssigneeSelection(node.assignee)) {
        issues.push(
          issue(node.id, `节点「${node.name || '审批节点'}」请配置审批人员`),
        );
      }
      if (node.sign.required && node.sign.scope === 'designated') {
        if (!hasAssigneeSelection(node.sign.signers)) {
          issues.push(
            issue(
              node.id,
              `节点「${node.name || '审批节点'}」为需要签字的节点，请指定签字人员`,
            ),
          );
        }
        issues.push(
          ...checkAssigneeSpec(
            node.id,
            `${node.name}的签字人员`,
            node.sign.signers,
            form,
            platform,
          ),
        );
      }
    } else if (node.kind === 'start') {
      issues.push(...checkFieldPermissions(node, form, platform));
      issues.push(...checkFieldDefaults(node, form, platform));
    } else if (node.kind === 'cc') {
      issues.push(
        ...checkAssigneeSpec(
          node.id,
          node.name,
          node.recipients,
          form,
          platform,
        ),
      );
    }
  }

  for (const edge of config.edges) {
    if (!edge.condition) {
      continue;
    }
    for (const rule of edge.condition.rules) {
      if (!refAvailable(rule.ref, form)) {
        issues.push(issue(edge.id, `${edge.id}的条件引用的字段不存在或已停用`));
      }
    }
  }

  issues.push(...checkDocumentFields(config, form));
  issues.push(...checkStatusOptions(config, platform).issues);

  return issues;
}
