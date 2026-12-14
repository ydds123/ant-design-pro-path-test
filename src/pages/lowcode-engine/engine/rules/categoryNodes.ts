/**
 * 分类树组件的节点维护（PRD 3.3、5.5）：纯函数，节点操作与冲突检查。
 * 只在配置端使用；运行端读取节点由 T08/T09 复用。
 */
import type { CategoryNode, ConfigSnapshot, ID } from '../types';
import { normalizeCategoryDepth } from './category';
import { countChars, normalizeSingleLine } from './valueRules';

export interface CategoryConstraints {
  structure: 'flat' | 'tree';
  maxDepth: 1 | 2 | 3 | 4;
  duplicateRule: 'forbidSameLevel' | 'allow';
}

export type NodeOpResult =
  | { ok: true; nodes: CategoryNode[]; nodeId?: ID }
  | { ok: false; message: string };

export const CATEGORY_LABEL_MAX = 32;

const ORDER_STEP = 10;

const DEFAULT_CONSTRAINTS: CategoryConstraints = {
  structure: 'tree',
  maxDepth: 4,
  duplicateRule: 'forbidSameLevel',
};

/** 列表分类来源指向本字段时取其规则，否则用默认约束（有层级、最多 4 层、同级禁止重名）。 */
export function categoryConstraintsFor(
  snapshot: ConfigSnapshot,
  fieldId: ID,
): CategoryConstraints {
  const category = snapshot.list.category;
  if (
    category &&
    category.source === 'custom' &&
    category.fieldId === fieldId
  ) {
    return {
      structure: category.structure,
      maxDepth: normalizeCategoryDepth(category.maxDepth),
      duplicateRule: category.duplicateRule,
    };
  }
  return { ...DEFAULT_CONSTRAINTS };
}

/** 允许的最大层数；平铺结构等同最多 1 层。 */
function effectiveMaxDepth(constraints: CategoryConstraints): number {
  if (constraints.structure === 'flat') {
    return 1;
  }
  return normalizeCategoryDepth(constraints.maxDepth);
}

function childrenOf(
  nodes: CategoryNode[],
  parentId: ID | null,
): CategoryNode[] {
  return nodes
    .filter((node) => node.parentId === parentId)
    .sort((a, b) => a.order - b.order);
}

/** 节点层级，最上层为 1；节点不存在时返回 0。 */
export function nodeDepth(nodes: CategoryNode[], id: ID): number {
  if (!nodes.some((node) => node.id === id)) {
    return 0;
  }
  let depth = 0;
  let currentId: ID | null = id;
  const guard = new Set<ID>();
  while (currentId !== null && !guard.has(currentId)) {
    guard.add(currentId);
    depth += 1;
    const node = nodes.find((item) => item.id === currentId);
    currentId = node ? node.parentId : null;
  }
  return depth;
}

/** 节点完整路径，如「生产区域 / LNG罐区」。 */
export function nodePath(nodes: CategoryNode[], id: ID): string {
  const labels: string[] = [];
  let currentId: ID | null = id;
  const guard = new Set<ID>();
  while (currentId !== null && !guard.has(currentId)) {
    guard.add(currentId);
    const node = nodes.find((item) => item.id === currentId);
    if (!node) {
      break;
    }
    labels.unshift(node.label);
    currentId = node.parentId;
  }
  return labels.join(' / ');
}

/** 以该节点为根的子树层数（叶子为 1）。 */
function subtreeHeight(nodes: CategoryNode[], id: ID): number {
  const children = childrenOf(nodes, id);
  if (children.length === 0) {
    return 1;
  }
  return (
    1 + Math.max(...children.map((child) => subtreeHeight(nodes, child.id)))
  );
}

/** 按树序（父节点后紧跟其子节点）展开全部节点。 */
function treeOrder(nodes: CategoryNode[]): CategoryNode[] {
  const result: CategoryNode[] = [];
  const walk = (parentId: ID | null) => {
    for (const child of childrenOf(nodes, parentId)) {
      result.push(child);
      walk(child.id);
    }
  };
  walk(null);
  return result;
}

/** 把某个同级序列的 order 重排为 10、20、30… */
function applyOrder(
  nodes: CategoryNode[],
  parentId: ID | null,
  sequence: ID[],
): void {
  const positions = new Map<ID, number>();
  sequence.forEach((id, index) => {
    positions.set(id, (index + 1) * ORDER_STEP);
  });
  for (const node of nodes) {
    if (node.parentId === parentId) {
      const next = positions.get(node.id);
      if (next !== undefined) {
        node.order = next;
      }
    }
  }
}

