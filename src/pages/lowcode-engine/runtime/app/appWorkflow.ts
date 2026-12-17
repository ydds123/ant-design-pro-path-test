/**
 * APP 运行端审批相关的纯函数（P06）：
 * 待办卡片展示、详情底部操作栏可见性、卡片行操作限制、筛选条件组装。
 * 不依赖 React 与 DOM，便于单元测试。
 */

import type { DisplayCtx } from '../../engine/rules/fieldDisplay';
import {
  formatFieldValue,
  formatSystemValue,
} from '../../engine/rules/fieldDisplay';
import {
  fieldName,
  isColumnSourceValid,
  refKey,
} from '../../engine/rules/listColumns';
import type {
  FlowRecordRow,
  NodeCandidatePage,
  WorkflowDocQuery,
  WorkflowDocRow,
  WorkflowDocTab,
} from '../../engine/serviceContract';
import type {
  ConfigSnapshot,
  DateTimeStr,
  FieldRef,
  ID,
  LedgerRecord,
  User,
} from '../../engine/types';
import { type FilterSpec, filterSpecOf } from '../../shared/filters/filterSpec';
import { DASH, fmtDateTime } from '../../shared/format';
import {
  type RecordOpContext,
  type RecordOpKey,
  visibleRecordOps,
} from '../../shared/workflow/operations';
import type { StatusTagInfo } from '../../shared/workflow/status';

/** APP 筛选抽屉的字段条件（按正式列表列序，只保留有筛选控件的列）。 */
export interface AppFilterEntryModel {
  key: string;
  spec: FilterSpec;
}

export function buildAppFilterEntries(
  snapshot: ConfigSnapshot,
): AppFilterEntryModel[] {
  return snapshot.list.columns
    .filter((column) => column.filterable)
    .map((column) => ({
      key: refKey(column.ref),
      spec: filterSpecOf(column.ref, snapshot.form),
    }))
    .filter((entry) => entry.spec.kind !== 'none');
}

/** APP 详情底部固定操作栏展示的流程操作（顺序沿用 visibleRecordOps）。 */
export type AppDetailOpKey =
  | 'submit'
  | 'approve'
  | 'approvalRecord'
  | 'withdraw';

const DETAIL_OPS = new Set<RecordOpKey>([
  'submit',
  'approve',
  'approvalRecord',
  'withdraw',
]);

export function appDetailOps(ctx: RecordOpContext): AppDetailOpKey[] {
  return visibleRecordOps(ctx).filter((op): op is AppDetailOpKey =>
    DETAIL_OPS.has(op),
  );
}

/** APP 卡片「更多操作」里的编辑、删除入口（审批中/已办结时不显示）。 */
export function appCardRecordOps(ctx: RecordOpContext): {
  edit: boolean;
  delete: boolean;
} {
  const ops = visibleRecordOps(ctx);
  return {
    edit: ops.includes('edit'),
    delete: ops.includes('delete'),
  };
}

/** 卡片副标题是否为流程状态系统字段（用 StatusTag 渲染）。 */
export function isStatusColumnRef(ref: FieldRef): boolean {
  return ref.kind === 'system' && ref.key === 'status';
}

// ============================================================
// Q05：任务列表、审批进度
// ============================================================

export const APP_WORKFLOW_TABS: Array<{ key: WorkflowDocTab; label: string }> =
  [
    { key: 'draft', label: '我的暂存' },
    { key: 'started', label: '我发起的' },
    { key: 'todo', label: '我的待办' },
    { key: 'done', label: '我的已办' },
    { key: 'all', label: '全部' },
  ];

const WORKFLOW_TAB_KEYS = new Set<WorkflowDocTab>(
  APP_WORKFLOW_TABS.map((tab) => tab.key),
);

/** `?tab=` 参数规范化：缺省或非法值回到「我的待办」。 */
export function normalizeWorkflowTab(
  raw: string | null | undefined,
): WorkflowDocTab {
  if (raw && WORKFLOW_TAB_KEYS.has(raw as WorkflowDocTab)) {
    return raw as WorkflowDocTab;
  }
  return 'todo';
}

export interface AppWorkflowFilters {
  keyword: string;
  initiatorId?: ID;
  nodeName?: string;
  statusOptionIds: ID[];
}

export const EMPTY_APP_WORKFLOW_FILTERS: AppWorkflowFilters = {
  keyword: '',
  statusOptionIds: [],
};

export interface BuildAppWorkflowDocQueryInput {
  tab: WorkflowDocTab;
  page: number;
  pageSize: number;
  filters: AppWorkflowFilters;
}

