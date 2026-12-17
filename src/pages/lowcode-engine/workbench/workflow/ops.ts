/**
 * 流程与审批配置页签的纯函数（P02）：
 * 节点增删与自动接线、出线增删改与排序、字段权限联动、摘要与定位文案。
 * 不依赖 React 与 store，所有函数都不修改入参。
 */
import { deepClone } from '../../engine/clone';
import {
  SYSTEM_FIELDS,
  WORKFLOW_STATUS_OPTION_IDS,
} from '../../engine/constants';
import { FIELD_TYPE_LABELS } from '../../engine/rules/fieldFactory';
import { visibleFormLayout } from '../../engine/rules/formValues';
import {
  type SelectSourceCtx,
  selectCandidates,
  selectSourceKey,
} from '../../engine/rules/selectSource';
import {
  defaultFieldPermissions,
  WORKFLOW_CONDITION_MAX,
} from '../../engine/rules/workflow';
import type { ApproverEstimate } from '../../engine/rules/workflowAssignees';
import type { ValidationIssue } from '../../engine/serviceContract';
import type {
  AssigneeDimension,
  AssigneeSpec,
  ConfigSnapshot,
  FieldConfig,
  FieldRef,
  FieldValue,
  FormConfig,
  ID,
  NodeFieldPermission,
  OptionItem,
  OptionRef,
  OptionSource,
  Post,
  Role,
  SelectField,
  User,
  WorkflowCondition,
  WorkflowConfig,
  WorkflowEdge,
  WorkflowNode,
} from '../../engine/types';

export { WORKFLOW_CONDITION_MAX };

export type WorkflowNodeKind = WorkflowNode['kind'];
export type ApprovalMode = Extract<WorkflowNode, { kind: 'approval' }>['mode'];
export type EndResult = Extract<WorkflowNode, { kind: 'end' }>['result'];
export type PermissionColumn = 'visible' | 'editable' | 'required';

export const NODE_KIND_LABELS: Record<WorkflowNodeKind, string> = {
  start: '开始节点',
  approval: '审批节点',
  condition: '条件节点',
  cc: '抄送节点',
  end: '结束节点',
};

/** 左栏「节点类型」可添加的节点（开始节点固定一个，不在列表中）。 */
export const LIBRARY_NODE_KINDS: Array<Exclude<WorkflowNodeKind, 'start'>> = [
  'approval',
  'condition',
  'cc',
  'end',
];

export const NODE_KIND_HINTS: Record<WorkflowNodeKind, string> = {
  start: '流程发起入口，固定一个',
  approval: '由指定人员、角色等办理人审批',
  condition: '按表单字段条件选择分支',
  cc: '流转时通知指定人员',
  end: '结束流程并写回结果',
};

export const APPROVAL_MODE_LABELS: Record<ApprovalMode, string> = {
  any: '任意一人审批通过',
  ratio: '指定比例人数审批通过',
};

export const END_RESULT_LABELS: Record<EndResult, string> = {
  approved: '流程结束（通过）',
  terminated: '终止',
};

/** 节点操作配置（用户决定 4）：退回、终止、转办。 */
export const NODE_OPERATION_ITEMS: Array<{
  key: 'back' | 'terminate' | 'transfer';
  label: string;
  hint: string;
}> = [
  {
    key: 'back',
    label: '退回',
    hint: '允许审批人把任务退回给发起人或已完成的审批节点',
  },
  {
    key: 'terminate',
    label: '终止',
    hint: '允许审批人在当前节点终止流程',
  },
  {
    key: 'transfer',
    label: '转办',
    hint: '允许审批人把当前任务转办给其他启用用户',
  },
];

export const CONDITION_OP_LABELS: Record<'eq' | 'ne', string> = {
  eq: '等于',
  ne: '不等于',
};

/** 问题清单「定位」到流程页签时的浏览器事件名，detail 为 issue.target。 */
export const WORKFLOW_LOCATE_EVENT = 'lowcode-engine:locate-workflow';

function emptyAssigneeSpec(): AssigneeSpec {
  return {
    users: { source: 'none' },
    depts: { source: 'none' },
    posts: { source: 'none' },
    roles: { source: 'none' },
  };
}

export function nodeKindLabel(kind: WorkflowNodeKind): string {
  return NODE_KIND_LABELS[kind];
}

export function fieldTypeLabel(field: FieldConfig): string {
  return FIELD_TYPE_LABELS[field.type];
}

// ------------------------------------------------------------
// ID 与默认节点
// ------------------------------------------------------------

/** 生成不与现有节点、连线冲突的 ID 生成器（defaultWorkflow 与新增节点共用）。 */
export function createWorkflowIdGen(
  workflow: Pick<WorkflowConfig, 'nodes' | 'edges'>,
  prefix = 'wf',
): () => ID {
  const taken = new Set<ID>();
  for (const node of workflow.nodes) {
    taken.add(node.id);
  }
  for (const edge of workflow.edges) {
    taken.add(edge.id);
  }
  const base = `${prefix}-${Date.now().toString(36)}`;
  let seq = 0;
  return () => {
    let candidate = '';
    do {
      seq += 1;
      candidate = `${base}-${seq}`;
    } while (taken.has(candidate));
    taken.add(candidate);
    return candidate;
  };
}

