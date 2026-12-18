/**
 * 演示数据的结构版本迁移与演示包补齐。
 *
 * 规则（FX4）：版本 ≥2 的数据逐级迁移、保留全部台账、配置与记录；
 * v1、缺少版本号或无法解析的数据返回 null，由 store 备份后重置。
 * 以后升级结构只需在 migrationSteps 追加一步（FX5 追加 v3→v4）。
 */
import { deepClone } from './clone';
import {
  HAZARD_STATUS_DICT_ID,
  LEDGER_OP_LABELS,
  SEED_POST_IDS,
  WORKFLOW_STATUS_DICT_ID,
  WORKFLOW_STATUS_OPTION_IDS,
} from './constants';
import { visibleFormLayout } from './rules/formValues';
import { normalizeSystemFieldNames } from './rules/systemFieldNames';
import { autoLayout } from './rules/workflowLayout';
import { ensureSystemFieldRecords } from './rules/workflowSystemFields';
import {
  createEmptyWorkflowConfig,
  createSeedDepartments,
  createSeedHazardStatusSource,
  createSeedPosts,
  createSeedState,
  createSeedStatusSource,
  createSeedUsers,
} from './seed';
import type {
  ApprovalNode,
  AssigneeDimension,
  AssigneeSpec,
  ConfigSnapshot,
  DemoState,
  DetailRow,
  FieldConfig,
  FieldRef,
  FormConfig,
  ID,
  LedgerFunction,
  LedgerOpKey,
  LedgerRecord,
  ListColumn,
  ListConfig,
  NodeFieldPermission,
  NodeOperation,
  OptionVisibilityRule,
  PlatformMenu,
  Role,
  SignMethod,
  User,
  ValueAssignment,
  ValueSource,
  WorkflowAction,
  WorkflowConfig,
  WorkflowEdge,
  WorkflowInstance,
  WorkflowNode,
  WorkflowTask,
} from './types';

export const CURRENT_SCHEMA_VERSION = 9;

const WORKFLOW_OP_KEYS: LedgerOpKey[] = ['submit', 'approve', 'approvalRecord'];

function emptyWorkflow(): WorkflowConfig {
  return createEmptyWorkflowConfig();
}

function patchSnapshot(snapshot: ConfigSnapshot | null | undefined): void {
  if (!snapshot) {
    return;
  }
  if (!snapshot.workflow) {
    snapshot.workflow = emptyWorkflow();
  }
}

/** 台账当前名称：当前正式版快照优先，其次草稿。 */
function ledgerDisplayName(ledger: LedgerFunction): string {
  if (ledger.draft?.menu.name) {
    return ledger.draft.menu.name.trim();
  }
  const current = ledger.versions.find(
    (version) => version.version === ledger.currentVersion,
  );
  if (current?.snapshot.menu.name) {
    return current.snapshot.menu.name.trim();
  }
  const latest = ledger.versions[ledger.versions.length - 1];
  return latest?.snapshot.menu.name.trim() ?? '';
}

function nextOrder(
  menus: PlatformMenu[],
  terminal: PlatformMenu['terminal'],
  parentId: ID | null,
): number {
  return (
    menus
      .filter(
        (menu) => menu.terminal === terminal && menu.parentId === parentId,
      )
      .reduce((max, menu) => Math.max(max, menu.order), 0) + 10
  );
}

/**
 * 平台按钮权限项补齐「提交」「审批」「审批记录」三项：
 * 对已有按钮菜单的台账，按操作判断缺哪项补哪项（对照种子 L4 的操作清单）。
 */
function ensureWorkflowButtonMenus(state: DemoState): void {
  const existingMenuIds = new Set<string>();
  const existingPermKeys = new Set<string>();
  for (const menu of state.platform.menus) {
    existingMenuIds.add(menu.id);
    if (menu.permKey) {
      existingPermKeys.add(menu.permKey);
    }
  }
  for (const role of state.platform.roles) {
    for (const key of role.buttonPermKeys) {
      existingPermKeys.add(key);
    }
  }

  for (const ledger of state.ledgers) {
    const terminals: Array<'web' | 'app'> = ['web', 'app'];
    for (const terminal of terminals) {
      const menuId = ledger.registeredMenuIds[terminal];
      if (!menuId) {
        continue;
      }
      const menu = state.platform.menus.find(
        (item) => item.id === menuId && item.terminal === terminal,
      );
      if (!menu) {
        continue;
      }
      const hasButton = state.platform.menus.some(
        (item) =>
          item.terminal === terminal &&
          item.kind === 'button' &&
          item.parentId === menuId,
      );
      if (!hasButton) {
        continue;
      }
      if (!ledger.registeredButtons[terminal]) {
        ledger.registeredButtons[terminal] = {};
      }
      const registered = ledger.registeredButtons[terminal] as Partial<
        Record<LedgerOpKey, string>
      >;
      for (const op of WORKFLOW_OP_KEYS) {
        const permKey =
          terminal === 'web'
            ? `ledger:${ledger.code}:${op}`
            : `ledger:${ledger.code}:app:${op}`;
        const existingKey = registered[op];
        if (existingKey) {
          existingPermKeys.add(existingKey);
          continue;
        }
        if (!existingPermKeys.has(permKey)) {
          let buttonId = `${menuId}-${op}`;
          let suffix = 1;
          while (existingMenuIds.has(buttonId)) {
            suffix += 1;
            buttonId = `${menuId}-${op}-${suffix}`;
          }
          state.platform.menus.push({
            id: buttonId,
            terminal,
            parentId: menuId,
            name: `${menu.name}-${LEDGER_OP_LABELS[op]}`,
            order: nextOrder(state.platform.menus, terminal, menuId),
            kind: 'button',
            status: 'disabled',
            maintainedBy: 'engine',
            allowChildLedger: false,
            permKey,
          });
          existingMenuIds.add(buttonId);
          existingPermKeys.add(permKey);
        }
        registered[op] = permKey;
        const codePrefix = `ledger:${ledger.code}:`;
        for (const role of state.platform.roles) {
          if (
            role.buttonPermKeys.some((key) => key.startsWith(codePrefix)) &&
            !role.buttonPermKeys.includes(permKey)
          ) {
            role.buttonPermKeys.push(permKey);
          }
        }
      }
    }
  }
}

/** v2 → v3：只补字段，不删除、不改写任何已有内容。 */
function migrateV2ToV3(state: DemoState): DemoState {
  for (const ledger of state.ledgers) {
    patchSnapshot(ledger.draft);
    for (const version of ledger.versions) {
      patchSnapshot(version.snapshot);
    }
  }

  for (const record of state.records) {
    if (record.sys.status === undefined) {
      record.sys.status = null;
    }
    if (record.sys.taskNodeName === undefined) {
      record.sys.taskNodeName = null;
    }
    if (record.sys.taskAssignee === undefined) {
      record.sys.taskAssignee = null;
    }
    if (record.sys.workflowInstanceId === undefined) {
      record.sys.workflowInstanceId = null;
    }
  }

  if (!Array.isArray(state.workflowInstances)) {
    state.workflowInstances = [];
  }
  if (!Array.isArray(state.workflowTasks)) {
    state.workflowTasks = [];
  }
  if (!Array.isArray(state.workflowActions)) {
    state.workflowActions = [];
  }

  const seedLeaders = new Map(
    createSeedDepartments().map((dept) => [dept.id, dept.leaderId]),
  );
  for (const dept of state.platform.depts) {
    if (dept.leaderId === undefined) {
      dept.leaderId = seedLeaders.get(dept.id) ?? null;
    }
  }

  ensureWorkflowButtonMenus(state);
  return state;
}

