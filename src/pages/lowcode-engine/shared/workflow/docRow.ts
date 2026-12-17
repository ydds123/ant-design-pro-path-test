/**
 * 集中页行数据（WorkflowDocRow）的附加字段读取。
 * Q04 需要打开审批弹窗（taskId）、撤回（instanceId）与打开台账抽屉/详情（ledgerCode），
 * 契约 WorkflowDocRow 暂未声明这三项；Q03 服务在行对象上以附加属性返回，
 * 这里用交叉类型收窄读取，避免 `as any`。
 */
import type {
  WorkflowDocOp,
  WorkflowDocRow,
} from '../../engine/serviceContract';
import type { ID } from '../../engine/types';

export const WORKFLOW_DOC_OP_LABELS: Record<WorkflowDocOp, string> = {
  view: '查看',
  edit: '编辑',
  submit: '提交',
  approve: '审批',
  progress: '进度',
  withdraw: '撤回',
  delete: '删除',
};

type WorkflowDocRowWithExtras = WorkflowDocRow & {
  taskId?: unknown;
  instanceId?: unknown;
  ledgerCode?: unknown;
};

function extrasOf(row: WorkflowDocRow): WorkflowDocRowWithExtras {
  return row as WorkflowDocRowWithExtras;
}

function stringOrNull(value: unknown): ID | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

/** 当前用户在该记录上的待办任务 id；无待办时为 null。 */
export function docRowTaskId(row: WorkflowDocRow): ID | null {
  return stringOrNull(extrasOf(row).taskId);
}

/** 记录最近一次流程实例 id；从未提交时为 null。 */
export function docRowInstanceId(row: WorkflowDocRow): ID | null {
  return stringOrNull(extrasOf(row).instanceId);
}

/** 台账功能编码（如 LDG0004）；用于读取运行元信息与打开详情路由。 */
export function docRowLedgerCode(row: WorkflowDocRow): string | null {
  return stringOrNull(extrasOf(row).ledgerCode);
}

/** 把集中页行操作映射到运行端记录操作键（progress → approvalRecord 复用打开进度弹窗）。 */
export function recordOpFromDocOp(
  op: WorkflowDocOp,
):
  | 'view'
  | 'edit'
  | 'submit'
  | 'approve'
  | 'approvalRecord'
  | 'withdraw'
  | 'delete' {
  return op === 'progress' ? 'approvalRecord' : op;
}