function nodeBaseName(kind: WorkflowNodeKind): string {
  switch (kind) {
    case 'approval':
      return '审批节点';
    case 'condition':
      return '条件节点';
    case 'cc':
      return '抄送节点';
    case 'end':
      return '结束节点';
    default:
      return '开始';
  }
}

/** 节点名称去重：重名时在末尾追加 2、3…。 */
export function uniqueNodeName(base: string, nodes: WorkflowNode[]): string {
  const names = new Set(nodes.map((node) => node.name.trim()));
  if (!names.has(base)) {
    return base;
  }
  let index = 2;
  while (names.has(`${base}${index}`)) {
    index += 1;
  }
  return `${base}${index}`;
}

/** 按类型构造新节点默认值（审批节点默认字段权限为全可见只读）。 */
export function createDefaultNode(
  kind: WorkflowNodeKind,
  form: FormConfig,
  id: ID,
  existing: WorkflowNode[],
): WorkflowNode {
  const name = uniqueNodeName(nodeBaseName(kind), existing);
  const position = { x: 80, y: 200 };
  switch (kind) {
    case 'start':
      return {
        id,
        kind: 'start',
        name: '开始',
        position,
        statusOptionId: WORKFLOW_STATUS_OPTION_IDS.draft,
        fieldPermissions: defaultFieldPermissions(form),
        fieldDefaults: [],
      };
    case 'approval':
      return {
        id,
        kind: 'approval',
        name,
        position,
        defaultComment: '',
        statusOptionId: WORKFLOW_STATUS_OPTION_IDS.processing,
        assignee: emptyAssigneeSpec(),
        sign: {
          required: false,
          sameAsApprover: true,
          signers: emptyAssigneeSpec(),
        },
        mode: 'any',
        ratio: null,
        fieldPermissions: defaultFieldPermissions(form),
        fieldDefaults: [],
        operations: { back: true, terminate: true, transfer: false },
      };
    case 'condition':
      return { id, kind: 'condition', name, position };
    case 'cc':
      return {
        id,
        kind: 'cc',
        name,
        position,
        recipients: emptyAssigneeSpec(),
      };
    case 'end':
      return {
        id,
        kind: 'end',
        name,
        position,
        result: 'approved',
        statusOptionId: WORKFLOW_STATUS_OPTION_IDS.approved,
      };
  }
}

// ------------------------------------------------------------
// 节点增删与自动接线
// ------------------------------------------------------------

export interface AddNodeResult {
  workflow: WorkflowConfig;
  nodeId: ID;
  edgeIds: ID[];
}

function addEdgeTo(
  workflow: WorkflowConfig,
  sourceId: ID,
  targetId: ID,
  idGen: () => ID,
  edgeIds: ID[],
): ID {
  const id = idGen();
  workflow.edges.push({
    id,
    sourceId,
    targetId,
    condition: null,
    isDefault: false,
  });
  edgeIds.push(id);
  return id;
}

/**
 * 新增节点并自动接线（immutable，P02-6 裁定）：
 * - 一律插到最后一个结束节点之前：原来指向该结束节点的连线改接到新节点，
 *   再补一条「新节点 → 结束」；不再提供在结束节点之后添加的入口；
 * - 没有结束节点时沿用按选中节点追加并接线（未选中接在开始节点之后）。
 */
export function addNode(
  workflow: WorkflowConfig,
  form: FormConfig,
  kind: WorkflowNodeKind,
  afterNodeId: ID | null,
  idGen: () => ID,
): AddNodeResult {
  const next = deepClone(workflow);
  const nodeId = idGen();
  const newNode = createDefaultNode(kind, form, nodeId, next.nodes);
  const edgeIds: ID[] = [];

  const lastEnd = [...next.nodes].reverse().find((node) => node.kind === 'end');
  if (lastEnd) {
    const insertIndex = next.nodes.findIndex((node) => node.id === lastEnd.id);
    next.nodes.splice(insertIndex, 0, newNode);
    for (const edge of next.edges) {
      if (edge.targetId === lastEnd.id && edge.sourceId !== nodeId) {
        edge.targetId = nodeId;
      }
    }
    addEdgeTo(next, nodeId, lastEnd.id, idGen, edgeIds);
    return { workflow: next, nodeId, edgeIds };
  }

  let anchor = afterNodeId
    ? next.nodes.find((node) => node.id === afterNodeId)
    : undefined;
  if (!anchor) {
    anchor =
      next.nodes.find((node) => node.kind === 'start') ??
      next.nodes[next.nodes.length - 1];
  }

  const anchorIndex = anchor
    ? next.nodes.findIndex((node) => node.id === anchor.id)
    : -1;
  const insertIndex = anchorIndex >= 0 ? anchorIndex + 1 : next.nodes.length;
  next.nodes.splice(insertIndex, 0, newNode);

  if (!anchor) {
    return { workflow: next, nodeId, edgeIds };
  }

  if (anchor.kind === 'condition') {
    addEdgeTo(next, anchor.id, nodeId, idGen, edgeIds);
    return { workflow: next, nodeId, edgeIds };
  }

  const outgoing = next.edges.filter((edge) => edge.sourceId === anchor.id);
  if (outgoing.length > 0) {
    const edge = outgoing.find((item) => !item.isDefault) ?? outgoing[0];
    const oldTarget = edge.targetId;
    edge.targetId = nodeId;
    addEdgeTo(next, nodeId, oldTarget, idGen, edgeIds);
  } else {
    addEdgeTo(next, anchor.id, nodeId, idGen, edgeIds);
  }

  return { workflow: next, nodeId, edgeIds };
}