function validateLabel(
  nodes: CategoryNode[],
  parentId: ID | null,
  label: string,
  constraints: CategoryConstraints,
  excludeId: ID | null,
): string | undefined {
  const normalized = normalizeSingleLine(label);
  if (normalized.length === 0) {
    return '请输入分类名称';
  }
  if (countChars(normalized) > CATEGORY_LABEL_MAX) {
    return `分类名称最多 ${CATEGORY_LABEL_MAX} 个字符`;
  }
  if (constraints.duplicateRule === 'forbidSameLevel') {
    const existed = childrenOf(nodes, parentId).some(
      (node) =>
        node.id !== excludeId && normalizeSingleLine(node.label) === normalized,
    );
    if (existed) {
      return '同级已有同名分类';
    }
  }
  return undefined;
}

/** 在指定父节点下追加分类；parentId 为 null 时追加到最上层末尾。 */
export function addCategoryNode(
  nodes: CategoryNode[],
  parentId: ID | null,
  label: string,
  constraints: CategoryConstraints,
  idGen: () => ID,
): NodeOpResult {
  let targetParent = parentId;
  if (
    targetParent !== null &&
    !nodes.some((node) => node.id === targetParent)
  ) {
    targetParent = null;
  }
  const message = validateLabel(nodes, targetParent, label, constraints, null);
  if (message) {
    return { ok: false, message };
  }
  if (targetParent !== null) {
    if (constraints.structure === 'flat') {
      return { ok: false, message: '平铺分类不能添加下级' };
    }
    const depth = nodeDepth(nodes, targetParent) + 1;
    const maxDepth = effectiveMaxDepth(constraints);
    if (depth > maxDepth) {
      return { ok: false, message: `最多 ${maxDepth} 层分类` };
    }
  }
  const order =
    childrenOf(nodes, targetParent).reduce(
      (max, node) => Math.max(max, node.order),
      0,
    ) + ORDER_STEP;
  const node: CategoryNode = {
    id: idGen(),
    label: normalizeSingleLine(label),
    parentId: targetParent,
    order,
  };
  return { ok: true, nodes: [...nodes, node], nodeId: node.id };
}

/** 重命名：同级重名在 forbidSameLevel 下被拒。 */
export function renameCategoryNode(
  nodes: CategoryNode[],
  id: ID,
  label: string,
  constraints: CategoryConstraints,
): NodeOpResult {
  const target = nodes.find((node) => node.id === id);
  if (!target) {
    return { ok: true, nodes };
  }
  const message = validateLabel(nodes, target.parentId, label, constraints, id);
  if (message) {
    return { ok: false, message };
  }
  const normalized = normalizeSingleLine(label);
  return {
    ok: true,
    nodes: nodes.map((node) =>
      node.id === id ? { ...node, label: normalized } : node,
    ),
  };
}

/** 删除节点及其全部下级，返回被删除的 ID（含自身，树序）。 */
export function removeCategoryNode(
  nodes: CategoryNode[],
  id: ID,
): { nodes: CategoryNode[]; removedIds: ID[] } {
  if (!nodes.some((node) => node.id === id)) {
    return { nodes, removedIds: [] };
  }
  const removedIds: ID[] = [];
  const collect = (targetId: ID) => {
    removedIds.push(targetId);
    for (const child of childrenOf(nodes, targetId)) {
      collect(child.id);
    }
  };
  collect(id);
  const removed = new Set(removedIds);
  return {
    nodes: nodes.filter((node) => !removed.has(node.id)),
    removedIds,
  };
}

/**
 * 移动节点：
 * - 上移 / 下移：只在同级内交换顺序；
 * - 降级：成为前一个同级节点的最后一个子节点；
 * - 升级：成为原父节点的下一个同级节点。
 * 每次操作后把受影响的同级重排为 10、20、30…
 * 上移到顶、下移到底、最上层再升级、第一个同级降级属于按钮禁用场景，返回原节点。
 */
