import { deepClone } from '../clone';
import type { ValidationIssue } from '../serviceContract';
import type {
  CategoryConfig,
  ConfigSnapshot,
  FormConfig,
  ID,
  LedgerRecord,
  OptionSource,
  SelectField,
} from '../types';
import {
  emptySelectSourceCtx,
  type SelectSourceCtx,
  selectCandidates,
  selectSourceKey,
} from './selectSource';

/** 分类数据来源未选择（PRD 5.5「请选择分类数据来源」）。 */
export const CATEGORY_FIELD_REQUIRED_MESSAGE = '请选择分类数据来源';
/** 自定义来源的分类树组件已移除或停用（PRD 5.5 异常表）。 */
export const CATEGORY_COMPONENT_INVALID_MESSAGE =
  '分类树组件已移除或停用，请修复组件或改选有效来源';
/** 自定义来源要求分类树组件锁定必填（PRD 5.5 配置表）。 */
export const CATEGORY_REQUIRED_LOCK_MESSAGE = '分类树组件须锁定必填';
/** 引用来源的字段或来源已失效（PRD 5.5 原文）。 */
export const CATEGORY_SOURCE_INVALID_MESSAGE =
  '分类来源已失效，请重新选择有效的单选选择器';
/** 引用的选择器改为多选（PRD 5.5 原文）。 */
export const CATEGORY_SELECT_MULTIPLE_MESSAGE = '请改选有效的单选选择器';

/** 层级深度限制 1–4 层；历史数据的「不限」或 5 层统一收敛到 4 层。 */
export function normalizeCategoryDepth(
  maxDepth: unknown,
): CategoryConfig['maxDepth'] {
  if (maxDepth === 1 || maxDepth === 2 || maxDepth === 3 || maxDepth === 4) {
    return maxDepth;
  }
  return 4;
}

/** 解析后的分类节点：自定义来自组件 nodes，引用来自选项来源 items。 */
export interface ResolvedCategoryNode {
  id: ID;
  label: string;
  parentId: ID | null;
  order: number;
}

export interface ResolvedCategory {
  /** 记录值 OptionRef.sourceId 要等于它才算归属：自定义为组件 fieldId，引用为来源 id */
  sourceKey: ID;
  /** 记录值所在的字段 */
  fieldId: ID;
  hierarchical: boolean;
  /** 只含有效节点：引用来源中 enabled=true 且祖先全部 enabled 的项 */
  nodes: ResolvedCategoryNode[];
}

/** 分类树预览用的树节点。 */
export interface CategoryTreeItem {
  id: ID;
  label: string;
  children: CategoryTreeItem[];
}

export interface SelectorCandidate {
  fieldId: ID;
  name: string;
  hierarchical: boolean;
}

export interface CategoryAvailability {
  /** 画布上、已启用、未标记删除的分类树组件（每表最多一个） */
  customFieldId: ID | null;
  /** 画布上、已启用、未标记删除、来源存在且启用且 selectMode='single' 的选择器，按画布顺序 */
  selectorCandidates: SelectorCandidate[];
}

export type CategorySelection = 'all' | 'uncategorized' | ID;

/** 画布上出现的字段 id，按画布顺序（分组内与独立放置的都算）。 */
function canvasFieldIds(form: FormConfig): ID[] {
  const ids: ID[] = [];
  for (const node of form.canvas) {
    if (node.kind === 'group') {
      ids.push(...node.fieldIds);
    } else {
      ids.push(node.fieldId);
    }
  }
  return ids;
}

function onCanvas(form: FormConfig, fieldId: ID): boolean {
  const ids = new Set(canvasFieldIds(form));
  return ids.has(fieldId);
}

/** 字段存在、已启用、未标记删除且在画布上。 */
function fieldUsable(form: FormConfig, fieldId: ID): boolean {
  const field = form.fields[fieldId];
  if (!field || field.pendingDelete || field.status !== 'enabled') {
    return false;
  }
  return onCanvas(form, fieldId);
}

