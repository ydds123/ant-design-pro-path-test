import type { ModalProps } from 'antd';
import { operationEffectEnabled } from '../../engine/rules/workflowOperations';
import ApprovalConfirm from './ApprovalConfirm';
import BackDialog from './BackDialog';
import TerminateDialog from './TerminateDialog';
import TransferDialog from './TransferDialog';
import type { UseApprovalTaskResult } from './useApprovalTask';

export interface ApprovalActionDialogsProps {
  task: UseApprovalTaskResult;
  getContainer?: ModalProps['getContainer'];
}

/**
 * 审批确认与退回 / 终止 / 转办子弹窗（Web 审批弹窗与 APP 审批页共用）：
 * 弹窗内容与动作成功的回调都来自 useApprovalTask，APP 传入手机外框容器。
 */
export default function ApprovalActionDialogs({
  task,
  getContainer,
}: ApprovalActionDialogsProps) {
  const { approval, permission, currentRecord, terminal } = task;
  if (!approval || !permission || !currentRecord) {
    return null;
  }
  return (
    <>
      <ApprovalConfirm
        open={task.confirmOpen}
        taskId={approval.task.id}
        approval={approval}
        values={task.approveValues}
        baseRev={currentRecord.rev}
        terminal={terminal}
        getContainer={getContainer}
        onCancel={() => task.setConfirmOpen(false)}
        onDone={(record) => task.finishAction(record, 'approve')}
        onRefresh={task.confirmRefresh}
        onClose={task.confirmClose}
        onFieldIssues={task.handleConfirmFieldIssues}
      />
      <BackDialog
        open={task.opDialog === 'back'}
        taskId={approval.task.id}
        terminal={terminal}
        backTargets={approval.backTargets}
        defaultTargetId={approval.defaultBackTargetId}
        lockedTargetId={
          approval.pendingOperation
            ? approval.pendingOperation.fromNodeId
            : undefined
        }
        getContainer={getContainer}
        onCancel={() => task.setOpDialog(null)}
        onDone={(record) => task.finishAction(record, 'back')}
        onRefresh={task.confirmRefresh}
        onClose={task.confirmClose}
      />
      <TerminateDialog
        open={task.opDialog === 'terminate'}
        taskId={approval.task.id}
        terminal={terminal}
        effectAfter={operationEffectEnabled(approval.operations, 'terminate')}
        getContainer={getContainer}
        onCancel={() => task.setOpDialog(null)}
        onDone={(record) => task.finishAction(record, 'terminate')}
        onRefresh={task.confirmRefresh}
        onClose={task.confirmClose}
      />
      <TransferDialog
        open={task.opDialog === 'transfer'}
        taskId={approval.task.id}
        terminal={terminal}
        effectAfter={operationEffectEnabled(approval.operations, 'transfer')}
        getContainer={getContainer}
        onCancel={() => task.setOpDialog(null)}
        onDone={(record) => task.finishAction(record, 'transfer')}
        onRefresh={task.confirmRefresh}
        onClose={task.confirmClose}
      />
    </>
  );
}
