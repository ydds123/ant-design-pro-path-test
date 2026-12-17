import { DeleteOutlined } from '@ant-design/icons';
import { App, Button, Space, Tooltip } from 'antd';
import { useState } from 'react';
import { ledgerService } from '../../engine/service';
import type {
  ServiceError,
  WorkflowDocRow,
} from '../../engine/serviceContract';
import type { ID, Terminal } from '../../engine/types';
import ApprovalModal from '../workflow/ApprovalModal';
import { WORKFLOW_DOC_OP_LABELS } from '../workflow/docRow';
import ProgressView from '../workflow/ProgressView';

export interface WorkflowRowActionsProps {
  row: WorkflowDocRow;
  terminal?: Terminal;
  /** 查看、编辑、提交由页面提供；审批、进度、撤回确认、删除确认由本组件处理 */
  onView?: (row: WorkflowDocRow) => void;
  onEdit?: (row: WorkflowDocRow) => void;
  onSubmit?: (row: WorkflowDocRow) => void;
  /** 审批/撤回/删除等操作完成或失败后的列表刷新 */
  onChanged?: () => void;
  /** 删除成功后回调（如页码回退） */
  onDeleted?: (row: WorkflowDocRow) => void;
  /** 权限或入口失效时重新读取台账元信息 */
  onMetaReload?: () => void;
}

/**
 * 按服务端算好的 row.ops 渲染行操作：
 * 审批打开审批弹窗、进度打开审批进度、撤回与删除有二次确认；
 * 沿用流程审批集中页既有实现，集中页与台账内审批列表共用。
 */
export default function WorkflowRowActions({
  row,
  terminal = 'web',
  onView,
  onEdit,
  onSubmit,
  onChanged,
  onDeleted,
  onMetaReload,
}: WorkflowRowActionsProps) {
  const { message, modal } = App.useApp();
  const [approvalTarget, setApprovalTarget] = useState<{
    taskId: ID;
    ledgerName: string;
  } | null>(null);
  const [progressTarget, setProgressTarget] = useState<{
    ledgerId: ID;
    recordId: ID;
  } | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const refresh = () => {
    setRefreshKey((value) => value + 1);
    onChanged?.();
  };

  const handleApprove = () => {
    if (!row.taskId) {
      message.warning('该记录暂无待办任务');
      onChanged?.();
      return;
    }
    setApprovalTarget({ taskId: row.taskId, ledgerName: row.ledgerName });
  };

  const handleProgress = () => {
    setProgressTarget({
      ledgerId: row.ledgerId,
      recordId: row.recordId,
    });
  };

  const handleWithdraw = () => {
    if (!row.instanceId) {
      message.error('流程实例不存在');
      onChanged?.();
      return;
    }
    const instanceId = row.instanceId;
    modal.confirm({
      title: '撤回流程',
      content:
        '撤回后记录状态变为「已撤回」，可修改后重新提交。确定撤回该流程？',
      okText: '确认撤回',
      cancelText: '取消',
      onOk: async () => {
        try {
          await ledgerService.withdrawInstance({
            instanceId,
            terminal,
            comment: '',
          });
          message.success('已撤回');
          refresh();
        } catch (failure) {
          message.error((failure as ServiceError).message);
          refresh();
        }
      },
    });
  };

  const handleDelete = () => {
    modal.confirm({
      title: '删除记录',
      content: '确定删除这条记录？删除后，本记录及其明细将退出业务查询。',
      okText: '删除',
      cancelText: '取消',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await ledgerService.deleteRecord(row.ledgerId, row.recordId);
          message.success('删除成功');
          onDeleted?.(row);
          refresh();
        } catch (failure) {
          const error = failure as ServiceError;
          message.error(error.message);
          if (error.code === 'FORBIDDEN') {
            onMetaReload?.();
            refresh();
          } else if (error.code === 'NOT_FOUND') {
            refresh();
          }
        }
      },
    });
  };

  const handleOp = (op: WorkflowDocRow['ops'][number]) => {
    switch (op) {
      case 'view':
        onView?.(row);
        break;
      case 'edit':
        onEdit?.(row);
        break;
      case 'submit':
        onSubmit?.(row);
        break;
      case 'approve':
        handleApprove();
        break;
      case 'progress':
        handleProgress();
        break;
      case 'withdraw':
        handleWithdraw();
        break;
      case 'delete':
        handleDelete();
        break;
    }
  };

  return (
    <>
      <Space size={0} wrap>
        {row.ops.map((op) =>
          op === 'delete' ? (
            <Tooltip key={op} title="删除">
              <Button
                type="text"
                size="small"
                danger
                icon={<DeleteOutlined />}
                aria-label="删除"
                style={{ paddingInline: 4 }}
                onClick={() => handleOp(op)}
              />
            </Tooltip>
          ) : (
            <Button
              key={op}
              type="link"
              size="small"
              style={{ paddingInline: 4 }}
              onClick={() => handleOp(op)}
            >
              {WORKFLOW_DOC_OP_LABELS[op]}
            </Button>
          ),
        )}
      </Space>
      <ApprovalModal
        open={approvalTarget !== null}
        taskId={approvalTarget?.taskId ?? null}
        ledgerName={approvalTarget?.ledgerName ?? row.ledgerName}
        terminal={terminal}
        onCancel={() => setApprovalTarget(null)}
        onDone={() => {
          setApprovalTarget(null);
          refresh();
        }}
        onRefresh={() => {
          refresh();
          onMetaReload?.();
        }}
      />
      {progressTarget ? (
        <ProgressView
          open
          ledgerId={progressTarget.ledgerId}
          recordId={progressTarget.recordId}
          terminal={terminal}
          refreshKey={refreshKey}
          onCancel={() => setProgressTarget(null)}
        />
      ) : null}
    </>
  );
}