/** 引用来源的选项：只保留 enabled 且祖先全部 enabled 的项。 */
function referencedCategoryNodes(
  field: SelectField,
  ctx: SelectSourceCtx,
): ResolvedCategoryNode[] {
  const { items } = selectCandidates(field, ctx);
  const byId = new Map(items.map((item) => [item.id, item]));
  const usable = new Map<ID, ResolvedCategoryNode>();
  for (const item of items) {
    if (!item.enabled || !item.selectable) {
      continue;
    }
    // 分组节点（人员/部门的部门节点）不可选，但树展示需要保留其祖先链。
    let parentId = item.parentId;
    const seen = new Set<ID>([item.id]);
    while (parentId !== null && !seen.has(parentId)) {
      seen.add(parentId);
      const parent = byId.get(parentId);
      if (!parent?.enabled) {
        break;
      }
      usable.set(parent.id, {
        id: parent.id,
        label: parent.label,
        parentId: parent.parentId,
        order: parent.order,
      });
      parentId = parent.parentId;
    }
    usable.set(item.id, {
      id: item.id,
      label: item.label,
      parentId: item.parentId,
      order: item.order,
    });
  }
  return [...usable.values()];
}

export function categoryAvailability(
  form: FormConfig,
  ctx: SelectSourceCtx,
): CategoryAvailability {
  let customFieldId: ID | null = null;
  const selectorCandidates: SelectorCandidate[] = [];
  const seen = new Set<ID>();

  for (const fieldId of canvasFieldIds(form)) {
    if (seen.has(fieldId)) {
      continue;
    }
    seen.add(fieldId);
    const field = form.fields[fieldId];
    if (!field || field.pendingDelete || field.status !== 'enabled') {
      continue;
    }
    if (field.type === 'categoryTree') {
      if (customFieldId === null) {
        customFieldId = field.id;
      }
      continue;
    }
    if (field.type !== 'select') {
      continue;
    }
    if (field.sourceType === null || field.selectMode !== 'single') {
      continue;
    }
    selectorCandidates.push({
      fieldId: field.id,
      name: field.name,
      hierarchical: selectCandidates(field, ctx).hierarchical,
    });
  }

  return { customFieldId, selectorCandidates };
}

/** 平铺来源固定 self；否则沿用配置。 */
export function effectiveCountScope(
  config: CategoryConfig,
  hierarchical: boolean,
): 'self' | 'selfAndChildren' {
  return hierarchical ? config.countScope : 'self';
}

/**
 * 写入草稿（直接修改 draft）：设置 list.category，并处理分类树组件的必填锁定：
 * - 新配置为 custom 且指向组件 X：X 未锁定时 requiredBeforeLock = required，required = true，requiredLockedByCategory = true；
 * - 其他所有已锁定的分类树组件：required = requiredBeforeLock，requiredLockedByCategory = false。
 * next 为 null 时同样解除全部锁定。
 */
export function applyCategoryConfig(
  draft: ConfigSnapshot,
  next: CategoryConfig | null,
): void {
  const lockedFieldId = next && next.source === 'custom' ? next.fieldId : null;

  for (const field of Object.values(draft.form.fields)) {
    if (field.type !== 'categoryTree') {
      continue;
    }
    if (field.id === lockedFieldId) {
      if (!field.requiredLockedByCategory) {
        field.requiredBeforeLock = field.required;
        field.required = true;
        field.requiredLockedByCategory = true;
      } else {
        field.required = true;
      }
    } else if (field.requiredLockedByCategory) {
      field.required = field.requiredBeforeLock;
      field.requiredLockedByCategory = false;
    }
  }

  draft.list.category = next
    ? { ...deepClone(next), maxDepth: normalizeCategoryDepth(next.maxDepth) }
    : null;
}

/**
 * 自定义节点只保留祖先链完整的项：parentId 指向不存在的节点（或成环）视为孤儿丢弃。
 * 与 buildCategoryTree 的展示规则一致，避免计数与查询出现不可见节点。
 */
function pruneOrphanNodes(
  nodes: ResolvedCategoryNode[],
): ResolvedCategoryNode[] {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const usable = (node: ResolvedCategoryNode): boolean => {
    const seen = new Set<ID>([node.id]);
    let parentId = node.parentId;
    while (parentId !== null) {
      if (seen.has(parentId)) {
        return false;
      }
      seen.add(parentId);
      const parent = byId.get(parentId);
      if (!parent) {
        return false;
      }
      parentId = parent.parentId;
    }
    return true;
  };
  return nodes.filter(usable);
}

/**
 * 解析来源；来源失效时返回 null。
 * 自定义来源同样丢弃 parentId 指向不存在节点的孤儿节点。
 * 只传 optionSources 时只能解析自定义选项与数据字典来源。
 */
