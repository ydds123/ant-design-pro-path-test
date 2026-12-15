/**
 * 流程与审批纯函数（契约 v1.3）。
 * 配置端流程设计、发布校验与运行端审批引擎共用；不依赖 React 与 store。
 */
import { deepClone } from '../clone';
import type { ValidationIssue } from '../serviceContract';
import type {
  AssigneeRule,
  ConfigSnapshot,
  Dept,
  FieldRef,
  FieldValue,
  FormConfig,
  ID,
  LedgerRecord,
  NodeFieldPermission,
  OptionRef,
  Role,
  User,
  WorkflowCondition,
  WorkflowConfig,
  WorkflowEdge,
  WorkflowNode,
  WorkflowStatusKey,
  WorkflowTask,
} from '../types';
import { isEditableField, visibleFormLayout } from './formValues';
import {
  countChars,
  normalizeMultiLine,
  normalizeSingleLine,
} from './valueRules';

/** 连线条件最多行数（对齐现有平台「逻辑流程」上限 10 条）。 */
export const WORKFLOW_CONDITION_MAX = 10;

const NODE_NAME_MAX = 20;

/**
 * v1.4：台账是否涉及审批只看菜单配置「是否涉及审批」（正式版快照或草稿快照）。
 * 原来读流程配置旧开关的地方一律改用它。
 */
export function isApprovalInvolved(snapshot: ConfigSnapshot): boolean {
  return snapshot.menu.involveApproval === true;
}

function isOptionRefItem(item: unknown): item is OptionRef {
  return (
    typeof item === 'object' && item !== null && 'id' in item && 'label' in item
  );
}

function optionRefIds(value: FieldValue | undefined): ID[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter(isOptionRefItem).map((item) => item.id);
}

/**
 * 新建台账或首次启用时的默认流程：
 * 开始 → 审批「部门负责人审批」（部门负责人/发起人所在部门，或签）→ 结束（通过）。
 */
export function defaultWorkflow(
  form: FormConfig,
  idGen: () => ID,
): WorkflowConfig {
  const startId = idGen();
  const approvalId = idGen();
  const endId = idGen();
  const nodes: WorkflowNode[] = [
    { id: startId, name: '开始', kind: 'start' },
    {
      id: approvalId,
      name: '部门负责人审批',
      kind: 'approval',
      assigneeRules: [
        { kind: 'deptLeader', from: 'initiatorDept', fieldId: null },
      ],
      mode: 'any',
      ratio: null,
      fieldPermissions: defaultFieldPermissions(form),
      allowBack: true,
    },
    { id: endId, name: '结束', kind: 'end', result: 'approved' },
  ];
  const edges: WorkflowEdge[] = [
    {
      id: idGen(),
      sourceId: startId,
      targetId: approvalId,
      condition: null,
      isDefault: false,
    },
    {
      id: idGen(),
      sourceId: approvalId,
      targetId: endId,
      condition: null,
      isDefault: false,
    },
  ];
  return { nodes, edges };
}

/**
 * 新审批节点的默认字段权限：
 * 全部可见字段 visible；自定义可录入字段 editable=false、required=false；系统字段只读。
 */
export function defaultFieldPermissions(
  form: FormConfig,
): NodeFieldPermission[] {
  const permissions: NodeFieldPermission[] = [];
  for (const item of visibleFormLayout(form)) {
    const fields = item.kind === 'group' ? item.fields : [item.field];
    for (const field of fields) {
      const ref: FieldRef =
        field.type === 'system'
          ? { kind: 'system', key: field.systemKey }
          : { kind: 'field', fieldId: field.id };
      permissions.push({
        ref,
        visible: true,
        editable: false,
        required: false,
      });
    }
  }
  return permissions;
}

export interface AssigneeContext {
  users: User[];
  roles: Role[];
  depts: Dept[];
  initiatorId: ID;
  values: Record<ID, FieldValue>;
  selected: ID[] | undefined;
}

/**
 * 办理人解析：多条规则取并集、去重、只保留启用用户；按 users 原顺序。
 */
