/**
 * 发布写入（PRD 2.3、2.4、3.5、5.1）：
 * 清除待删除字段 → 生成正式版本 → 注册或更新两端菜单 → 注册或更新按钮权限项 → 自动授权。
 * 直接修改 state，由 service 在 updateState 回调里调用。
 */
import { deepClone } from '../clone';
import { LEDGER_OP_LABELS } from '../constants';
import type {
  AssigneeDimension,
  AssigneeSpec,
  ConfigSnapshot,
  DateTimeStr,
  DemoState,
  ID,
  LedgerFunction,
  LedgerOpKey,
  PlatformMenu,
  PublishedVersion,
  Role,
  Terminal,
  WorkflowConfig,
} from '../types';
import { normalizeCategoryDepth } from './category';
import { normalizeSort } from './listColumns';
import { normalizeMultiLine } from './valueRules';
import { isApprovalInvolved } from './workflow';

/** 流程启用时自动注册的按钮权限项（PRD 2.4、3.5，契约 v1.3）。 */
const WORKFLOW_BUTTON_OPS: LedgerOpKey[] = [
  'submit',
  'approve',
  'approvalRecord',
];

function isWorkflowOp(op: LedgerOpKey): boolean {
  return op === 'submit' || op === 'approve' || op === 'approvalRecord';
}

function isOpEnabled(snapshot: ConfigSnapshot, op: LedgerOpKey): boolean {
  if (isWorkflowOp(op)) {
    return isApprovalInvolved(snapshot);
  }
  const { list } = snapshot;
  const switches =
    op === 'add' || op === 'batchEdit' ? list.toolbarOps : list.rowOps;
  return switches.some((item) => item.key === op && item.enabled);
}

/** 本台账的全部操作：工具栏、行操作，最后追加流程三项。 */
function operationOrder(list: ConfigSnapshot['list']): LedgerOpKey[] {
  const ops: LedgerOpKey[] = [...list.toolbarOps, ...list.rowOps].map(
    (item) => item.key,
  );
  for (const op of WORKFLOW_BUTTON_OPS) {
    if (!ops.includes(op)) {
      ops.push(op);
    }
  }
  return ops;
}

function opPermKey(terminal: Terminal, code: string, op: LedgerOpKey): string {
  return terminal === 'web'
    ? `ledger:${code}:${op}`
    : `ledger:${code}:app:${op}`;
}

function nextOrder(
  menus: PlatformMenu[],
  terminal: Terminal,
  parentId: ID | null,
): number {
  const max = menus
    .filter((menu) => menu.terminal === terminal && menu.parentId === parentId)
    .reduce((value, menu) => Math.max(value, menu.order), 0);
  return max + 10;
}

/** 裁剪办理人维度里引用待删除字段的字段 id；裁剪后维度为空回到 none。 */
function trimDimension(
  dimension: AssigneeDimension,
  deleted: Set<ID>,
): AssigneeDimension {
  if (dimension.source !== 'formField') {
    return dimension;
  }
  const fieldIds = dimension.fieldIds.filter(
    (fieldId) => !deleted.has(fieldId),
  );
  return fieldIds.length > 0
    ? { source: 'formField', fieldIds }
    : { source: 'none' };
}

function trimSpec(spec: AssigneeSpec, deleted: Set<ID>): AssigneeSpec {
  return {
    users: trimDimension(spec.users, deleted),
    depts: trimDimension(spec.depts, deleted),
    posts: trimDimension(spec.posts, deleted),
    roles: trimDimension(spec.roles, deleted),
  };
}