/** v1.3 的流程配置带有 enabled，v1.4 改为菜单上的 involveApproval。 */
type LegacyEnabledWorkflowConfig = WorkflowConfig & { enabled?: boolean };

function migrateSnapshotV3ToV4(
  snapshot: ConfigSnapshot | null | undefined,
): void {
  if (!snapshot) {
    return;
  }
  const legacy = snapshot.workflow as LegacyEnabledWorkflowConfig | undefined;
  if (snapshot.menu) {
    snapshot.menu.involveApproval = legacy?.enabled === true;
  }
  if (legacy && 'enabled' in legacy) {
    delete legacy.enabled;
  }
}

/** v3 → v4：审批开关移到菜单配置，删除流程配置里的旧 enabled 字段，不改其他内容。 */
function migrateV3ToV4(state: DemoState): DemoState {
  for (const ledger of state.ledgers) {
    migrateSnapshotV3ToV4(ledger.draft);
    for (const version of ledger.versions) {
      migrateSnapshotV3ToV4(version.snapshot);
    }
  }
  return state;
}

// ============================================================
// v4 → v5：流程与审批 v2.0 迁移
// ============================================================

interface LegacyAssigneeRule {
  kind: 'users' | 'roles' | 'deptLeader' | 'formField' | 'initiatorSelect';
  userIds?: ID[];
  roleIds?: ID[];
  from?: 'initiatorDept' | 'formField';
  fieldId?: ID | null;
  multiple?: boolean;
}

interface LegacyWorkflowNode {
  id: ID;
  name: string;
  kind: string;
  assigneeRules?: LegacyAssigneeRule[];
  recipients?: LegacyAssigneeRule[];
  allowBack?: boolean;
  mode?: 'any' | 'all' | 'ratio';
  ratio?: number | null;
  fieldPermissions?: NodeFieldPermission[];
  result?: 'approved' | 'terminated';
  defaultComment?: string;
  statusOptionId?: ID | null;
  position?: { x: number; y: number };
}

interface LegacyWorkflowConfig {
  statusSourceId?: ID;
  actionStatus?: {
    back?: ID | null;
    withdraw?: ID | null;
    terminate?: ID | null;
  };
  document?: {
    titleFieldId?: ID | null;
    codeFieldId?: ID | null;
    deptFieldId?: ID | null;
  };
  nodes?: LegacyWorkflowNode[];
  edges?: WorkflowEdge[];
}

const MIGRATION_NOW = '2026-12-16 00:00:00';

function emptyAssigneeSpec(): AssigneeSpec {
  return {
    users: { source: 'none' },
    depts: { source: 'none' },
    posts: { source: 'none' },
    roles: { source: 'none' },
  };
}

function systemFieldRefOf(field: FieldConfig): FieldRef {
  return field.type === 'system'
    ? { kind: 'system', key: field.systemKey }
    : { kind: 'field', fieldId: field.id };
}

function ensureSystemFieldId(form: FormConfig, key: 'createDept'): ID {
  const existing = Object.values(form.fields).find(
    (field) => field.type === 'system' && field.systemKey === key,
  );
  if (existing) {
    return existing.id;
  }
  let id = `fld-sys-${key}`;
  let suffix = 1;
  while (form.fields[id]) {
    suffix += 1;
    id = `fld-sys-${key}-${suffix}`;
  }
  const field: FieldConfig = {
    id,
    type: 'system',
    name: '创建部门',
    status: 'enabled',
    pendingDelete: false,
    removedFromCanvas: true,
    required: false,
    widthRatio: 50,
    tipHtml: '',
    createdAt: MIGRATION_NOW,
    binding: { kind: 'system', systemKey: key },
    systemKey: key,
  };
  form.fields[id] = field;
  return id;
}

function startPermissionsFromFields(form: FormConfig): NodeFieldPermission[] {
  const permissions: NodeFieldPermission[] = [];
  for (const item of visibleFormLayout(form)) {
    const fields = item.kind === 'group' ? item.fields : [item.field];
    for (const field of fields) {
      permissions.push({
        ref: systemFieldRefOf(field),
        visible: true,
        editable: true,
        required: field.required,
      });
    }
  }
  return permissions;
}

