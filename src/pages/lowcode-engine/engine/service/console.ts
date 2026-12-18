import {
  buildConsoleTree,
  filterConsoleTree,
  mergeConsolePerms,
} from '../rules/consoleTree';
import { type LedgerService, ServiceError } from '../serviceContract';
import { getState } from '../store';
import { run } from './core';

const MENU_DELETED = '该菜单已删除，请重新选择上级或台账';
const OP_FORBIDDEN = '当前无权执行此操作，请核对角色授权';
const NOT_IMPLEMENTED_UX5 = '未实现（UX5）';

/** 读取当前演示身份及其角色；用户不存在时抛 NOT_FOUND。 */
function currentUserRoles() {
  const state = getState();
  const user = state.platform.users.find(
    (item) => item.id === state.demo.currentUserId,
  );
  if (!user) {
    throw new ServiceError('NOT_FOUND', '当前用户不存在');
  }
  const roles = state.platform.roles.filter((role) =>
    user.roleIds.includes(role.id),
  );
  return { state, roles };
}

/** 控制台（PRD 3.1）由 T02 实现。 */
export const consoleService: Pick<
  LedgerService,
  | 'listConsoleTree'
  | 'listPublishHistory'
  | 'setLedgerStatus'
  | 'deleteLedger'
  | 'checkConsoleOp'
> = {
  listConsoleTree(query) {
    return run('listConsoleTree', () => {
      const { state, roles } = currentUserRoles();
      const tree = buildConsoleTree(state, mergeConsolePerms(roles));
      return filterConsoleTree(tree, query ?? {}).rows;
    });
  },

  listPublishHistory(ledgerId) {
    return run('listPublishHistory', () => {
      const ledger = getState().ledgers.find((item) => item.id === ledgerId);
      if (!ledger) {
        throw new ServiceError(
          'NOT_FOUND',
          '该台账已删除，请返回控制台重新选择',
        );
      }
      return [...ledger.versions].sort((left, right) => {
        if (left.publishedAt !== right.publishedAt) {
          return left.publishedAt < right.publishedAt ? 1 : -1;
        }
        return right.version - left.version;
      });
    });
  },

  /** v3.0 启用/停用台账：由 UX5 实现，FX15 先留空实现。 */
  setLedgerStatus() {
    return run('setLedgerStatus', () => {
      throw new ServiceError('NOT_IMPLEMENTED', NOT_IMPLEMENTED_UX5);
    });
  },

  /** v3.0 逻辑删除台账：由 UX5 实现，FX15 先留空实现。 */
  deleteLedger() {
    return run('deleteLedger', () => {
      throw new ServiceError('NOT_IMPLEMENTED', NOT_IMPLEMENTED_UX5);
    });
  },

  /**
   * 点击操作前的复核（PRD 3.1「页面异常」）。
   * 先走统一的失败注入；注入 mode=fail 时按控制台语义映射为 NOT_FOUND，
   * 提示文字沿用规则里的文字（可能是「菜单位置已变更…」或「该菜单已删除…」）。
   */
  checkConsoleOp(input) {
    return run('checkConsoleOp', () => {
      const { state, roles } = currentUserRoles();
      const perms = mergeConsolePerms(roles);

      // 顶部「新增」不对应具体菜单，只复核新增权限。
      if (input.op === 'create' && input.rowKey === 'toolbar') {
        if (!perms.create) {
          throw new ServiceError('FORBIDDEN', OP_FORBIDDEN);
        }
        return;
      }

      const menu = state.platform.menus.find(
        (item) => item.id === input.rowKey && item.kind !== 'button',
      );
      let ledgerId = menu?.ledgerId ?? null;
      if (!menu && input.rowKey.startsWith('draft:')) {
        ledgerId = input.rowKey.slice('draft:'.length);
      }
      const ledger = ledgerId
        ? state.ledgers.find((item) => item.id === ledgerId)
        : undefined;
      if (!menu && !ledger) {
        throw new ServiceError('NOT_FOUND', MENU_DELETED);
      }

      const allowed =
        input.op === 'edit'
          ? perms.edit
          : input.op === 'versionNotes'
            ? perms.enter
            : perms.create;
      if (!allowed) {
        throw new ServiceError('FORBIDDEN', OP_FORBIDDEN);
      }
    }).catch((failure: unknown) => {
      if (failure instanceof ServiceError && failure.code === 'FAILED') {
        throw new ServiceError('NOT_FOUND', failure.message);
      }
      throw failure;
    });
  },
};
