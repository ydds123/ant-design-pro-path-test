import { useMemo } from 'react';
import { isApprovalInvolved } from '../../engine/rules/workflow';
import { ledgerService } from '../../engine/service';
import type {
  RuntimeMeta,
  WorkflowDocPage,
  WorkflowDocRow,
} from '../../engine/serviceContract';
import type { ID, LedgerRecord } from '../../engine/types';
import { useServiceRequest } from '../useServiceRequest';
import { docRowTaskId, recordOpFromDocOp } from '../workflow/docRow';
import { type RecordOpKey, visibleRecordOps } from '../workflow/operations';

export interface UseRecordDetailOpsParams {
  meta: RuntimeMeta;
  record: LedgerRecord | null;
  currentUserId: ID;
  /** 只在查看状态读取流程数据，避免新增/编辑弹窗发多余请求。 */
  enabled: boolean;
  refreshKey?: number;
}

export interface RecordDetailOpsState {
  docRow: WorkflowDocRow | null;
  todoItem: WorkflowDocRow | null;
  /** 当前用户在该记录上的待办任务 id；无待办为 null。 */
  todoTaskId: ID | null;
  pendingOperationKey: WorkflowDocRow['pendingOperationKey'] | null;
  /** 详情页可执行的操作（已去掉「查看」「删除」，顺序固定）。 */
  detailOps: RecordOpKey[];
  /** 台账+审批流时状态栏里的流程操作（不含底部按钮栏的「编辑」）。 */
  flowOps: RecordOpKey[];
  canEdit: boolean;
  reload: () => void;
}

/**
 * 记录详情的操作可见性（UX7）：
 * 纯台账只按记录状态与按钮权限判断（不含任何流程入口）；
 * 台账+审批流优先取集中页行上的可用操作，取不到时退回同一套规则。
 */
export function useRecordDetailOps({
  meta,
  record,
  currentUserId,
  enabled,
  refreshKey,
}: UseRecordDetailOpsParams): RecordDetailOpsState {
  const snapshot = meta.version.snapshot;
  const approvalInvolved = isApprovalInvolved(snapshot);
  const active = enabled && approvalInvolved;
  const docsReq = useServiceRequest<WorkflowDocPage | null>(
    () =>
      active
        ? ledgerService.listWorkflowDocs({
            tab: 'all',
            terminal: 'web',
            page: 1,
            pageSize: 1000,
          })
        : Promise.resolve(null),
    [active, currentUserId, refreshKey],
  );
  const todoReq = useServiceRequest<WorkflowDocPage | null>(
    () =>
      active
        ? ledgerService.listWorkflowDocs({
            tab: 'todo',
            terminal: 'web',
            page: 1,
            pageSize: 1000,
          })
        : Promise.resolve(null),
    [active, currentUserId, refreshKey],
  );
  const ledgerDocs = useMemo(
    () =>
      (docsReq.data?.rows ?? []).filter(
        (row) => row.ledgerId === meta.ledger.id,
      ),
    [docsReq.data, meta.ledger.id],
  );
  const todoItems = useMemo(
    () =>
      (todoReq.data?.rows ?? []).filter(
        (row) => row.ledgerId === meta.ledger.id,
      ),
    [todoReq.data, meta.ledger.id],
  );
  const docRow = useMemo(
    () =>
      record
        ? (ledgerDocs.find((row) => row.recordId === record.id) ?? null)
        : null,
    [ledgerDocs, record],
  );
  const todoItem = useMemo(
    () =>
      record
        ? (todoItems.find((row) => row.recordId === record.id) ?? null)
        : null,
    [todoItems, record],
  );
  const detailOps = useMemo<RecordOpKey[]>(() => {
    if (!record) {
      return [];
    }
    const hasTodo = Boolean(todoItem);
    const isAssignee =
      hasTodo || (record.sys.taskAssignee?.includes(currentUserId) ?? false);
    const raw: RecordOpKey[] =
      approvalInvolved && docRow
        ? docRow.ops.map(recordOpFromDocOp)
        : visibleRecordOps({
            involveApproval: approvalInvolved,
            status: record.sys.status,
            allowedOps: meta.allowedOps,
            isInitiator: record.sys.createBy === currentUserId,
            hasTodo,
            isAssignee,
          });
    return raw.filter((op) => op !== 'view' && op !== 'delete');
  }, [
    approvalInvolved,
    currentUserId,
    docRow,
    meta.allowedOps,
    record,
    todoItem,
  ]);
  return {
    docRow,
    todoItem,
    todoTaskId: todoItem ? docRowTaskId(todoItem) : null,
    pendingOperationKey: docRow?.pendingOperationKey ?? null,
    detailOps,
    flowOps: detailOps.filter((op) => op !== 'edit'),
    canEdit: detailOps.includes('edit'),
    reload: () => {
      docsReq.reload();
      todoReq.reload();
    },
  };
}