export function resolveCategoryNodes(
  snapshot: ConfigSnapshot,
  optionSources: OptionSource[],
  selectCtx?: SelectSourceCtx,
): ResolvedCategory | null {
  const config = snapshot.list.category;
  if (!config?.fieldId) {
    return null;
  }
  const field = snapshot.form.fields[config.fieldId];
  if (!field || !fieldUsable(snapshot.form, config.fieldId)) {
    return null;
  }

  if (config.source === 'custom') {
    if (field.type !== 'categoryTree') {
      return null;
    }
    return {
      sourceKey: field.id,
      fieldId: field.id,
      hierarchical: config.structure === 'tree',
      nodes: pruneOrphanNodes(
        field.nodes.map((node) => ({
          id: node.id,
          label: node.label,
          parentId: node.parentId,
          order: node.order,
        })),
      ),
    };
  }

  if (field.type !== 'select' || field.selectMode !== 'single') {
    return null;
  }
  const sourceKey = selectSourceKey(field);
  if (sourceKey === null) {
    return null;
  }
  const ctx = selectCtx ?? emptySelectSourceCtx(optionSources);
  return {
    sourceKey,
    fieldId: field.id,
    hierarchical: selectCandidates(field, ctx).hierarchical,
    nodes: pruneOrphanNodes(referencedCategoryNodes(field, ctx)),
  };
}

function sortNodes(nodes: ResolvedCategoryNode[]): ResolvedCategoryNode[] {
  return [...nodes].sort((left, right) => {
    if (left.order !== right.order) {
      return left.order - right.order;
    }
    return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
  });
}

function childrenMap(
  nodes: ResolvedCategoryNode[],
): Map<ID | null, ResolvedCategoryNode[]> {
  const map = new Map<ID | null, ResolvedCategoryNode[]>();
  for (const node of nodes) {
    const list = map.get(node.parentId) ?? [];
    list.push(node);
    map.set(node.parentId, list);
  }
  return map;
}

/** 同级按 order 升序，parentId 指向不存在节点的项丢弃。 */
export function buildCategoryTree(
  nodes: ResolvedCategoryNode[],
): CategoryTreeItem[] {
  const children = childrenMap(nodes);
  const build = (parentId: ID | null): CategoryTreeItem[] =>
    sortNodes(children.get(parentId) ?? []).map((node) => ({
      id: node.id,
      label: node.label,
      children: build(node.id),
    }));
  return build(null);
}

/** 节点的全部子孙 id（不含自身）。 */
export function descendantIds(nodes: ResolvedCategoryNode[], id: ID): ID[] {
  const children = childrenMap(nodes);
  const result: ID[] = [];
  const seen = new Set<ID>([id]);
  const stack = [...(children.get(id) ?? [])];
  while (stack.length > 0) {
    const node = stack.pop();
    if (!node || seen.has(node.id)) {
      continue;
    }
    seen.add(node.id);
    result.push(node.id);
    stack.push(...(children.get(node.id) ?? []));
  }
  return result;
}

/** 记录的有效分类：values[fieldId] 是数组，其中 sourceKey 相符且 id 在有效节点中的第一项；否则 null（未分类）。 */
export function recordCategoryId(
  record: LedgerRecord,
  resolved: ResolvedCategory,
): ID | null {
  const value = record.values[resolved.fieldId];
  if (!Array.isArray(value)) {
    return null;
  }
  const validIds = new Set(resolved.nodes.map((node) => node.id));
  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null || !('sourceId' in entry)) {
      continue;
    }
    if (typeof entry.sourceId !== 'string' || typeof entry.id !== 'string') {
      continue;
    }
    if (entry.sourceId !== resolved.sourceKey) {
      continue;
    }
    if (validIds.has(entry.id)) {
      return entry.id;
    }
  }
  return null;
}

/** records 由调用方先按数据权限过滤、排除已删除。 */
export function matchCategory(
  record: LedgerRecord,
  selection: CategorySelection,
  resolved: ResolvedCategory,
  scope: 'self' | 'selfAndChildren',
): boolean {
  if (selection === 'all') {
    return true;
  }
  const categoryId = recordCategoryId(record, resolved);
  if (selection === 'uncategorized') {
    return categoryId === null;
  }
  if (categoryId === null) {
    return false;
  }
  if (categoryId === selection) {
    return true;
  }
  return (
    scope === 'selfAndChildren' &&
    descendantIds(resolved.nodes, selection).includes(categoryId)
  );
}

