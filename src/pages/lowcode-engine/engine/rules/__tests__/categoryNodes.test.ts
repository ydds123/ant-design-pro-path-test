import type { CategoryNode, ConfigSnapshot, ID } from '../../types';
import {
  addCategoryNode,
  categoryConstraintsFor,
  createCategoryNodeId,
  findDepthConflicts,
  findDuplicateConflicts,
  moveCategoryNode,
  type NodeOpResult,
  nodeDepth,
  nodePath,
  removeCategoryNode,
  renameCategoryNode,
} from '../categoryNodes';
import { createEmptySnapshot } from '../draftDefaults';

const TREE_MAX = {
  structure: 'tree' as const,
  maxDepth: 4 as const,
  duplicateRule: 'forbidSameLevel' as const,
};

function expectOk(result: NodeOpResult): {
  nodes: CategoryNode[];
  nodeId?: ID;
} {
  if (!result.ok) {
    throw new Error(`预期成功，实际失败：${result.message}`);
  }
  return result;
}

function expectFail(result: NodeOpResult): string {
  if (result.ok) {
    throw new Error('预期失败，实际成功');
  }
  return result.message;
}

function idGen(): () => ID {
  let seq = 0;
  return () => {
    seq += 1;
    return `cat-test-${seq}`;
  };
}

function node(
  id: ID,
  label: string,
  parentId: ID | null,
  order: number,
): CategoryNode {
  return { id, label, parentId, order };
}