export function moveCategoryNode(
  nodes: CategoryNode[],
  id: ID,
  op: 'up' | 'down' | 'indent' | 'outdent',
  constraints: CategoryConstraints,
): NodeOpResult {
  const next = nodes.map((node) => ({ ...node }));
  const node = next.find((item) => item.id === id);
  if (!node) {
    return { ok: true, nodes };
  }
  const siblings = childrenOf(next, node.parentId);
  const index = siblings.findIndex((item) => item.id === id);

  if (op === 'up' || op === 'down') {
    const targetIndex = op === 'up' ? index - 1 : index + 1;
    if (index < 0 || targetIndex < 0 || targetIndex >= siblings.length) {
      return { ok: true, nodes: next };
    }
    const sequence = siblings.map((item) => item.id);
    const current = sequence[index];
    const target = sequence[targetIndex];
    if (current === undefined || target === undefined) {
      return { ok: true, nodes: next };
    }
    sequence[index] = target;
    sequence[targetIndex] = current;
    applyOrder(next, node.parentId, sequence);
    return { ok: true, nodes: next };
  }

  if (op === 'indent') {
    const previous = index > 0 ? siblings[index - 1] : undefined;
    if (!previous) {
      return { ok: true, nodes: next };
    }
    if (constraints.structure === 'flat') {
      return { ok: false, message: '平铺分类不能添加下级' };
    }
    const newDepth = nodeDepth(next, previous.id) + 1;
    const maxDepth = effectiveMaxDepth(constraints);
    if (newDepth + subtreeHeight(next, id) - 1 > maxDepth) {
      return { ok: false, message: `最多 ${maxDepth} 层分类` };
    }
    const oldParent = node.parentId;
    const targetSequence = [
      ...childrenOf(next, previous.id).map((item) => item.id),
      id,
    ];
    node.parentId = previous.id;
    applyOrder(next, previous.id, targetSequence);
    applyOrder(
      next,
      oldParent,
      childrenOf(next, oldParent).map((item) => item.id),
    );
    return { ok: true, nodes: next };
  }

  const parent = node.parentId
    ? next.find((item) => item.id === node.parentId)
    : undefined;
  if (!parent) {
    return { ok: true, nodes: next };
  }
  const targetParent = parent.parentId;
  const targetSequence = childrenOf(next, targetParent)
    .filter((item) => item.id !== id)
    .map((item) => item.id);
  const parentIndex = targetSequence.indexOf(parent.id);
  targetSequence.splice(parentIndex + 1, 0, id);
  node.parentId = targetParent;
  applyOrder(next, targetParent, targetSequence);
  applyOrder(
    next,
    parent.id,
    childrenOf(next, parent.id).map((item) => item.id),
  );
  return { ok: true, nodes: next };
}

/** 超出深度约束的节点（含完整路径），按树序排列。 */
export function findDepthConflicts(
  nodes: CategoryNode[],
  constraints: CategoryConstraints,
): Array<{ nodeId: ID; path: string }> {
  const maxDepth = effectiveMaxDepth(constraints);
  return treeOrder(nodes)
    .filter((node) => nodeDepth(nodes, node.id) > maxDepth)
    .map((node) => ({
      nodeId: node.id,
      path: nodePath(nodes, node.id),
    }));
}

/** 同级同名（规范化后比较）的节点，每个重名节点都列出，按树序排列。 */
export function findDuplicateConflicts(
  nodes: CategoryNode[],
): Array<{ nodeId: ID; path: string }> {
  const groups = new Map<string, CategoryNode[]>();
  for (const node of treeOrder(nodes)) {
    const key = `${node.parentId ?? 'root'}\u0000${normalizeSingleLine(node.label)}`;
    const list = groups.get(key);
    if (list) {
      list.push(node);
    } else {
      groups.set(key, [node]);
    }
  }
  return treeOrder(nodes)
    .filter((node) => {
      const key = `${node.parentId ?? 'root'}\u0000${normalizeSingleLine(node.label)}`;
      return (groups.get(key)?.length ?? 0) > 1;
    })
    .map((node) => ({ nodeId: node.id, path: nodePath(nodes, node.id) }));
}

function randomHex4(): string {
  return Math.floor(Math.random() * 0x10000)
    .toString(16)
    .padStart(4, '0');
}

/** 分类节点 ID：`cat-<13 位毫秒>-<4 位十六进制>`，同一批节点内唯一。 */
export function createCategoryNodeId(
  existingIds: Iterable<ID> = [],
  now: number = Date.now(),
): ID {
  const taken = new Set(existingIds);
  for (let offset = 0; offset < 100; offset += 1) {
    const candidate = `cat-${now + offset}-${randomHex4()}`;
    if (!taken.has(candidate)) {
      return candidate;
    }
  }
  return `cat-${now + 100}-${randomHex4()}`;
}
