/**
 * 作业状态筛选（已终止 → 手动终止 / 自动终止）的键值与筛选项互转。
 *
 * 这一层的唯一职责：树的「键」和看板的两个条件字段（lifecycleStatuses + workStatuses）
 * 能一一对上。筛选逻辑本身在 model.test.ts 里验证。
 */
import { parseStatusKeys, statusKeysOf, statusTreeData } from './facets';

test('作业状态树：已终止展开成手动终止 / 自动终止', () => {
  const tree = statusTreeData(
    new Map([
      ['已申请', 8],
      ['已终止', 8],
    ]),
    new Map([
      ['manual', 3],
      ['automatic', 5],
    ]),
  );
  expect(tree.map((node) => node.label)).toEqual([
    '已申请',
    '待签批',
    '进行中',
    '已验收',
    '已终止',
  ]);
  const terminated = tree.find((node) => node.value === '已终止');
  expect(terminated?.children?.map((child) => child.label)).toEqual([
    '手动终止',
    '自动终止',
  ]);
  // 父级条数 = 两个子集之和
  expect(terminated?.count).toBe(8);
  expect(terminated?.children?.map((child) => child.count)).toEqual([3, 5]);
});

test('作业状态树：选中键 → 筛选条件', () => {
  expect(parseStatusKeys(['已终止|manual'])).toEqual({
    lifecycleStatuses: ['已终止'],
    workStatuses: ['已取消'],
  });
  expect(parseStatusKeys(['已终止|automatic'])).toEqual({
    lifecycleStatuses: ['已终止'],
    workStatuses: ['已关闭'],
  });
  // 父级「已终止」= 不细分
  expect(parseStatusKeys(['已终止'])).toEqual({
    lifecycleStatuses: ['已终止'],
    workStatuses: [],
  });
  expect(parseStatusKeys(['已申请', '已终止|manual'])).toEqual({
    lifecycleStatuses: ['已申请', '已终止'],
    workStatuses: ['已取消'],
  });
});

test('作业状态树：筛选条件 → 选中键', () => {
  expect(statusKeysOf(['已终止'], ['已取消'])).toEqual(['已终止|manual']);
  expect(statusKeysOf(['已终止'], ['已关闭'])).toEqual(['已终止|automatic']);
  // 两个子集都在 = 等价于父级，标签收回「已终止」
  expect(statusKeysOf(['已终止'], ['已取消', '已关闭'])).toEqual(['已终止']);
  expect(statusKeysOf(['已终止'], [])).toEqual(['已终止']);
  expect(statusKeysOf(['已申请', '已终止'], ['已取消'])).toEqual([
    '已申请',
    '已终止|manual',
  ]);
});

test('作业状态树：键值与条件往返一致（子集单开时）', () => {
  const selection = parseStatusKeys(['已申请', '已终止|automatic']);
  expect(
    statusKeysOf(selection.lifecycleStatuses, selection.workStatuses),
  ).toEqual(['已申请', '已终止|automatic']);
});
