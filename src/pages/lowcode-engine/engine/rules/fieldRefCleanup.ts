/**
 * 直接删除无记录值字段时同步清理草稿引用（FX8 / UX1-2）。
 * 与发布写入 clearPendingDeleteFields 的裁剪范围保持一致：
 * - 流程：节点字段权限、审批/签字/抄送人员维度引用表单字段、连线条件、文档字段；
 * - 列表：列（含筛选属性）、默认排序、分类来源、批量白名单；
 * - 表单：逻辑表单目标、条件默认赋值项、日期比较参考字段。
 * 纯函数，不依赖 React 与 store。
 */
import { deepClone } from '../clone';
import type {
  AssigneeDimension,
  AssigneeSpec,
  ConditionalDefaultRule,
  ConfigSnapshot,
  FormConfig,
  ID,
  ListConfig,
  LogicRule,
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

interface DimensionTrimResult {
  dimension: AssigneeDimension;
  removed: number;
}

function trimDimension(
  dimension: AssigneeDimension,
  fieldId: ID,
): DimensionTrimResult {
  if (dimension.source !== 'formField') {
    return { dimension, removed: 0 };
  }
  const fieldIds = dimension.fieldIds.filter((id) => id !== fieldId);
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
  fieldId: ID,
): { spec: AssigneeSpec; removed: number } {
  const users = trimDimension(spec.users, fieldId);
  const depts = trimDimension(spec.depts, fieldId);
  const posts = trimDimension(spec.posts, fieldId);
  const roles = trimDimension(spec.roles, fieldId);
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

function trimWorkflow(workflow: WorkflowConfig, fieldId: ID): number {
  let removed = 0;
  for (const node of workflow.nodes) {
    if (node.kind === 'start' || node.kind === 'approval') {
      const before = node.fieldPermissions.length;
      node.fieldPermissions = node.fieldPermissions.filter(
        (permission) =>
          !(
            permission.ref.kind === 'field' &&
            permission.ref.fieldId === fieldId
          ),
      );
      removed += before - node.fieldPermissions.length;
    }
    if (node.kind === 'approval') {
      const assignee = trimSpec(node.assignee, fieldId);
      node.assignee = assignee.spec;
      removed += assignee.removed;
      const signers = trimSpec(node.sign.signers, fieldId);
      node.sign = { ...node.sign, signers: signers.spec };
      removed += signers.removed;
    } else if (node.kind === 'cc') {
      const recipients = trimSpec(node.recipients, fieldId);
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
      (rule) => !(rule.ref.kind === 'field' && rule.ref.fieldId === fieldId),
    );
    const count = before - rules.length;
    if (count > 0) {
      removed += count;
      edge.condition = rules.length > 0 ? { ...edge.condition, rules } : null;
    }
  }
  if (workflow.document.titleFieldId === fieldId) {
    workflow.document.titleFieldId = null;
    removed += 1;
  }
  if (workflow.document.codeFieldId === fieldId) {
    workflow.document.codeFieldId = null;
    removed += 1;
  }
  if (workflow.document.deptFieldId === fieldId) {
    workflow.document.deptFieldId = null;
    removed += 1;
  }
  return removed;
}

function trimList(
  list: ListConfig,
  form: FormConfig,
  fieldId: ID,
): { list: ListConfig; removed: number } {
  let removed = 0;

  const columns = list.columns.filter(
    (column) =>
      !(column.ref.kind === 'field' && column.ref.fieldId === fieldId),
  );
  removed += list.columns.length - columns.length;

  const sortRef = list.defaultSort.ref;
  if (sortRef.kind === 'field' && sortRef.fieldId === fieldId) {
    removed += 1;
  }

  let category = list.category;
  if (category?.fieldId === fieldId) {
    category = null;
    removed += 1;
  }

  const web = list.batchWhitelist.web.filter((id) => id !== fieldId);
  const app = list.batchWhitelist.app.filter((id) => id !== fieldId);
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

function trimFormRules(form: FormConfig, fieldId: ID): number {
  let removed = 0;
  for (const field of Object.values(form.fields)) {
    if (field.type === 'datetime' && field.refFieldId === fieldId) {
      field.refFieldId = null;
      if (field.logic !== 'normal') {
        field.logic = 'normal';
      }
      removed += 1;
    }
    if (field.type !== 'select' && field.type !== 'categoryTree') {
      continue;
    }

    let conditionalChanged = false;
    const conditionalDefaults: ConditionalDefaultRule[] = [];
    for (const rule of field.conditionalDefaults) {
      const assignments = rule.assignments.filter(
        (assignment) =>
          assignment.targetFieldId !== fieldId &&
          !(
            assignment.sourceRef.kind === 'field' &&
            assignment.sourceRef.fieldId === fieldId
          ),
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
          (id) => id !== fieldId,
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
  fieldId: ID,
): FieldRefCleanupSummary {
  const workflow = trimWorkflow(snapshot.workflow, fieldId);
  const listResult = trimList(snapshot.list, snapshot.form, fieldId);
  snapshot.list = listResult.list;
  const form = trimFormRules(snapshot.form, fieldId);
  return {
    workflow,
    list: listResult.removed,
    form,
    total: workflow + listResult.removed + form,
  };
}

/** 只清理草稿中对该字段的引用，返回新快照与清理计数。 */
export function cleanupFieldReferences(
  snapshot: ConfigSnapshot,
  fieldId: ID,
): FieldRefCleanupResult {
  const next = deepClone(snapshot);
  const summary = applyCleanup(next, fieldId);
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
  const next = deepClone(snapshot);
  next.form = deleteCustomField(next.form, fieldId, []);
  const summary = applyCleanup(next, fieldId);
  return { snapshot: next, summary };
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