/** 返回 all、uncategorized 及每个节点 id 的计数，无记录的节点为 0。 */
export function countCategories(
  records: LedgerRecord[],
  resolved: ResolvedCategory,
  scope: 'self' | 'selfAndChildren',
): Record<string, number> {
  const counts: Record<string, number> = {
    all: records.length,
    uncategorized: 0,
  };
  const validIds = new Set<ID>();
  const parentOf = new Map<ID, ID | null>();
  for (const node of resolved.nodes) {
    validIds.add(node.id);
    parentOf.set(node.id, node.parentId);
    counts[node.id] = 0;
  }

  for (const record of records) {
    const categoryId = recordCategoryId(record, resolved);
    if (categoryId === null || !validIds.has(categoryId)) {
      counts.uncategorized += 1;
      continue;
    }
    counts[categoryId] += 1;
    if (scope !== 'selfAndChildren') {
      continue;
    }
    const seen = new Set<ID>([categoryId]);
    let parentId = parentOf.get(categoryId) ?? null;
    while (parentId !== null && validIds.has(parentId) && !seen.has(parentId)) {
      seen.add(parentId);
      counts[parentId] += 1;
      parentId = parentOf.get(parentId) ?? null;
    }
  }

  return counts;
}

function issue(message: string): ValidationIssue {
  return { tab: 'list', target: 'list.category', message };
}

/**
 * 只依赖表单、不需要选项来源的分类问题（保存提醒与发布校验共用）。
 * 返回 [] 时的分类配置可能是有效的，也可能还有来源级问题待发布校验处理。
 */
export function categoryFormIssues(
  snapshot: ConfigSnapshot,
): ValidationIssue[] {
  const config = snapshot.list.category;
  if (!config?.fieldId) {
    return [];
  }
  const field = snapshot.form.fields[config.fieldId];
  const usable = fieldUsable(snapshot.form, config.fieldId);

  if (config.source === 'custom') {
    if (!field || !usable || field.type !== 'categoryTree') {
      return [issue(CATEGORY_COMPONENT_INVALID_MESSAGE)];
    }
    if (!field.requiredLockedByCategory) {
      return [issue(CATEGORY_REQUIRED_LOCK_MESSAGE)];
    }
    return [];
  }

  if (!field || !usable || field.type !== 'select') {
    return [issue(CATEGORY_SOURCE_INVALID_MESSAGE)];
  }
  return [];
}

/** 发布校验（T09 调用），问题的 target 为 'list.category'，tab 为 'list'。 */
export function validateCategoryForPublish(
  snapshot: ConfigSnapshot,
  optionSources: OptionSource[],
  selectCtx?: SelectSourceCtx,
): ValidationIssue[] {
  const config = snapshot.list.category;
  if (!config) {
    return [];
  }
  if (!config.fieldId) {
    return [issue(CATEGORY_FIELD_REQUIRED_MESSAGE)];
  }

  const formIssues = categoryFormIssues(snapshot);
  if (formIssues.length > 0) {
    return formIssues;
  }

  if (config.source === 'selector') {
    const field = snapshot.form.fields[config.fieldId];
    if (!field || field.type !== 'select') {
      return [issue(CATEGORY_SOURCE_INVALID_MESSAGE)];
    }
    if (field.sourceType === null || selectSourceKey(field) === null) {
      return [issue(CATEGORY_SOURCE_INVALID_MESSAGE)];
    }
    if (field.selectMode !== 'single') {
      return [issue(CATEGORY_SELECT_MULTIPLE_MESSAGE)];
    }
    if (field.sourceType === 'dict') {
      const source = selectCtx
        ? selectCtx.optionSources.find((item) => item.id === field.sourceId)
        : optionSources.find((item) => item.id === field.sourceId);
      if (!source?.enabled) {
        return [issue(CATEGORY_SOURCE_INVALID_MESSAGE)];
      }
    }
  }

  return [];
}

function depthRank(maxDepth: CategoryConfig['maxDepth']): number {
  return normalizeCategoryDepth(maxDepth);
}

/** 与上一正式版本相比是否收紧（T09 据此决定是否检查存量冲突）。 */
export function categoryTightening(
  prev: CategoryConfig | null,
  next: CategoryConfig | null,
): { depth: boolean; duplicate: boolean } {
  if (
    !prev ||
    !next ||
    prev.source !== 'custom' ||
    next.source !== 'custom' ||
    !prev.fieldId ||
    prev.fieldId !== next.fieldId
  ) {
    return { depth: false, duplicate: false };
  }

  const wasTree = prev.structure === 'tree';
  const isTree = next.structure === 'tree';
  const depth =
    wasTree && (!isTree || depthRank(next.maxDepth) < depthRank(prev.maxDepth));

  const duplicate =
    prev.duplicateRule === 'allow' && next.duplicateRule === 'forbidSameLevel';

  return { depth, duplicate };
}
