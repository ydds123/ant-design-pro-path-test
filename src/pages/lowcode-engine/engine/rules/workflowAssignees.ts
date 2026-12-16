/**
 * 流程审批人员解析（契约 v2.0，Q-通用说明决定 2）：
 * 人员、部门、岗位、角色四个维度取交集；未配置的维度不参与；
 * 四维度都未配置或交集为空时，任务对所有启用用户开放（openToAll）。
 * 纯函数，不依赖 React 与 store。
 */
import type {
  ApprovalNode,
  AssigneeDimension,
  AssigneeSpec,
  Dept,
  FieldConfig,
  FieldValue,
  FormConfig,
  ID,
  LedgerRecord,
  OptionRef,
  Post,
  Role,
  User,
} from '../types';
import { isOptionRefArray } from './formValues';

export interface AssigneeContext {
  users: User[];
  posts: Post[];
  depts: Dept[];
  roles: Role[];
  form?: FormConfig;
  values?: Record<ID, FieldValue>;
  record?: LedgerRecord | null;
}

export interface ResolvedAssignees {
  userIds: ID[];
  openToAll: boolean;
}

export type ApproverEstimate =
  | { kind: 'count'; count: number }
  | { kind: 'afterSubmit' }
  | { kind: 'openToAll' };

/** 只用于解析人员 ID 的上下文（设计器预估时没有表单记录）。 */
export type AssigneeDirectory = Pick<
  AssigneeContext,
  'users' | 'posts' | 'depts' | 'roles'
>;

function optionIdsOf(value: FieldValue | undefined): ID[] {
  if (!isOptionRefArray(value)) {
    return [];
  }
  return value.map((item: OptionRef) => item.id);
}

function fieldOf(
  fieldId: ID,
  ctx: Pick<AssigneeContext, 'form'>,
): FieldConfig | undefined {
  return ctx.form?.fields[fieldId];
}

/**
 * 引用的表单字段值：支持自定义选择器（记录 values）与系统字段
 * 创建人、创建部门、最近编辑人、最近编辑部门（记录 sys）。
 */
function fieldRefIds(fieldId: ID, ctx: AssigneeContext): ID[] {
  const field = fieldOf(fieldId, ctx);
  if (!field) {
    return [];
  }
  if (field.type === 'system') {
    const record = ctx.record;
    if (!record) {
      return [];
    }
    switch (field.systemKey) {
      case 'createBy':
        return [record.sys.createBy];
      case 'createDept':
        return [record.sys.createDeptId];
      case 'updateBy':
        return [record.sys.updateBy];
      case 'updateDept':
        return [record.sys.updateDeptId];
      default:
        return [];
    }
  }
  return optionIdsOf(ctx.values?.[fieldId]);
}

function isDimensionConfigured(dimension: AssigneeDimension): boolean {
  if (dimension.source === 'none') {
    return false;
  }
  if (dimension.source === 'fixed') {
    return dimension.ids.length > 0;
  }
  return dimension.fieldIds.some((id) => id.trim().length > 0);
}

function enabledUsersByDimension(
  dimension: AssigneeDimension,
  ctx: AssigneeContext,
  match: (user: User, ids: ID[], ctx: AssigneeContext) => boolean,
): Set<ID> {
  const result = new Set<ID>();
  const enabled = ctx.users.filter((user) => user.enabled);
  if (dimension.source === 'fixed') {
    const wanted = new Set(dimension.ids);
    for (const user of enabled) {
      if (match(user, [...wanted], ctx)) {
        result.add(user.id);
      }
    }
    return result;
  }
  if (dimension.source === 'formField') {
    const refIds = new Set<ID>();
    for (const fieldId of dimension.fieldIds) {
      if (fieldId.trim().length === 0) {
        continue;
      }
      for (const id of fieldRefIds(fieldId, ctx)) {
        refIds.add(id);
      }
    }
    if (refIds.size === 0) {
      return result;
    }
    for (const user of enabled) {
      if (match(user, [...refIds], ctx)) {
        result.add(user.id);
      }
    }
    return result;
  }
  // source === 'none'
  for (const user of enabled) {
    result.add(user.id);
  }
  return result;
}

function usersMatch(user: User, ids: ID[]): boolean {
  return ids.includes(user.id);
}

