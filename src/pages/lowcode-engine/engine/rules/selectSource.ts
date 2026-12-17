/**
 * 选择器候选解析（契约 v1.2，PRD 3.3、5.8）：纯函数。
 * 17 种选项来源统一在这里解析成候选，配置端与运行端共用。
 */
import { SELECT_SOURCE_TYPES } from '../constants';
import type {
  BusinessSourceType,
  Dept,
  ID,
  OptionItem,
  OptionSource,
  Role,
  SelectField,
  SelectSourceType,
  User,
} from '../types';

/** 解析候选需要的平台数据；一次性由 service 读出后传入。 */
export interface SelectSourceCtx {
  optionSources: OptionSource[];
  businessData: Record<BusinessSourceType, OptionItem[]>;
  users: User[];
  depts: Dept[];
  roles: Role[];
}

function businessSourceTypes(): BusinessSourceType[] {
  return SELECT_SOURCE_TYPES.map((item) => item.type).filter(
    (type): type is BusinessSourceType =>
      type !== 'custom' &&
      type !== 'dict' &&
      type !== 'employee' &&
      type !== 'dept',
  );
}

/** 空业务数据：测试与没有平台数据的调用方使用。 */
export function emptyBusinessData(): Record<BusinessSourceType, OptionItem[]> {
  const result = {} as Record<BusinessSourceType, OptionItem[]>;
  for (const type of businessSourceTypes()) {
    result[type] = [];
  }
  return result;
}

/** 空上下文：只需要校验自定义选项/数据字典时使用。 */
export function emptySelectSourceCtx(
  optionSources: OptionSource[] = [],
): SelectSourceCtx {
  return {
    optionSources,
    businessData: emptyBusinessData(),
    users: [],
    depts: [],
    roles: [],
  };
}

/** 该来源的候选是否需要平台业务数据（人员、部门、13 种业务来源）。 */
export function selectSourceNeedsPlatformData(
  type: SelectSourceType | null,
): boolean {
  return type !== null && type !== 'custom' && type !== 'dict';
}

/** 来源键，写入 OptionRef.sourceId（规则见契约 OptionRef 注释）。 */
export function selectSourceKey(field: SelectField): ID | null {
  if (field.sourceType === null) {
    return null;
  }
  if (field.sourceType === 'custom') {
    return `custom:${field.id}`;
  }
  if (field.sourceType === 'dict') {
    return field.sourceId;
  }
  return field.sourceType;
}

function byOrder(left: OptionItem, right: OptionItem): number {
  return left.order - right.order;
}

/** 来源里当前有效、可选的选项：启用、可选中，且所有祖先都存在并启用。 */
export function validOptionItems(source: OptionSource): OptionItem[] {
  if (!source.enabled) {
    return [];
  }
  const byId = new Map<ID, OptionItem>();
  for (const item of source.items) {
    byId.set(item.id, item);
  }
  const ancestorsEnabled = (item: OptionItem): boolean => {
    const guard = new Set<ID>();
    let parentId = item.parentId;
    while (parentId !== null && !guard.has(parentId)) {
      guard.add(parentId);
      const parent = byId.get(parentId);
      if (!parent?.enabled) {
        return false;
      }
      parentId = parent.parentId;
    }
    return true;
  };
  return source.items
    .filter((item) => item.enabled && item.selectable && ancestorsEnabled(item))
    .slice()
    .sort(byOrder);
}

/** 某一组平铺选项里的有效项：启用、可选、祖先启用。 */
function validFlatItems(items: OptionItem[]): OptionItem[] {
  const byId = new Map<ID, OptionItem>();
  for (const item of items) {
    byId.set(item.id, item);
  }
  const ancestorsEnabled = (item: OptionItem): boolean => {
    const guard = new Set<ID>();
    let parentId = item.parentId;
    while (parentId !== null && !guard.has(parentId)) {
      guard.add(parentId);
      const parent = byId.get(parentId);
      if (!parent?.enabled) {
        return false;
      }
      parentId = parent.parentId;
    }
    return true;
  };
  return items
    .filter((item) => item.enabled && item.selectable && ancestorsEnabled(item))
    .slice()
    .sort(byOrder);
}

/** 部门 id 及其全部下级（人员范围按部门「含下级」）。 */
function deptSubtreeIds(depts: Dept[], rootIds: ID[]): Set<ID> {
  const result = new Set<ID>(rootIds);
  let changed = true;
  while (changed) {
    changed = false;
    for (const dept of depts) {
      if (dept.parentId !== null && result.has(dept.parentId)) {
        if (!result.has(dept.id)) {
          result.add(dept.id);
          changed = true;
        }
      }
    }
  }
  return result;
}

/** 部门自身及其全部祖先（树展示需要，祖先只作分组、不可选）。 */
function withAncestors(depts: Dept[], ids: ID[], result: Set<ID>): void {
  const byId = new Map(depts.map((dept) => [dept.id, dept]));
  for (const id of ids) {
    let current: ID | null = id;
    const guard = new Set<ID>();
    while (current !== null && !guard.has(current)) {
      guard.add(current);
      result.add(current);
      current = byId.get(current)?.parentId ?? null;
    }
  }
}