/** APP 任务列表请求参数：terminal 固定为 app，筛选字段同 Web 查询区。 */
export function buildAppWorkflowDocQuery({
  tab,
  page,
  pageSize,
  filters,
}: BuildAppWorkflowDocQueryInput): WorkflowDocQuery {
  const keyword = filters.keyword.trim();
  return {
    tab,
    terminal: 'app',
    keyword: keyword.length > 0 ? keyword : undefined,
    initiatorIds: filters.initiatorId ? [filters.initiatorId] : undefined,
    nodeNames: filters.nodeName ? [filters.nodeName] : undefined,
    statusOptionIds:
      filters.statusOptionIds.length > 0
        ? [...filters.statusOptionIds]
        : undefined,
    page,
    pageSize,
  };
}

export interface AppCardField {
  key: string;
  label: string;
  value: string;
  /** 状态列用 StatusTag 渲染时的字典项信息 */
  status?: StatusTagInfo | null;
}

function fallbackCardFields(row: WorkflowDocRow): AppCardField[] {
  return [
    { key: 'code', label: '单据编号', value: row.code ?? DASH },
    { key: 'initiator', label: '发起人', value: row.initiatorName || DASH },
    { key: 'dept', label: '所属部门', value: row.deptName || DASH },
    { key: 'updatedAt', label: '更新时间', value: fmtDateTime(row.updatedAt) },
  ];
}

function statusInfoOf(row: WorkflowDocRow): StatusTagInfo | null {
  return row.status
    ? { label: row.status.label, color: row.status.color }
    : null;
}

/** 没有完整记录值时，尽量用文档行里已有的值回显配置列。 */
function cardColumnValueFromRow(
  column: ConfigSnapshot['list']['columns'][number],
  row: WorkflowDocRow,
  snapshot: ConfigSnapshot | null,
  ctx: DisplayCtx | null,
): AppCardField {
  const key = refKey(column.ref);
  const label = snapshot ? fieldName(column.ref, snapshot.form) : key;
  if (column.ref.kind === 'system' && column.ref.key === 'status') {
    return {
      key,
      label,
      value: row.status?.label ?? DASH,
      status: statusInfoOf(row),
    };
  }
  if (column.ref.kind === 'system') {
    if (column.ref.key === 'taskNodeName') {
      return { key, label, value: row.currentNodeName ?? DASH };
    }
    if (column.ref.key === 'updateTime') {
      return { key, label, value: fmtDateTime(row.updatedAt) };
    }
    if (column.ref.key === 'createTime') {
      return {
        key,
        label,
        value: row.startedAt ? fmtDateTime(row.startedAt) : DASH,
      };
    }
    return { key, label, value: DASH };
  }
  const fieldId = column.ref.fieldId;
  if (snapshot) {
    const { document } = snapshot.workflow;
    if (document.titleFieldId === fieldId) {
      return { key, label, value: row.title || DASH };
    }
    if (document.codeFieldId === fieldId) {
      return { key, label, value: row.code ?? DASH };
    }
    if (document.deptFieldId === fieldId) {
      return { key, label, value: row.deptName || DASH };
    }
  }
  void ctx;
  return { key, label, value: DASH };
}

export interface WorkflowCardFieldsInput {
  row: WorkflowDocRow;
  snapshot: ConfigSnapshot | null;
  record: LedgerRecord | null;
  ctx: DisplayCtx | null;
}

/**
 * 任务卡片字段（Q-通用说明第 5 节、Q4-Q5 评审 Q05-1）：
 * 取该台账列表配置里 APP 端（appStyle 不是 hidden）的前 4 列，
 * 排除主标题列（appStyle === 'title'）和「状态」列（右上角标签已显示）；
 * 没有可用列时回退为「单据编号、发起人、所属部门、更新时间」。
 */
export function workflowCardFields({
  row,
  snapshot,
  record,
  ctx,
}: WorkflowCardFieldsInput): AppCardField[] {
  if (!snapshot) {
    return fallbackCardFields(row);
  }
  const columns = snapshot.list.columns
    .filter(
      (column) =>
        column.appStyle !== 'hidden' &&
        column.appStyle !== 'title' &&
        !(column.ref.kind === 'system' && column.ref.key === 'status') &&
        isColumnSourceValid(column.ref, snapshot.form),
    )
    .slice(0, 4);
  if (columns.length === 0) {
    return fallbackCardFields(row);
  }
  return columns.map((column) => {
    const key = refKey(column.ref);
    const label = fieldName(column.ref, snapshot.form);
    if (column.ref.kind === 'system' && column.ref.key === 'status') {
      return {
        key,
        label,
        value: row.status?.label ?? DASH,
        status: statusInfoOf(row),
      };
    }
    if (!record || !ctx) {
      return cardColumnValueFromRow(column, row, snapshot, ctx);
    }
    try {
      if (column.ref.kind === 'system') {
        return {
          key,
          label,
          value: formatSystemValue(column.ref.key, record, ctx) || DASH,
        };
      }
      const field = snapshot.form.fields[column.ref.fieldId];
      if (!field) {
        return { key, label, value: DASH };
      }
      return {
        key,
        label,
        value: formatFieldValue(field, record.values[field.id], ctx) || DASH,
      };
    } catch {
      return cardColumnValueFromRow(column, row, snapshot, ctx);
    }
  });
}

