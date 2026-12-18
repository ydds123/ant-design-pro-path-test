/**
 * 流程与审批纯函数（契约 v2.0）。
 * 配置端流程设计、发布校验与运行端审批引擎共用；不依赖 React 与 store。
 */
import { deepClone } from '../clone';
import {
  SEED_POST_IDS,
  WORKFLOW_STATUS_DICT_ID,
  WORKFLOW_STATUS_OPTION_IDS,
} from '../constants';
import type {
  ConfigSnapshot,
  FieldRef,
  FieldValue,
  FormConfig,
  ID,
  LedgerRecord,
  NodeFieldPermission,
  OptionRef,
  WorkflowCondition,
  WorkflowConfig,
  WorkflowEdge,
  WorkflowNode,
  WorkflowTask,
} from '../types';
import { isEditableField, visibleFormLayout } from './formValues';
import { normalizeMultiLine, normalizeSingleLine } from './valueRules';
import { autoLayout } from './workflowLayout';

export { estimateApprovers, resolveAssignees } from './workflowAssignees';

/** 连线条件最多行数（对齐现有平台「逻辑流程」上限 10 条）。 */
export const WORKFLOW_CONDITION_MAX = 10;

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

function systemFieldId(form: FormConfig, key: string): ID | null {
  const field = Object.values(form.fields).find(
    (item) => item.type === 'system' && item.systemKey === key,
  );
  return field?.id ?? null;
}

function startFieldPermissions(form: FormConfig): NodeFieldPermission[] {
  return defaultFieldPermissions(form).map((permission) => ({
    ...permission,
    editable: true,
  }));
}

function defaultWorkflowConfig(
  form: FormConfig,
  idGen: () => ID,
): WorkflowConfig {
  const startId = idGen();
  const approvalId = idGen();
  const endId = idGen();
  const createDeptId = systemFieldId(form, 'createDept');
  const nodes: WorkflowNode[] = [
    {
      id: startId,
      name: '开始',
      kind: 'start',
      position: { x: 0, y: 0 },
      statusOptionId: WORKFLOW_STATUS_OPTION_IDS.draft,
      fieldPermissions: startFieldPermissions(form),
      fieldDefaults: [],
    },
    {
      id: approvalId,
      name: '部门负责人审批',
      kind: 'approval',
      position: { x: 0, y: 0 },
      defaultComment: '',
      statusOptionId: WORKFLOW_STATUS_OPTION_IDS.processing,
      fieldPermissions: defaultFieldPermissions(form),
      fieldDefaults: [],
      operations: [
        {
          key: 'approve',
          label: '审批',
          category: 'primary',
          effectAfterNodeId: null,
        },
        {
          key: 'draft',
          label: '暂存',
          category: 'primary',
          effectAfterNodeId: null,
        },
      ],
      operationsConfigured: false,
      fieldPermissionsConfigured: false,
      assignee: {
        users: { source: 'none' },
        depts: createDeptId
          ? { source: 'formField', fieldIds: [createDeptId] }
          : { source: 'none' },
        posts: { source: 'fixed', ids: [SEED_POST_IDS.deptLeader] },
        roles: { source: 'none' },
      },
      sign: {
        required: false,
        scope: 'any',
        signers: {
          users: { source: 'none' },
          depts: { source: 'none' },
          posts: { source: 'none' },
          roles: { source: 'none' },
        },
        multiple: false,
      },
      mode: 'any',
      ratio: null,
    },
    {
      id: endId,
      name: '结束',
      kind: 'end',
      position: { x: 0, y: 0 },
      result: 'approved',
      statusOptionId: WORKFLOW_STATUS_OPTION_IDS.approved,
    },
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
  const config: WorkflowConfig = {
    statusSourceId: WORKFLOW_STATUS_DICT_ID,
    actionStatus: {
      back: WORKFLOW_STATUS_OPTION_IDS.rejected,
      withdraw: WORKFLOW_STATUS_OPTION_IDS.withdrawn,
      terminate: WORKFLOW_STATUS_OPTION_IDS.terminated,
    },
    document: { titleFieldId: null, codeFieldId: null, deptFieldId: null },
    nodes,
    edges,
  };
  return autoLayout(config);
}

/**
 * 新建台账或首次启用时的默认流程：
 * 开始 → 审批「部门负责人审批」（按创建部门 + 岗位部门负责人取交集，或签）→ 结束（通过）。
 */
export function defaultWorkflow(
  form: FormConfig,
  idGen: () => ID,
): WorkflowConfig {
  return defaultWorkflowConfig(form, idGen);
}

/**
 * 新审批节点的默认字段权限：
 * 全部可见字段 visible；可录入字段 editable=false、required=false；系统字段只读。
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
 * 任务是否达成：openToAll 按任意一人处理；any 一人同意；
 * ratio 同意人数 / 办理人数 ≥ ratio%。
 */
export function taskPassed(
  task: Pick<
    WorkflowTask,
    'mode' | 'ratio' | 'assigneeIds' | 'approvedByIds'
  > & { openToAll?: boolean },
): boolean {
  const approvedAll = new Set(task.approvedByIds);
  if (task.openToAll) {
    return approvedAll.size >= 1;
  }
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