/**
 * 删除节点并清理相连的连线（开始节点固定一个，不可删除）：
 * 恰好一进一出时自动把上游接到下游，保持链路连续。
 */
export function removeNode(
  workflow: WorkflowConfig,
  nodeId: ID,
): WorkflowConfig {
  const target = workflow.nodes.find((node) => node.id === nodeId);
  if (!target || target.kind === 'start') {
    return workflow;
  }
  const next = deepClone(workflow);
  next.nodes = next.nodes.filter((node) => node.id !== nodeId);
  const incoming = next.edges.filter(
    (edge) => edge.targetId === nodeId && edge.sourceId !== nodeId,
  );
  const outgoing = next.edges.filter(
    (edge) => edge.sourceId === nodeId && edge.targetId !== nodeId,
  );
  const bridge =
    incoming.length === 1 && outgoing.length === 1
      ? { edge: incoming[0], targetId: outgoing[0].targetId }
      : null;
  const edges: WorkflowEdge[] = [];
  for (const edge of next.edges) {
    const touches = edge.sourceId === nodeId || edge.targetId === nodeId;
    if (!touches) {
      edges.push(edge);
      continue;
    }
    if (bridge && edge.id === bridge.edge.id) {
      edges.push({ ...edge, targetId: bridge.targetId });
    }
  }
  next.edges = edges;
  return next;
}

// ------------------------------------------------------------
// 出线增删改与排序
// ------------------------------------------------------------

export function outgoingEdges(
  workflow: WorkflowConfig,
  nodeId: ID,
): WorkflowEdge[] {
  return workflow.edges.filter((edge) => edge.sourceId === nodeId);
}

/** 新增出线：目标默认取节点顺序中的下一个节点；结束节点不能新增出线。 */
export function addEdge(
  workflow: WorkflowConfig,
  sourceId: ID,
  idGen: () => ID,
): { workflow: WorkflowConfig; edgeId: ID } | null {
  const source = workflow.nodes.find((node) => node.id === sourceId);
  if (!source || source.kind === 'end') {
    return null;
  }
  const index = workflow.nodes.findIndex((node) => node.id === sourceId);
  const candidates = workflow.nodes.filter((node) => node.id !== sourceId);
  if (candidates.length === 0) {
    return null;
  }
  const nextNode = workflow.nodes
    .slice(index + 1)
    .find((node) => node.id !== sourceId);
  const endNode = workflow.nodes.find(
    (node) => node.kind === 'end' && node.id !== sourceId,
  );
  const target = nextNode ?? endNode ?? candidates[0];
  const next: WorkflowConfig = {
    ...workflow,
    edges: [
      ...workflow.edges,
      {
        id: idGen(),
        sourceId,
        targetId: target.id,
        condition: null,
        isDefault: false,
      },
    ],
  };
  return { workflow: next, edgeId: next.edges[next.edges.length - 1].id };
}

export function removeEdge(
  workflow: WorkflowConfig,
  edgeId: ID,
): WorkflowConfig {
  return {
    ...workflow,
    edges: workflow.edges.filter((edge) => edge.id !== edgeId),
  };
}

/** 出线排序：仅在同一来源节点的出线之间上移 / 下移一位。 */
export function moveEdge(
  workflow: WorkflowConfig,
  edgeId: ID,
  offset: -1 | 1,
): WorkflowConfig {
  const edge = workflow.edges.find((item) => item.id === edgeId);
  if (!edge) {
    return workflow;
  }
  const siblings = workflow.edges
    .map((item, index) => ({ item, index }))
    .filter((entry) => entry.item.sourceId === edge.sourceId);
  const at = siblings.findIndex((entry) => entry.item.id === edgeId);
  const targetAt = at + offset;
  if (at < 0 || targetAt < 0 || targetAt >= siblings.length) {
    return workflow;
  }
  const edges = workflow.edges.slice();
  const first = siblings[at].index;
  const second = siblings[targetAt].index;
  edges[first] = workflow.edges[second];
  edges[second] = workflow.edges[first];
  return { ...workflow, edges };
}

export function updateEdgeTarget(
  workflow: WorkflowConfig,
  edgeId: ID,
  targetId: ID,
): WorkflowConfig {
  return {
    ...workflow,
    edges: workflow.edges.map((edge) =>
      edge.id === edgeId ? { ...edge, targetId } : edge,
    ),
  };
}

/** 保存出线条件弹窗：默认出线不保存条件。 */
export function updateEdgeCondition(
  workflow: WorkflowConfig,
  edgeId: ID,
  condition: WorkflowCondition | null,
  isDefault: boolean,
): WorkflowConfig {
  return {
    ...workflow,
    edges: workflow.edges.map((edge) =>
      edge.id === edgeId
        ? { ...edge, condition: isDefault ? null : condition, isDefault }
        : edge,
    ),
  };
}

// ------------------------------------------------------------
// 字段权限：联动规则与摘要
// ------------------------------------------------------------

