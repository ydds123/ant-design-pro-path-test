/**
 * 记录可用操作（契约 v2.0，Q-通用说明第 3 节）：
 * 集中页、台账列表、APP 共用一套条件；能否操作只看内部阶段
 * WorkflowInstance.status，不看字典值。纯函数，不依赖 React 与 store。
 */
import type { WorkflowDocOp } from '../serviceContract';
import type { LedgerOpKey, WorkflowInstance } from '../types';

export type RecordStage = WorkflowInstance['status'] | null;

export interface DocOpsInput {
  /** 是否涉及审批 */
  involveApproval?: boolean;
  /** 内部阶段；null 表示从未提交（无实例） */
  stage: RecordStage;
  /** 记录在数据范围内 */
  inDataScope: boolean;
  /** 当前用户是创建人 */
  isCreator: boolean;
  /** 当前用户是发起人 */
  isInitiator: boolean;
  /** 有 pending 任务，且当前用户是办理人（或任务 openToAll） */
  hasPendingTask: boolean;
  /** 当前端已授权的按钮权限 */
  allowedOps: readonly LedgerOpKey[];
  /** 列表配置中启用的行操作；不传视为 view/edit/delete 均可 */
  configuredRowOps?: readonly ('view' | 'edit' | 'delete')[];
  /** v2.1：当前用户是流程参与人（发起人、办理人、转办接收人、被抄送人） */
  isParticipant?: boolean;
}

const EDITABLE_STAGES: ReadonlyArray<RecordStage> = [null, 'withdrawn', 'back'];

/** 可编辑、提交、删除的阶段：无实例、已撤回或退回发起人。 */
export function isEditableStage(stage: RecordStage): boolean {
  return EDITABLE_STAGES.includes(stage);
}

export function docOps(input: DocOpsInput): WorkflowDocOp[] {
  const involved = input.involveApproval !== false;
  const allowed = new Set<LedgerOpKey>(input.allowedOps);
  const configured = new Set(
    input.configuredRowOps ?? ['view', 'edit', 'delete'],
  );
  const isParticipant = input.isParticipant === true;
  const inScope = input.inDataScope;
  const ops: WorkflowDocOp[] = [];
  const editableStage = isEditableStage(input.stage);

  // 查看、进度：数据范围内且有对应按钮权限，或当前用户是流程参与人（只读）。
  if (
    (inScope && allowed.has('view') && configured.has('view')) ||
    isParticipant
  ) {
    ops.push('view');
  }
  if (
    inScope &&
    input.isCreator &&
    editableStage &&
    allowed.has('edit') &&
    configured.has('edit')
  ) {
    ops.push('edit');
  }
  if (
    involved &&
    inScope &&
    input.isCreator &&
    editableStage &&
    allowed.has('submit')
  ) {
    ops.push('submit');
  }
  // 审批：只看办理人身份（含 openToAll）和「审批」按钮权限，不看数据范围。
  if (involved && input.hasPendingTask && allowed.has('approve')) {
    ops.push('approve');
  }
  if (
    involved &&
    ((inScope && allowed.has('approvalRecord')) || isParticipant)
  ) {
    ops.push('progress');
  }
  if (
    involved &&
    inScope &&
    input.isInitiator &&
    input.stage === 'running' &&
    allowed.has('submit')
  ) {
    ops.push('withdraw');
  }
  if (
    inScope &&
    input.isCreator &&
    editableStage &&
    allowed.has('delete') &&
    configured.has('delete')
  ) {
    ops.push('delete');
  }
  return ops;
}
