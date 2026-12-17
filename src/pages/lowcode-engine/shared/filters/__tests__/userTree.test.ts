import type { Dept, User } from '../../../engine/types';
import { buildUserTree } from '../FilterControl';

function dept(
  id: string,
  name: string,
  parentId: string | null,
  order: number,
) {
  return {
    id,
    name,
    parentId,
    order,
    enabled: true,
    leaderId: null,
  } satisfies Dept;
}

function user(id: string, name: string, deptId: string): User {
  return { id, name, deptId, roleIds: [], postIds: [], enabled: true };
}

describe('筛选人员树（PRD 2.7）', () => {
  it('人员挂在所属部门下，显示「姓名（部门）」，每个人员只出现一次', () => {
    const depts = [
      dept('d-root', '公司', null, 1),
      dept('d-child', '信息部', 'd-root', 2),
      dept('d-other', '设备部', 'd-root', 3),
    ];
    const users = [
      user('u1', '张三', 'd-child'),
      user('u2', '李四', 'd-other'),
      user('u3', '王五', 'd-child'),
    ];
    const tree = buildUserTree(depts, users);

    const deptNode = tree.find((node) => node.value === 'dept:d-root');
    expect(deptNode?.disabled).toBe(true);
    const child = deptNode?.children?.find(
      (node) => node.value === 'dept:d-child',
    );
    expect(child?.title).toBe('信息部');
    expect(child?.children?.map((node) => [node.value, node.title])).toEqual([
      ['u1', '张三（信息部）'],
      ['u3', '王五（信息部）'],
    ]);

    const ids: string[] = [];
    const walk = (nodes: typeof tree) => {
      for (const node of nodes) {
        if (!node.value.startsWith('dept:')) {
          ids.push(node.value);
        }
        if (node.children) {
          walk(node.children);
        }
      }
    };
    walk(tree);
    expect(ids.sort()).toEqual(['u1', 'u2', 'u3']);
  });
});