export function resolveAssignees(
  rules: AssigneeRule[],
  ctx: AssigneeContext,
): ID[] {
  const candidates = new Set<ID>();
  const initiator = ctx.users.find((user) => user.id === ctx.initiatorId);

  for (const rule of rules) {
    switch (rule.kind) {
      case 'users': {
        for (const userId of rule.userIds) {
          candidates.add(userId);
        }
        break;
      }
      case 'roles': {
        for (const user of ctx.users) {
          if (user.roleIds.some((roleId) => rule.roleIds.includes(roleId))) {
            candidates.add(user.id);
          }
        }
        break;
      }
      case 'deptLeader': {
        const deptIds: ID[] = [];
        if (rule.from === 'initiatorDept') {
          if (initiator) {
            deptIds.push(initiator.deptId);
          }
        } else if (rule.fieldId) {
          deptIds.push(...optionRefIds(ctx.values[rule.fieldId]));
        }
        for (const deptId of deptIds) {
          const leaderId = ctx.depts.find(
            (dept) => dept.id === deptId,
          )?.leaderId;
          if (leaderId) {
            candidates.add(leaderId);
          }
        }
        break;
      }
      case 'formField': {
        for (const userId of optionRefIds(ctx.values[rule.fieldId])) {
          candidates.add(userId);
        }
        break;
      }
      case 'initiatorSelect': {
        for (const userId of ctx.selected ?? []) {
          candidates.add(userId);
        }
        break;
      }
    }
  }

  return ctx.users
    .filter((user) => user.enabled && candidates.has(user.id))
    .map((user) => user.id);
}

function systemValue(ref: FieldRef, record: LedgerRecord | null): FieldValue {
  if (ref.kind !== 'system') {
    return null;
  }
  if (!record) {
    return null;
  }
  switch (ref.key) {
    case 'id':
      return record.id;
    case 'createDept':
      return record.sys.createDeptId;
    case 'createBy':
      return record.sys.createBy;
    case 'updateDept':
      return record.sys.updateDeptId;
    case 'updateBy':
      return record.sys.updateBy;
    case 'createTime':
      return record.sys.createTime;
    case 'updateTime':
      return record.sys.updateTime;
    case 'businessNo':
      return record.sys.businessNo;
    case 'status':
      return record.sys.status;
    case 'taskNodeName':
      return record.sys.taskNodeName;
    case 'taskAssignee':
      return record.sys.taskAssignee
        ? record.sys.taskAssignee.map((userId) => ({
            sourceId: 'taskAssignee',
            id: userId,
            label: userId,
          }))
        : null;
    case 'version':
      return record.sys.version;
  }
}

function fieldValueOf(
  ref: FieldRef,
  values: Record<ID, FieldValue>,
  record: LedgerRecord | null,
): FieldValue {
  if (ref.kind === 'system') {
    return systemValue(ref, record);
  }
  return values[ref.fieldId] ?? null;
}

function isEmptyValue(value: FieldValue | undefined): boolean {
  if (value === null || value === undefined) {
    return true;
  }
  if (typeof value === 'string') {
    return normalizeMultiLine(value).length === 0;
  }
  if (Array.isArray(value)) {
    return value.length === 0;
  }
  return false;
}