function dedupeIds(ids: ID[]): ID[] {
  const seen = new Set<ID>();
  const result: ID[] = [];
  for (const id of ids) {
    if (id.trim().length > 0 && !seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  return result;
}

function convertLegacyRules(
  rules: LegacyAssigneeRule[],
  form: FormConfig,
): AssigneeSpec {
  const fixed: Record<'users' | 'depts' | 'posts' | 'roles', ID[]> = {
    users: [],
    depts: [],
    posts: [],
    roles: [],
  };
  const formFields: Record<'users' | 'depts' | 'posts' | 'roles', ID[]> = {
    users: [],
    depts: [],
    posts: [],
    roles: [],
  };
  for (const rule of rules) {
    switch (rule.kind) {
      case 'users':
        fixed.users.push(...(rule.userIds ?? []));
        break;
      case 'roles':
        fixed.roles.push(...(rule.roleIds ?? []));
        break;
      case 'deptLeader':
        fixed.posts.push(SEED_POST_IDS.deptLeader);
        if (rule.from === 'initiatorDept') {
          formFields.depts.push(ensureSystemFieldId(form, 'createDept'));
        } else if (rule.fieldId && rule.fieldId.trim().length > 0) {
          formFields.depts.push(rule.fieldId);
        }
        break;
      case 'formField':
        if (rule.fieldId && rule.fieldId.trim().length > 0) {
          formFields.users.push(rule.fieldId);
        }
        break;
      case 'initiatorSelect':
        // v2.0 取消「发起人自选」，迁移时删除该规则。
        break;
    }
  }
  const dimensionOf = (
    key: 'users' | 'depts' | 'posts' | 'roles',
  ): AssigneeDimension => {
    const fixedIds = dedupeIds(fixed[key]);
    if (fixedIds.length > 0) {
      return { source: 'fixed', ids: fixedIds };
    }
    const fieldIds = dedupeIds(formFields[key]);
    if (fieldIds.length > 0) {
      return { source: 'formField', fieldIds };
    }
    return { source: 'none' };
  };
  return {
    users: dimensionOf('users'),
    depts: dimensionOf('depts'),
    posts: dimensionOf('posts'),
    roles: dimensionOf('roles'),
  };
}

function convertLegacyNode(
  legacy: LegacyWorkflowNode,
  form: FormConfig,
): WorkflowNode {
  const base = {
    id: legacy.id,
    name: legacy.name,
    position: legacy.position ?? { x: 0, y: 0 },
  };
  switch (legacy.kind) {
    case 'start':
      return {
        ...base,
        kind: 'start',
        statusOptionId: WORKFLOW_STATUS_OPTION_IDS.draft,
        fieldPermissions: startPermissionsFromFields(form),
      };
    case 'approval': {
      const legacyMode = legacy.mode ?? 'any';
      const mode = legacyMode === 'all' ? 'ratio' : legacyMode;
      const ratio =
        legacyMode === 'all'
          ? 100
          : mode === 'ratio'
            ? (legacy.ratio ?? null)
            : null;
      const legacyOperations: NodeOperation[] = [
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
      ];
      if (legacy.allowBack === true) {
        legacyOperations.push({
          key: 'back',
          label: '退回',
          category: 'other',
          effectAfterNodeId: null,
        });
      }
      // v1.3 旧版默认提供终止操作。
      legacyOperations.push({
        key: 'terminate',
        label: '终止',
        category: 'other',
        effectAfterNodeId: null,
      });
      const fieldPermissions = Array.isArray(legacy.fieldPermissions)
        ? deepClone(legacy.fieldPermissions)
        : [];
      return {
        ...base,
        kind: 'approval',
        defaultComment: legacy.defaultComment ?? '',
        statusOptionId: WORKFLOW_STATUS_OPTION_IDS.processing,
        fieldPermissions,
        operations: legacyOperations,
        // 旧版默认开启终止，任一开关为真即视为已配置。
        operationsConfigured: true,
        fieldPermissionsConfigured: fieldPermissions.some(
          (permission) => permission.visible === true,
        ),
        assignee: convertLegacyRules(legacy.assigneeRules ?? [], form),
        sign: {
          required: false,
          scope: 'any',
          signers: emptyAssigneeSpec(),
          multiple: false,
        },
        mode,
        ratio,
      };
    }
    case 'condition':
      return { ...base, kind: 'condition' };
    case 'cc':
      return {
        ...base,
        kind: 'cc',
        recipients: convertLegacyRules(legacy.recipients ?? [], form),
      };
    case 'end': {
      const result = legacy.result === 'terminated' ? 'terminated' : 'approved';
      return {
        ...base,
        kind: 'end',
        result,
        statusOptionId:
          result === 'terminated'
            ? WORKFLOW_STATUS_OPTION_IDS.terminated
            : WORKFLOW_STATUS_OPTION_IDS.approved,
      };
    }
    default:
      throw new Error(`未知的流程节点类型：${legacy.kind}`);
  }
}

function migrateWorkflowV4ToV5(
  snapshot: ConfigSnapshot | null | undefined,
): void {
  if (!snapshot) {
    return;
  }
  const legacy = snapshot.workflow as unknown as
    | LegacyWorkflowConfig
    | undefined;
  const document = legacy?.document
    ? {
        titleFieldId: legacy.document.titleFieldId ?? null,
        codeFieldId: legacy.document.codeFieldId ?? null,
        deptFieldId: legacy.document.deptFieldId ?? null,
      }
    : { titleFieldId: null, codeFieldId: null, deptFieldId: null };
  const nodes = Array.isArray(legacy?.nodes)
    ? legacy.nodes.map((node) => convertLegacyNode(node, snapshot.form))
    : [];
  const edges = Array.isArray(legacy?.edges) ? legacy.edges : [];
  const config: WorkflowConfig = {
    statusSourceId: legacy?.statusSourceId ?? WORKFLOW_STATUS_DICT_ID,
    document,
    nodes,
    edges,
  };
  snapshot.workflow = autoLayout(config);
}

function waitingStatusOptionId(state: DemoState, record: LedgerRecord): ID {
  const ledger = state.ledgers.find((item) => item.id === record.ledgerId);
  if (!ledger) {
    return WORKFLOW_STATUS_OPTION_IDS.processing;
  }
  const instance =
    state.workflowInstances.find(
      (item) =>
        item.id === record.sys.workflowInstanceId &&
        item.recordId === record.id,
    ) ??
    state.workflowInstances
      .filter(
        (item) => item.ledgerId === ledger.id && item.recordId === record.id,
      )
      .slice()
      .sort((left, right) =>
        left.startedAt === right.startedAt
          ? 0
          : left.startedAt < right.startedAt
            ? -1
            : 1,
      )
      .pop();
  let snapshot: ConfigSnapshot | undefined;
  if (instance) {
    snapshot = ledger.versions.find(
      (version) => version.version === instance.definitionVersion,
    )?.snapshot;
  }
  if (!snapshot) {
    snapshot =
      ledger.versions.find(
        (version) => version.version === ledger.currentVersion,
      )?.snapshot ??
      ledger.draft ??
      undefined;
  }
  const workflow = snapshot?.workflow;
  if (!workflow) {
    return WORKFLOW_STATUS_OPTION_IDS.processing;
  }
  let node =
    instance?.currentNodeId !== undefined && instance?.currentNodeId !== null
      ? workflow.nodes.find((item) => item.id === instance.currentNodeId)
      : undefined;
  if (!node && record.sys.taskNodeName) {
    node = workflow.nodes.find(
      (item) =>
        item.kind === 'approval' && item.name === record.sys.taskNodeName,
    );
  }
  if (node && node.kind === 'approval' && node.statusOptionId) {
    return node.statusOptionId;
  }
  return WORKFLOW_STATUS_OPTION_IDS.processing;
}

function migrateRecordStatusV4ToV5(
  state: DemoState,
  record: LedgerRecord,
): void {
  const status: unknown = record.sys.status;
  if (status === null || status === undefined) {
    record.sys.status = null;
    return;
  }
  if (typeof status !== 'string') {
    record.sys.status = null;
    return;
  }
  switch (status) {
    case 'draft':
      record.sys.status = WORKFLOW_STATUS_OPTION_IDS.draft;
      return;
    case 'back':
      record.sys.status = WORKFLOW_STATUS_OPTION_IDS.rejected;
      return;
    case 'cancel':
      record.sys.status = WORKFLOW_STATUS_OPTION_IDS.withdrawn;
      return;
    case 'finish':
      record.sys.status = WORKFLOW_STATUS_OPTION_IDS.approved;
      return;
    case 'termination':
      record.sys.status = WORKFLOW_STATUS_OPTION_IDS.terminated;
      return;
    case 'waiting':
      record.sys.status = waitingStatusOptionId(state, record);
      return;
    default:
      // 已经是选项 id（或未知值）时保持原值。
      return;
  }
}

/** v4 → v5：补齐岗位、用户岗位、状态字典；流程配置与运行数据转换为 v2.0。 */
function migrateV4ToV5(state: DemoState): DemoState {
  // 平台岗位
  const seedPosts = createSeedPosts();
  if (!Array.isArray(state.platform.posts)) {
    state.platform.posts = [];
  }
  for (const post of seedPosts) {
    if (!state.platform.posts.some((item) => item.id === post.id)) {
      state.platform.posts.push(deepClone(post));
    }
  }

  // 用户岗位
  const seedPostsByUser = new Map(
    createSeedUsers().map((user) => [user.id, user.postIds]),
  );
  const leaderIds = new Set(
    state.platform.depts
      .map((dept) => dept.leaderId)
      .filter((id): id is ID => Boolean(id)),
  );
  for (const user of state.platform.users) {
    const base = [...(seedPostsByUser.get(user.id) ?? [])];
    if (leaderIds.has(user.id) && !base.includes(SEED_POST_IDS.deptLeader)) {
      base.push(SEED_POST_IDS.deptLeader);
    }
    user.postIds = dedupeIds(base);
  }

  // 状态字典
  if (
    !state.platform.optionSources.some(
      (source) => source.id === WORKFLOW_STATUS_DICT_ID,
    )
  ) {
    state.platform.optionSources.push(createSeedStatusSource());
  }

  // 流程配置（草稿与每个版本快照）
  for (const ledger of state.ledgers) {
    migrateWorkflowV4ToV5(ledger.draft);
    for (const version of ledger.versions) {
      migrateWorkflowV4ToV5(version.snapshot);
    }
  }

  // 记录状态
  for (const record of state.records) {
    migrateRecordStatusV4ToV5(state, record);
  }

  // 任务：all → ratio 100，补 openToAll
  for (const task of state.workflowTasks) {
    const legacy = task as unknown as {
      mode?: 'any' | 'all' | 'ratio';
      ratio?: number | null;
      openToAll?: boolean;
    };
    if (legacy.mode === 'all') {
      task.mode = 'ratio';
      task.ratio = 100;
    }
    if (typeof legacy.openToAll !== 'boolean') {
      task.openToAll = false;
    }
  }

  // 实例：删除 selectedAssignees
  for (const instance of state.workflowInstances) {
    const legacy = instance as unknown as { selectedAssignees?: unknown };
    if ('selectedAssignees' in legacy) {
      delete legacy.selectedAssignees;
    }
  }

  // 流转记录：补 transferToId、signatures
  for (const action of state.workflowActions) {
    const legacy = action as unknown as {
      transferToId?: ID | null;
      signatures?: Array<{ userId: ID; image: string }>;
    };
    if (legacy.transferToId === undefined) {
      legacy.transferToId = null;
    }
    if (!Array.isArray(legacy.signatures)) {
      legacy.signatures = [];
    }
  }

  return state;
}

/**
 * v2.1 幂等补齐（结构版本仍为 5）：
 * - 状态字典 `os-wf-status` 仍叫「流程状态」时改名为「流程状态（通用）」；
 * - 每个台账的草稿与正式版本快照都补齐五个常驻系统字段记录。
 */
function normalizeWorkflowV21State(state: DemoState): DemoState {
  const statusSource = state.platform.optionSources.find(
    (source) => source.id === WORKFLOW_STATUS_DICT_ID,
  );
  if (statusSource?.name === '流程状态') {
    statusSource.name = '流程状态（通用）';
  }
  for (const ledger of state.ledgers) {
    if (ledger.draft) {
      ledger.draft.form = normalizeSystemFieldNames(
        ensureSystemFieldRecords(ledger.draft.form),
      );
    }
    for (const version of ledger.versions) {
      version.snapshot.form = normalizeSystemFieldNames(
        ensureSystemFieldRecords(version.snapshot.form),
      );
    }
  }
  return state;
}

// ============================================================
// v5 → v6：取值来源、节点默认值、隐藏选项与隐患状态字典
// ============================================================

interface LegacyAssignment {
  targetFieldId: ID;
  sourceRef?: FieldRef;
  source?: ValueSource;
}

function migrateConditionalDefaultsV5ToV6(form: FormConfig): void {
  for (const field of Object.values(form.fields)) {
    if (field.type !== 'select' && field.type !== 'categoryTree') {
      continue;
    }
    const rules = field.conditionalDefaults ?? [];
    for (const rule of rules) {
      const assignments = rule.assignments as unknown as LegacyAssignment[];
      const next: ValueAssignment[] = [];
      for (const assignment of assignments) {
        if (assignment.source) {
          next.push({
            targetFieldId: assignment.targetFieldId,
            source: assignment.source,
          });
          continue;
        }
        if (assignment.sourceRef) {
          next.push({
            targetFieldId: assignment.targetFieldId,
            source: { kind: 'field', ref: assignment.sourceRef },
          });
        }
      }
      rule.assignments = next;
    }
  }
}

function migrateSnapshotV5ToV6(
  snapshot: ConfigSnapshot | null | undefined,
): void {
  if (!snapshot) {
    return;
  }
  migrateConditionalDefaultsV5ToV6(snapshot.form);
}

/** v5 → v6：条件默认 sourceRef→source；补隐患状态字典。 */
function migrateV5ToV6(state: DemoState): DemoState {
  for (const ledger of state.ledgers) {
    migrateSnapshotV5ToV6(ledger.draft);
    for (const version of ledger.versions) {
      migrateSnapshotV5ToV6(version.snapshot);
    }
  }
  if (!Array.isArray(state.platform.optionSources)) {
    state.platform.optionSources = [];
  }
  if (
    !state.platform.optionSources.some(
      (source) => source.id === HAZARD_STATUS_DICT_ID,
    )
  ) {
    state.platform.optionSources.push(createSeedHazardStatusSource());
  }
  return state;
}

// ============================================================
// v6 → v7：节点操作列表、配置状态标记、签字方式与待生效操作
// ============================================================

interface LegacyNodeOperations {
  back?: boolean;
  terminate?: boolean;
  transfer?: boolean;
}

interface LegacySign {
  required?: boolean;
  sameAsApprover?: boolean;
  signers?: AssigneeSpec;
  scope?: unknown;
  multiple?: unknown;
}

function migrateLegacyOperations(
  legacy: LegacyNodeOperations,
): NodeOperation[] {
  const operations: NodeOperation[] = [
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
  ];
  if (legacy.back === true) {
    operations.push({
      key: 'back',
      label: '退回',
      category: 'other',
      effectAfterNodeId: null,
    });
  }
  if (legacy.terminate === true) {
    operations.push({
      key: 'terminate',
      label: '终止',
      category: 'other',
      effectAfterNodeId: null,
    });
  }
  if (legacy.transfer === true) {
    operations.push({
      key: 'transfer',
      label: '转办',
      category: 'other',
      effectAfterNodeId: null,
    });
  }
  return operations;
}

function migrateApprovalNodeV6ToV7(node: ApprovalNode): void {
  const rawOperations: unknown = node.operations;
  if (!Array.isArray(rawOperations)) {
    const legacy = (rawOperations ?? {}) as LegacyNodeOperations;
    node.operations = migrateLegacyOperations(legacy);
    node.operationsConfigured =
      legacy.back === true ||
      legacy.terminate === true ||
      legacy.transfer === true;
  }
  const loose = node as unknown as {
    operationsConfigured?: unknown;
    fieldPermissionsConfigured?: unknown;
  };
  if (typeof loose.operationsConfigured !== 'boolean') {
    node.operationsConfigured = false;
  }
  if (typeof loose.fieldPermissionsConfigured !== 'boolean') {
    node.fieldPermissionsConfigured = node.fieldPermissions.some(
      (permission) => permission.visible === true,
    );
  }
  const rawSign = node.sign as unknown as LegacySign | undefined;
  if (!rawSign || typeof rawSign !== 'object') {
    node.sign = {
      required: false,
      scope: 'any',
      signers: emptyAssigneeSpec(),
      multiple: false,
    };
    return;
  }
  if (rawSign.scope !== 'any' && rawSign.scope !== 'designated') {
    node.sign = {
      required: rawSign.required === true,
      scope: rawSign.sameAsApprover === false ? 'designated' : 'any',
      signers: rawSign.signers
        ? deepClone(rawSign.signers)
        : emptyAssigneeSpec(),
      multiple: rawSign.multiple === true,
    };
  } else if (typeof rawSign.multiple !== 'boolean') {
    node.sign = { ...node.sign, multiple: false };
  }
}

function migrateSnapshotV6ToV7(
  snapshot: ConfigSnapshot | null | undefined,
): void {
  if (!snapshot?.workflow) {
    return;
  }
  for (const node of snapshot.workflow.nodes) {
    if (node.kind === 'approval') {
      migrateApprovalNodeV6ToV7(node);
    }
  }
}

/** v6 → v7：节点操作开关转列表、配置状态标记、签字方式与实例待生效操作。 */
function migrateV6ToV7(state: DemoState): DemoState {
  for (const ledger of state.ledgers) {
    migrateSnapshotV6ToV7(ledger.draft);
    for (const version of ledger.versions) {
      migrateSnapshotV6ToV7(version.snapshot);
    }
  }
  if (!Array.isArray(state.workflowInstances)) {
    state.workflowInstances = [];
  }
  for (const instance of state.workflowInstances) {
    if (instance.pendingOperation === undefined) {
      instance.pendingOperation = null;
    }
  }
  return state;
}

// ============================================================
// v7 → v8：列表筛选项独立于列、逐笔签字字段、平台签字方式与签名库
// ============================================================

/** v2.5 之前的列带 filterable 布尔值；迁移后移除，改为 ListConfig.filters。 */
type LegacyListColumn = Omit<ListColumn, 'filterable'> & {
  filterable?: boolean;
};
type LegacyListConfig = Omit<
  ListConfig,
  'columns' | 'filters' | 'rowOpsWidth'
> & {
  columns: LegacyListColumn[];
  filters?: FieldRef[];
  rowOpsWidth?: number;
};

function migrateListV7ToV8(list: ListConfig): void {
  const legacy = list as unknown as LegacyListConfig;
  const columns = legacy.columns;
  if (!Array.isArray(legacy.filters)) {
    legacy.filters = columns
      .filter((column) => column.filterable === true)
      .map((column) => ({ ...column.ref }));
  }
  for (const column of columns) {
    if ('filterable' in column) {
      delete column.filterable;
    }
  }
}

function migrateSnapshotV7ToV8(
  snapshot: ConfigSnapshot | null | undefined,
): void {
  if (!snapshot) {
    return;
  }
  if (snapshot.list) {
    migrateListV7ToV8(snapshot.list);
  }
}

interface LegacySignature {
  userId: ID;
  image?: string;
  signerName?: string;
  signedAt?: string;
  method?: SignMethod;
}

function migrateWorkflowActionsV7ToV8(state: DemoState): void {
  for (const action of state.workflowActions) {
    const rawSignatures = action.signatures as unknown;
    if (!Array.isArray(rawSignatures)) {
      action.signatures = [];
      continue;
    }
    action.signatures = (rawSignatures as LegacySignature[]).map((item) => {
      const user = state.platform.users.find(
        (candidate) => candidate.id === item.userId,
      );
      return {
        userId: item.userId,
        signerName: item.signerName ?? user?.name ?? '现场签字',
        image: item.image ?? '',
        signedAt: item.signedAt ?? action.createdAt,
        method: item.method ?? 'handwrite',
      };
    });
  }
}

/** v7 → v8：列表筛选项独立、逐笔签字字段、平台签字方式与签名库。 */
function migrateV7ToV8(state: DemoState): DemoState {
  for (const ledger of state.ledgers) {
    migrateSnapshotV7ToV8(ledger.draft);
    for (const version of ledger.versions) {
      migrateSnapshotV7ToV8(version.snapshot);
    }
  }
  if (!Array.isArray(state.workflowActions)) {
    state.workflowActions = [];
  }
  migrateWorkflowActionsV7ToV8(state);
  if (!state.platform.signatureMethod) {
    state.platform.signatureMethod = 'face';
  }
  if (!state.platform.userSignatures) {
    state.platform.userSignatures = {};
  }
  return state;
}

// ============================================================
// v8 → v9：契约 v3.0（台账状态与删除、字段节点取值、逻辑选项、
// 日期范围、附件直接显示图片、列表筛选并回列、移除动作状态与节点默认值/隐藏选项）
// ============================================================

interface LegacyDateTimeField {
  logic?: 'normal' | 'notBeforeNow' | 'after' | 'before';
  refFieldId?: ID | null;
  range?: { min: unknown; max: unknown } | null;
  rangeMessage?: unknown;
  valueDefault?: unknown;
}

interface LegacySelectField {
  optionRules?: OptionVisibilityRule[];
  valueDefault?: unknown;
}

interface LegacyAttachmentField {
  displayImages?: unknown;
}

interface LegacyNodePermission {
  hiddenOptionIds?: ID[];
}

interface LegacyV8Workflow extends WorkflowConfig {
  actionStatus?: unknown;
}

interface LegacyV8Ledger {
  status?: 'active' | 'disabled';
  deletedAt?: string | null;
}

interface LegacyNodeDefaultsNode {
  id: ID;
  kind: string;
  fieldDefaults?: ValueAssignment[];
}

function isPersonSelectField(field: FieldConfig): boolean {
  return (
    field.type === 'select' &&
    (field.sourceType === 'employee' ||
      field.sourceType === 'contractorPerson' ||
      field.sourceType === 'mixPerson')
  );
}

function isDefaultNodeValueTarget(field: FieldConfig): boolean {
  return field.type === 'datetime' || isPersonSelectField(field);
}

function defaultNodeValueForField(field: FieldConfig): {
  mode: 'manual';
  nodeId: null;
} {
  void field;
  return { mode: 'manual', nodeId: null };
}

function topologicalNodeOrder(workflow: WorkflowConfig): WorkflowNode[] {
  const nodeById = new Map<ID, WorkflowNode>(
    workflow.nodes.map((node) => [node.id, node]),
  );
  const adjacency = new Map<ID, ID[]>();
  const indegree = new Map<ID, number>();
  for (const node of workflow.nodes) {
    indegree.set(node.id, 0);
  }
  for (const edge of workflow.edges) {
    const list = adjacency.get(edge.sourceId) ?? [];
    list.push(edge.targetId);
    adjacency.set(edge.sourceId, list);
    if (indegree.has(edge.targetId)) {
      indegree.set(edge.targetId, (indegree.get(edge.targetId) ?? 0) + 1);
    }
  }
  const start = workflow.nodes.find((node) => node.kind === 'start');
  // 从开始节点出发、按连线顺序优先走完一条分支的拓扑顺序（栈式 Kahn）：
  // 同一字段被分支上多个节点赋值时，先走到的（更靠前的）节点保留。
  const initialSeeds = workflow.nodes
    .filter((node) => (indegree.get(node.id) ?? 0) === 0)
    .map((node) => node.id)
    .filter((id) => id !== start?.id);
  const stack: ID[] = [...initialSeeds].reverse();
  if (start) {
    stack.push(start.id);
  }
  const ordered: WorkflowNode[] = [];
  const emitted = new Set<ID>();
  while (stack.length > 0) {
    const id = stack.pop();
    if (!id || emitted.has(id)) {
      continue;
    }
    const node = nodeById.get(id);
    if (!node) {
      continue;
    }
    emitted.add(id);
    ordered.push(node);
    const targets = adjacency.get(id) ?? [];
    for (const next of [...targets].reverse()) {
      if (!indegree.has(next)) {
        continue;
      }
      const remaining = (indegree.get(next) ?? 0) - 1;
      indegree.set(next, remaining);
      if (remaining === 0) {
        stack.push(next);
      }
    }
  }
  for (const node of workflow.nodes) {
    if (!emitted.has(node.id)) {
      ordered.push(node);
    }
  }
  return ordered;
}

function migrateSnapshotV8ToV9(
  snapshot: ConfigSnapshot | null | undefined,
  ledgerLabel: string,
): void {
  if (!snapshot) {
    return;
  }
  for (const field of Object.values(snapshot.form.fields)) {
    if (field.type === 'datetime') {
      const legacy = field as unknown as LegacyDateTimeField;
      const logic = legacy.logic ?? 'normal';
      const refFieldId = legacy.refFieldId ?? null;
      if (!legacy.range || typeof legacy.range !== 'object') {
        if (logic === 'notBeforeNow') {
          field.range = { min: { kind: 'now' }, max: null };
        } else if ((logic === 'after' || logic === 'before') && refFieldId) {
          const bound = {
            kind: 'field' as const,
            fieldId: refFieldId,
            offset: { value: 0, unit: 'day' as const },
          };
          field.range =
            logic === 'after'
              ? { min: bound, max: null }
              : { min: null, max: bound };
        } else {
          field.range = { min: null, max: null };
        }
      }
      if (typeof legacy.rangeMessage !== 'string') {
        field.rangeMessage = '';
      }
      if (!field.valueDefault || typeof field.valueDefault !== 'object') {
        field.valueDefault = defaultNodeValueForField(field);
      }
      delete legacy.logic;
      delete legacy.refFieldId;
    } else if (field.type === 'select') {
      const legacy = field as unknown as LegacySelectField;
      if (!Array.isArray(legacy.optionRules)) {
        field.optionRules = [];
      }
      if (!field.valueDefault || typeof field.valueDefault !== 'object') {
        field.valueDefault = defaultNodeValueForField(field);
      }
    } else if (field.type === 'attachment') {
      const legacy = field as unknown as LegacyAttachmentField;
      if (typeof legacy.displayImages !== 'boolean') {
        field.displayImages = true;
      }
    }
  }

  const workflow = snapshot.workflow as unknown as LegacyV8Workflow | undefined;
  if (workflow) {
    const orderedNodes = topologicalNodeOrder(workflow);
    for (const node of orderedNodes as LegacyNodeDefaultsNode[]) {
      if (node.kind !== 'start' && node.kind !== 'approval') {
        continue;
      }
      const permissions = (
        node as unknown as { fieldPermissions?: LegacyNodePermission[] }
      ).fieldPermissions;
      for (const permission of permissions ?? []) {
        if (Array.isArray(permission.hiddenOptionIds)) {
          const dropped = permission.hiddenOptionIds;
          if (dropped.length > 0) {
            console.info(
              `迁移 v8→v9：丢弃 ${ledgerLabel} 节点「${
                (node as unknown as { name?: string }).name ?? node.id
              }」的隐藏选项`,
              dropped,
            );
          }
          delete permission.hiddenOptionIds;
        }
      }
      const assignments = Array.isArray(node.fieldDefaults)
        ? node.fieldDefaults
        : [];
      for (const assignment of assignments) {
        const nodeName = (node as unknown as { name?: string }).name ?? node.id;
        const target = snapshot.form.fields[assignment.targetFieldId];
        if (!target || !isDefaultNodeValueTarget(target)) {
          console.info(
            `迁移 v8→v9：丢弃 ${ledgerLabel} 节点「${nodeName}」的节点默认值（目标字段不支持节点取值）`,
            assignment,
          );
          continue;
        }
        const isPersonTarget = isPersonSelectField(target);
        const eligible =
          (assignment.source.kind === 'currentUser' && isPersonTarget) ||
          (assignment.source.kind === 'now' && target.type === 'datetime');
        if (!eligible) {
          console.info(
            `迁移 v8→v9：丢弃 ${ledgerLabel} 节点「${nodeName}」的节点默认值（来源与目标组合不支持节点取值）`,
            assignment,
          );
          continue;
        }
        const valueField = target as Extract<
          FieldConfig,
          { type: 'datetime' | 'select' }
        >;
        if (valueField.valueDefault.mode === 'node') {
          console.info(
            `迁移 v8→v9：丢弃 ${ledgerLabel} 节点「${nodeName}」的节点默认值（字段已由更靠前的节点赋值）`,
            assignment,
          );
          continue;
        }
        valueField.valueDefault = { mode: 'node', nodeId: node.id };
      }
      delete node.fieldDefaults;
    }
    delete workflow.actionStatus;
  }

  const list = snapshot.list as unknown as LegacyListConfig | undefined;
  if (list) {
    if (typeof list.rowOpsWidth !== 'number') {
      list.rowOpsWidth = 160;
    }
    const filters = Array.isArray(list.filters) ? list.filters : [];
    const filterKeys = new Set(filters.map((ref) => refKeyOf(ref)));
    const columnKeys = new Set<string>();
    const columns: ListColumn[] = list.columns.map((column) => {
      const key = refKeyOf(column.ref);
      columnKeys.add(key);
      return {
        ...column,
        filterable:
          filterKeys.has(key) ||
          (column as { filterable?: boolean }).filterable === true,
      };
    });
    for (const ref of filters) {
      const key = refKeyOf(ref);
      if (columnKeys.has(key)) {
        continue;
      }
      columnKeys.add(key);
      columns.push({
        ref: { ...ref },
        width: 160,
        filterable: true,
        appStyle: 'hidden',
      });
    }
    (
      snapshot.list as unknown as {
        columns: ListColumn[];
        filters?: FieldRef[];
      }
    ).columns = columns;
    delete list.filters;
  }
}

function refKeyOf(ref: FieldRef): string {
  return ref.kind === 'system' ? `sys:${ref.key}` : `f:${ref.fieldId}`;
}

/** v8 → v9：契约 v3.0 迁移；幂等（对已是 v9 的数据无改动）。 */
function migrateV8ToV9(state: DemoState): DemoState {
  for (const ledger of state.ledgers) {
    const legacy = ledger as unknown as LegacyV8Ledger;
    if (legacy.status !== 'active' && legacy.status !== 'disabled') {
      ledger.status = 'active';
    }
    if (legacy.deletedAt === undefined) {
      ledger.deletedAt = null;
    }
    const label = ledgerDisplayName(ledger) || ledger.id;
    migrateSnapshotV8ToV9(ledger.draft, label);
    for (const version of ledger.versions) {
      migrateSnapshotV8ToV9(version.snapshot, label);
    }
  }
  return state;
}

const migrationSteps: Partial<Record<number, (state: DemoState) => DemoState>> =
  {
    2: migrateV2ToV3,
    3: migrateV3ToV4,
    4: migrateV4ToV5,
    5: migrateV5ToV6,
    6: migrateV6ToV7,
    7: migrateV7ToV8,
    8: migrateV8ToV9,
  };

// ============================================================
// 演示包补齐（流程演示包、隐患治理包）与冲突重新编号
// ============================================================

interface DemoBundle {
  ledger: LedgerFunction;
  menus: PlatformMenu[];
  records: LedgerRecord[];
  detailRows: DetailRow[];
  instances: WorkflowInstance[];
  tasks: WorkflowTask[];
  actions: WorkflowAction[];
  serialCounters: Record<string, number>;
  roles: Role[];
  users: User[];
}

function remapPermKey(value: string, oldCode: string, newCode: string): string {
  if (oldCode === newCode) {
    return value;
  }
  const prefix = `ledger:${oldCode}:`;
  if (value.startsWith(prefix)) {
    return `ledger:${newCode}:${value.slice(prefix.length)}`;
  }
  return value;
}

/** 从种子中取出某个台账的整包（台账、菜单、按钮、记录、流程数据、计数、授权、用户）。 */
function extractBundle(seed: DemoState, ledgerName: string): DemoBundle | null {
  const ledger = seed.ledgers.find(
    (item) => ledgerDisplayName(item) === ledgerName,
  );
  if (!ledger) {
    return null;
  }
  const ledgerMenuIds = new Set<ID>();
  const permKeys = new Set<string>();
  for (const perTerminal of Object.values(ledger.registeredButtons)) {
    if (!perTerminal) {
      continue;
    }
    for (const value of Object.values(perTerminal)) {
      if (value) {
        permKeys.add(value);
      }
    }
  }
  const menus: PlatformMenu[] = [];
  for (const menu of seed.platform.menus) {
    if (menu.ledgerId === ledger.id) {
      menus.push(deepClone(menu));
      ledgerMenuIds.add(menu.id);
    }
  }
  for (const menu of seed.platform.menus) {
    if (menu.kind !== 'button') {
      continue;
    }
    const byParent = menu.parentId !== null && ledgerMenuIds.has(menu.parentId);
    const byPerm = menu.permKey !== undefined && permKeys.has(menu.permKey);
    if (byParent || byPerm) {
      menus.push(deepClone(menu));
      if (menu.permKey) {
        permKeys.add(menu.permKey);
      }
    }
  }

  const records = seed.records
    .filter((record) => record.ledgerId === ledger.id)
    .map((record) => deepClone(record));
  const recordIds = new Set(records.map((record) => record.id));
  const instances = seed.workflowInstances
    .filter((instance) => instance.ledgerId === ledger.id)
    .map((instance) => deepClone(instance));
  const instanceIds = new Set(instances.map((instance) => instance.id));
  const tasks = seed.workflowTasks
    .filter((task) => instanceIds.has(task.instanceId))
    .map((task) => deepClone(task));
  const actions = seed.workflowActions
    .filter(
      (action) =>
        instanceIds.has(action.instanceId) || recordIds.has(action.recordId),
    )
    .map((action) => deepClone(action));
  const detailRows = seed.detailRows
    .filter((row) => recordIds.has(row.recordId))
    .map((row) => deepClone(row));
  const serialCounters: Record<string, number> = {};
  for (const [key, value] of Object.entries(seed.serialCounters)) {
    if (key.startsWith(`${ledger.id}:`)) {
      serialCounters[key] = value;
    }
  }

  const grantMenuIds = new Set(
    menus.filter((menu) => menu.kind !== 'button').map((menu) => menu.id),
  );
  const roles: Role[] = [];
  for (const role of seed.platform.roles) {
    const menuIds = role.menuIds.filter((id) => grantMenuIds.has(id));
    const buttonPermKeys = role.buttonPermKeys.filter((key) =>
      permKeys.has(key),
    );
    if (menuIds.length > 0 || buttonPermKeys.length > 0) {
      roles.push({ ...deepClone(role), menuIds, buttonPermKeys });
    }
  }

  const referencedUserIds = new Set<ID>();
  for (const record of records) {
    referencedUserIds.add(record.sys.createBy);
    referencedUserIds.add(record.sys.updateBy);
  }
  for (const instance of instances) {
    referencedUserIds.add(instance.startedBy);
  }
  for (const task of tasks) {
    for (const id of task.assigneeIds) {
      referencedUserIds.add(id);
    }
    for (const id of task.approvedByIds) {
      referencedUserIds.add(id);
    }
  }
  for (const action of actions) {
    referencedUserIds.add(action.operatorId);
    for (const id of action.ccUserIds) {
      referencedUserIds.add(id);
    }
  }
  const users = seed.platform.users
    .filter((user) => referencedUserIds.has(user.id))
    .map((user) => deepClone(user));

  return {
    ledger: deepClone(ledger),
    menus,
    records,
    detailRows,
    instances,
    tasks,
    actions,
    serialCounters,
    roles,
    users,
  };
}

function remapValue<T>(value: T, remapString: (text: string) => string): T {
  if (typeof value === 'string') {
    return remapString(value) as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => remapValue(item, remapString)) as T;
  }
  if (value !== null && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(
      value as Record<string, unknown>,
    )) {
      result[remapString(key)] = remapValue(item, remapString);
    }
    return result as T;
  }
  return value;
}