/** 权限引用键：优先 `f:<fieldId>`，兼容系统字段的 `sys:<key>`。 */
export function permissionRefKey(ref: FieldRef): string {
  return ref.kind === 'system' ? `sys:${ref.key}` : `f:${ref.fieldId}`;
}

export function permissionRefOfField(field: FieldConfig): FieldRef {
  if (field.type === 'system') {
    return { kind: 'system', key: field.systemKey };
  }
  return { kind: 'field', fieldId: field.id };
}

function fieldAliasKeys(field: FieldConfig): string[] {
  if (field.type === 'system') {
    return [`f:${field.id}`, `sys:${field.systemKey}`];
  }
  return [`f:${field.id}`];
}

function sanitizePermission(
  perm: NodeFieldPermission,
  isSystem: boolean,
): NodeFieldPermission {
  let { visible, editable, required } = perm;
  if (!visible) {
    editable = false;
    required = false;
  }
  if (!editable) {
    required = false;
  }
  if (isSystem) {
    editable = false;
    required = false;
  }
  return {
    ref: perm.ref,
    visible,
    editable,
    required,
    ...(perm.hiddenOptionIds && perm.hiddenOptionIds.length > 0
      ? { hiddenOptionIds: perm.hiddenOptionIds }
      : {}),
  };
}

/**
 * 字段权限联动（照搬现有平台）：
 * - 勾必填 → 自动勾显示和编辑；
 * - 勾编辑 → 自动勾显示；取消编辑 → 清必填；
 * - 取消显示 → 清编辑和必填；
 * - 系统字段只能勾显示，编辑与必填固定为否。
 */
export function applyPermissionToggle(
  perm: NodeFieldPermission,
  column: PermissionColumn,
  value: boolean,
  isSystem: boolean,
  categoryLocked = false,
): NodeFieldPermission {
  let visible = perm.visible;
  let editable = perm.editable;
  let required = perm.required;
  switch (column) {
    case 'visible':
      visible = value;
      if (!value) {
        editable = false;
        required = false;
      }
      break;
    case 'editable':
      editable = isSystem ? false : value;
      if (!isSystem && value) {
        visible = true;
      }
      if (!editable) {
        required = false;
      }
      break;
    case 'required':
      required = isSystem ? false : value;
      if (!isSystem && value) {
        visible = true;
        editable = true;
      }
      break;
  }
  const next = sanitizePermission(
    { ref: perm.ref, visible, editable, required },
    isSystem,
  );
  if (categoryLocked) {
    // 分类来源字段在所有节点强制可见、必填，不能取消
    next.visible = true;
    next.required = true;
  }
  return next;
}

export interface PermissionRow {
  field: FieldConfig;
  ref: FieldRef;
  key: string;
  isSystem: boolean;
  visible: boolean;
  editable: boolean;
  required: boolean;
  hiddenOptionIds: ID[];
}

export interface PermissionRowsResult {
  rows: PermissionRow[];
  /** 表单中已不存在或不可见的字段权限，保存时原样保留，由发布校验处理。 */
  extras: NodeFieldPermission[];
}

/** 把节点字段权限展开成弹窗表格行（权限为空时按新节点默认规则回填）。 */
export function buildPermissionRows(
  form: FormConfig,
  perms: NodeFieldPermission[],
): PermissionRowsResult {
  const base = perms.length === 0 ? defaultFieldPermissions(form) : perms;
  const byKey = new Map<string, NodeFieldPermission>();
  for (const perm of base) {
    byKey.set(permissionRefKey(perm.ref), perm);
  }
  const rows: PermissionRow[] = [];
  const usedKeys = new Set<string>();
  for (const item of visibleFormLayout(form)) {
    const fields = item.kind === 'group' ? item.fields : [item.field];
    for (const field of fields) {
      const ref = permissionRefOfField(field);
      const aliases = fieldAliasKeys(field);
      for (const alias of aliases) {
        usedKeys.add(alias);
      }
      const stored =
        aliases
          .map((alias) => byKey.get(alias))
          .find((candidate): candidate is NodeFieldPermission =>
            Boolean(candidate),
          ) ?? null;
      const isSystem = field.type === 'system';
      const initial: NodeFieldPermission = stored ?? {
        ref,
        visible: false,
        editable: false,
        required: false,
      };
      const perm = sanitizePermission({ ...initial, ref }, isSystem);
      rows.push({
        field,
        ref,
        key: permissionRefKey(ref),
        isSystem,
        visible: perm.visible,
        editable: perm.editable,
        required: perm.required,
        hiddenOptionIds: [...(initial.hiddenOptionIds ?? [])],
      });
    }
  }
  const extras = base.filter(
    (perm) => !usedKeys.has(permissionRefKey(perm.ref)),
  );
  return { rows, extras };
}

/** 弹窗外层的权限数组：表格行 + 未展示的旧引用。 */
export function rowsToPermissions(
  rows: PermissionRow[],
  extras: NodeFieldPermission[],
): NodeFieldPermission[] {
  return [
    ...rows.map(
      (row): NodeFieldPermission => ({
        ref: row.ref,
        visible: row.visible,
        editable: row.editable,
        required: row.required,
        ...(row.hiddenOptionIds.length > 0
          ? { hiddenOptionIds: row.hiddenOptionIds }
          : {}),
      }),
    ),
    ...extras,
  ];
}