function toNumeric(value: FieldValue | undefined): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = normalizeSingleLine(value);
    if (trimmed.length === 0) {
      return null;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/** 选择器按 OptionRef.id 集合比较：actual 包含 expected 的 id 即相等。 */
function selectorContains(
  actual: FieldValue | undefined,
  expected: FieldValue | undefined,
): boolean | null {
  const actualIsArray = Array.isArray(actual);
  const expectedIsArray = Array.isArray(expected);
  if (!actualIsArray && !expectedIsArray) {
    return null;
  }
  if (actualIsArray && !actual.every(isOptionRefItem)) {
    return null;
  }
  if (expectedIsArray && !expected.every(isOptionRefItem)) {
    return null;
  }
  const actualIds = optionRefIds(actual);
  const expectedIds = expectedIsArray ? optionRefIds(expected) : [];
  if (expectedIds.length === 0 && typeof expected === 'string') {
    return actualIds.includes(expected);
  }
  if (expectedIds.length === 0) {
    return actualIds.length === 0;
  }
  return expectedIds.every((id) => actualIds.includes(id));
}

function valuesEqual(
  actual: FieldValue | undefined,
  expected: FieldValue | undefined,
): boolean {
  const actualEmpty = isEmptyValue(actual);
  const expectedEmpty = isEmptyValue(expected);
  if (actualEmpty || expectedEmpty) {
    return actualEmpty && expectedEmpty;
  }
  const selector = selectorContains(actual, expected);
  if (selector !== null) {
    return selector;
  }
  if (typeof actual === 'number' || typeof expected === 'number') {
    const left = toNumeric(actual);
    const right = toNumeric(expected);
    return left !== null && right !== null && left === right;
  }
  if (typeof actual === 'string' && typeof expected === 'string') {
    return normalizeMultiLine(actual) === normalizeMultiLine(expected);
  }
  if (actual === null || expected === null) {
    return false;
  }
  return JSON.stringify(actual) === JSON.stringify(expected);
}

/**
 * 条件求值：eq/ne；选择器按 OptionRef.id 集合比较（eq=包含该值），
 * 文本按规范化后全等，数值按数值相等；空值只与空值相等。
 */
export function evalCondition(
  cond: WorkflowCondition,
  values: Record<ID, FieldValue>,
  record: LedgerRecord | null,
): boolean {
  const results = cond.rules.map((rule) => {
    const actual = fieldValueOf(rule.ref, values, record);
    const equal = valuesEqual(actual, rule.value);
    return rule.op === 'eq' ? equal : !equal;
  });
  return cond.match === 'all' ? results.every(Boolean) : results.some(Boolean);
}

function outgoingEdges(config: WorkflowConfig, nodeId: ID): WorkflowEdge[] {
  return config.edges.filter((edge) => edge.sourceId === nodeId);
}

/**
 * 从某节点出发走到下一个「审批或结束」节点：
 * 经过 condition 时按出线顺序取第一条命中，否则默认出线；
 * 经过 cc 时收集抄送节点；遇环或无路可走返回 error。
 */
export function advance(
  config: WorkflowConfig,
  fromNodeId: ID,
  values: Record<ID, FieldValue>,
  record: LedgerRecord | null,
):
  | { ok: true; target: WorkflowNode; ccNodes: WorkflowNode[] }
  | { ok: false; message: string } {
  const nodeById = new Map<ID, WorkflowNode>(
    config.nodes.map((node) => [node.id, node]),
  );
  let current = nodeById.get(fromNodeId);
  if (!current) {
    return { ok: false, message: '节点不存在' };
  }

  const visited = new Set<ID>([current.id]);
  const ccNodes: WorkflowNode[] = [];

  while (current) {
    const outgoing = outgoingEdges(config, current.id);
    if (outgoing.length === 0) {
      return { ok: false, message: `「${current.name}」没有后续节点` };
    }

    let nextEdge: WorkflowEdge | undefined;
    if (current.kind === 'condition' || outgoing.length > 1) {
      for (const edge of outgoing) {
        if (edge.isDefault) {
          continue;
        }
        if (edge.condition && evalCondition(edge.condition, values, record)) {
          nextEdge = edge;
          break;
        }
      }
      if (!nextEdge) {
        const defaults = outgoing.filter((edge) => edge.isDefault);
        if (defaults.length === 1) {
          nextEdge = defaults[0];
        } else {
          return {
            ok: false,
            message: `「${current.name}」没有匹配的分支，且未配置唯一的默认出线`,
          };
        }
      }
    } else {
      nextEdge = outgoing[0];
    }

    if (!nextEdge) {
      return { ok: false, message: `「${current.name}」没有后续节点` };
    }
    const target = nodeById.get(nextEdge.targetId);
    if (!target) {
      return { ok: false, message: '连线指向的节点已不存在' };
    }
    if (visited.has(target.id)) {
      return { ok: false, message: '流程存在循环，请调整连线' };
    }
    visited.add(target.id);

    if (target.kind === 'cc') {
      ccNodes.push(target);
      current = target;
      continue;
    }
    if (target.kind === 'condition') {
      current = target;
      continue;
    }
    if (target.kind === 'start') {
      return { ok: false, message: '流程存在循环，请调整连线' };
    }
    if (target.kind === 'approval' || target.kind === 'end') {
      return { ok: true, target, ccNodes };
    }
  }
  return { ok: false, message: '流程未配置后续节点' };
}

/**
 * 任务是否达成：any 一人同意；all 全部同意；ratio 同意人数 / 办理人数 ≥ ratio%。
 */
export function taskPassed(
  task: Pick<WorkflowTask, 'mode' | 'ratio' | 'assigneeIds' | 'approvedByIds'>,
): boolean {
  const assignees = new Set(task.assigneeIds);
  const total = assignees.size;
  if (total === 0) {
    return false;
  }
  const approved = new Set(
    task.approvedByIds.filter((userId) => assignees.has(userId)),
  );
  if (task.mode === 'any') {
    return approved.size >= 1;
  }
  if (task.mode === 'all') {
    return approved.size >= total;
  }
  if (task.ratio === null) {
    return false;
  }
  return approved.size * 100 >= task.ratio * total;
}

function permissionFieldId(form: FormConfig, ref: FieldRef): ID | null {
  if (ref.kind === 'field') {
    return form.fields[ref.fieldId] ? ref.fieldId : null;
  }
  const match = Object.values(form.fields).find(
    (field) => field.type === 'system' && field.systemKey === ref.key,
  );
  return match ? match.id : null;
}

/**
 * 按节点权限得到审批表单：不可见的字段从画布移除，
 * 可编辑与必填按权限覆盖（系统字段始终只读）。
 */
export function applyFieldPermissions(
  form: FormConfig,
  perms: NodeFieldPermission[],
): { form: FormConfig; editableFieldIds: ID[] } {
  const cloned = deepClone(form);
  const byFieldId = new Map<ID, NodeFieldPermission>();
  for (const perm of perms) {
    const fieldId = permissionFieldId(form, perm.ref);
    if (fieldId) {
      byFieldId.set(fieldId, perm);
    }
  }

  const visibleFieldIds = new Set<ID>();
  const editableIds = new Set<ID>();
  for (const field of Object.values(cloned.fields)) {
    const perm = byFieldId.get(field.id);
    const visible = perm?.visible === true;
    if (!visible || !perm) {
      continue;
    }
    visibleFieldIds.add(field.id);
    const editable = perm.editable && isEditableField(field);
    if (editable) {
      editableIds.add(field.id);
    }
    field.required = editable && perm.required;
  }

  const canvas: FormConfig['canvas'] = [];
  const editableFieldIds: ID[] = [];
  for (const node of cloned.canvas) {
    if (node.kind === 'standalone') {
      if (visibleFieldIds.has(node.fieldId)) {
        canvas.push(node);
        if (editableIds.has(node.fieldId)) {
          editableFieldIds.push(node.fieldId);
        }
      }
      continue;
    }
    const fieldIds = node.fieldIds.filter((fieldId) =>
      visibleFieldIds.has(fieldId),
    );
    if (fieldIds.length === 0) {
      continue;
    }
    canvas.push({ ...node, fieldIds });
    for (const fieldId of fieldIds) {
      if (editableIds.has(fieldId)) {
        editableFieldIds.push(fieldId);
      }
    }
  }
  cloned.canvas = canvas;
  return { form: cloned, editableFieldIds };
}

function workflowIssue(target: ID, message: string): ValidationIssue {
  return { tab: 'workflow', target, message };
}

function ruleMissingParams(rule: AssigneeRule): boolean {
  switch (rule.kind) {
    case 'users':
      return rule.userIds.length === 0;
    case 'roles':
      return rule.roleIds.length === 0;
    case 'deptLeader':
      return (
        rule.from === 'formField' &&
        (rule.fieldId === null || rule.fieldId.trim().length === 0)
      );
    case 'formField':
      return rule.fieldId.trim().length === 0;
    case 'initiatorSelect':
      return false;
  }
}

function findCycleNode(config: WorkflowConfig, nodeIds: Set<ID>): ID | null {
  const adjacency = new Map<ID, ID[]>();
  for (const node of config.nodes) {
    adjacency.set(node.id, []);
  }
  for (const edge of config.edges) {
    if (!nodeIds.has(edge.sourceId) || !nodeIds.has(edge.targetId)) {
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

function reachableFromStarts(
  config: WorkflowConfig,
  startIds: ID[],
  nodeIds: Set<ID>,
): Set<ID> {
  const adjacency = new Map<ID, ID[]>();
  for (const node of config.nodes) {
    adjacency.set(node.id, []);
  }
  for (const edge of config.edges) {
    if (!nodeIds.has(edge.sourceId) || !nodeIds.has(edge.targetId)) {
      continue;
    }
    adjacency.get(edge.sourceId)?.push(edge.targetId);
  }
  const visited = new Set<ID>();
  const stack = [...startIds];
  for (const id of startIds) {
    visited.add(id);
  }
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

/**
 * 结构校验：分两级返回。
 * save 级阻止保存；publish 级只拦发布（publish 同时包含 save 级问题）。
 * involved=false（菜单配置「是否涉及审批」为否）时两级都返回空。
 */
export function validateWorkflowStructure(
  config: WorkflowConfig,
  form: FormConfig,
  involved = true,
): { save: ValidationIssue[]; publish: ValidationIssue[] } {
  if (!involved) {
    return { save: [], publish: [] };
  }
  void form;

  const nodeIds = new Set<ID>(config.nodes.map((node) => node.id));
  const save: ValidationIssue[] = [];

  const seenNames = new Set<string>();
  for (const node of config.nodes) {
    const name = normalizeSingleLine(node.name);
    if (name.length === 0 || countChars(name) > NODE_NAME_MAX) {
      save.push(workflowIssue(node.id, '请输入节点名称（最多 20 字）'));
    }
    if (name.length > 0) {
      if (seenNames.has(name)) {
        save.push(workflowIssue(node.id, '节点名称不能重复'));
      } else {
        seenNames.add(name);
      }
    }
  }

  for (const edge of config.edges) {
    if (!nodeIds.has(edge.sourceId) || !nodeIds.has(edge.targetId)) {
      save.push(workflowIssue(edge.id, '连线指向的节点已不存在'));
    }
    if (
      edge.condition &&
      edge.condition.rules.length > WORKFLOW_CONDITION_MAX
    ) {
      save.push(workflowIssue(edge.id, '条件最多 10 条'));
    }
  }

  for (const node of config.nodes) {
    if (node.kind !== 'approval' || node.mode !== 'ratio') {
      continue;
    }
    const ratio = node.ratio;
    if (
      typeof ratio !== 'number' ||
      Number.isNaN(ratio) ||
      ratio < 1 ||
      ratio > 100
    ) {
      save.push(workflowIssue(node.id, '通过比例须为 1–100'));
    }
  }

  const publish: ValidationIssue[] = [...save];

  const startNodes = config.nodes.filter((node) => node.kind === 'start');
  const endNodes = config.nodes.filter((node) => node.kind === 'end');
  if (startNodes.length !== 1) {
    publish.push(
      workflowIssue(
        startNodes.length > 1 ? startNodes[1].id : 'workflow',
        '流程须有且只有一个开始节点',
      ),
    );
  }
  if (endNodes.length === 0) {
    publish.push(workflowIssue('workflow', '流程至少需要一个结束节点'));
  }

  const outgoingByNode = new Map<ID, WorkflowEdge[]>();
  for (const node of config.nodes) {
    outgoingByNode.set(
      node.id,
      config.edges.filter((edge) => edge.sourceId === node.id),
    );
  }

  for (const node of config.nodes) {
    if (node.kind === 'end') {
      continue;
    }
    const outgoing = outgoingByNode.get(node.id) ?? [];
    if (outgoing.length === 0) {
      publish.push(workflowIssue(node.id, `${node.name}没有后续节点`));
    }
  }

  if (startNodes.length > 0) {
    const reachable = reachableFromStarts(
      config,
      startNodes.map((node) => node.id),
      nodeIds,
    );
    for (const node of config.nodes) {
      if (!reachable.has(node.id)) {
        publish.push(workflowIssue(node.id, `${node.name}无法从开始节点到达`));
      }
    }
  }

  for (const node of config.nodes) {
    const outgoing = outgoingByNode.get(node.id) ?? [];
    if (outgoing.length === 0) {
      continue;
    }
    if (node.kind !== 'condition' && outgoing.length <= 1) {
      continue;
    }
    const nonDefault = outgoing.filter((edge) => !edge.isDefault);
    const defaults = outgoing.filter((edge) => edge.isDefault);
    const missingCondition = nonDefault.some(
      (edge) => edge.condition === null || edge.condition.rules.length === 0,
    );
    if (missingCondition || defaults.length !== 1) {
      publish.push(
        workflowIssue(
          node.id,
          `${node.name}的分支须配置条件，并保留一条默认出线`,
        ),
      );
    }
  }

  const cycleNode = findCycleNode(config, nodeIds);
  if (cycleNode) {
    publish.push(workflowIssue(cycleNode, '流程存在循环，请调整连线'));
  }

  for (const node of config.nodes) {
    if (node.kind === 'approval') {
      if (
        node.assigneeRules.length === 0 ||
        node.assigneeRules.some(ruleMissingParams)
      ) {
        publish.push(workflowIssue(node.id, `${node.name}未配置办理人`));
      }
    } else if (node.kind === 'cc') {
      if (
        node.recipients.length === 0 ||
        node.recipients.some(ruleMissingParams)
      ) {
        publish.push(workflowIssue(node.id, `${node.name}未配置办理人`));
      }
    }
  }

  return { save, publish };
}

export type WritebackKind = WorkflowStatusKey;

/**
 * 状态写值（契约 v1.3 状态表）。
 * waiting 需要当前节点名与办理人；back 传入目标节点时写目标节点名与办理人（退回发起人由调用方补 taskAssignee）。
 */
export function writeback(
  kind: WritebackKind,
  node?: { name: string; assigneeIds: ID[] } | null,
): Pick<LedgerRecord['sys'], 'status' | 'taskNodeName' | 'taskAssignee'> {
  if (kind === 'waiting' || kind === 'back') {
    if (node) {
      return {
        status: kind,
        taskNodeName: node.name,
        taskAssignee: [...node.assigneeIds],
      };
    }
    return { status: kind, taskNodeName: null, taskAssignee: null };
  }
  return { status: kind, taskNodeName: null, taskAssignee: null };
}
