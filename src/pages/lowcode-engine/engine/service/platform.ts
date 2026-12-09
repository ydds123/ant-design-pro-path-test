import { flattenMenus, pickVisibleMenus } from '../rules/visibility';
import { type LedgerService, ServiceError } from '../serviceContract';
import { getState } from '../store';
import type { Terminal } from '../types';
import { run } from './core';

function sortByOrder<T extends { order: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.order - b.order);
}

export const platformService: Pick<
  LedgerService,
  | 'getCurrentUser'
  | 'listMenus'
  | 'listIcons'
  | 'listOptionSources'
  | 'listDepts'
  | 'listUsers'
  | 'listVisibleMenus'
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

  listDepts() {
    return run('listDepts', () => sortByOrder(getState().platform.depts));
  },

  listUsers() {
    return run('listUsers', () => [...getState().platform.users]);
  },

  listVisibleMenus(terminal: Terminal) {
    return run('listVisibleMenus', () =>
      pickVisibleMenus(getState(), terminal),
    );
  },
};
