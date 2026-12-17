/**
 * 运行端权限（PRD 2.4）：进入台账、可用操作、记录数据范围。纯函数，不依赖 React。
 * 菜单与按钮权限来自模拟平台的「菜单管理」「角色管理」，配置开关取当前正式版快照。
 */

import { WORKFLOW_STATUS_OPTION_IDS } from '../constants';
import type {
  DemoState,
  Dept,
  LedgerFunction,
  LedgerOpKey,
  LedgerRecord,
  Role,
  Terminal,
  User,
  WorkflowInstance,
  WorkflowTask,
} from '../types';
import { isApprovalInvolved } from './workflow';

function currentUser(state: DemoState): User | undefined {
  return state.platform.users.find(
    (user) => user.id === state.demo.currentUserId,
  );
}

function rolesOf(state: DemoState, user: User): Role[] {
  return state.platform.roles.filter((role) => user.roleIds.includes(role.id));
}

/** 菜单自身及全部上级是否均为正常状态。 */
function menuChainNormal(
  state: DemoState,
  menuId: string,
  terminal: Terminal,
): boolean {
  const byId = new Map(
    state.platform.menus
      .filter((menu) => menu.terminal === terminal)
      .map((menu) => [menu.id, menu]),
  );
  const seen = new Set<string>();
  let cursor = byId.get(menuId);
  while (cursor) {
    if (seen.has(cursor.id) || cursor.status !== 'normal') {
      return false;
    }
    seen.add(cursor.id);
    cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined;
  }
  return true;
}

/**
 * 当前用户在某端对某台账能看到菜单：该端菜单已注册、菜单及祖先 status 均为 normal、
 * 用户任一角色 menuIds 含该菜单（PRD 2.4「正式入口」）。
 */
export function canEnterLedger(
  state: DemoState,
  ledger: LedgerFunction,
  terminal: Terminal,
): boolean {
  const menuId = ledger.registeredMenuIds[terminal];
  if (!menuId) {
    return false;
  }
  const menu = state.platform.menus.find(
    (item) => item.id === menuId && item.terminal === terminal,
  );
  if (!menu || menu.kind !== 'menu' || menu.status !== 'normal') {
    return false;
  }
  if (!menuChainNormal(state, menu.id, terminal)) {
    return false;
  }
  const user = currentUser(state);
  if (!user) {
    return false;
  }
  return rolesOf(state, user).some((role) => role.menuIds.includes(menu.id));
}

/**
 * 已启用且已授权的操作：正式版 list 中启用 ∩ 该端按钮 status=normal ∩
 * 用户任一角色 buttonPermKeys 含其 permKey（PRD 2.4）。
 * 返回顺序沿用正式版工具栏、行操作顺序。
 */
export function allowedOps(
  state: DemoState,
  ledger: LedgerFunction,
  terminal: Terminal,
): LedgerOpKey[] {
  const snapshot = ledger.versions.find(
    (version) => version.version === ledger.currentVersion,
  )?.snapshot;
  if (!snapshot) {
    return [];
  }
  const user = currentUser(state);
  if (!user) {
    return [];
  }
  const granted = new Set(
    rolesOf(state, user).flatMap((role) => role.buttonPermKeys),
  );
  const menuId = ledger.registeredMenuIds[terminal];
  const buttons = state.platform.menus.filter(
    (menu) =>
      menu.terminal === terminal &&
      menu.kind === 'button' &&
      menu.status === 'normal' &&
      menu.parentId === menuId,
  );
  const result: LedgerOpKey[] = [];
  const seen = new Set<LedgerOpKey>();
  const switches = [...snapshot.list.toolbarOps, ...snapshot.list.rowOps];
  for (const item of switches) {
    const op = item.key;
    if (!item.enabled || seen.has(op)) {
      continue;
    }
    seen.add(op);
    const permKey = ledger.registeredButtons[terminal]?.[op];
    if (!permKey || !granted.has(permKey)) {
      continue;
    }
    if (buttons.some((button) => button.permKey === permKey)) {
      result.push(op);
    }
  }
  // 流程三项不在列表开关里配置：启用审批的台账发布时自动注册按钮权限项（P03），
  // 按已注册、已授权且按钮正常的权限项判断。
  const workflowOps: LedgerOpKey[] = ['submit', 'approve', 'approvalRecord'];
  if (isApprovalInvolved(snapshot)) {
    for (const op of workflowOps) {
      if (seen.has(op)) {
        continue;
      }
      const permKey = ledger.registeredButtons[terminal]?.[op];
      if (!permKey || !granted.has(permKey)) {
        continue;
      }
      if (buttons.some((button) => button.permKey === permKey)) {
        seen.add(op);
        result.push(op);
      }
    }
  }
  return result;
}

/**
 * 记录流程状态限制：
 * 审批中禁止普通编辑、删除、批量；已通过、已终止只读。可操作时返回 null。
 * v2.0 起权限只看内部阶段 WorkflowInstance.status；这里同时兼容旧的六态键与
 * 默认状态字典的选项 id，供尚未改造（Q04/Q05）的旧界面调用。
 */
