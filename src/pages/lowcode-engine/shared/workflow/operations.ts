/**
 * 运行端记录操作按钮的可见性规则（P-通用说明决定 4、P05 第 2 节）。
 * 纯函数：状态 × 权限 × 是否办理人/发起人 → 应显示的行操作。
 * 页面只负责按结果渲染按钮。
 */
import { WORKFLOW_STATUS_OPTION_IDS } from '../../engine/constants';
import { recordWorkflowBlockMessage } from '../../engine/rules/dataScope';
import type { LedgerOpKey } from '../../engine/types';

export type RecordOpKey =
  | 'view'
  | 'submit'
  | 'approve'
  | 'approvalRecord'
  | 'withdraw'
  | 'edit'
  | 'delete';

export interface RecordOpContext {
  /** 正式版快照的 menu.involveApproval */
  involveApproval: boolean;
  /** 记录 sys.status（状态字典选项 id）；未涉及审批或「否 → 是」前的记录为 null */
  status: string | null;
  /** 当前用户在该端的可用操作（RuntimeMeta.allowedOps） */
  allowedOps: readonly LedgerOpKey[];
  /** 列表配置中启用的行操作；不传视为 view/edit/delete 均可 */
  configuredRowOps?: readonly ('view' | 'edit' | 'delete')[];
  /** 当前用户是否为本记录流程发起人（撤回用） */
  isInitiator?: boolean;
  /** 当前用户是否有本记录的待办任务（审批用） */
  hasTodo?: boolean;
  /**
   * 当前用户是否为本记录任一任务的办理人。
   * 保留入参用于展示语义；FX5 后服务端 getWorkflowDetail 要求 approvalRecord 按钮权限，
   * 因此「审批记录」目前只按 allowedOps 判断。
   */
  isAssignee?: boolean;
}

const SUBMITTABLE_STATUSES = new Set<string>([
  'draft',
  'back',
  'cancel',
  'withdrawn',
  WORKFLOW_STATUS_OPTION_IDS.draft,
  WORKFLOW_STATUS_OPTION_IDS.rejected,
  WORKFLOW_STATUS_OPTION_IDS.withdrawn,
]);

const RUNNING_STATUSES = new Set<string>([
  'waiting',
  'running',
  WORKFLOW_STATUS_OPTION_IDS.pending,
  WORKFLOW_STATUS_OPTION_IDS.processing,
]);

/** 「提交」可用的记录状态：null（含否→是）、草稿、已驳回、已撤回。 */
export function isSubmittableStatus(status: string | null): boolean {
  return status === null || SUBMITTABLE_STATUSES.has(status);
}

function isRunningStatus(status: string | null): boolean {
  return status !== null && RUNNING_STATUSES.has(status);
}

/** 审批中、已通过、已终止时不能普通编辑、删除、批量修改。 */
export function isEditBlockedStatus(status: string | null): boolean {
  return recordWorkflowBlockMessage(status) !== null;
}

/** 批量模式下记录不可勾选的原因；可勾选返回 null。 */
export function batchSelectBlockReason(status: string | null): string | null {
  return recordWorkflowBlockMessage(status);
}

/**
 * 行操作可见性（顺序固定）：
 * 查看 → 提交 → 审批 → 审批记录 → 撤回 → 编辑 → 删除。
 * 「审批记录」按服务口径需要「审批记录」按钮权限（FX5：getWorkflowDetail
 * 同时要求数据范围与审批记录按钮权限）。
 */
export function visibleRecordOps(ctx: RecordOpContext): RecordOpKey[] {
  const allowed = new Set<LedgerOpKey>(ctx.allowedOps);
  const configured = new Set(
    ctx.configuredRowOps ?? ['view', 'edit', 'delete'],
  );
  const blocked = isEditBlockedStatus(ctx.status);
  const ops: RecordOpKey[] = [];

  if (configured.has('view') && allowed.has('view')) {
    ops.push('view');
  }
  if (
    ctx.involveApproval &&
    allowed.has('submit') &&
    isSubmittableStatus(ctx.status)
  ) {
    ops.push('submit');
  }
  if (
    ctx.involveApproval &&
    allowed.has('approve') &&
    ctx.hasTodo === true &&
    isRunningStatus(ctx.status)
  ) {
    ops.push('approve');
  }
  if (ctx.involveApproval && allowed.has('approvalRecord')) {
    ops.push('approvalRecord');
  }
  if (
    ctx.involveApproval &&
    isRunningStatus(ctx.status) &&
    ctx.isInitiator === true
  ) {
    ops.push('withdraw');
  }
  if (configured.has('edit') && allowed.has('edit') && !blocked) {
    ops.push('edit');
  }
  if (configured.has('delete') && allowed.has('delete') && !blocked) {
    ops.push('delete');
  }
  return ops;
}

/** 记录状态是否允许普通编辑/删除/批量（供页面禁用勾选等复用）。 */
export function recordOpLabel(op: RecordOpKey): string {
  switch (op) {
    case 'view':
      return '查看';
    case 'submit':
      return '提交';
    case 'approve':
      return '审批';
    case 'approvalRecord':
      return '审批记录';
    case 'withdraw':
      return '撤回';
    case 'edit':
      return '编辑';
    case 'delete':
      return '删除';
  }
}
