/**
 * 控制台台账状态与逻辑删除（契约 v3.0）：纯规则，直接修改传入的 DemoState。
 * - 启用/停用：写 LedgerFunction.status，并同步两端已注册菜单的状态，
 *   使运行端 listVisibleMenus 隐藏/恢复该台账菜单；
 * - 删除：仅停用后可删，写 deletedAt，注销已注册菜单及其按钮权限项。
 */
import { ServiceError } from '../serviceContract';
import type { DemoState, ID, LedgerFunction, PlatformMenu } from '../types';
import { currentSnapshotOf } from './publishPreview';

const NOT_FOUND_MESSAGE = '该台账已删除，请返回控制台重新选择';
const DELETE_CONFLICT_MESSAGE = '请先停用后再删除';

/** 台账在菜单配置里的状态（正式版优先、草稿其次），启停恢复菜单时保留原配置。 */
function configuredMenuStatus(ledger: LedgerFunction): 'normal' | 'disabled' {
  const snapshot = currentSnapshotOf(ledger) ?? ledger.draft;
  return snapshot?.menu.status ?? 'normal';
}

function registeredMenusOf(
  state: DemoState,
  ledger: LedgerFunction,
): PlatformMenu[] {
  const ids = new Set<ID>(
    [ledger.registeredMenuIds.web, ledger.registeredMenuIds.app].filter(
      (id): id is ID => Boolean(id),
    ),
  );
  if (ids.size === 0) {
    return [];
  }
  return state.platform.menus.filter((menu) => ids.has(menu.id));
}

function findActiveLedger(state: DemoState, ledgerId: ID): LedgerFunction {
  const ledger = state.ledgers.find(
    (item) => item.id === ledgerId && !item.deletedAt,
  );
  if (!ledger) {
    throw new ServiceError('NOT_FOUND', NOT_FOUND_MESSAGE);
  }
  return ledger;
}

/**
 * 启用/停用台账：停用时两端已注册菜单置为停用（运行端隐藏）；
 * 启用时按当前菜单配置状态恢复两端菜单（未支持 APP 的台账 APP 菜单保持停用）。
 */
export function applyLedgerStatus(
  state: DemoState,
  input: { ledgerId: ID; status: 'active' | 'disabled' },
): LedgerFunction {
  const ledger = findActiveLedger(state, input.ledgerId);
  ledger.status = input.status;
  const snapshot = currentSnapshotOf(ledger) ?? ledger.draft;
  const configured = configuredMenuStatus(ledger);
  for (const menu of registeredMenusOf(state, ledger)) {
    if (input.status === 'disabled') {
      menu.status = 'disabled';
      continue;
    }
    const supported =
      menu.terminal === 'web' || (snapshot?.menu.supportApp ?? true);
    menu.status = supported ? configured : 'disabled';
  }
  return ledger;
}

/**
 * 逻辑删除台账：仅停用后可删，否则 CONFLICT「请先停用后再删除」。
 * 写 deletedAt 并注销已注册菜单及其按钮权限项；未发布过的草稿台账没有注册菜单，
 * 清空草稿使其不再出现在控制台树中（记录与已发布版本保留在数据里）。
 */
export function applyDeleteLedger(
  state: DemoState,
  ledgerId: ID,
  now: string,
): LedgerFunction {
  const ledger = findActiveLedger(state, ledgerId);
  if (ledger.status !== 'disabled') {
    throw new ServiceError('CONFLICT', DELETE_CONFLICT_MESSAGE);
  }
  ledger.deletedAt = now;
  const menuIds = new Set<ID>(
    [ledger.registeredMenuIds.web, ledger.registeredMenuIds.app].filter(
      (id): id is ID => Boolean(id),
    ),
  );
  if (menuIds.size > 0) {
    state.platform.menus = state.platform.menus.filter(
      (menu) =>
        !menuIds.has(menu.id) &&
        !(menu.parentId !== null && menuIds.has(menu.parentId)),
    );
  }
  if (ledger.currentVersion === 0) {
    ledger.draft = null;
  }
  return ledger;
}
