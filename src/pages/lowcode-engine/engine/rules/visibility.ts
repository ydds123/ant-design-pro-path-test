import { ServiceError } from '../serviceContract';
import type { DemoState, PlatformMenu, Terminal } from '../types';

/** 按 parentId 分层、同级按 order 排序，再平铺成数组。 */
export function flattenMenus(menus: PlatformMenu[]): PlatformMenu[] {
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
 * 当前演示身份在某一端可见的平台菜单（纯函数，service 与左侧菜单共用）：
 * - 只看 kind='menu'，排除 button；
 * - 菜单自身及其全部上级都必须正常（停用目录整枝不可见）；
 * - 菜单必须被当前用户任一角色授权；
 * - 目录不单独授权，其下至少有一个可见菜单时才保留。
 */
export function pickVisibleMenus(
  state: DemoState,
  terminal: Terminal,
): PlatformMenu[] {
  const user = state.platform.users.find(
    (item) => item.id === state.demo.currentUserId,
  );
  if (!user) {
    throw new ServiceError('NOT_FOUND', '当前用户不存在');
  }
  const roles = state.platform.roles.filter((role) =>
    user.roleIds.includes(role.id),
  );
  const authorized = new Set<string>(roles.flatMap((role) => role.menuIds));
  const menus = state.platform.menus.filter(
    (menu) => menu.terminal === terminal,
  );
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