/** 把种子包补入 state；若与现有数据冲突则先重新编号，再对整包做一次替换。 */
function addBundle(state: DemoState, seed: DemoState, name: string): boolean {
  if (state.ledgers.some((ledger) => ledgerDisplayName(ledger) === name)) {
    return false;
  }
  const bundle = extractBundle(seed, name);
  if (!bundle) {
    return false;
  }

  const takenLedgerIds = new Set(state.ledgers.map((item) => item.id));
  const takenCodes = new Set(state.ledgers.map((item) => item.code));
  const takenTableNames = new Set(
    state.ledgers
      .map((item) => item.tableName)
      .filter((item): item is string => Boolean(item)),
  );
  const takenMenuIds = new Set(state.platform.menus.map((item) => item.id));
  const takenPermKeys = new Set<string>();
  for (const menu of state.platform.menus) {
    if (menu.permKey) {
      takenPermKeys.add(menu.permKey);
    }
  }
  for (const role of state.platform.roles) {
    for (const key of role.buttonPermKeys) {
      takenPermKeys.add(key);
    }
  }
  const takenRecordIds = new Set(state.records.map((item) => item.id));
  const takenInstanceIds = new Set(
    state.workflowInstances.map((item) => item.id),
  );
  const takenTaskIds = new Set(state.workflowTasks.map((item) => item.id));
  const takenActionIds = new Set(state.workflowActions.map((item) => item.id));

  const idMap = new Map<string, string>();

  const nextGenericId = (prefix: string, taken: Set<string>): string => {
    let candidate = '';
    do {
      state.sequences.generic += 1;
      candidate = `${prefix}-${state.sequences.generic}`;
    } while (taken.has(candidate));
    return candidate;
  };

  // 1. 台账 id
  const oldLedgerId = bundle.ledger.id;
  let newLedgerId = oldLedgerId;
  if (takenLedgerIds.has(newLedgerId)) {
    newLedgerId = nextGenericId('ledger', takenLedgerIds);
    idMap.set(oldLedgerId, newLedgerId);
  }
  takenLedgerIds.add(newLedgerId);

  // 2. 功能编码与表名（含按钮权限标识冲突）
  const oldCode = bundle.ledger.code;
  const oldTableName = bundle.ledger.tableName;
  const oldPermKeys = new Set<string>();
  for (const menu of bundle.menus) {
    if (menu.permKey) {
      oldPermKeys.add(menu.permKey);
    }
  }
  for (const perTerminal of Object.values(bundle.ledger.registeredButtons)) {
    if (!perTerminal) {
      continue;
    }
    for (const value of Object.values(perTerminal)) {
      if (value) {
        oldPermKeys.add(value);
      }
    }
  }
  const permKeysForCode = (code: string): string[] =>
    [...oldPermKeys].map((key) => remapPermKey(key, oldCode, code));
  const codeConflicts = (code: string): boolean => {
    if (takenCodes.has(code)) {
      return true;
    }
    if (takenTableNames.has(`ldg_${code.toLowerCase()}`)) {
      return true;
    }
    return permKeysForCode(code).some((key) => takenPermKeys.has(key));
  };
  let newCode = oldCode;
  if (
    takenCodes.has(oldCode) ||
    (oldTableName !== undefined && takenTableNames.has(oldTableName)) ||
    permKeysForCode(oldCode).some((key) => takenPermKeys.has(key))
  ) {
    do {
      state.sequences.ledgerCode += 1;
      newCode = `LDG${String(state.sequences.ledgerCode).padStart(4, '0')}`;
    } while (codeConflicts(newCode));
    idMap.set(oldCode, newCode);
    if (oldTableName) {
      idMap.set(oldTableName, `ldg_${newCode.toLowerCase()}`);
    }
  }
  takenCodes.add(newCode);
  takenTableNames.add(`ldg_${newCode.toLowerCase()}`);
  for (const key of permKeysForCode(newCode)) {
    takenPermKeys.add(key);
  }

  // 3. 菜单 id（先非按钮，再按钮）
  const mappedMenuIds = new Map<string, string>();
  for (const menu of bundle.menus) {
    if (menu.kind === 'button') {
      continue;
    }
    let newId = menu.id;
    if (takenMenuIds.has(newId)) {
      const base =
        menu.terminal === 'web' ? `w-ledger-${newCode}` : `a-ledger-${newCode}`;
      newId = takenMenuIds.has(base) ? nextGenericId(base, takenMenuIds) : base;
      idMap.set(menu.id, newId);
    }
    mappedMenuIds.set(menu.id, newId);
    takenMenuIds.add(newId);
  }
  for (const menu of bundle.menus) {
    if (menu.kind !== 'button') {
      continue;
    }
    const parentOld = menu.parentId;
    const parentNew =
      parentOld === null
        ? null
        : (mappedMenuIds.get(parentOld) ?? idMap.get(parentOld) ?? parentOld);
    let newId = menu.id;
    if (
      parentOld !== null &&
      parentNew !== null &&
      parentNew !== parentOld &&
      menu.id.startsWith(`${parentOld}-`)
    ) {
      newId = `${parentNew}${menu.id.slice(parentOld.length)}`;
    }
    if (takenMenuIds.has(newId)) {
      newId = nextGenericId(newId, takenMenuIds);
    }
    if (newId !== menu.id) {
      idMap.set(menu.id, newId);
    }
    takenMenuIds.add(newId);
  }

  // 4. 记录 id
  for (const record of bundle.records) {
    let newRecordId = record.id;
    if (takenRecordIds.has(newRecordId)) {
      do {
        state.sequences.recordId += 1;
        newRecordId = String(state.sequences.recordId);
      } while (takenRecordIds.has(newRecordId));
      idMap.set(record.id, newRecordId);
    }
    takenRecordIds.add(newRecordId);
  }

  // 5. 实例、任务、审批记录 id
  const allocateEntityIds = (
    items: Array<{ id: ID }>,
    taken: Set<string>,
    prefix: string,
  ): void => {
    for (const item of items) {
      let newId = item.id;
      if (taken.has(newId)) {
        newId = nextGenericId(prefix, taken);
        idMap.set(item.id, newId);
      }
      taken.add(newId);
    }
  };
  allocateEntityIds(bundle.instances, takenInstanceIds, 'wfi');
  allocateEntityIds(bundle.tasks, takenTaskIds, 'wft');
  allocateEntityIds(bundle.actions, takenActionIds, 'wfa');

  const remapString = (text: string): string => {
    const mapped = idMap.get(text);
    if (mapped !== undefined) {
      return mapped;
    }
    if (oldCode !== newCode && text.startsWith(`ledger:${oldCode}:`)) {
      return `ledger:${newCode}:${text.slice(`ledger:${oldCode}:`.length)}`;
    }
    if (oldLedgerId !== newLedgerId && text.startsWith(`${oldLedgerId}:`)) {
      return `${newLedgerId}:${text.slice(oldLedgerId.length + 1)}`;
    }
    return text;
  };

  const remapped = remapValue(bundle, remapString);

  state.ledgers.push(remapped.ledger);
  state.platform.menus.push(...remapped.menus);
  state.records.push(...remapped.records);
  state.detailRows.push(...remapped.detailRows);
  state.workflowInstances.push(...remapped.instances);
  state.workflowTasks.push(...remapped.tasks);
  state.workflowActions.push(...remapped.actions);
  for (const [key, value] of Object.entries(remapped.serialCounters)) {
    state.serialCounters[key] = value;
  }
  for (const user of remapped.users) {
    if (!state.platform.users.some((item) => item.id === user.id)) {
      state.platform.users.push(user);
    }
  }
  for (const roleGrant of remapped.roles) {
    const target = state.platform.roles.find(
      (role) => role.id === roleGrant.id,
    );
    if (!target) {
      continue;
    }
    for (const menuId of roleGrant.menuIds) {
      if (!target.menuIds.includes(menuId)) {
        target.menuIds.push(menuId);
      }
    }
    for (const key of roleGrant.buttonPermKeys) {
      if (!target.buttonPermKeys.includes(key)) {
        target.buttonPermKeys.push(key);
      }
    }
  }
  return true;
}

