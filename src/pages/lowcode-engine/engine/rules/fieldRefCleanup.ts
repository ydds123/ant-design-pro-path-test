/**
 * 删除/发布清除字段时同步清理草稿引用（FX8 / UX1-2 / FX9 / 契约 v2.2）。
 * 直接删除字段与发布写入共用同一套裁剪规则：
 * - 流程：节点字段权限、审批/签字/抄送人员维度引用表单字段、连线条件、文档字段；
 * - 列表：列（含筛选勾选）、默认排序、分类来源、批量白名单；
 * - 表单：逻辑表单目标、条件默认赋值项、日期范围参照字段、逻辑选项条件。
 * 另提供删除自定义选项时清理逻辑选项规则的辅助函数。
 * 纯函数，不依赖 React 与 store。
 */
import { deepClone } from '../clone';
import type {
  AssigneeDimension,
  AssigneeSpec,
  ConfigSnapshot,
  FormConfig,
  ID,
  ListConfig,
  LogicRule,
  SelectField,
  ValueAssignment,
  WorkflowConfig,
} from '../types';
import { deleteCustomField } from './canvasOps';
import { normalizeSort } from './listColumns';

export interface FieldRefCleanupSummary {
  /** 流程配置中清理的引用处数 */
  workflow: number;
  /** 列表配置中清理的引用处数 */
  list: number;
  /** 表单规则（逻辑表单、条件默认、日期比较）中清理的引用处数 */
  form: number;
  total: number;
}

export interface FieldRefCleanupResult {
  snapshot: ConfigSnapshot;
  summary: FieldRefCleanupSummary;
}

export interface FieldRefCleanupOptions {
  /** 是否同时把字段及画布节点从表单中彻底移除（发布写入用） */
  deleteFields?: boolean;
}

interface DimensionTrimResult {
  dimension: AssigneeDimension;
  removed: number;
}

function toFieldIdSet(fieldIds: ID | ReadonlySet<ID>): Set<ID> {
  return typeof fieldIds === 'string'
    ? new Set<ID>([fieldIds])
    : new Set<ID>(fieldIds);
}

function trimDimension(
  dimension: AssigneeDimension,
  deleted: Set<ID>,
): DimensionTrimResult {
  if (dimension.source !== 'formField') {
    return { dimension, removed: 0 };
  }
  const fieldIds = dimension.fieldIds.filter((id) => !deleted.has(id));
  const removed = dimension.fieldIds.length - fieldIds.length;
  if (removed === 0) {
    return { dimension, removed: 0 };
  }
  return {
    dimension:
      fieldIds.length > 0
        ? { source: 'formField', fieldIds }
        : { source: 'none' },
    removed,
  };
}

function trimSpec(
  spec: AssigneeSpec,
  deleted: Set<ID>,
): { spec: AssigneeSpec; removed: number } {
  const users = trimDimension(spec.users, deleted);
  const depts = trimDimension(spec.depts, deleted);
  const posts = trimDimension(spec.posts, deleted);
  const roles = trimDimension(spec.roles, deleted);
  return {
    spec: {
      users: users.dimension,
      depts: depts.dimension,
      posts: posts.dimension,
      roles: roles.dimension,
    },
    removed: users.removed + depts.removed + posts.removed + roles.removed,
  };
}

function assignmentUsesDeletedField(
  assignment: ValueAssignment,
  deleted: Set<ID>,
): boolean {
  if (deleted.has(assignment.targetFieldId)) {
    return true;
  }
  return (
    assignment.source.kind === 'field' &&
    assignment.source.ref.kind === 'field' &&
    deleted.has(assignment.source.ref.fieldId)
  );
}