/** 设置某个字段在节点上的隐藏选项（空数组即清除）。 */
export function setHiddenOptionIdsForField(
  form: FormConfig,
  perms: NodeFieldPermission[],
  fieldId: ID,
  hiddenOptionIds: ID[],
): NodeFieldPermission[] {
  const { rows, extras } = buildPermissionRows(form, perms);
  const nextRows = rows.map((row) =>
    row.field.id === fieldId ? { ...row, hiddenOptionIds } : row,
  );
  return rowsToPermissions(nextRows, extras);
}

/** 「全部显示」：所有字段显示，保留已有编辑/必填设置。 */
export function allPermissionsVisible(
  form: FormConfig,
  perms: NodeFieldPermission[],
): NodeFieldPermission[] {
  const { rows, extras } = buildPermissionRows(form, perms);
  return rowsToPermissions(
    rows.map((row) => ({ ...row, visible: true })),
    extras,
  );
}

/** 「全部只读」：所有字段显示但均不可编辑、不必填。 */
export function allPermissionsReadonly(
  form: FormConfig,
  perms: NodeFieldPermission[],
): NodeFieldPermission[] {
  const { rows, extras } = buildPermissionRows(form, perms);
  return rowsToPermissions(
    rows.map((row) => ({
      ...row,
      visible: true,
      editable: false,
      required: false,
    })),
    extras,
  );
}

export interface PermissionCounts {
  visible: number;
  editable: number;
  required: number;
}

export function permissionCounts(
  perms: NodeFieldPermission[],
): PermissionCounts {
  let visible = 0;
  let editable = 0;
  let required = 0;
  for (const perm of perms) {
    if (!perm.visible) {
      continue;
    }
    visible += 1;
    if (perm.editable) {
      editable += 1;
      if (perm.required) {
        required += 1;
      }
    }
  }
  return { visible, editable, required };
}

export function permissionSummary(perms: NodeFieldPermission[]): string {
  const counts = permissionCounts(perms);
  return `可见 ${counts.visible} · 可编辑 ${counts.editable} · 必填 ${counts.required}`;
}

// ------------------------------------------------------------
// 字段名、办理人规则摘要、出线条件摘要
// ------------------------------------------------------------

export function fieldNameByRef(form: FormConfig, ref: FieldRef): string {
  if (ref.kind === 'field') {
    return form.fields[ref.fieldId]?.name ?? '已删除字段';
  }
  const systemField = Object.values(form.fields).find(
    (field) => field.type === 'system' && field.systemKey === ref.key,
  );
  if (systemField) {
    return systemField.name;
  }
  return SYSTEM_FIELDS.find((item) => item.key === ref.key)?.label ?? ref.key;
}

function isOptionRefLike(item: unknown): item is OptionRef {
  return (
    typeof item === 'object' && item !== null && 'label' in item && 'id' in item
  );
}

function conditionValueLabel(value: FieldValue): string {
  if (value === null || value === undefined) {
    return '（空）';
  }
  if (typeof value === 'string') {
    return value.length > 0 ? value : '（空）';
  }
  if (typeof value === 'number') {
    return String(value);
  }
  if (Array.isArray(value)) {
    const labels = value
      .map((item) => {
        if (isOptionRefLike(item)) {
          return item.label;
        }
        if (typeof item === 'string') {
          return item;
        }
        return '';
      })
      .filter((label) => label.length > 0);
    return labels.length > 0 ? labels.join('、') : '（空）';
  }
  return '（不可比较的值）';
}

// ------------------------------------------------------------
// 字段权限树（分组 / 字段两级）与状态字典切换
// ------------------------------------------------------------

export interface PermissionTreeNode {
  key: string;
  kind: 'group' | 'field';
  name: string;
  typeLabel: string;
  ref: FieldRef | null;
  field: FieldConfig | null;
  isSystem: boolean;
  categoryLocked: boolean;
  visible: boolean;
  editable: boolean;
  required: boolean;
  hiddenOptionIds: ID[];
  children?: PermissionTreeNode[];
}

function findFlatPermissionRow(
  rows: PermissionRow[],
  fieldId: ID,
): PermissionRow | undefined {
  return rows.find((row) => row.field.id === fieldId);
}

/**
 * 弹窗字段树：分组行按现有系统「some 汇总」显示下属字段是否勾选；
 * 分类来源字段（list.category.fieldId）锁定显示与必填。
 */
export function buildPermissionTree(
  form: FormConfig,
  perms: NodeFieldPermission[],
  categoryFieldId: ID | null,
): PermissionTreeNode[] {
  const { rows } = buildPermissionRows(form, perms);
  const makeFieldNode = (field: FieldConfig): PermissionTreeNode => {
    const row = findFlatPermissionRow(rows, field.id);
    const categoryLocked = categoryFieldId === field.id;
    const visible = categoryLocked ? true : (row?.visible ?? false);
    const editable = row?.editable ?? false;
    const required = categoryLocked ? true : (row?.required ?? false);
    return {
      key: permissionRefKey(permissionRefOfField(field)),
      kind: 'field',
      name: field.name,
      typeLabel: fieldTypeLabel(field),
      ref: permissionRefOfField(field),
      field,
      isSystem: field.type === 'system',
      categoryLocked,
      visible,
      editable,
      required,
      hiddenOptionIds: [...(row?.hiddenOptionIds ?? [])],
    };
  };
  const tree: PermissionTreeNode[] = [];
  for (const item of visibleFormLayout(form)) {
    if (item.kind === 'group') {
      const children = item.fields.map(makeFieldNode);
      tree.push({
        key: `g:${item.id}`,
        kind: 'group',
        name: item.name,
        typeLabel: '分组',
        ref: null,
        field: null,
        isSystem: false,
        categoryLocked: false,
        visible: children.some((child) => child.visible),
        editable: children.some((child) => child.editable),
        required: children.some((child) => child.required),
        hiddenOptionIds: [],
        children,
      });
      continue;
    }
    tree.push(makeFieldNode(item.field));
  }
  return tree;
}