function deptsMatch(user: User, ids: ID[]): boolean {
  return ids.includes(user.deptId);
}

function postsMatch(user: User, ids: ID[]): boolean {
  return user.postIds.some((postId) => ids.includes(postId));
}

function rolesMatch(user: User, ids: ID[]): boolean {
  return user.roleIds.some((roleId) => ids.includes(roleId));
}

/**
 * 解析审批人员。
 * - 四维度都未配置：openToAll，userIds 为空数组；
 * - 交集为空：openToAll，userIds 为空数组；
 * - 否则返回交集中的启用用户，顺序沿用 users。
 */
export function resolveAssignees(
  spec: AssigneeSpec,
  ctx: AssigneeContext,
): ResolvedAssignees {
  const dimensions: Array<[AssigneeDimension, typeof usersMatch]> = [
    [spec.users, usersMatch],
    [spec.depts, deptsMatch],
    [spec.posts, postsMatch],
    [spec.roles, rolesMatch],
  ];
  const configured = dimensions.filter(([dimension]) =>
    isDimensionConfigured(dimension),
  );
  if (configured.length === 0) {
    return { userIds: [], openToAll: true };
  }

  let intersection: Set<ID> | null = null;
  for (const [dimension, match] of configured) {
    const matched = enabledUsersByDimension(dimension, ctx, match);
    if (intersection === null) {
      intersection = matched;
    } else {
      const next = new Set<ID>();
      for (const id of intersection) {
        if (matched.has(id)) {
          next.add(id);
        }
      }
      intersection = next;
    }
  }
  if (!intersection || intersection.size === 0) {
    return { userIds: [], openToAll: true };
  }
  const userIds = ctx.users
    .filter((user) => user.enabled && intersection.has(user.id))
    .map((user) => user.id);
  return { userIds, openToAll: false };
}

function fixedIntersectionCount(
  spec: AssigneeSpec,
  directory: AssigneeDirectory,
): number {
  const enabled = directory.users.filter((user) => user.enabled);
  const dims: Array<[AssigneeDimension, (user: User, ids: ID[]) => boolean]> = [
    [spec.users, usersMatch],
    [spec.depts, deptsMatch],
    [spec.posts, postsMatch],
    [spec.roles, rolesMatch],
  ];
  let intersection: Set<ID> | null = null;
  for (const [dimension, match] of dims) {
    if (!isDimensionConfigured(dimension)) {
      continue;
    }
    if (dimension.source !== 'fixed') {
      return -1;
    }
    const ids = [...dimension.ids];
    const matched = new Set(
      enabled.filter((user) => match(user, ids)).map((user) => user.id),
    );
    if (intersection === null) {
      intersection = matched;
    } else {
      const next = new Set<ID>();
      for (const id of intersection) {
        if (matched.has(id)) {
          next.add(id);
        }
      }
      intersection = next;
    }
  }
  if (intersection === null) {
    return -1;
  }
  return intersection.size;
}

/**
 * 设计器「预估通过需要 N 人」：
 * - 含「引用表单字段」的维度 → afterSubmit（显示「提交后确定」）；
 * - 都未配置或交集为空 → openToAll（显示「所有人可办理，按任意一人处理」）；
 * - 只有「指定」类维度 → count：比例模式按 ceil(比例 × 交集人数)，任意一人为 1。
 */
export function estimateApprovers(
  node: Pick<ApprovalNode, 'assignee' | 'mode' | 'ratio'>,
  directory: AssigneeDirectory,
): ApproverEstimate {
  const dimensions: AssigneeDimension[] = [
    node.assignee.users,
    node.assignee.depts,
    node.assignee.posts,
    node.assignee.roles,
  ];
  const configured = dimensions.filter((dimension) =>
    isDimensionConfigured(dimension),
  );
  if (configured.length === 0) {
    return { kind: 'openToAll' };
  }
  if (configured.some((dimension) => dimension.source === 'formField')) {
    return { kind: 'afterSubmit' };
  }
  const total = fixedIntersectionCount(node.assignee, directory);
  if (total <= 0) {
    return { kind: 'openToAll' };
  }
  if (node.mode !== 'ratio' || node.ratio === null) {
    return { kind: 'count', count: 1 };
  }
  const count = Math.max(1, Math.ceil((node.ratio / 100) * total));
  return { kind: 'count', count: Math.min(count, total) };
}