function trimWorkflow(workflow: WorkflowConfig, deleted: Set<ID>): number {
  let removed = 0;
  for (const node of workflow.nodes) {
    if (node.kind === 'start' || node.kind === 'approval') {
      const before = node.fieldPermissions.length;
      node.fieldPermissions = node.fieldPermissions.filter(
        (permission) =>
          permission.ref.kind !== 'field' ||
          !deleted.has(permission.ref.fieldId),
      );
      removed += before - node.fieldPermissions.length;
    }
    if (node.kind === 'approval') {
      const assignee = trimSpec(node.assignee, deleted);
      node.assignee = assignee.spec;
      removed += assignee.removed;
      const signers = trimSpec(node.sign.signers, deleted);
      node.sign = { ...node.sign, signers: signers.spec };
      removed += signers.removed;
    } else if (node.kind === 'cc') {
      const recipients = trimSpec(node.recipients, deleted);
      node.recipients = recipients.spec;
      removed += recipients.removed;
    }
  }
  for (const edge of workflow.edges) {
    if (!edge.condition) {
      continue;
    }
    const before = edge.condition.rules.length;
    const rules = edge.condition.rules.filter(
      (rule) => rule.ref.kind !== 'field' || !deleted.has(rule.ref.fieldId),
    );
    const count = before - rules.length;
    if (count > 0) {
      removed += count;
      edge.condition = rules.length > 0 ? { ...edge.condition, rules } : null;
    }
  }
  if (
    workflow.document.titleFieldId !== null &&
    deleted.has(workflow.document.titleFieldId)
  ) {
    workflow.document.titleFieldId = null;
    removed += 1;
  }
  if (
    workflow.document.codeFieldId !== null &&
    deleted.has(workflow.document.codeFieldId)
  ) {
    workflow.document.codeFieldId = null;
    removed += 1;
  }
  if (
    workflow.document.deptFieldId !== null &&
    deleted.has(workflow.document.deptFieldId)
  ) {
    workflow.document.deptFieldId = null;
    removed += 1;
  }
  return removed;
}

function trimList(
  list: ListConfig,
  form: FormConfig,
  deleted: Set<ID>,
): { list: ListConfig; removed: number } {
  let removed = 0;

  const columns = list.columns.filter(
    (column) => column.ref.kind !== 'field' || !deleted.has(column.ref.fieldId),
  );
  removed += list.columns.length - columns.length;

  const sortRef = list.defaultSort.ref;
  if (sortRef.kind === 'field' && deleted.has(sortRef.fieldId)) {
    removed += 1;
  }

  let category = list.category;
  if (category?.fieldId && deleted.has(category.fieldId)) {
    category = null;
    removed += 1;
  }

  const web = list.batchWhitelist.web.filter((id) => !deleted.has(id));
  const app = list.batchWhitelist.app.filter((id) => !deleted.has(id));
  removed +=
    list.batchWhitelist.web.length -
    web.length +
    (list.batchWhitelist.app.length - app.length);

  const next: ListConfig = {
    ...list,
    columns,
    category,
    batchWhitelist: { web, app },
  };
  return { list: normalizeSort(next, form).list, removed };
}

function trimFormRules(form: FormConfig, deleted: Set<ID>): number {
  let removed = 0;
  for (const field of Object.values(form.fields)) {
    if (field.type === 'datetime') {
      for (const key of ['min', 'max'] as const) {
        const bound = field.range[key];
        if (bound?.kind === 'field' && deleted.has(bound.fieldId)) {
          field.range[key] = null;
          removed += 1;
        }
      }
    }
    if (field.type === 'select') {
      let ruleChanged = false;
      const optionRules = [];
      for (const rule of field.optionRules) {
        const conditions = rule.conditions.filter(
          (condition) => !deleted.has(condition.fieldId),
        );
        const count = rule.conditions.length - conditions.length;
        if (count > 0) {
          ruleChanged = true;
          removed += count;
        }
        if (conditions.length > 0) {
          optionRules.push({ ...rule, conditions });
        } else {
          ruleChanged = true;
          removed += 1;
        }
      }
      if (ruleChanged) {
        field.optionRules = optionRules;
      }
    }
    if (field.type !== 'select' && field.type !== 'categoryTree') {
      continue;
    }

    let conditionalChanged = false;
    const conditionalDefaults = [];
    for (const rule of field.conditionalDefaults) {
      const assignments = rule.assignments.filter(
        (assignment) => !assignmentUsesDeletedField(assignment, deleted),
      );
      const count = rule.assignments.length - assignments.length;
      if (count > 0) {
        conditionalChanged = true;
        removed += count;
      }
      if (assignments.length > 0) {
        conditionalDefaults.push({ ...rule, assignments });
      }
    }
    if (conditionalChanged) {
      field.conditionalDefaults = conditionalDefaults;
    }

    const logicRules = field.logicRules ?? [];
    if (logicRules.length > 0) {
      let logicChanged = false;
      const nextLogicRules: LogicRule[] = [];
      for (const rule of logicRules) {
        const targetFieldIds = rule.targetFieldIds.filter(
          (id) => !deleted.has(id),
        );
        const count = rule.targetFieldIds.length - targetFieldIds.length;
        if (count > 0) {
          logicChanged = true;
          removed += count;
        }
        if (targetFieldIds.length > 0) {
          nextLogicRules.push({ ...rule, targetFieldIds });
        }
      }
      if (logicChanged) {
        field.logicRules = nextLogicRules;
      }
    }
  }
  return removed;
}