/** 流程中引用待删除字段的字段权限、条件行与办理人维度自动裁剪（PRD 5.1 延伸）。 */
function trimWorkflowPendingDelete(
  workflow: WorkflowConfig,
  deleted: Set<ID>,
): void {
  for (const node of workflow.nodes) {
    if (node.kind === 'approval') {
      node.fieldPermissions = node.fieldPermissions.filter(
        (permission) =>
          permission.ref.kind !== 'field' ||
          !deleted.has(permission.ref.fieldId),
      );
      node.assignee = trimSpec(node.assignee, deleted);
      node.sign = {
        ...node.sign,
        signers: trimSpec(node.sign.signers, deleted),
      };
    } else if (node.kind === 'cc') {
      node.recipients = trimSpec(node.recipients, deleted);
    } else if (node.kind === 'start') {
      node.fieldPermissions = node.fieldPermissions.filter(
        (permission) =>
          permission.ref.kind !== 'field' ||
          !deleted.has(permission.ref.fieldId),
      );
    }
  }
  for (const edge of workflow.edges) {
    if (!edge.condition) {
      continue;
    }
    const rules = edge.condition.rules.filter(
      (rule) => rule.ref.kind !== 'field' || !deleted.has(rule.ref.fieldId),
    );
    edge.condition = rules.length > 0 ? { ...edge.condition, rules } : null;
  }
  if (
    workflow.document.titleFieldId !== null &&
    deleted.has(workflow.document.titleFieldId)
  ) {
    workflow.document.titleFieldId = null;
  }
  if (
    workflow.document.codeFieldId !== null &&
    deleted.has(workflow.document.codeFieldId)
  ) {
    workflow.document.codeFieldId = null;
  }
  if (
    workflow.document.deptFieldId !== null &&
    deleted.has(workflow.document.deptFieldId)
  ) {
    workflow.document.deptFieldId = null;
  }
}

/** 1. 清除待删除字段及其关联配置、历史值（PRD 5.1）。 */
function clearPendingDeleteFields(
  state: DemoState,
  ledgerId: ID,
  snapshot: ConfigSnapshot,
): void {
  const deleted = new Set<ID>();
  for (const field of Object.values(snapshot.form.fields)) {
    if (field.pendingDelete) {
      deleted.add(field.id);
    }
  }
  if (deleted.size > 0) {
    for (const fieldId of deleted) {
      delete snapshot.form.fields[fieldId];
    }
    snapshot.form.canvas = snapshot.form.canvas
      .map((node) =>
        node.kind === 'group'
          ? {
              ...node,
              fieldIds: node.fieldIds.filter(
                (fieldId) => !deleted.has(fieldId),
              ),
            }
          : node,
      )
      .filter((node) => node.kind === 'group' || !deleted.has(node.fieldId));

    snapshot.list.columns = snapshot.list.columns.filter(
      (column) =>
        column.ref.kind !== 'field' || !deleted.has(column.ref.fieldId),
    );
    snapshot.list.batchWhitelist = {
      web: snapshot.list.batchWhitelist.web.filter(
        (fieldId) => !deleted.has(fieldId),
      ),
      app: snapshot.list.batchWhitelist.app.filter(
        (fieldId) => !deleted.has(fieldId),
      ),
    };

    // 条件默认里引用被删字段的赋值项一并移除；规则没有赋值项后整条移除。
    for (const field of Object.values(snapshot.form.fields)) {
      if (field.type !== 'select' && field.type !== 'categoryTree') {
        continue;
      }
      field.conditionalDefaults = field.conditionalDefaults
        .map((rule) => ({
          ...rule,
          assignments: rule.assignments.filter(
            (assignment) =>
              !deleted.has(assignment.targetFieldId) &&
              !(
                assignment.sourceRef.kind === 'field' &&
                deleted.has(assignment.sourceRef.fieldId)
              ),
          ),
        }))
        .filter((rule) => rule.assignments.length > 0);
    }

    // 逻辑表单：待删除字段从目标中移除，规则没有目标后整条移除（R3 第 5 节）。
    for (const field of Object.values(snapshot.form.fields)) {
      if (
        (field.type !== 'select' && field.type !== 'categoryTree') ||
        (field.logicRules?.length ?? 0) === 0
      ) {
        continue;
      }
      field.logicRules = (field.logicRules ?? [])
        .map((rule) => ({
          ...rule,
          targetFieldIds: rule.targetFieldIds.filter(
            (fieldId) => !deleted.has(fieldId),
          ),
        }))
        .filter((rule) => rule.targetFieldIds.length > 0);
    }

    // 流程：字段权限移除、条件行移除、表单字段取人规则移除（PRD 5.1 延伸）。
    trimWorkflowPendingDelete(snapshot.workflow, deleted);

    const recordIds = new Set(
      state.records
        .filter((record) => record.ledgerId === ledgerId)
        .map((record) => record.id),
    );
    for (const record of state.records) {
      if (record.ledgerId !== ledgerId) {
        continue;
      }
      for (const fieldId of deleted) {
        delete record.values[fieldId];
      }
    }
    state.detailRows = state.detailRows.filter(
      (row) => !(deleted.has(row.fieldId) && recordIds.has(row.recordId)),
    );
  }

  // 默认排序字段失效（删除、停用等）后回退到「最近更新时间」降序（PRD 3.4）。
  snapshot.list = normalizeSort(snapshot.list, snapshot.form).list;
}