/** 对指定字段批量套用一次权限勾选（分组行勾选时传下属全部字段）。 */
export function togglePermissionsForFields(
  form: FormConfig,
  perms: NodeFieldPermission[],
  fieldIds: ID[],
  column: PermissionColumn,
  value: boolean,
  categoryFieldId: ID | null,
): NodeFieldPermission[] {
  const { rows, extras } = buildPermissionRows(form, perms);
  const targets = new Set(fieldIds);
  const nextRows = rows.map((row) => {
    if (!targets.has(row.field.id)) {
      return row;
    }
    const toggled = applyPermissionToggle(
      {
        ref: row.ref,
        visible: row.visible,
        editable: row.editable,
        required: row.required,
      },
      column,
      value,
      row.isSystem,
      categoryFieldId === row.field.id,
    );
    return { ...row, ...toggled };
  });
  return rowsToPermissions(nextRows, extras);
}

export interface StatusOption {
  id: ID;
  label: string;
  color?: OptionItem['color'];
}

export function statusOptionsOf(
  optionSources: OptionSource[],
  sourceId: ID,
): StatusOption[] {
  const source = optionSources.find((item) => item.id === sourceId);
  if (!source) {
    return [];
  }
  return source.items
    .filter((item) => item.selectable !== false)
    .slice()
    .sort((left, right) => left.order - right.order)
    .map((item) => ({
      id: item.id,
      label: item.label,
      ...(item.color ? { color: item.color } : {}),
    }));
}

export interface StatusSwitchResult {
  workflow: WorkflowConfig;
  clearedNodeNames: string[];
  clearedActions: Array<keyof WorkflowConfig['actionStatus']>;
  clearedCount: number;
}

/**
 * 更换状态字典：不在新字典里的节点状态与动作状态清空（Q02 规格第 4 节）。
 */
export function switchStatusSource(
  workflow: WorkflowConfig,
  sourceId: ID,
  dict: OptionSource,
): StatusSwitchResult {
  const next = deepClone(workflow);
  next.statusSourceId = sourceId;
  const items = new Set(dict.items.map((item) => item.id));
  const clearedNodeNames: string[] = [];
  for (const node of next.nodes) {
    if (
      (node.kind === 'start' ||
        node.kind === 'approval' ||
        node.kind === 'end') &&
      node.statusOptionId !== null &&
      !items.has(node.statusOptionId)
    ) {
      node.statusOptionId = null;
      clearedNodeNames.push(node.name || node.id);
    }
  }
  const clearedActions: Array<keyof WorkflowConfig['actionStatus']> = [];
  const actionEntries: Array<
    [keyof WorkflowConfig['actionStatus'], ID | null]
  > = [
    ['back', next.actionStatus.back],
    ['withdraw', next.actionStatus.withdraw],
    ['terminate', next.actionStatus.terminate],
  ];
  for (const [key, value] of actionEntries) {
    if (value !== null && !items.has(value)) {
      next.actionStatus[key] = null;
      clearedActions.push(key);
    }
  }
  return {
    workflow: next,
    clearedNodeNames,
    clearedActions,
    clearedCount: clearedNodeNames.length + clearedActions.length,
  };
}

// ------------------------------------------------------------
// 预估人数显示文案（Q-通用说明第 5 节）
// ------------------------------------------------------------

/** 涉及审批时，字段属性里的「必填」由流程配置决定，开关置灰（Q02 规格第 6 节）。 */
export function isFieldRequiredLockedByWorkflow(
  snapshot: Pick<ConfigSnapshot, 'menu'>,
): boolean {
  return snapshot.menu.involveApproval === true;
}

export function formatApproverEstimate(estimate: ApproverEstimate): string {
  switch (estimate.kind) {
    case 'count':
      return `${estimate.count}人`;
    case 'afterSubmit':
      return '提交后确定';
    case 'openToAll':
      return '所有人可办理，按任意一人处理';
  }
}

// ------------------------------------------------------------
// 审批人员「引用表单字段」候选
// ------------------------------------------------------------

export const ASSIGNEE_SYSTEM_FIELD_LABELS: Record<string, string> = {
  createBy: '创建人',
  updateBy: '最近编辑人',
  createDept: '创建部门',
  updateDept: '最近编辑部门',
};

export interface AssigneeFieldCandidate {
  id: ID;
  label: string;
}

function isPersonSourceType(sourceType: SelectField['sourceType']): boolean {
  return (
    sourceType === 'employee' ||
    sourceType === 'contractorPerson' ||
    sourceType === 'mixPerson'
  );
}

