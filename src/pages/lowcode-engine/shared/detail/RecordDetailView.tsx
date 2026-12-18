import { App, Button, Modal, Space, Tag, theme } from 'antd';
import { type ReactNode, useState } from 'react';
import { displayStatus } from '../../engine/rules/displayStatus';
import type { DisplayCtx } from '../../engine/rules/fieldDisplay';
import { formatSystemValue } from '../../engine/rules/fieldDisplay';
import { isApprovalInvolved } from '../../engine/rules/workflow';
import { pendingOperationTagLabel } from '../../engine/rules/workflowOperations';
import { ledgerService } from '../../engine/service';
import type {
  RuntimeMeta,
  ServiceError,
  WorkflowDocRow,
} from '../../engine/serviceContract';
import { useDemoState } from '../../engine/store';
import type { ID, LedgerRecord, OptionSource } from '../../engine/types';
import FormRenderer from '../FormRenderer';
import { DASH } from '../format';
import { recordLabel } from '../recordLabel';
import ApprovalModal from '../workflow/ApprovalModal';
import { WORKFLOW_DOC_OP_LABELS } from '../workflow/docRow';
import { type RecordOpKey, recordOpLabel } from '../workflow/operations';
import ProgressView from '../workflow/ProgressView';
import StatusTag from '../workflow/StatusTag';

export interface RecordDetailViewProps {
  meta: RuntimeMeta;
  record: LedgerRecord;
  optionSources: OptionSource[];
  displayCtx: DisplayCtx;
  /** 当前用户在该记录上的待办任务 id（审批用）。 */
  todoTaskId: ID | null;
  /** 待生效操作（申请终止中 / 申请转办中）。 */
  pendingOperationKey: WorkflowDocRow['pendingOperationKey'] | null;
  /** 状态栏里的流程操作（不含「编辑」）。 */
  flowOps: RecordOpKey[];
  /** 表单上方提示（如选项来源加载失败，由外层传入重试按钮）。 */
  notice?: ReactNode;
  /** 流程操作后刷新记录与操作；进度弹窗也按它重新读取。 */
  refreshKey?: number;
  onChanged: () => void;
  onMetaReload?: () => void;
  /** 提交校验失败时带出字段错误，由外层切到编辑表单并定位。 */
  onRequestEdit: (errors?: Record<ID, string>) => void;
}

/**
 * 记录详情内容（UX7）：查看浮窗与 RecordPage 共用同一份内容样式。
 * 纯台账只展示只读表单，不显示状态栏和任何流程入口；
 * 台账+审批流保留状态栏（状态 / 当前节点 / 当前办理人）与流程操作（含「进度」）。
 */
