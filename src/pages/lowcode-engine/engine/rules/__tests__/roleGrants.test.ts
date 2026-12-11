import { createSeedState } from '../../seed';
import type { PlatformMenu } from '../../types';
import {
  collectGrantKeys,
  type GrantTreeNode,
  grantTree,
  sanitizeRoleGrants,
} from '../roleGrants';

function seedMenus(): PlatformMenu[] {
  return createSeedState().platform.menus;
}

function findNode(
  nodes: GrantTreeNode[],
  key: string,
): GrantTreeNode | undefined {
  for (const node of nodes) {
    if (node.key === key) {
      return node;
    }
    const found = node.children ? findNode(node.children, key) : undefined;
    if (found) {
      return found;
    }
  }
  return undefined;
}

describe('grantTree', () => {
  it('Web 树里巡检点台账下有 5 个按钮节点，key 为 permKey', () => {
    const tree = grantTree(seedMenus(), 'web');
    const ledger = findNode(tree, 'w-inspect-ledger');

    expect(ledger?.kind).toBe('menu');
    expect(ledger?.children).toHaveLength(5);
    expect(ledger?.children?.map((node) => node.key)).toEqual([
      'ledger:LDG0001:add',
      'ledger:LDG0001:batchEdit',
      'ledger:LDG0001:view',
      'ledger:LDG0001:edit',
      'ledger:LDG0001:delete',
    ]);
    expect(ledger?.children?.every((node) => node.kind === 'button')).toBe(
      true,
    );
  });

  it('目录 → 菜单 → 按钮按 order 排列，并带出 APP 端自己的 permKey', () => {
    const tree = grantTree(seedMenus(), 'app');
    const ledger = findNode(tree, 'a-inspect-ledger');

    expect(ledger?.children?.map((node) => node.key)).toEqual([
      'ledger:LDG0001:app:add',
      'ledger:LDG0001:app:batchEdit',
      'ledger:LDG0001:app:view',
      'ledger:LDG0001:app:edit',
      'ledger:LDG0001:app:delete',
    ]);
  });

  it('停用节点也列出并标记 disabled', () => {
    const tree = grantTree(seedMenus(), 'web');
    const disabled = findNode(tree, 'w-alarm');

    expect(disabled?.kind).toBe('directory');
    expect(disabled?.disabled).toBe(true);
    // 停用目录下仍保留可授权的菜单节点
    expect(findNode(tree, 'w-alarm-record')?.disabled).toBe(false);
  });

  it('collectGrantKeys 收集整棵树（含按钮 permKey）', () => {
    const tree = grantTree(seedMenus(), 'web');
    const keys = collectGrantKeys(tree);

    expect(keys.has('w-inspect')).toBe(true);
    expect(keys.has('w-inspect-ledger')).toBe(true);
    expect(keys.has('ledger:LDG0001:edit')).toBe(true);
    expect(keys.has('ledger:LDG0001:app:edit')).toBe(false);
  });
});

describe('sanitizeRoleGrants', () => {
  it('丢弃不存在的菜单 id / permKey、按钮 id 和重复项', () => {
    const cleaned = sanitizeRoleGrants(
      {
        menuIds: [
          'w-inspect-ledger',
          'w-inspect-ledger',
          'w-not-exist',
          'w-inspect-ledger-add',
          'a-inspect-ledger',
        ],
        buttonPermKeys: [
          'ledger:LDG0001:view',
          'ledger:LDG0001:view',
          'ledger:nope:view',
          'ledger:LDG0001:app:edit',
        ],
      },
      seedMenus(),
    );

    expect(cleaned.menuIds).toEqual(['w-inspect-ledger', 'a-inspect-ledger']);
    expect(cleaned.buttonPermKeys).toEqual([
      'ledger:LDG0001:view',
      'ledger:LDG0001:app:edit',
    ]);
  });
});
