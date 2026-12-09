import { pickVisibleMenus } from '../engine/rules/visibility';
import { getState } from '../engine/store';

export interface LedgerMenuItem {
  name: string;
  path: string;
}

/**
 * 供 src/app.tsx 的 menuDataRender 同步调用，返回「业务端台账」下的子菜单。
 * 从 store 同步读取（store 只读访问的例外，与 shell/ 的订阅一致）。
 */
export function getLedgerMenuItems(): LedgerMenuItem[] {
  try {
    const state = getState();
    const visible = pickVisibleMenus(state, 'web');
    const byId = new Map(visible.map((menu) => [menu.id, menu]));
    const items: LedgerMenuItem[] = [];
    for (const menu of visible) {
      if (
        menu.kind !== 'menu' ||
        menu.maintainedBy !== 'engine' ||
        !menu.ledgerId
      ) {
        continue;
      }
      const ledger = state.ledgers.find((item) => item.id === menu.ledgerId);
      if (!ledger) {
        continue;
      }
      const parent = menu.parentId ? byId.get(menu.parentId) : undefined;
      items.push({
        name: parent ? `${parent.name} / ${menu.name}` : menu.name,
        path: `/lowcode-engine/ledger/${ledger.code}`,
      });
    }
    return items;
  } catch {
    // 状态异常（如演示数据损坏）时不让左侧菜单整体渲染失败
    return [];
  }
}

/** 菜单签名：可见台账、演示身份变化时才变化，用于判断是否需要刷新左侧菜单。 */
export function getLedgerMenuSignature(): string {
  return JSON.stringify([getState().demo.currentUserId, getLedgerMenuItems()]);
}
