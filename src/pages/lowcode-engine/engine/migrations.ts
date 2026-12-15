/**
 * 演示数据的结构版本迁移与演示包补齐。
 *
 * 规则（FX4）：版本 ≥2 的数据逐级迁移、保留全部台账、配置与记录；
 * v1、缺少版本号或无法解析的数据返回 null，由 store 备份后重置。
 * 以后升级结构只需在 migrationSteps 追加一步（FX5 追加 v3→v4）。
 */
import { deepClone } from './clone';
import { LEDGER_OP_LABELS } from './constants';
import { createSeedDepartments, createSeedState } from './seed';
import type {
  ConfigSnapshot,
  DemoState,
  DetailRow,
  ID,
  LedgerFunction,
  LedgerOpKey,
  LedgerRecord,
  PlatformMenu,
  Role,
  User,
  WorkflowAction,
  WorkflowConfig,
  WorkflowInstance,
  WorkflowTask,
} from './types';

export const CURRENT_SCHEMA_VERSION = 4;

const WORKFLOW_OP_KEYS: LedgerOpKey[] = ['submit', 'approve', 'approvalRecord'];

function emptyWorkflow(): WorkflowConfig {
  return { nodes: [], edges: [] };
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
type LegacyWorkflowConfig = WorkflowConfig & { enabled?: boolean };

function migrateSnapshotV3ToV4(
  snapshot: ConfigSnapshot | null | undefined,
): void {
  if (!snapshot) {
    return;
  }
  const legacy = snapshot.workflow as LegacyWorkflowConfig | undefined;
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

const migrationSteps: Partial<Record<number, (state: DemoState) => DemoState>> =
  {
    2: migrateV2ToV3,
    3: migrateV3ToV4,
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
    return { state: source as DemoState, from: version };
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
  } catch {
    // 结构损坏或无法识别：交给调用方备份后重置
    return null;
  }
  return { state: current, from: version };
}