function isDeptSourceType(sourceType: SelectField['sourceType']): boolean {
  return sourceType === 'dept' || sourceType === 'deptOrCompany';
}

/**
 * 引用表单字段候选：
 * 人员 = 人员类来源选择器 + 系统字段「创建人」「最近编辑人」；
 * 部门 = 部门类来源选择器 + 系统字段「创建部门」「最近编辑部门」。
 * 只列出确实存在于表单字段记录中的系统字段（选择后能通过校验与解析）。
 */
export function assigneeFieldCandidates(
  form: FormConfig,
  dimension: 'users' | 'depts',
): AssigneeFieldCandidate[] {
  const result: AssigneeFieldCandidate[] = [];
  const seen = new Set<ID>();
  for (const item of visibleFormLayout(form)) {
    const list = item.kind === 'group' ? item.fields : [item.field];
    for (const field of list) {
      if (field.type !== 'select' || field.status !== 'enabled') {
        continue;
      }
      if (field.pendingDelete || seen.has(field.id)) {
        continue;
      }
      const matched =
        dimension === 'users'
          ? isPersonSourceType(field.sourceType)
          : isDeptSourceType(field.sourceType);
      if (matched) {
        seen.add(field.id);
        result.push({ id: field.id, label: field.name });
      }
    }
  }
  const systemKeys: Array<keyof typeof ASSIGNEE_SYSTEM_FIELD_LABELS> =
    dimension === 'users'
      ? ['createBy', 'updateBy']
      : ['createDept', 'updateDept'];
  for (const key of systemKeys) {
    const field = Object.values(form.fields).find(
      (item) =>
        item.type === 'system' &&
        item.systemKey === key &&
        item.status === 'enabled' &&
        !item.pendingDelete,
    );
    if (field && !seen.has(field.id)) {
      seen.add(field.id);
      result.push({
        id: field.id,
        label: ASSIGNEE_SYSTEM_FIELD_LABELS[key],
      });
    }
  }
  return result;
}

export function conditionSummary(edge: WorkflowEdge, form: FormConfig): string {
  if (edge.isDefault) {
    return '默认出线';
  }
  const condition = edge.condition;
  if (!condition || condition.rules.length === 0) {
    return '无条件';
  }
  const joiner = condition.match === 'all' ? ' 并且 ' : ' 或者 ';
  return condition.rules
    .map(
      (rule) =>
        `${fieldNameByRef(form, rule.ref)} ${CONDITION_OP_LABELS[rule.op]} ${conditionValueLabel(rule.value)}`,
    )
    .join(joiner);
}

function dimensionSummary(
  dimension: AssigneeDimension,
  label: string,
  form: FormConfig,
  users: User[],
  roles: Role[],
  posts: Post[],
): string | null {
  if (dimension.source === 'none') {
    return null;
  }
  if (dimension.source === 'fixed') {
    if (dimension.ids.length === 0) {
      return null;
    }
    const names = dimension.ids.map((id) => {
      if (label === '人员') {
        return users.find((user) => user.id === id)?.name ?? id;
      }
      if (label === '岗位') {
        return posts.find((post) => post.id === id)?.name ?? id;
      }
      if (label === '角色') {
        return roles.find((role) => role.id === id)?.name ?? id;
      }
      return id;
    });
    return `${label}：${names.join('、')}`;
  }
  const fields = dimension.fieldIds
    .filter((id) => id.trim().length > 0)
    .map((id) => form.fields[id]?.name ?? id);
  return fields.length > 0 ? `${label}引用：${fields.join('、')}` : null;
}

export function assigneeSummary(
  spec: AssigneeSpec,
  form: FormConfig,
  users: User[],
  roles: Role[],
  posts: Post[] = [],
): string {
  const parts = [
    dimensionSummary(spec.users, '人员', form, users, roles, posts),
    dimensionSummary(spec.depts, '部门', form, users, roles, posts),
    dimensionSummary(spec.posts, '岗位', form, users, roles, posts),
    dimensionSummary(spec.roles, '角色', form, users, roles, posts),
  ].filter((item): item is string => item !== null);
  return parts.length > 0 ? parts.join(' ∩ ') : '所有人可办理（未配置维度）';
}

export function createAssigneeSpec(): AssigneeSpec {
  return emptyAssigneeSpec();
}

/** 表单中可见、来源为「企业员工」/「企业部门」的选择器字段。 */
export function selectFieldsWithSource(
  form: FormConfig,
  sourceType: 'employee' | 'dept',
): SelectField[] {
  const fields: SelectField[] = [];
  for (const item of visibleFormLayout(form)) {
    const list = item.kind === 'group' ? item.fields : [item.field];
    for (const field of list) {
      if (field.type === 'select' && field.sourceType === sourceType) {
        fields.push(field);
      }
    }
  }
  return fields;
}

// ------------------------------------------------------------
// 出线条件：候选字段与值
// ------------------------------------------------------------

/** 分支条件可引用的字段：可见的文本、数值、日期、选择器、分类树。 */
export function conditionFieldCandidates(form: FormConfig): FieldConfig[] {
  const fields: FieldConfig[] = [];
  for (const item of visibleFormLayout(form)) {
    const list = item.kind === 'group' ? item.fields : [item.field];
    for (const field of list) {
      if (
        field.type === 'text' ||
        field.type === 'textarea' ||
        field.type === 'number' ||
        field.type === 'datetime' ||
        field.type === 'select' ||
        field.type === 'categoryTree'
      ) {
        fields.push(field);
      }
    }
  }
  return fields;
}

