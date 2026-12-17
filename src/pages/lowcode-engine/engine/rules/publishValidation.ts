/**
 * 发布校验（PRD 2.3「发布校验」、3.4、5.1、5.5）。
 * 依次收集保存校验、数据表、字段属性、列表列、APP 主标题、分类的发布问题，
 * 全部收集完再返回，不遇到第一条就停。
 */

import { WORKFLOW_STATUS_OPTION_IDS } from '../constants';
import type { ValidationIssue } from '../serviceContract';
import type {
  ConfigSnapshot,
  FieldRef,
  FormConfig,
  IconOption,
  ID,
  LedgerFunction,
  LedgerRecord,
  ListColumn,
  OptionSource,
  PlatformMenu,
  Post,
  SystemFieldKey,
  WorkflowInstance,
} from '../types';
import { categoryTightening, validateCategoryForPublish } from './category';
import {
  categoryConstraintsFor,
  findDepthConflicts,
  findDuplicateConflicts,
} from './categoryNodes';
import { validateDraftForSave } from './draftValidation';
import {
  APP_TITLE_MESSAGE,
  COLUMN_INVALID_MESSAGE,
} from './draftValidation.list';
import { validateWorkflowForPublish } from './draftValidation.workflow';
import { validateFormFieldsForPublish } from './fieldProps';
import { fieldName, LIST_COLUMN_MAX, refKey } from './listColumns';
import { validatePublishCompat } from './publishCompat';
import type { SelectSourceCtx } from './selectSource';

export interface PublishValidationInput {
  ledger: LedgerFunction;
  /** 待发布的草稿快照 */
  snapshot: ConfigSnapshot;
  /** 当前正式版快照，首发为 null */
  published: ConfigSnapshot | null;
  /** 本台账记录，供改版兼容检查（T10） */
  records?: LedgerRecord[];
  /** v2.0：流程实例，关闭审批时按内部阶段判断是否有未结束实例；不传时按旧状态值兜底 */
  instances?: WorkflowInstance[];
  menus: PlatformMenu[];
  ledgers: LedgerFunction[];
  icons: IconOption[];
  optionSources: OptionSource[];
  /** v2.0：岗位数据，供流程办理人校验；不传时跳过岗位存在性检查 */
  posts?: Post[];
  /**
   * 完整的选择器上下文。缺省时人员/部门/13 种业务来源只做来源级校验；
   * service 会传入字典、业务数据、人员、部门、角色（FX3 第 1 节）。
   */
  selectCtx?: SelectSourceCtx;
}

/** 数据表未就绪（PRD 2.3）。 */
export const TABLE_NOT_READY_MESSAGE = '数据表未就绪，请先完成建表';
/** 列表列数超限（PRD 3.4）。 */
export const COLUMN_COUNT_MESSAGE = '列表最多 30 列，请删除多余的列';
/** 列表没有任何展示列（自拟，依据 PRD 2.3）。 */
export const COLUMN_EMPTY_MESSAGE = '请至少添加一个展示列';
/** 原 APP 主标题失效（PRD 5.1 原文）。 */
export const APP_TITLE_LOST_MESSAGE = '原主标题已不可用，请另选一个 APP 主标题';
/** 分类收紧后的两项存量冲突提示（PRD 5.5 原文）。 */
export const CATEGORY_DEPTH_CONFLICT_MESSAGE =
  '下列分类超出新深度，请调整节点或撤回深度修改';
export const CATEGORY_DUPLICATE_CONFLICT_MESSAGE =
  '下列分类在同级重名，请修正重名或撤回规则修改';

const APPROVAL_CLOSURE_MESSAGE = (count: number): string =>
  `还有 ${count} 条记录在审批中或已退回，请处理完成后再关闭审批`;

/** 正式版涉及审批、草稿改成「否」时，还有未结束实例则拦截发布。 */
function approvalClosureIssues(
  input: PublishValidationInput,
): ValidationIssue[] {
  if (!input.published?.menu.involveApproval) {
    return [];
  }
  if (input.snapshot.menu.involveApproval) {
    return [];
  }
  const liveRecords = (input.records ?? []).filter(
    (record) => !record.deleted && record.ledgerId === input.ledger.id,
  );
  let count: number;
  if (input.instances) {
    // 只看内部阶段：最近一次实例为 running 或 back 视为未结束（Q-通用说明决定 1）。
    count = liveRecords.filter((record) => {
      let latest: WorkflowInstance | null = null;
      for (const instance of input.instances ?? []) {
        if (
          instance.ledgerId === input.ledger.id &&
          instance.recordId === record.id &&
          (latest === null || instance.startedAt >= latest.startedAt)
        ) {
          latest = instance;
        }
      }
      return latest?.status === 'running' || latest?.status === 'back';
    }).length;
  } else {
    count = liveRecords.filter(
      (record) =>
        record.sys.status === 'waiting' ||
        record.sys.status === 'back' ||
        record.sys.status === WORKFLOW_STATUS_OPTION_IDS.pending ||
        record.sys.status === WORKFLOW_STATUS_OPTION_IDS.processing ||
        record.sys.status === WORKFLOW_STATUS_OPTION_IDS.rejected,
    ).length;
  }
  if (count === 0) {
    return [];
  }
  return [
    {
      tab: 'menu',
      target: 'involveApproval',
      message: APPROVAL_CLOSURE_MESSAGE(count),
    },
  ];
}