interface MenuRegistrationResult {
  webMenuId: ID | null;
  appMenuId: ID | null;
  newMenuIds: ID[];
}

function findMenu(
  state: DemoState,
  menuId: ID | undefined,
): PlatformMenu | undefined {
  if (!menuId) {
    return undefined;
  }
  return state.platform.menus.find((menu) => menu.id === menuId);
}

/** 3. 注册或更新菜单（PRD 2.3、2.4）。 */
function registerMenus(
  state: DemoState,
  ledger: LedgerFunction,
  snapshot: ConfigSnapshot,
): MenuRegistrationResult {
  const { menu } = snapshot;
  const name = menu.name.trim();
  const supportApp = menu.supportApp;
  const newMenuIds: ID[] = [];

  const upsert = (
    terminal: Terminal,
    parentId: ID | null,
    icon: string | null,
  ): ID => {
    const registeredId = ledger.registeredMenuIds[terminal];
    const existing = findMenu(state, registeredId);
    if (existing) {
      existing.name = name;
      existing.parentId = parentId;
      existing.icon = icon ?? undefined;
      existing.status = menu.status;
      if (terminal === 'web') {
        existing.supportTerminals = supportApp ? ['web', 'app'] : ['web'];
      }
      return existing.id;
    }
    const id =
      registeredId ??
      (terminal === 'web'
        ? `w-ledger-${ledger.code}`
        : `a-ledger-${ledger.code}`);
    state.platform.menus.push({
      id,
      terminal,
      parentId,
      name,
      order: nextOrder(state.platform.menus, terminal, parentId),
      kind: 'menu',
      status: menu.status,
      maintainedBy: 'engine',
      ledgerId: ledger.id,
      allowChildLedger: true,
      supportTerminals:
        terminal === 'web'
          ? supportApp
            ? ['web', 'app']
            : ['web']
          : undefined,
      icon: icon ?? undefined,
    });
    ledger.registeredMenuIds[terminal] = id;
    newMenuIds.push(id);
    return id;
  };

  const webMenuId = upsert('web', menu.webParentId, menu.webIcon);
  let appMenuId: ID | null = null;
  if (supportApp) {
    appMenuId = upsert('app', menu.appParentId, menu.appIcon);
  } else {
    const disabledApp = findMenu(state, ledger.registeredMenuIds.app);
    if (disabledApp) {
      disabledApp.status = 'disabled';
      appMenuId = disabledApp.id;
    } else {
      appMenuId = ledger.registeredMenuIds.app ?? null;
    }
  }

  // 两端都存在时互相写 counterpartId（PRD 3.2、3.5）。
  if (webMenuId && appMenuId) {
    const webMenu = findMenu(state, webMenuId);
    const appMenu = findMenu(state, appMenuId);
    if (webMenu && appMenu) {
      webMenu.counterpartId = appMenu.id;
      appMenu.counterpartId = webMenu.id;
    }
  }

  return { webMenuId, appMenuId, newMenuIds };
}

interface ButtonRegistrationResult {
  newButtonPermKeys: string[];
}