export function conditionFieldKey(ref: FieldRef): string {
  return ref.kind === 'system' ? `sys:${ref.key}` : `f:${ref.fieldId}`;
}

export function parseConditionFieldKey(key: string): FieldRef | null {
  if (key.startsWith('f:')) {
    return { kind: 'field', fieldId: key.slice(2) };
  }
  if (key.startsWith('sys:')) {
    return {
      kind: 'system',
      key: key.slice(4) as Extract<FieldRef, { kind: 'system' }>['key'],
    };
  }
  return null;
}

export interface ConditionValueOption {
  id: ID;
  label: string;
}

/** 选择器 / 分类树字段的条件候选值。 */
export function conditionValueOptions(
  field: FieldConfig,
  ctx: SelectSourceCtx,
): ConditionValueOption[] {
  if (field.type === 'select') {
    return selectCandidates(field, ctx)
      .items.filter((item) => item.selectable)
      .map((item) => ({ id: item.id, label: item.label }));
  }
  if (field.type === 'categoryTree') {
    const byParent = new Map<ID | null, typeof field.nodes>();
    for (const node of field.nodes) {
      const siblings = byParent.get(node.parentId) ?? [];
      siblings.push(node);
      byParent.set(node.parentId, siblings);
    }
    for (const siblings of byParent.values()) {
      siblings.sort((left, right) => left.order - right.order);
    }
    const options: ConditionValueOption[] = [];
    const walk = (parentId: ID | null, depth: number) => {
      for (const node of byParent.get(parentId) ?? []) {
        options.push({
          id: node.id,
          label: `${'　'.repeat(depth)}${node.label}`,
        });
        walk(node.id, depth + 1);
      }
    };
    walk(null, 0);
    return options;
  }
  return [];
}

export function selectedOptionId(value: FieldValue): ID | null {
  if (!Array.isArray(value)) {
    return null;
  }
  for (const item of value) {
    if (isOptionRefLike(item)) {
      return item.id;
    }
  }
  return null;
}

export function makeConditionValue(
  field: FieldConfig,
  optionId: ID,
  ctx: SelectSourceCtx,
): OptionRef[] | null {
  if (field.type === 'select') {
    const sourceKey = selectSourceKey(field);
    const item = selectCandidates(field, ctx).items.find(
      (candidate) => candidate.id === optionId,
    );
    if (!item || sourceKey === null) {
      return null;
    }
    return [{ sourceId: sourceKey, id: item.id, label: item.label }];
  }
  if (field.type === 'categoryTree') {
    const node = field.nodes.find((candidate) => candidate.id === optionId);
    if (!node) {
      return null;
    }
    return [{ sourceId: field.id, id: node.id, label: node.label }];
  }
  return null;
}

export function hasConditionValue(value: FieldValue): boolean {
  if (value === null || value === undefined) {
    return false;
  }
  if (typeof value === 'string') {
    return value.trim().length > 0;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value);
  }
  if (Array.isArray(value)) {
    return value.length > 0;
  }
  return true;
}

// ------------------------------------------------------------
// 校验问题定位
// ------------------------------------------------------------

export interface WorkflowIssueLocation {
  kind: 'node' | 'edge';
  id: ID;
}

/**
 * 校验问题 target → 节点或连线：
 * 支持 P01 的裸节点 / 连线 id，以及 P03 约定的 `workflow.nodes.<id>`、`workflow.edges.<id>`。
 */
export function resolveIssueTarget(
  target: string,
  workflow: WorkflowConfig,
): WorkflowIssueLocation | null {
  const nodePrefix = 'workflow.nodes.';
  const edgePrefix = 'workflow.edges.';
  if (target.startsWith(nodePrefix)) {
    const id = target.slice(nodePrefix.length);
    return workflow.nodes.some((node) => node.id === id)
      ? { kind: 'node', id }
      : null;
  }
  if (target.startsWith(edgePrefix)) {
    const id = target.slice(edgePrefix.length);
    return workflow.edges.some((edge) => edge.id === id)
      ? { kind: 'edge', id }
      : null;
  }
  if (workflow.nodes.some((node) => node.id === target)) {
    return { kind: 'node', id: target };
  }
  if (workflow.edges.some((edge) => edge.id === target)) {
    return { kind: 'edge', id: target };
  }
  return null;
}

/** 问题清单里的配置项名称：节点名 / 连线「来源 → 目标」/ 页签名。 */
export function workflowIssueLocationLabel(
  issue: ValidationIssue,
  workflow: WorkflowConfig,
): string {
  const location = resolveIssueTarget(issue.target, workflow);
  if (!location) {
    return '流程与审批';
  }
  if (location.kind === 'node') {
    return (
      workflow.nodes.find((node) => node.id === location.id)?.name ??
      location.id
    );
  }
  const edge = workflow.edges.find((item) => item.id === location.id);
  if (!edge) {
    return location.id;
  }
  const source = workflow.nodes.find((node) => node.id === edge.sourceId);
  const target = workflow.nodes.find((node) => node.id === edge.targetId);
  return `连线：${source?.name ?? edge.sourceId} → ${target?.name ?? edge.targetId}`;
}
