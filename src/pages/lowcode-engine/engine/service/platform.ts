import { type LedgerService, ServiceError } from '../serviceContract';
import { getState } from '../store';
import type { PlatformMenu, Terminal } from '../types';
import { run } from './core';

function sortByOrder<T extends { order: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.order - b.order);
}

/** 按 parentId 分层、同级按 order 排序，再平铺成数组。 */
function flattenMenus(menus: PlatformMenu[]): PlatformMenu[] {
  const children = new Map<string | null, PlatformMenu[]>();
  for (const menu of menus) {
    const list = children.get(menu.parentId) ?? [];
    list.push(menu);
    children.set(menu.parentId, list);
  }
  for (const list of children.values()) {
    list.sort((a, b) => a.order - b.order);
  }
  const ordered: PlatformMenu[] = [];
  const walk = (parentId: string | null): void => {
    for (const menu of children.get(parentId) ?? []) {
      ordered.push(menu);
      walk(menu.id);
    }
  };
  walk(null);
  return ordered;
}

function ancestorChain(
  menu: PlatformMenu,
  byId: Map<string, PlatformMenu>,
): PlatformMenu[] {
  const chain: PlatformMenu[] = [];
  let cursor = menu.parentId ? byId.get(menu.parentId) : undefined;
  while (cursor) {
    chain.push(cursor);
    cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined;
  }
  return chain;
}

/**
 * 侧栏可见菜单：
 * - 只看 kind='menu'，排除 button；
 * - 菜单自身及其全部上级都必须正常（停用目录整枝不可见）；
 * - 菜单必须被当前用户任一角色授权；
 * - 目录不单独授权，其下至少有一个可见菜单时才保留。
 */
function pickVisibleMenus(
  menus: PlatformMenu[],
  roleIds: string[],
): PlatformMenu[] {
  const roles = getState().platform.roles.filter((role) =>
    roleIds.includes(role.id),
  );
  const authorized = new Set<string>(roles.flatMap((role) => role.menuIds));
  const byId = new Map(menus.map((menu) => [menu.id, menu]));

  const visibleMenuIds = new Set<string>();
  for (const menu of menus) {
    if (
      menu.kind !== 'menu' ||
      menu.status !== 'normal' ||
      !authorized.has(menu.id)
    ) {
      continue;
    }
    const blocked = ancestorChain(menu, byId).some(
      (parent) => parent.status !== 'normal',
    );
    if (!blocked) {
      visibleMenuIds.add(menu.id);
    }
  }

  const visibleDirectoryIds = new Set<string>();
  for (const directory of menus) {
    if (directory.kind !== 'directory' || directory.status !== 'normal') {
      continue;
    }
    const hasVisibleChild = [...visibleMenuIds].some((menuId) => {
      const menu = byId.get(menuId);
      return menu
        ? ancestorChain(menu, byId).some((parent) => parent.id === directory.id)
        : false;
    });
    if (hasVisibleChild) {
      visibleDirectoryIds.add(directory.id);
    }
  }

  const keep = new Set<string>([...visibleMenuIds, ...visibleDirectoryIds]);
  return flattenMenus(menus.filter((menu) => keep.has(menu.id)));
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
    return run('listVisibleMenus', () => {
      const state = getState();
      const user = state.platform.users.find(
        (item) => item.id === state.demo.currentUserId,
      );
      if (!user) {
        throw new ServiceError('NOT_FOUND', '当前用户不存在');
      }
      const menus = state.platform.menus.filter(
        (menu) => menu.terminal === terminal,
      );
      return pickVisibleMenus(menus, user.roleIds);
    });
  },
};