function isSystemVersion(ref: FieldRef): boolean {
  return ref.kind === 'system' && ref.key === 'version';
}

/** 列的来源字段是否仍可展示：存在、未停用、未标记删除。 */
function isUsableTitleRef(ref: FieldRef, form: FormConfig): boolean {
  if (ref.kind === 'system') {
    return true;
  }
  const field = form.fields[ref.fieldId];
  return Boolean(field && !field.pendingDelete && field.status === 'enabled');
}

/** 列来源的问题（PRD 3.4、5.1）：停用或待删除的列不拦截。 */
function columnIssue(
  snapshot: ConfigSnapshot,
  column: ListColumn,
): ValidationIssue | null {
  const { ref } = column;
  if (ref.kind === 'system') {
    return null;
  }
  const field = snapshot.form.fields[ref.fieldId];
  if (!field) {
    return {
      tab: 'list',
      target: `column:${refKey(ref)}`,
      message: COLUMN_INVALID_MESSAGE,
    };
  }
  if (field.pendingDelete || field.status === 'disabled') {
    return null;
  }
  if (field.type === 'serialNo') {
    return null;
  }
  if (
    field.binding.kind !== 'column' ||
    field.binding.columnStatus !== 'ready'
  ) {
    return {
      tab: 'list',
      target: `column:${refKey(ref)}`,
      message: COLUMN_INVALID_MESSAGE,
    };
  }
  return null;
}

/** APP 主标题的问题（PRD 3.4、5.1）。 */
function appTitleIssue(input: PublishValidationInput): ValidationIssue | null {
  const { snapshot, published } = input;
  if (!snapshot.menu.supportApp) {
    return null;
  }
  const titles = snapshot.list.columns.filter(
    (column) =>
      column.appStyle === 'title' &&
      !isSystemVersion(column.ref) &&
      isUsableTitleRef(column.ref, snapshot.form),
  );
  if (titles.length > 1) {
    return { tab: 'list', target: 'list.appTitle', message: APP_TITLE_MESSAGE };
  }
  if (titles.length === 1) {
    return null;
  }

  // 没有有效主标题：正式版的主标题列若已删除或失效，用 5.1 的专门文案。
  const previousTitle = published?.list.columns.find(
    (column) => column.appStyle === 'title' && !isSystemVersion(column.ref),
  );
  if (previousTitle) {
    const stillInDraft = snapshot.list.columns.some(
      (column) => refKey(column.ref) === refKey(previousTitle.ref),
    );
    if (!stillInDraft || !isUsableTitleRef(previousTitle.ref, snapshot.form)) {
      return {
        tab: 'list',
        target: 'list.appTitle',
        message: APP_TITLE_LOST_MESSAGE,
      };
    }
  }
  return { tab: 'list', target: 'list.appTitle', message: APP_TITLE_MESSAGE };
}

function conflictText(items: Array<{ nodeId: ID; path: string }>): string {
  return items.map((item) => `${item.path}（${item.nodeId}）`).join('；');
}

/** 自定义分类收紧后与存量节点冲突（PRD 5.5「异常」）。 */
function categoryConflictIssues(
  input: PublishValidationInput,
): ValidationIssue[] {
  const { snapshot, published } = input;
  const tightening = categoryTightening(
    published?.list.category ?? null,
    snapshot.list.category,
  );
  if (!tightening.depth && !tightening.duplicate) {
    return [];
  }
  const category = snapshot.list.category;
  if (category?.source !== 'custom' || !category.fieldId) {
    return [];
  }
  const field = snapshot.form.fields[category.fieldId];
  if (!field || field.type !== 'categoryTree') {
    return [];
  }
  const constraints = categoryConstraintsFor(snapshot, category.fieldId);
  const issues: ValidationIssue[] = [];
  if (tightening.depth) {
    const conflicts = findDepthConflicts(field.nodes, constraints);
    if (conflicts.length > 0) {
      issues.push({
        tab: 'list',
        target: 'list.category',
        message: `${CATEGORY_DEPTH_CONFLICT_MESSAGE}：${conflictText(conflicts)}`,
      });
    }
  }
  if (tightening.duplicate) {
    const conflicts = findDuplicateConflicts(field.nodes);
    if (conflicts.length > 0) {
      issues.push({
        tab: 'list',
        target: 'list.category',
        message: `${CATEGORY_DUPLICATE_CONFLICT_MESSAGE}：${conflictText(conflicts)}`,
      });
    }
  }
  return issues;
}