/** 4. 注册或更新按钮权限项（PRD 2.4、3.5）。 */
function registerButtons(
  state: DemoState,
  ledger: LedgerFunction,
  snapshot: ConfigSnapshot,
  menuIds: { web: ID | null; app: ID | null },
): ButtonRegistrationResult {
  const { menu, list } = snapshot;
  const menuName = menu.name.trim();
  const newButtonPermKeys: string[] = [];
  const operations = operationOrder(list);

  const terminals: Terminal[] = menu.supportApp ? ['web', 'app'] : ['web'];
  for (const terminal of terminals) {
    const menuId = menuIds[terminal];
    if (!menuId) {
      continue;
    }
    const registered = {
      ...(ledger.registeredButtons[terminal] ?? {}),
    };
    for (const op of operations) {
      const enabled = isOpEnabled(snapshot, op);
      const permKey = registered[op];
      if (permKey) {
        const button = state.platform.menus.find(
          (item) => item.permKey === permKey,
        );
        if (button) {
          button.status = enabled ? 'normal' : 'disabled';
          button.parentId = menuId;
          button.name = `${menuName}-${LEDGER_OP_LABELS[op]}`;
          continue;
        }
        if (!enabled) {
          continue;
        }
      }
      if (!enabled) {
        continue;
      }
      const nextPermKey = permKey ?? opPermKey(terminal, ledger.code, op);
      state.platform.menus.push({
        id: `${menuId}-${op}`,
        terminal,
        parentId: menuId,
        name: `${menuName}-${LEDGER_OP_LABELS[op]}`,
        order: nextOrder(state.platform.menus, terminal, menuId),
        kind: 'button',
        status: 'normal',
        maintainedBy: 'engine',
        allowChildLedger: false,
        permKey: nextPermKey,
      });
      registered[op] = nextPermKey;
      newButtonPermKeys.push(nextPermKey);
    }
    ledger.registeredButtons[terminal] = registered;
  }

  // APP 端停用：已注册的 APP 按钮全部置为 disabled（PRD 3.5）。
  if (!menu.supportApp) {
    const appButtons = ledger.registeredButtons.app ?? {};
    for (const permKey of Object.values(appButtons)) {
      if (!permKey) {
        continue;
      }
      const button = state.platform.menus.find(
        (item) => item.permKey === permKey,
      );
      if (button) {
        button.status = 'disabled';
      }
    }
  }

  return { newButtonPermKeys };
}

/** 5. 自动授权：只授予本次新建的菜单与按钮（PRD 2.4、3.5）。 */
function autoGrant(
  roles: Role[],
  newMenuIds: ID[],
  newButtonPermKeys: string[],
): void {
  for (const role of roles) {
    if (!role.autoGrantNewLedgers) {
      continue;
    }
    for (const menuId of newMenuIds) {
      if (!role.menuIds.includes(menuId)) {
        role.menuIds.push(menuId);
      }
    }
    for (const permKey of newButtonPermKeys) {
      if (!role.buttonPermKeys.includes(permKey)) {
        role.buttonPermKeys.push(permKey);
      }
    }
  }
}

/**
 * 发布写入：直接修改 state（在 updateState 回调里调用），返回新版本。
 * 前置条件由 service 的 publish 保证：台账存在、有草稿、校验通过。
 */
export function applyPublish(
  state: DemoState,
  ledgerId: ID,
  input: { note: string; userId: ID; now: DateTimeStr },
): PublishedVersion {
  const ledger = state.ledgers.find((item) => item.id === ledgerId);
  if (!ledger?.draft) {
    throw new Error('applyPublish 需要存在草稿的台账');
  }
  const snapshot = deepClone(ledger.draft);
  if (snapshot.list.category) {
    snapshot.list.category.maxDepth = normalizeCategoryDepth(
      snapshot.list.category.maxDepth,
    );
  }

  clearPendingDeleteFields(state, ledgerId, snapshot);

  const version = ledger.currentVersion + 1;
  const published: PublishedVersion = {
    version,
    snapshot: deepClone(snapshot),
    publishedAt: input.now,
    publishedBy: input.userId,
    note: normalizeMultiLine(input.note),
  };
  ledger.draft = null;
  ledger.currentVersion = version;
  ledger.draftRev += 1;
  ledger.versions.push(published);

  const menus = registerMenus(state, ledger, snapshot);
  const buttons = registerButtons(state, ledger, snapshot, {
    web: menus.webMenuId,
    app: menus.appMenuId,
  });

  autoGrant(state.platform.roles, menus.newMenuIds, buttons.newButtonPermKeys);
  return published;
}