export type CandidateRow = NodeCandidatePage['rows'][number];

/** 可参与审批人员追加下一页时按 userId 去重（服务端已去重，客户端再兜底）。 */
export function mergeCandidateRows(
  existing: CandidateRow[],
  incoming: CandidateRow[],
): CandidateRow[] {
  const seen = new Set<ID>(existing.map((item) => item.userId));
  const next = existing.slice();
  for (const row of incoming) {
    if (!seen.has(row.userId)) {
      seen.add(row.userId);
      next.push(row);
    }
  }
  return next;
}

export const APP_NODE_STATE_LABELS = {
  done: '已完成',
  active: '办理中',
  pending: '待办理',
  skipped: '未经过',
} as const;

/** 审批方式文案：任意一人通过 / 按比例 x%。 */
export function appNodeModeLabel(modeLabel: string | null): string {
  if (!modeLabel) {
    return DASH;
  }
  if (modeLabel.startsWith('比例 ')) {
    return `按${modeLabel}`;
  }
  return modeLabel;
}

/** 签字图片内容哈希，用于列表渲染时的稳定 key。 */
export function signatureKeyOf(userId: ID, image: string): string {
  let hash = 0;
  for (let index = 0; index < image.length; index += 1) {
    hash = (hash * 31 + image.charCodeAt(index)) | 0;
  }
  return `${userId}:${image.length}:${hash}`;
}

/** 该节点流转记录里的签字图片（按出现顺序）。 */
export function nodeSignaturesOf(
  records: FlowRecordRow[],
  nodeName: string,
): Array<{ userId: ID; image: string }> {
  const result: Array<{ userId: ID; image: string }> = [];
  const seen = new Set<string>();
  for (const record of records) {
    if (record.nodeName !== nodeName) {
      continue;
    }
    for (const signature of record.signatures) {
      const key = signatureKeyOf(signature.userId, signature.image);
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      result.push({ userId: signature.userId, image: signature.image });
    }
  }
  return result;
}

/** 可参与审批人员面板每批加载条数（与 APP 台账每批 10 条一致）。 */
export const APP_CANDIDATE_PAGE_SIZE = 10;

/** 姓氏圆标取名字第一个字符；空名回退「?」。 */
export function surnameOf(name: string): string {
  const trimmed = name.trim();
  return trimmed.length > 0 ? Array.from(trimmed)[0] : '?';
}

/** 姓氏圆标色板：使用 antd 预设色 key，由组件从 theme token 取值。 */
const AVATAR_COLORS = [
  'blue',
  'purple',
  'cyan',
  'orange',
  'magenta',
  'geekblue',
] as const;
export const AVATAR_PALETTE = AVATAR_COLORS;

/** 部门 · 岗位 文案（岗位多个时用「 / 」分隔）。 */
export function candidateSubtitle(
  deptName: string,
  postNames: string[],
): string {
  const posts = postNames.join(' / ');
  if (deptName && posts) {
    return `${deptName} · ${posts}`;
  }
  return deptName || posts || DASH;
}

export interface TodoCardInput {
  ledgerName: string;
  recordLabel: string;
  task: { nodeName: string };
  instance: { startedBy: ID; startedAt: DateTimeStr };
}

export interface TodoCardView {
  ledgerName: string;
  recordLabel: string;
  nodeName: string;
  initiatorName: string;
  submittedAt: string;
}

/** 待办卡片展示字段：台账名、记录摘要、当前节点、发起人、提交时间。 */
export function todoCardView(item: TodoCardInput, users: User[]): TodoCardView {
  const initiator = users.find((user) => user.id === item.instance.startedBy);
  return {
    ledgerName: item.ledgerName,
    recordLabel: item.recordLabel,
    nodeName: item.task.nodeName || DASH,
    initiatorName: initiator?.name ?? DASH,
    submittedAt: fmtDateTime(item.instance.startedAt),
  };
}