function advanceSequences(state: DemoState): void {
  let maxRecordId = state.sequences.recordId;
  for (const record of state.records) {
    const numeric = Number(record.id);
    if (Number.isFinite(numeric)) {
      maxRecordId = Math.max(maxRecordId, Math.trunc(numeric));
    }
  }
  state.sequences.recordId = maxRecordId;

  let maxLedgerCode = state.sequences.ledgerCode;
  for (const ledger of state.ledgers) {
    const matched = /^LDG(\d+)$/.exec(ledger.code);
    if (matched) {
      maxLedgerCode = Math.max(maxLedgerCode, Number(matched[1]));
    }
  }
  state.sequences.ledgerCode = maxLedgerCode;

  let maxGeneric = state.sequences.generic;
  for (const ledger of state.ledgers) {
    const matched = /^ledger-(\d+)$/.exec(ledger.id);
    if (matched) {
      maxGeneric = Math.max(maxGeneric, Number(matched[1]));
    }
  }
  state.sequences.generic = maxGeneric;
}

/**
 * FX6：隐患治理台账对「业务用户（本部门只读）」开放两端查看权限与菜单。
 * 种子已内置；迁移或补齐旧数据时在这里幂等补齐。
 */
function ensureHazardReadonlyGrants(state: DemoState): void {
  const hazard = state.ledgers.find(
    (ledger) => ledgerDisplayName(ledger) === '隐患治理',
  );
  if (!hazard) {
    return;
  }
  const role = state.platform.roles.find((item) => item.id === 'r-biz-dept');
  if (!role) {
    return;
  }
  const menuIds = [hazard.registeredMenuIds.web, hazard.registeredMenuIds.app];
  for (const menuId of menuIds) {
    if (menuId && !role.menuIds.includes(menuId)) {
      role.menuIds.push(menuId);
    }
  }
  for (const terminal of ['web', 'app'] as const) {
    const permKey = hazard.registeredButtons[terminal]?.view;
    if (permKey && !role.buttonPermKeys.includes(permKey)) {
      role.buttonPermKeys.push(permKey);
    }
  }
}