/** 发布校验入口：收集全部问题后返回。 */
export function validateForPublish(
  input: PublishValidationInput,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  // 1. 草稿保存校验（菜单、表单、列表三部分的保存校验）。
  issues.push(
    ...validateDraftForSave({
      snapshot: input.snapshot,
      ledgerId: input.ledger.id,
      menus: input.menus,
      ledgers: input.ledgers,
      icons: input.icons,
    }),
  );

  // 2. 数据表就绪。
  if (input.ledger.tableStatus !== 'ready') {
    issues.push({
      tab: 'menu',
      target: 'table',
      message: TABLE_NOT_READY_MESSAGE,
    });
  }

  // 3. 字段属性（含 T05 的发布提醒）。
  issues.push(
    ...validateFormFieldsForPublish(
      input.snapshot,
      input.optionSources,
      input.selectCtx,
    ),
  );

  // 4. 列表列（PRD 3.4、5.1）。
  const columns = input.snapshot.list.columns;
  if (columns.length > LIST_COLUMN_MAX) {
    issues.push({
      tab: 'list',
      target: 'list.columns',
      message: COLUMN_COUNT_MESSAGE,
    });
  }
  if (columns.length === 0) {
    issues.push({
      tab: 'list',
      target: 'list.columns',
      message: COLUMN_EMPTY_MESSAGE,
    });
  }
  for (const column of columns) {
    const issue = columnIssue(input.snapshot, column);
    if (issue) {
      issues.push(issue);
    }
  }

  // 5. APP 主标题（启用 APP 时）。
  const titleIssue = appTitleIssue(input);
  if (titleIssue) {
    issues.push(titleIssue);
  }

  // 6. 默认排序失效不拦截，发布写入时按 normalizeSort 回退。

  // 7. 分类（PRD 5.5）。
  issues.push(
    ...validateCategoryForPublish(input.snapshot, input.optionSources),
  );
  issues.push(...categoryConflictIssues(input));

  // 8. 字段改版兼容（PRD 5.1、VR-06）。
  issues.push(
    ...validatePublishCompat(
      input.snapshot,
      input.published,
      input.records ?? [],
    ),
  );

  // 9. 流程与审批（v2.0）：结构、字段引用、字典选项与平台实体存在性。
  issues.push(
    ...validateWorkflowForPublish(input.snapshot, {
      optionSources: input.optionSources,
      users: input.selectCtx?.users,
      depts: input.selectCtx?.depts,
      roles: input.selectCtx?.roles,
      posts: input.posts,
    }),
  );

  // 10. 关闭审批时仍有审批中或已退回的记录（v1.4、FX5）。
  issues.push(...approvalClosureIssues(input));

  return issues;
}

const TAB_LABEL: Record<NonNullable<ValidationIssue['tab']>, string> = {
  menu: '菜单配置',
  form: '表单与字段配置',
  list: '页面与列表配置',
  workflow: '流程与审批配置',
};

const MENU_TARGETS = new Set([
  'webParentId',
  'appParentId',
  'name',
  'webIcon',
  'appIcon',
  'involveApproval',
]);

/** 把 `f:<id>` / `sys:<key>` 还原成 FieldRef。 */
function parseRefKey(key: string): FieldRef | null {
  if (key.startsWith('f:')) {
    return { kind: 'field', fieldId: key.slice(2) };
  }
  if (key.startsWith('sys:')) {
    return {
      kind: 'system',
      key: key.slice(4) as SystemFieldKey,
    };
  }
  return null;
}

/**
 * 问题清单里的配置项名称（PRD 3.5「{配置项}：{原因}」）。
 * target 优先级：列 → 固定配置项 → 字段 / 分组 → 菜单项 → 页签名。
 */
export function issueLabel(
  issue: ValidationIssue,
  snapshot: ConfigSnapshot,
): string {
  const { target } = issue;
  if (target.startsWith('column:')) {
    const ref = parseRefKey(target.slice('column:'.length));
    if (ref) {
      return `列表列 · ${fieldName(ref, snapshot.form)}`;
    }
  }
  switch (target) {
    case 'list.columns':
      return '列与显示';
    case 'list.appTitle':
      return 'APP 列表样式';
    case 'list.category':
      return '分类树';
    case 'table':
      return '数据表';
    default:
      break;
  }
  const field = snapshot.form.fields[target];
  if (field) {
    return field.name;
  }
  const group = snapshot.form.canvas.find(
    (node) => node.kind === 'group' && node.id === target,
  );
  if (group && group.kind === 'group') {
    return group.name;
  }
  if (MENU_TARGETS.has(target)) {
    return '菜单配置';
  }
  return issue.tab ? TAB_LABEL[issue.tab] : target;
}
