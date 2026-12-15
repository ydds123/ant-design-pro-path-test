/**
 * 发布确认框的数据（PRD 3.5）：版本号、分类来源变更、待删除字段及其影响。
 * 纯函数，不依赖 React 与 store。
 */
import type { PublishPreview } from '../serviceContract';
import type {
  AssigneeRule,
  ConfigSnapshot,
  FieldConfig,
  FormConfig,
  ID,
  LedgerFunction,
  ListColumn,
  WorkflowConfig,
} from '../types';

/**
 * 发布确认框数据 + 流程变更标记。
 * 契约 PublishPreview 暂无 workflowChanged 字段（契约不可改），
 * 这里用子类型携带，页面通过 publishPreviewWorkflowChanged 读取。
 */
export interface PublishPreviewWithWorkflow extends PublishPreview {
  workflowChanged: boolean;
}

/** 读取流程配置是否有变更；兼容不含该字段的旧预览对象。 */
export function publishPreviewWorkflowChanged(
  preview: PublishPreview,
): boolean {
  return 'workflowChanged' in preview && preview.workflowChanged === true;
}

/** 当前正式版快照；从未发布或版本缺失时返回 null。 */
export function currentSnapshotOf(
  ledger: LedgerFunction,
): ConfigSnapshot | null {
  if (ledger.currentVersion === 0) {
    return null;
  }
  return (
    ledger.versions.find((version) => version.version === ledger.currentVersion)
      ?.snapshot ?? null
  );
}