/** 补入缺失的演示台账包（流程演示包、隐患治理包）；幂等。 */
export function ensureDemoBundles(state: DemoState): DemoState {
  let seed: DemoState | null = null;
  const getSeed = (): DemoState => {
    if (!seed) {
      seed = createSeedState();
    }
    return seed;
  };
  const names = ['设备检修申请', '隐患治理'];
  for (const name of names) {
    if (state.ledgers.some((ledger) => ledgerDisplayName(ledger) === name)) {
      continue;
    }
    addBundle(state, getSeed(), name);
  }
  ensureHazardReadonlyGrants(state);
  advanceSequences(state);
  return state;
}

/**
 * 把本地原始数据迁移到当前结构版本。
 * 返回 { state, from }；v1、缺少版本号、无法识别或高于当前版本时返回 null。
 */
export function migrateState(
  raw: unknown,
): { state: DemoState; from: number } | null {
  let source = raw;
  if (typeof source === 'string') {
    try {
      source = JSON.parse(source);
    } catch {
      return null;
    }
  }
  if (source === null || typeof source !== 'object' || Array.isArray(source)) {
    return null;
  }
  const version = (source as { schemaVersion?: unknown }).schemaVersion;
  if (
    typeof version !== 'number' ||
    !Number.isInteger(version) ||
    version < 2 ||
    version > CURRENT_SCHEMA_VERSION
  ) {
    return null;
  }
  if (version === CURRENT_SCHEMA_VERSION) {
    const current = normalizeWorkflowV21State(deepClone(source as DemoState));
    return { state: current, from: version };
  }
  let current = deepClone(source as DemoState);
  try {
    for (
      let stepVersion = version;
      stepVersion < CURRENT_SCHEMA_VERSION;
      stepVersion += 1
    ) {
      const step = migrationSteps[stepVersion];
      if (!step) {
        return null;
      }
      current = step(current);
    }
    current.schemaVersion = CURRENT_SCHEMA_VERSION;
    ensureDemoBundles(current);
    normalizeWorkflowV21State(current);
  } catch {
    // 结构损坏或无法识别：交给调用方备份后重置
    return null;
  }
  return { state: current, from: version };
}