export function recordWorkflowBlockMessage(
  status: string | null | undefined,
): string | null {
  if (!status) {
    return null;
  }
  if (
    status === 'waiting' ||
    status === 'pending' ||
    status === 'processing' ||
    status === 'running' ||
    status === WORKFLOW_STATUS_OPTION_IDS.pending ||
    status === WORKFLOW_STATUS_OPTION_IDS.processing
  ) {
    return '记录正在审批中，请先撤回';
  }
  if (
    status === 'finish' ||
    status === 'termination' ||
    status === 'approved' ||
    status === 'terminated' ||
    status === WORKFLOW_STATUS_OPTION_IDS.approved ||
    status === WORKFLOW_STATUS_OPTION_IDS.terminated
  ) {
    return '记录已办结，不能修改';
  }
  return null;
}

/**
 * 某条记录最近一次流程实例（按启动时间，同一秒按状态中的追加顺序取后者）。
 * 权限只看内部阶段 WorkflowInstance.status，不看状态字典值（Q-通用说明决定 1）。
 */
export function latestInstanceOf(
  state: DemoState,
  ledgerId: string,
  recordId: string,
): WorkflowInstance | null {
  let latest: WorkflowInstance | null = null;
  for (const instance of state.workflowInstances) {
    if (instance.ledgerId !== ledgerId || instance.recordId !== recordId) {
      continue;
    }
    if (latest === null || instance.startedAt >= latest.startedAt) {
      latest = instance;
    }
  }
  return latest;
}

/** 记录当前所处的流程阶段；从未提交（无实例）返回 null。 */
export function recordWorkflowStage(
  state: DemoState,
  record: Pick<LedgerRecord, 'id' | 'ledgerId'>,
): WorkflowInstance['status'] | null {
  return latestInstanceOf(state, record.ledgerId, record.id)?.status ?? null;
}

/**
 * 按内部阶段判断记录能否普通编辑、删除、批量修改：
 * running 提示审批中，approved / terminated 提示已办结；其余阶段可编辑。
 */
export function recordStageBlockMessage(
  state: DemoState,
  record: Pick<LedgerRecord, 'id' | 'ledgerId'>,
): string | null {
  const stage = recordWorkflowStage(state, record);
  if (stage === 'running') {
    return '记录正在审批中，请先撤回';
  }
  if (stage === 'approved' || stage === 'terminated') {
    return '记录已办结，不能修改';
  }
  return null;
}

/** 任务是否为某用户的待办：pending、办理人含该用户或任务 openToAll、且该用户尚未同意。 */
export function isPendingTaskForUser(
  task: WorkflowTask,
  userId: string,
): boolean {
  return (
    task.status === 'pending' &&
    (task.openToAll || task.assigneeIds.includes(userId)) &&
    !task.approvedByIds.includes(userId)
  );
}

/** 记录是否有当前用户的待办任务（运行中实例下的待办任务）。 */
export function recordHasTodo(
  state: DemoState,
  recordId: string,
  userId: string,
): boolean {
  const runningIds = new Set(
    state.workflowInstances
      .filter(
        (instance) =>
          instance.recordId === recordId && instance.status === 'running',
      )
      .map((instance) => instance.id),
  );
  if (runningIds.size === 0) {
    return false;
  }
  return state.workflowTasks.some(
    (task) =>
      runningIds.has(task.instanceId) && isPendingTaskForUser(task, userId),
  );
}

/** 某个部门及其全部下级部门 id（防环）。 */
function deptSubtreeIds(state: DemoState, deptId: string): Set<string> {
  const children = new Map<string | null, Dept[]>();
  for (const dept of state.platform.depts) {
    const list = children.get(dept.parentId) ?? [];
    list.push(dept);
    children.set(dept.parentId, list);
  }
  const result = new Set<string>([deptId]);
  const stack = [deptId];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) {
      continue;
    }
    for (const child of children.get(current) ?? []) {
      if (!result.has(child.id)) {
        result.add(child.id);
        stack.push(child.id);
      }
    }
  }
  return result;
}

const SCOPE_WIDTH: Record<Role['dataScope'], number> = {
  self: 0,
  dept: 1,
  deptAndChildren: 2,
  all: 3,
};

function widestScope(state: DemoState, user: User): Role['dataScope'] {
  let widest: Role['dataScope'] = 'self';
  for (const role of rolesOf(state, user)) {
    if (SCOPE_WIDTH[role.dataScope] > SCOPE_WIDTH[widest]) {
      widest = role.dataScope;
    }
  }
  return widest;
}

/**
 * 数据范围：多个角色取最宽。all 全部；deptAndChildren 创建部门为本部门或下级；
 * dept 创建部门为本部门；self 创建人为本人（PRD 2.4）。
 */
export function canSeeRecord(state: DemoState, record: LedgerRecord): boolean {
  const user = currentUser(state);
  if (!user) {
    return false;
  }
  const scope = widestScope(state, user);
  if (scope === 'all') {
    return true;
  }
  if (scope === 'self') {
    return record.sys.createBy === user.id;
  }
  if (scope === 'dept') {
    return record.sys.createDeptId === user.deptId;
  }
  return deptSubtreeIds(state, user.deptId).has(record.sys.createDeptId);
}
