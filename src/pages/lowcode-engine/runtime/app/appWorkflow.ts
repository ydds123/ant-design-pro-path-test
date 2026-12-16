/**
 * APP 运行端审批相关的纯函数（P06）：
 * 待办卡片展示、详情底部操作栏可见性、卡片行操作限制、筛选条件组装。
 * 不依赖 React 与 DOM，便于单元测试。
 */
import { refKey } from '../../engine/rules/listColumns';
import type {
  ConfigSnapshot,
  DateTimeStr,
  FieldRef,
  ID,
  User,
} from '../../engine/types';
import { type FilterSpec, filterSpecOf } from '../../shared/filters/filterSpec';
import { DASH, fmtDateTime } from '../../shared/format';
import {
  type RecordOpContext,
  type RecordOpKey,
  visibleRecordOps,
} from '../../shared/workflow/operations';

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