function personInRange(
  user: User,
  range: NonNullable<SelectField['personRange']>,
  depts: Dept[],
): boolean {
  if (range.deptIds.length === 0 && range.roleIds.length === 0) {
    return true;
  }
  if (range.deptIds.length > 0) {
    const allowed = deptSubtreeIds(depts, range.deptIds);
    if (allowed.has(user.deptId)) {
      return true;
    }
  }
  if (range.roleIds.length > 0) {
    return user.roleIds.some((roleId) => range.roleIds.includes(roleId));
  }
  return false;
}

/** 企业员工：启用人员，按部门树展示；部门节点不可选。 */
function employeeItems(
  field: SelectField,
  ctx: SelectSourceCtx,
): { items: OptionItem[]; hierarchical: boolean } {
  const enabledDepts = ctx.depts.filter((dept) => dept.enabled);
  const range = field.personRange;
  const users = ctx.users.filter(
    (user) =>
      user.enabled && (!range || personInRange(user, range, enabledDepts)),
  );
  const keptDeptIds = new Set<ID>();
  for (const user of users) {
    withAncestors(enabledDepts, [user.deptId], keptDeptIds);
  }
  const deptNodes: OptionItem[] = enabledDepts
    .filter((dept) => keptDeptIds.has(dept.id))
    .map((dept) => ({
      id: dept.id,
      label: dept.name,
      parentId: dept.parentId,
      order: dept.order,
      enabled: true,
      selectable: false,
    }));
  const userNodes: OptionItem[] = users.map((user, index) => ({
    id: user.id,
    label: user.name,
    parentId: user.deptId,
    order: 1000 + index,
    enabled: true,
    selectable: true,
  }));
  return {
    items: [...deptNodes, ...userNodes].sort(byOrder),
    hierarchical: true,
  };
}

/** 企业部门：启用部门，按部门树展示；部门范围只保留所选部门（不含下级）。 */
function deptItems(
  field: SelectField,
  ctx: SelectSourceCtx,
): { items: OptionItem[]; hierarchical: boolean } {
  const enabledDepts = ctx.depts.filter((dept) => dept.enabled);
  const rangeIds = field.deptRange?.deptIds ?? [];
  if (rangeIds.length === 0) {
    return {
      items: enabledDepts
        .map((dept) => ({
          id: dept.id,
          label: dept.name,
          parentId: dept.parentId,
          order: dept.order,
          enabled: true,
          selectable: true,
        }))
        .sort(byOrder),
      hierarchical: true,
    };
  }
  const selected = new Set(rangeIds);
  const kept = new Set<ID>();
  withAncestors(enabledDepts, rangeIds, kept);
  return {
    items: enabledDepts
      .filter((dept) => kept.has(dept.id))
      .map((dept) => ({
        id: dept.id,
        label: dept.name,
        parentId: dept.parentId,
        order: dept.order,
        enabled: true,
        selectable: selected.has(dept.id),
      }))
      .sort(byOrder),
    hierarchical: true,
  };
}

/**
 * 候选：只含有效项（启用、可选、祖先启用）；hierarchical 表示是否用树展示。
 * 企业与部门树里的分组节点 selectable=false，只用于展开。
 */
export function selectCandidates(
  field: SelectField,
  ctx: SelectSourceCtx,
): { items: OptionItem[]; hierarchical: boolean } {
  if (field.sourceType === null) {
    return { items: [], hierarchical: false };
  }
  switch (field.sourceType) {
    case 'custom': {
      return {
        items: field.customOptions
          .filter((option) => option.enabled)
          .slice()
          .sort((left, right) => left.order - right.order)
          .map((option) => ({
            id: option.id,
            label: option.label,
            parentId: null,
            order: option.order,
            enabled: true,
            selectable: true,
          })),
        hierarchical: false,
      };
    }
    case 'dict': {
      const source = field.sourceId
        ? ctx.optionSources.find((item) => item.id === field.sourceId)
        : undefined;
      if (!source?.enabled) {
        return { items: [], hierarchical: false };
      }
      return {
        items: validOptionItems(source),
        hierarchical: source.hierarchical,
      };
    }
    case 'employee':
      return employeeItems(field, ctx);
    case 'dept':
      return deptItems(field, ctx);
    default: {
      const items = ctx.businessData[field.sourceType] ?? [];
      return {
        items: validFlatItems(items),
        hierarchical: field.sourceType === 'area',
      };
    }
  }
}

/** 默认选项只对自定义选项、数据字典、分析对象、分析单元、管控措施开放。 */
export function canHaveDefault(type: SelectSourceType | null): boolean {
  return (
    type === 'custom' ||
    type === 'dict' ||
    type === 'analysisObject' ||
    type === 'analysisUnit' ||
    type === 'measure'
  );
}

/** 条件默认与逻辑表单只对自定义选项、数据字典开放。 */
export function canHaveRules(type: SelectSourceType | null): boolean {
  return type === 'custom' || type === 'dict';
}

/** 区域只能单选；其余来源不锁定。 */
export function selectModeLocked(
  type: SelectSourceType | null,
): 'single' | null {
  return type === 'area' ? 'single' : null;
}