describe('分类树节点维护（PRD 3.3、5.5）', () => {
  it('9. 默认约束下可添加两层节点，同级重名被拒，allow 时允许重名', () => {
    const next = idGen();
    const root = expectOk(
      addCategoryNode([], null, '生产区域', TREE_MAX, next),
    );
    const rootId = root.nodeId;
    if (!rootId) {
      throw new Error('新增节点应返回 ID');
    }
    expect(nodeDepth(root.nodes, rootId)).toBe(1);

    const child = expectOk(
      addCategoryNode(root.nodes, rootId, 'LNG罐区', TREE_MAX, next),
    );
    expect(nodeDepth(child.nodes, child.nodes[1].id)).toBe(2);
    expect(nodePath(child.nodes, child.nodes[1].id)).toBe('生产区域 / LNG罐区');

    const duplicated = addCategoryNode(
      child.nodes,
      rootId,
      'LNG罐区',
      TREE_MAX,
      next,
    );
    expect(expectFail(duplicated)).toBe('同级已有同名分类');

    const allowed = expectOk(
      addCategoryNode(
        child.nodes,
        rootId,
        'LNG罐区',
        {
          ...TREE_MAX,
          duplicateRule: 'allow',
        },
        next,
      ),
    );
    expect(allowed.nodes).toHaveLength(3);

    expect(
      expectFail(addCategoryNode(child.nodes, null, '  ', TREE_MAX, next)),
    ).toBe('请输入分类名称');
    expect(
      expectFail(
        addCategoryNode(child.nodes, null, '分类'.repeat(20), TREE_MAX, next),
      ),
    ).toBe('分类名称最多 32 个字符');
  });

  it('9. maxDepth=2 时给第 2 层添加下级被拒', () => {
    const next = idGen();
    const root = expectOk(
      addCategoryNode([], null, '生产区域', TREE_MAX, next),
    );
    const rootId = root.nodeId as ID;
    const level2 = expectOk(
      addCategoryNode(root.nodes, rootId, 'LNG罐区', TREE_MAX, next),
    );
    const level2Id = level2.nodes[1].id;
    expect(
      expectFail(
        addCategoryNode(
          level2.nodes,
          level2Id,
          '储罐A',
          {
            structure: 'tree',
            maxDepth: 2,
            duplicateRule: 'forbidSameLevel',
          },
          next,
        ),
      ),
    ).toBe('最多 2 层分类');
  });

  it('9. 把带子节点的节点降级导致超深时被拒', () => {
    const next = idGen();
    const first = expectOk(
      addCategoryNode([], null, '生产区域', TREE_MAX, next),
    );
    const aId = first.nodeId as ID;
    const second = expectOk(
      addCategoryNode(first.nodes, null, '公用工程', TREE_MAX, next),
    );
    const bId = second.nodeId as ID;
    const withChild = expectOk(
      addCategoryNode(second.nodes, bId, '循环水站', TREE_MAX, next),
    );
    expect(
      expectFail(
        moveCategoryNode(withChild.nodes, bId, 'indent', {
          structure: 'tree',
          maxDepth: 2,
          duplicateRule: 'forbidSameLevel',
        }),
      ),
    ).toBe('最多 2 层分类');
    expect(nodeDepth(withChild.nodes, aId)).toBe(1);
  });

  it('9. 平铺结构添加下级或降级被拒', () => {
    const next = idGen();
    const first = expectOk(addCategoryNode([], null, 'A', TREE_MAX, next));
    const second = expectOk(
      addCategoryNode(first.nodes, null, 'B', TREE_MAX, next),
    );
    const flat = {
      structure: 'flat' as const,
      maxDepth: 4 as const,
      duplicateRule: 'forbidSameLevel' as const,
    };
    expect(
      expectFail(addCategoryNode(second.nodes, 'cat-test-1', 'A1', flat, next)),
    ).toBe('平铺分类不能添加下级');
    expect(
      expectFail(moveCategoryNode(second.nodes, 'cat-test-2', 'indent', flat)),
    ).toBe('平铺分类不能添加下级');
  });

  it('9. 上移、下移、升级、降级后 order 重排为 10、20、30…', () => {
    const base = [
      node('a', 'A', null, 10),
      node('b', 'B', null, 20),
      node('c', 'C', null, 30),
    ];
    const movedUp = expectOk(moveCategoryNode(base, 'c', 'up', TREE_MAX));
    expect(
      [...movedUp.nodes]
        .sort((left, right) => left.order - right.order)
        .map((item) => item.id),
    ).toEqual(['a', 'c', 'b']);
    expect(movedUp.nodes.map((item) => item.order)).toEqual([10, 30, 20]);

    const movedDown = expectOk(moveCategoryNode(base, 'a', 'down', TREE_MAX));
    expect(
      [...movedDown.nodes]
        .sort((left, right) => left.order - right.order)
        .map((item) => item.id),
    ).toEqual(['b', 'a', 'c']);

    const indented = expectOk(moveCategoryNode(base, 'b', 'indent', TREE_MAX));
    expect(indented.nodes.find((item) => item.id === 'b')?.parentId).toBe('a');
    expect(indented.nodes.find((item) => item.id === 'b')?.order).toBe(10);
    expect(indented.nodes.find((item) => item.id === 'c')?.order).toBe(20);

    const outdented = expectOk(
      moveCategoryNode(indented.nodes, 'b', 'outdent', TREE_MAX),
    );
    expect(
      outdented.nodes.find((item) => item.id === 'b')?.parentId,
    ).toBeNull();
    expect(
      [...outdented.nodes]
        .sort((left, right) => left.order - right.order)
        .map((item) => item.id),
    ).toEqual(['a', 'b', 'c']);

    // 边界：上移到顶、下移到底、最上层升级、第一个同级降级都不报错也不变化。
    expect(expectOk(moveCategoryNode(base, 'a', 'up', TREE_MAX)).nodes).toEqual(
      base,
    );
    expect(
      expectOk(moveCategoryNode(base, 'c', 'down', TREE_MAX)).nodes,
    ).toEqual(base);
    expect(
      expectOk(moveCategoryNode(base, 'a', 'outdent', TREE_MAX)).nodes,
    ).toEqual(base);
    expect(
      expectOk(moveCategoryNode(base, 'a', 'indent', TREE_MAX)).nodes,
    ).toEqual(base);
  });

  it('9. 删除带下级的节点返回全部被删 ID', () => {
    const nodes = [
      node('a', 'A', null, 10),
      node('a1', 'A1', 'a', 10),
      node('a11', 'A11', 'a1', 10),
      node('b', 'B', null, 20),
    ];
    const result = removeCategoryNode(nodes, 'a');
    expect(result.removedIds).toEqual(['a', 'a1', 'a11']);
    expect(result.nodes).toEqual([node('b', 'B', null, 20)]);
  });

  it('9. 存量冲突：深度超限与同级重名都按树序列出路径', () => {
    const nodes = [
      node('a', '生产区域', null, 10),
      node('a1', 'LNG罐区', 'a', 10),
      node('a11', '储罐A', 'a1', 10),
      node('b', '公用工程', null, 20),
      node('b1', '生产区域', 'b', 10),
    ];
    expect(
      findDepthConflicts(nodes, {
        structure: 'tree',
        maxDepth: 2,
        duplicateRule: 'forbidSameLevel',
      }),
    ).toEqual([{ nodeId: 'a11', path: '生产区域 / LNG罐区 / 储罐A' }]);

    const sameLevel = [
      node('x', 'A', null, 10),
      node('y', 'A', null, 20),
      node('z', 'B', null, 30),
    ];
    expect(findDuplicateConflicts(sameLevel)).toEqual([
      { nodeId: 'x', path: 'A' },
      { nodeId: 'y', path: 'A' },
    ]);
    // 不同层同名不算同级重名。
    expect(
      findDuplicateConflicts([
        node('p', 'A', null, 10),
        node('q', 'A', 'p', 10),
      ]),
    ).toEqual([]);
  });

  it('9. categoryConstraintsFor：列表自定义分类指向本字段时取其设置，否则用默认值', () => {
    const snapshot: ConfigSnapshot = createEmptySnapshot('w-equip-mgr');
    expect(categoryConstraintsFor(snapshot, 'fld-tree')).toEqual({
      structure: 'tree',
      maxDepth: 4,
      duplicateRule: 'forbidSameLevel',
    });

    snapshot.list.category = {
      source: 'custom',
      fieldId: 'fld-tree',
      structure: 'flat',
      maxDepth: 3,
      duplicateRule: 'allow',
      countScope: 'self',
      showTree: true,
      showCount: true,
    };
    expect(categoryConstraintsFor(snapshot, 'fld-tree')).toEqual({
      structure: 'flat',
      maxDepth: 3,
      duplicateRule: 'allow',
    });
    expect(categoryConstraintsFor(snapshot, 'fld-other')).toEqual({
      structure: 'tree',
      maxDepth: 4,
      duplicateRule: 'forbidSameLevel',
    });
    // 历史数据「不限」按 4 层上限收敛。
    snapshot.list.category = {
      ...snapshot.list.category,
      maxDepth: 'unlimited' as unknown as 4,
    };
    expect(categoryConstraintsFor(snapshot, 'fld-tree').maxDepth).toBe(4);
  });

  it('9. 层级深度限制为 1–4 层：1 层禁止下级，4 层禁止第 5 层', () => {
    const next = idGen();
    const oneLayer = {
      structure: 'tree' as const,
      maxDepth: 1 as const,
      duplicateRule: 'forbidSameLevel' as const,
    };
    const root = expectOk(addCategoryNode([], null, '一级', oneLayer, next));
    expect(
      expectFail(
        addCategoryNode(root.nodes, root.nodeId as ID, '二级', oneLayer, next),
      ),
    ).toBe('最多 1 层分类');

    let nodes: CategoryNode[] = [];
    let parentId: ID | null = null;
    for (let depth = 1; depth <= 4; depth += 1) {
      const added = expectOk(
        addCategoryNode(nodes, parentId, `第${depth}层`, TREE_MAX, next),
      );
      nodes = added.nodes;
      parentId = added.nodeId as ID;
    }
    expect(
      expectFail(addCategoryNode(nodes, parentId, '第5层', TREE_MAX, next)),
    ).toBe('最多 4 层分类');
  });

  it('9. 重命名走同一套名称与重名校验', () => {
    const nodes = [node('x', 'A', null, 10), node('y', 'B', null, 20)];
    expect(expectFail(renameCategoryNode(nodes, 'y', 'A', TREE_MAX))).toBe(
      '同级已有同名分类',
    );
    expect(
      expectOk(renameCategoryNode(nodes, 'y', '  新名称  ', TREE_MAX)).nodes[1]
        .label,
    ).toBe('新名称');
  });

  it('9. 节点 ID 形如 cat-<13 位毫秒>-<4 位十六进制>', () => {
    const id = createCategoryNodeId([], 1764555600000);
    expect(id).toMatch(/^cat-1764555600000-[0-9a-f]{4}$/);
  });
});