export default function RecordDetailView({
  meta,
  record,
  optionSources,
  displayCtx,
  todoTaskId,
  pendingOperationKey,
  flowOps,
  notice,
  refreshKey,
  onChanged,
  onMetaReload,
  onRequestEdit,
}: RecordDetailViewProps) {
  const { message, modal } = App.useApp();
  const { token } = theme.useToken();
  const workflowInstances = useDemoState((state) => state.workflowInstances);
  const [approvalTarget, setApprovalTarget] = useState<{
    taskId: ID;
    ledgerName: string;
  } | null>(null);
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawSubmitting, setWithdrawSubmitting] = useState(false);

  const snapshot = meta.version.snapshot;
  const approvalInvolved = isApprovalInvolved(snapshot);
  const recordInstance = record.sys.workflowInstanceId
    ? (workflowInstances.find(
        (instance) => instance.id === record.sys.workflowInstanceId,
      ) ?? null)
    : null;

  const opLabel = (op: RecordOpKey): string => {
    if (!approvalInvolved) {
      return recordOpLabel(op);
    }
    const docOp =
      op === 'approvalRecord'
        ? 'progress'
        : (op as Exclude<RecordOpKey, 'approvalRecord'>);
    return WORKFLOW_DOC_OP_LABELS[docOp] ?? recordOpLabel(op);
  };

  const openApproval = () => {
    if (todoTaskId) {
      setApprovalTarget({ taskId: todoTaskId, ledgerName: snapshot.menu.name });
      return;
    }
    message.warning('该记录暂无待办任务');
    onChanged();
  };

  const handleSubmitRecord = () => {
    const label = recordLabel(record, snapshot, displayCtx);
    modal.confirm({
      title: '提交审批',
      content: label
        ? `确认提交「${label}」进入审批流程？`
        : '确认提交该记录进入审批流程？',
      okText: '确认提交',
      cancelText: '取消',
      onOk: async () => {
        try {
          await ledgerService.submitRecord({
            ledgerId: meta.ledger.id,
            recordId: record.id,
            terminal: 'web',
          });
          message.success('已提交审批');
          onChanged();
        } catch (failure) {
          const error = failure as ServiceError;
          if (error.code === 'VALIDATION') {
            const next: Record<ID, string> = {};
            for (const issue of error.issues ?? []) {
              if (issue.tab === 'form' && snapshot.form.fields[issue.target]) {
                next[issue.target] = issue.message;
              }
            }
            message.error(error.message);
            if (Object.keys(next).length > 0) {
              onRequestEdit(next);
            }
            return;
          }
          message.error(error.message);
          if (
            error.code === 'CONFLICT' ||
            error.code === 'FORBIDDEN' ||
            error.code === 'NOT_FOUND'
          ) {
            onMetaReload?.();
            onChanged();
          }
        }
      },
    });
  };

  const handleWithdrawConfirm = async () => {
    if (withdrawSubmitting) {
      return;
    }
    const instanceId = record.sys.workflowInstanceId;
    if (!instanceId) {
      message.error('流程实例不存在');
      setWithdrawOpen(false);
      onChanged();
      return;
    }
    setWithdrawSubmitting(true);
    try {
      await ledgerService.withdrawInstance({
        instanceId,
        terminal: 'web',
        comment: '',
      });
      message.success('已撤回');
      setWithdrawOpen(false);
      onChanged();
    } catch (failure) {
      const error = failure as ServiceError;
      message.error(error.message);
      setWithdrawOpen(false);
      if (error.code === 'FORBIDDEN') {
        onMetaReload?.();
      }
      onChanged();
    } finally {
      setWithdrawSubmitting(false);
    }
  };

  const handleOp = (op: RecordOpKey) => {
    switch (op) {
      case 'submit':
        handleSubmitRecord();
        break;
      case 'approve':
        openApproval();
        break;
      case 'approvalRecord':
        setTimelineOpen(true);
        break;
      case 'withdraw':
        setWithdrawOpen(true);
        break;
      default:
        break;
    }
  };

  return (
    <div>
      {approvalInvolved ? (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
            marginBottom: 12,
          }}
        >
          <Space size={16} wrap>
            <span>
              <span style={{ color: token.colorTextSecondary }}>状态：</span>
              <StatusTag
                status={record.sys.status}
                info={displayStatus(record, recordInstance, optionSources)}
                optionSources={optionSources}
                statusSourceId={snapshot.workflow.statusSourceId}
              />
            </span>
            <span>
              <span style={{ color: token.colorTextSecondary }}>
                当前节点：
              </span>
              {record.sys.taskNodeName ? record.sys.taskNodeName : DASH}
              {pendingOperationKey ? (
                <Tag color="processing" style={{ marginInlineStart: 4 }}>
                  {pendingOperationTagLabel(pendingOperationKey)}
                </Tag>
              ) : null}
            </span>
            <span>
              <span style={{ color: token.colorTextSecondary }}>
                当前办理人：
              </span>
              {formatSystemValue('taskAssignee', record, displayCtx)}
            </span>
          </Space>
          {flowOps.length > 0 ? (
            <Space size={8} wrap>
              {flowOps.map((op) => (
                <Button
                  key={op}
                  size="small"
                  type={op === 'approve' ? 'primary' : 'default'}
                  onClick={() => handleOp(op)}
                >
                  {opLabel(op)}
                </Button>
              ))}
            </Space>
          ) : null}
        </div>
      ) : null}
      {notice}
      <FormRenderer
        form={snapshot.form}
        mode="view"
        values={record.values}
        record={record}
        optionSources={optionSources}
        ctx={displayCtx}
      />
      <ApprovalModal
        open={approvalTarget !== null}
        taskId={approvalTarget?.taskId ?? null}
        ledgerName={approvalTarget?.ledgerName ?? snapshot.menu.name}
        terminal="web"
        onCancel={() => setApprovalTarget(null)}
        onDone={() => {
          setApprovalTarget(null);
          onChanged();
        }}
        onRefresh={() => {
          onMetaReload?.();
          onChanged();
        }}
      />
      {timelineOpen ? (
        <ProgressView
          open
          ledgerId={meta.ledger.id}
          recordId={record.id}
          terminal="web"
          refreshKey={refreshKey}
          onCancel={() => setTimelineOpen(false)}
        />
      ) : null}
      <Modal
        open={withdrawOpen}
        title="撤回流程"
        width={560}
        onCancel={() => {
          if (!withdrawSubmitting) {
            setWithdrawOpen(false);
          }
        }}
        mask={{ closable: false }}
        closable={!withdrawSubmitting}
        keyboard={!withdrawSubmitting}
        footer={
          <Space>
            <Button
              disabled={withdrawSubmitting}
              onClick={() => setWithdrawOpen(false)}
            >
              取消
            </Button>
            <Button
              type="primary"
              loading={withdrawSubmitting}
              onClick={() => void handleWithdrawConfirm()}
            >
              {withdrawSubmitting ? '处理中…' : '确认撤回'}
            </Button>
          </Space>
        }
      >
        <div>
          撤回后记录状态变为「已撤回」，可修改后重新提交。确定撤回该流程？
        </div>
      </Modal>
    </div>
  );
}
