/**
 * 角色授权（模拟平台「角色管理」）的授权树与保存前清洗。纯函数，不依赖 React。
 * 授权树按端（web/app）各自一棵：目录 → 菜单 → 按钮。
 */
import type { ID, PlatformMenu, Terminal } from '../types';

export interface GrantTreeNode {
  /** 目录/菜单节点为菜单 id，按钮节点为 permKey */
  key: string;
  name: string;
  kind: PlatformMenu['kind'];
  /** 节点自身是否停用；停用的节点仍列出，界面标「已停用」 */
  disabled: boolean;
  children?: GrantTreeNode[];
}

const KIND_WEIGHT: Record<PlatformMenu['kind'], number> = {
  directory: 0,
  menu: 1,
  button: 2,
};

/**
 * 某端授权树：目录 → 菜单 → 按钮，按 order；
 * 按钮节点的 key 为 permKey，菜单/目录节点的 key 为菜单 id。
 * 停用的节点也列出（标「已停用」），便于看到已授权但停用的入口。
 */
export function grantTree(
  menus: PlatformMenu[],
  terminal: Terminal,
): GrantTreeNode[] {
  const scoped = menus.filter((menu) => menu.terminal === terminal);
  const children = new Map<ID | null, PlatformMenu[]>();
  for (const menu of scoped) {
    const list = children.get(menu.parentId) ?? [];
    list.push(menu);
    children.set(menu.parentId, list);
  }
  for (const list of children.values()) {
    list.sort(
      (a, b) => a.order - b.order || KIND_WEIGHT[a.kind] - KIND_WEIGHT[b.kind],
    );
  }

  const visited = new Set<ID>();
  const build = (parentId: ID | null): GrantTreeNode[] =>
    (children.get(parentId) ?? [])
      .filter((menu) => !visited.has(menu.id))
      .map((menu) => {
        visited.add(menu.id);
        const node: GrantTreeNode = {
          key: menu.kind === 'button' ? (menu.permKey ?? menu.id) : menu.id,
          name: menu.name,
          kind: menu.kind,
          disabled: menu.status === 'disabled',
        };
        const kids = build(menu.id);
        if (kids.length > 0) {
          node.children = kids;
        }
        return node;
      });

  return build(null);
}

/** 授权树中全部节点的 key，供界面判断哪些已授权项属于该端。 */
export function collectGrantKeys(nodes: GrantTreeNode[]): Set<string> {
  const keys = new Set<string>();
  const walk = (list: GrantTreeNode[]): void => {
    for (const node of list) {
      keys.add(node.key);
      if (node.children) {
        walk(node.children);
      }
    }
  };
  walk(nodes);
  return keys;
}

/** 保存前清洗：丢弃不存在的菜单 id 和 permKey，按输入顺序去重。 */
export function sanitizeRoleGrants(
  input: { menuIds: ID[]; buttonPermKeys: string[] },
  menus: PlatformMenu[],
): { menuIds: ID[]; buttonPermKeys: string[] } {
  const menuIdSet = new Set<ID>();
  const permKeySet = new Set<string>();
  for (const menu of menus) {
    if (menu.kind === 'button') {
      if (menu.permKey) {
        permKeySet.add(menu.permKey);
      }
      continue;
    }
    menuIdSet.add(menu.id);
  }

  const menuIds: ID[] = [];
  for (const id of input.menuIds) {
    if (menuIdSet.has(id) && !menuIds.includes(id)) {
      menuIds.push(id);
    }
  }

  const buttonPermKeys: string[] = [];
  for (const key of input.buttonPermKeys) {
    if (permKeySet.has(key) && !buttonPermKeys.includes(key)) {
      buttonPermKeys.push(key);
    }
  }

  return { menuIds, buttonPermKeys };
}