function applyCleanup(
  snapshot: ConfigSnapshot,
  deleted: Set<ID>,
): FieldRefCleanupSummary {
  const workflow = trimWorkflow(snapshot.workflow, deleted);
  const listResult = trimList(snapshot.list, snapshot.form, deleted);
  snapshot.list = listResult.list;
  const form = trimFormRules(snapshot.form, deleted);
  return {
    workflow,
    list: listResult.removed,
    form,
    total: workflow + listResult.removed + form,
  };
}

/**
 * 一次清理草稿中对给定字段集合的全部引用，返回新快照与清理计数。
 * 传 `deleteFields: true` 时同时把字段与画布节点从表单中彻底移除。
 */
export function cleanupFieldReferences(
  snapshot: ConfigSnapshot,
  fieldIds: ID | ReadonlySet<ID>,
  options?: FieldRefCleanupOptions,
): FieldRefCleanupResult {
  const deleted = toFieldIdSet(fieldIds);
  const next = deepClone(snapshot);
  if (options?.deleteFields) {
    for (const fieldId of deleted) {
      if (next.form.fields[fieldId]) {
        next.form = deleteCustomField(next.form, fieldId, []);
      }
    }
  }
  const summary = applyCleanup(next, deleted);
  return { snapshot: next, summary };
}

/**
 * 删除没有记录值的字段，并在同一次操作里清理草稿中的全部引用。
 * 不置待删除、不弹确认，符合用户「没有记录值直接删除」的设计。
 */
export function deleteFieldWithRefCleanup(
  snapshot: ConfigSnapshot,
  fieldId: ID,
): FieldRefCleanupResult {
  return cleanupFieldReferences(snapshot, fieldId, { deleteFields: true });
}

/**
 * 删除自定义选项后，清理字段逻辑选项规则里对被删除选项的引用：
 * 规则目标选项被删除时整条规则删除；条件里引用的选项被删除时从 optionIds 中去掉，
 * 条件选项为空时该条件删除，规则没有条件时整条规则删除。
 * 直接修改传入的字段，返回清理条数。
 */
export function removeOptionRuleRefs(
  field: SelectField,
  removedOptionIds: ReadonlySet<ID>,
): number {
  if (removedOptionIds.size === 0 || field.optionRules.length === 0) {
    return 0;
  }
  let removed = 0;
  const rules = [];
  for (const rule of field.optionRules) {
    if (removedOptionIds.has(rule.optionId)) {
      removed += 1;
      continue;
    }
    const remainingConditionIds = rule.conditions
      .flatMap((condition) => condition.optionIds)
      .filter((id) => removedOptionIds.has(id)).length;
    removed += remainingConditionIds;
    const conditions = rule.conditions
      .map((condition) => ({
        ...condition,
        optionIds: condition.optionIds.filter(
          (id) => !removedOptionIds.has(id),
        ),
      }))
      .filter((condition) => condition.optionIds.length > 0);
    if (conditions.length === 0) {
      removed += 1;
      continue;
    }
    rules.push({ ...rule, conditions });
  }
  field.optionRules = rules;
  return removed;
}

/** 删除字段后的提示文案；没有引用时退回普通删除提示。 */
export function fieldRefCleanupMessage(
  fieldName: string,
  summary: FieldRefCleanupSummary,
): string {
  if (summary.total === 0) {
    return `字段「${fieldName}」已删除`;
  }
  const parts: string[] = [];
  if (summary.workflow > 0) {
    parts.push(`流程 ${summary.workflow}`);
  }
  if (summary.list > 0) {
    parts.push(`列表 ${summary.list}`);
  }
  if (summary.form > 0) {
    parts.push(`表单规则 ${summary.form}`);
  }
  return `已移除「${fieldName}」，并同步清理 ${summary.total} 处引用：${parts.join('、')}`;
}