/** 画布上的字段 id，按画布顺序（分组内与独立放置都算）。 */
function canvasOrder(form: FormConfig): ID[] {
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

/** 草稿里待删除的字段，按画布顺序；不在画布上的追加到末尾。 */
export function pendingDeleteFields(snapshot: ConfigSnapshot): FieldConfig[] {
  const result: FieldConfig[] = [];
  const seen = new Set<ID>();
  const collect = (fieldId: ID) => {
    if (seen.has(fieldId)) {
      return;
    }
    seen.add(fieldId);
    const field = snapshot.form.fields[fieldId];
    if (field?.pendingDelete) {
      result.push(field);
    }
  };
  for (const fieldId of canvasOrder(snapshot.form)) {
    collect(fieldId);
  }
  for (const field of Object.values(snapshot.form.fields)) {
    collect(field.id);
  }
  return result;
}

function columnOfField(snapshot: ConfigSnapshot, fieldId: ID): ListColumn[] {
  return snapshot.list.columns.filter(
    (column) => column.ref.kind === 'field' && column.ref.fieldId === fieldId,
  );
}

/** 该字段是否被条件默认 / 逻辑表单 / 日期比较引用（PRD 3.5「联动」）。 */
function isLinked(snapshot: ConfigSnapshot, fieldId: ID): boolean {
  for (const field of Object.values(snapshot.form.fields)) {
    if (field.type === 'datetime' && field.refFieldId === fieldId) {
      return true;
    }
    if (field.type !== 'select' && field.type !== 'categoryTree') {
      continue;
    }
    // 条件默认的触发字段就是配置了规则的字段本身。
    if (field.id === fieldId && field.conditionalDefaults.length > 0) {
      return true;
    }
    for (const rule of field.conditionalDefaults) {
      for (const assignment of rule.assignments) {
        if (assignment.targetFieldId === fieldId) {
          return true;
        }
        if (
          assignment.sourceRef.kind === 'field' &&
          assignment.sourceRef.fieldId === fieldId
        ) {
          return true;
        }
      }
    }
    // 逻辑表单：源字段被删时规则一并失效，目标字段被删时规则被裁剪。
    const logicRules = field.logicRules ?? [];
    if (logicRules.length > 0) {
      if (field.id === fieldId) {
        return true;
      }
      for (const rule of logicRules) {
        if (rule.targetFieldIds.includes(fieldId)) {
          return true;
        }
      }
    }
  }
  return false;
}

function assigneeUsesField(rule: AssigneeRule, fieldId: ID): boolean {
  if (rule.kind === 'formField') {
    return rule.fieldId === fieldId;
  }
  return (
    rule.kind === 'deptLeader' &&
    rule.from === 'formField' &&
    rule.fieldId === fieldId
  );
}

/** 流程配置是否引用该字段：节点字段权限、出线条件、办理人规则。 */
function workflowReferencesField(
  workflow: WorkflowConfig,
  fieldId: ID,
): boolean {
  for (const node of workflow.nodes) {
    if (node.kind === 'approval') {
      if (
        node.fieldPermissions.some(
          (permission) =>
            permission.ref.kind === 'field' &&
            permission.ref.fieldId === fieldId,
        )
      ) {
        return true;
      }
      if (node.assigneeRules.some((rule) => assigneeUsesField(rule, fieldId))) {
        return true;
      }
    } else if (
      node.kind === 'cc' &&
      node.recipients.some((rule) => assigneeUsesField(rule, fieldId))
    ) {
      return true;
    }
  }
  return workflow.edges.some(
    (edge) =>
      edge.condition?.rules.some(
        (rule) => rule.ref.kind === 'field' && rule.ref.fieldId === fieldId,
      ) ?? false,
  );
}

/**
 * 待删除字段会影响到的配置，按 PRD 3.5 的顺序：
 * 表单、列表、筛选、APP 卡片、排序、批量、联动、分类、流程。
 */
export function pendingDeleteImpacts(
  snapshot: ConfigSnapshot,
  fieldId: ID,
): string[] {
  const impacts: string[] = ['表单'];
  const columns = columnOfField(snapshot, fieldId);
  if (columns.length > 0) {
    impacts.push('列表');
  }
  if (columns.some((column) => column.filterable)) {
    impacts.push('筛选');
  }
  if (
    snapshot.menu.supportApp &&
    columns.some((column) => column.appStyle !== 'hidden')
  ) {
    impacts.push('APP 卡片');
  }
  const sortRef = snapshot.list.defaultSort.ref;
  if (sortRef.kind === 'field' && sortRef.fieldId === fieldId) {
    impacts.push('排序');
  }
  if (
    snapshot.list.batchWhitelist.web.includes(fieldId) ||
    snapshot.list.batchWhitelist.app.includes(fieldId)
  ) {
    impacts.push('批量');
  }
  if (isLinked(snapshot, fieldId)) {
    impacts.push('联动');
  }
  if (snapshot.list.category?.fieldId === fieldId) {
    impacts.push('分类');
  }
  if (workflowReferencesField(snapshot.workflow, fieldId)) {
    impacts.push('流程');
  }
  return impacts;
}

/** 分类来源是否变化：source 或 fieldId 不同，含一方为 null；首发为 false。 */
function categorySourceChanged(
  published: ConfigSnapshot | null,
  draft: ConfigSnapshot,
): boolean {
  if (!published) {
    return false;
  }
  const before = published.list.category;
  const after = draft.list.category;
  if (!before && !after) {
    return false;
  }
  if (!before || !after) {
    return true;
  }
  return (
    before.source !== after.source ||
    (before.fieldId ?? null) !== (after.fieldId ?? null)
  );
}

function jsonEqual(a: unknown, b: unknown): boolean {
  if (a === b) {
    return true;
  }
  if (
    a === null ||
    b === null ||
    typeof a !== 'object' ||
    typeof b !== 'object'
  ) {
    return false;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      return false;
    }
    return a.every((item, index) => jsonEqual(item, b[index]));
  }
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  if (leftKeys.length !== rightKeys.length) {
    return false;
  }
  return leftKeys.every(
    (key) => Object.hasOwn(right, key) && jsonEqual(left[key], right[key]),
  );
}

/**
 * 流程配置相对当前正式版是否有变化：
 * 首发时草稿启用了流程视为有变化；已有正式版时比较整份 workflow。
 */
export function workflowChanged(
  published: ConfigSnapshot | null,
  draft: ConfigSnapshot,
): boolean {
  if (!published) {
    return draft.workflow.enabled;
  }
  return !jsonEqual(published.workflow, draft.workflow);
}

/** 组装 PublishPreview；ledger.draft 必须存在。 */
export function buildPublishPreview(
  ledger: LedgerFunction,
): PublishPreviewWithWorkflow {
  const draft = ledger.draft;
  if (!draft) {
    throw new Error('buildPublishPreview 需要草稿');
  }
  const published = currentSnapshotOf(ledger);
  return {
    currentVersionLabel:
      ledger.currentVersion === 0 ? '尚未发布' : `V${ledger.currentVersion}`,
    nextVersionLabel: `V${ledger.currentVersion + 1}`,
    categorySourceChanged: categorySourceChanged(published, draft),
    pendingDeleteFields: pendingDeleteFields(draft).map((field) => ({
      fieldId: field.id,
      name: field.name,
      impacts: pendingDeleteImpacts(draft, field.id),
    })),
    draftRev: ledger.draftRev,
    workflowChanged: workflowChanged(published, draft),
  };
}
