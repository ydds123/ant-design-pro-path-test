import type { ID, PlatformMenu, Terminal } from '../types';

/**
 * 能否作为本端新台账的上级（PRD 3.2「选择上级菜单与图标」）：
 * 存在、属于该端、不是按钮权限项、allowChildLedger=true、自身及全部上级均为正常。
 */
export function isMountableParent(
  menus: PlatformMenu[],
  menuId: ID,
  terminal: Terminal,
): boolean {
  const byId = new Map(menus.map((menu) => [menu.id, menu]));
  const menu = byId.get(menuId);
  if (
    !menu ||
    menu.terminal !== terminal ||
    menu.kind === 'button' ||
    !menu.allowChildLedger ||
    menu.status !== 'normal'
  ) {
    return false;
  }
  const visited = new Set<ID>([menu.id]);
  let cursor = menu.parentId ? byId.get(menu.parentId) : undefined;
  while (cursor) {
    if (cursor.status !== 'normal' || visited.has(cursor.id)) {
      return false;
    }
    visited.add(cursor.id);
    cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined;
  }
  return true;
}

/**
 * 行内新增时的 APP 上级建议（PRD 3.2 第 2 条）：
 * webParentId 的 counterpartId 存在且在 APP 端可挂接时返回它，否则 null。
 */
export function suggestAppParent(
  menus: PlatformMenu[],
  webParentId: ID | null,
): ID | null {
  if (!webParentId) {
    return null;
  }
  const webMenu = menus.find(
    (menu) => menu.id === webParentId && menu.terminal === 'web',
  );
  if (!webMenu?.counterpartId) {
    return null;
  }
  return isMountableParent(menus, webMenu.counterpartId, 'app')
    ? webMenu.counterpartId
    : null;
}
