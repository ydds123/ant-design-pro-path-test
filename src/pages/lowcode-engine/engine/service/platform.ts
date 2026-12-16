import { deepClone } from '../clone';
import { sanitizeRoleGrants } from '../rules/roleGrants';
import { flattenMenus, pickVisibleMenus } from '../rules/visibility';
import { type LedgerService, ServiceError } from '../serviceContract';
import { getState, updateState } from '../store';
import type { Terminal } from '../types';
import { run } from './core';

const FORBIDDEN_ROLE_UPDATE = '当前无权修改角色授权';
const NOT_FOUND_ROLE = '角色不存在';

/** 当前演示身份是否具有 r-admin（权限管理员）角色。 */
function isPermissionAdmin(): boolean {
  const state = getState();
  const user = state.platform.users.find(
    (item) => item.id === state.demo.currentUserId,
  );
  return user ? user.roleIds.includes('r-admin') : false;
}

function sortByOrder<T extends { order: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.order - b.order);
}

export const platformService: Pick<
  LedgerService,
  | 'getCurrentUser'
  | 'listMenus'
  | 'listIcons'
  | 'listOptionSources'
  | 'listBusinessData'
  | 'listDepts'
  | 'listUsers'
  | 'listPosts'
  | 'listVisibleMenus'
  | 'listRoles'
  | 'updateRole'
> = {
  getCurrentUser() {
    return run('getCurrentUser', () => {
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
      const dept = state.platform.depts.find((item) => item.id === user.deptId);
      if (!dept) {
        throw new ServiceError('NOT_FOUND', '当前用户所在部门不存在');
      }
      return { user, roles, dept };
    });
  },

  listMenus(terminal: Terminal) {
    return run('listMenus', () => {
      const menus = getState().platform.menus.filter(
        (menu) => menu.terminal === terminal,
      );
      return flattenMenus(menus);
    });
  },

  listIcons(terminal: Terminal) {
    return run('listIcons', () => {
      const icons = getState().platform.icons.filter(
        (icon) => icon.terminal === terminal,
      );
      return sortByOrder(icons);
    });
  },

  listOptionSources() {
    return run('listOptionSources', () => [
      ...getState().platform.optionSources,
    ]);
  },

  listBusinessData() {
    return run('listBusinessData', () =>
      deepClone(getState().platform.businessData),
    );
  },

  listDepts() {
    return run('listDepts', () => sortByOrder(getState().platform.depts));
  },

  listUsers() {
    return run('listUsers', () => [...getState().platform.users]);
  },

  listPosts() {
    return run('listPosts', () => {
      throw new ServiceError('FAILED', '未实现（Q03）');
    });
  },

  listVisibleMenus(terminal: Terminal) {
    return run('listVisibleMenus', () =>
      pickVisibleMenus(getState(), terminal),
    );
  },

  listRoles() {
    return run('listRoles', () => [...getState().platform.roles]);
  },

  updateRole(input) {
    return run('updateRole', () => {
      if (!isPermissionAdmin()) {
        throw new ServiceError('FORBIDDEN', FORBIDDEN_ROLE_UPDATE);
      }
      const state = getState();
      const existing = state.platform.roles.find(
        (role) => role.id === input.roleId,
      );
      if (!existing) {
        throw new ServiceError('NOT_FOUND', NOT_FOUND_ROLE);
      }
      const cleaned = sanitizeRoleGrants(
        { menuIds: input.menuIds, buttonPermKeys: input.buttonPermKeys },
        state.platform.menus,
      );

      const nextState = updateState((draft) => {
        const role = draft.platform.roles.find(
          (item) => item.id === input.roleId,
        );
        if (!role) {
          throw new ServiceError('NOT_FOUND', NOT_FOUND_ROLE);
        }
        role.menuIds = cleaned.menuIds;
        role.buttonPermKeys = cleaned.buttonPermKeys;
        role.dataScope = input.dataScope;
        role.consolePerms = { ...input.consolePerms };
      });

      const saved = nextState.platform.roles.find(
        (role) => role.id === input.roleId,
      );
      if (!saved) {
        throw new ServiceError('NOT_FOUND', NOT_FOUND_ROLE);
      }
      return saved;
    });
  },
};
