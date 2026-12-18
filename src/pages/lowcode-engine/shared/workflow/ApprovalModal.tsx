import {
  CheckOutlined,
  DownOutlined,
  RollbackOutlined,
  SaveOutlined,
  StopOutlined,
  SwapOutlined,
} from '@ant-design/icons';
import type { MenuProps, ModalProps } from 'antd';
import { Alert, Button, Dropdown, Modal, Spin, theme } from 'antd';
import type { ReactNode } from 'react';
import { useRef } from 'react';
import {
  approvalActionLayout,
  pendingOperationAlertText,
} from '../../engine/rules/workflowOperations';
import type {
  ID,
  LedgerRecord,
  NodeOperationKey,
  Terminal,
} from '../../engine/types';
import FormRenderer from '../FormRenderer';
import ApprovalActionDialogs from './ApprovalActionDialogs';
import { type ApprovalTaskAction, useApprovalTask } from './useApprovalTask';

export type ApprovalModalAction = ApprovalTaskAction;

export interface ApprovalModalProps {
  open: boolean;
  taskId: ID | null;
  /** 弹窗标题「{台账名称}审批」 */
  ledgerName: string;
  terminal?: Terminal;
  onCancel: () => void;
  onDone?: (record: LedgerRecord, action: ApprovalModalAction) => void;
  /** CONFLICT / FORBIDDEN / NOT_FOUND 时刷新外层列表 */
  onRefresh?: () => void;
  getContainer?: ModalProps['getContainer'];
}

const OPERATION_ICONS: Record<NodeOperationKey, ReactNode> = {
  approve: <CheckOutlined />,
  draft: <SaveOutlined />,
  transfer: <SwapOutlined />,
  terminate: <StopOutlined />,
  back: <RollbackOutlined />,
};

/**
 * 审批弹窗（Web 与 APP 共用）：
 * 标题「{台账名称}审批」，按当前节点表单内容渲染表单；
 * 底部按节点操作配置排按钮：「更多」（其他操作）+ 主要操作（最多 2 个，最右 primary）。
 */
export default function ApprovalModal({
  open,
  taskId,
  ledgerName,
  terminal = 'web',
  onCancel,
  onDone,
  onRefresh,
  getContainer,
}: ApprovalModalProps) {
  const { token } = theme.useToken();
  const bodyRef = useRef<HTMLDivElement>(null);
  const task = useApprovalTask({
    open,
    taskId,
    terminal,
    bodyRef,
    onCancel,
    onDone,
    onRefresh,
  });

  const layout = approvalActionLayout(task.approval?.operations ?? []);
  const showMore = layout.other.length > 0;
  const operationItems: MenuProps['items'] = layout.other.map((operation) => ({
    key: operation.key,
    icon: OPERATION_ICONS[operation.key],
    label: operation.label,
  }));

  const handleOperation = (key: NodeOperationKey) => {
    task.setActionError(undefined);
    if (key === 'approve') {
      task.handleApproveClick();
      return;
    }
    if (key === 'draft') {
      void task.handleDraft();
      return;
    }
    task.setOpDialog(key);
  };

  const busy = task.busy;
  const title = ledgerName.trim().length > 0 ? `${ledgerName}审批` : '审批';
  const userNameOf = (userId: ID) =>
    task.users.find((user) => user.id === userId)?.name ?? userId;

  return (
    <>
      <Modal
        open={open}
        title={title}
        width="min(1080px, 92vw)"
        getContainer={getContainer}
        styles={{
          body: {
            maxHeight: '60vh',
            overflowX: 'hidden',
            overflowY: 'auto',
          },
        }}
        onCancel={() => {
          if (!busy) {
            onCancel();
          }
        }}
        mask={{ closable: false }}
        closable={!busy}
        keyboard={!busy}
        footer={
          task.approval && task.permission ? (
            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              {showMore ? (
                <Dropdown
                  trigger={['click']}
                  disabled={busy}
                  menu={{
                    items: operationItems,
                    onClick: ({ key }) => {
                      handleOperation(key as NodeOperationKey);
                    },
                  }}
                >
                  <Button disabled={busy}>
                    更多 <DownOutlined />
                  </Button>
                </Dropdown>
              ) : null}
              {layout.primary.map((operation, index) => {
                const isDraft = operation.key === 'draft';
                const loading = isDraft && task.pendingAction === 'draft';
                const isRightmost = index === layout.primary.length - 1;
                return (
                  <Button
                    key={operation.key}
                    type={isRightmost ? 'primary' : 'default'}
                    loading={loading}
                    disabled={busy && !isDraft}
                    onClick={() => handleOperation(operation.key)}
                  >
                    {loading ? '保存中…' : operation.label}
                  </Button>
                );
              })}
            </div>
          ) : null
        }
      >
        {task.approvalReq.error ? (
          <Alert
            type="error"
            showIcon
            title="审批表单加载失败，请重新加载"
            description={task.approvalReq.error.message}
            action={
              <Button size="small" onClick={task.approvalReq.reload}>
                重新加载
              </Button>
            }
          />
        ) : !task.approval || !task.permission || !task.currentRecord ? (
          <div style={{ padding: 16, textAlign: 'center' }}>
            <Spin />
            <div
              style={{
                marginTop: 8,
                fontSize: 13,
                color: token.colorTextTertiary,
              }}
            >
              正在加载审批表单…
            </div>
          </div>
        ) : (
          <>
            {task.approval.pendingOperation ? (
              <Alert
                type="info"
                showIcon
                style={{ marginBottom: 12 }}
                title={pendingOperationAlertText(
                  task.approval.pendingOperation,
                  userNameOf,
                )}
              />
            ) : null}
            {task.recoveredFromCache ? (
              <Alert
                type="info"
                showIcon
                style={{ marginBottom: 12 }}
                title="已恢复上次未暂存的填写内容"
                description="检测到上次退出前缓存的表单内容，已自动恢复。点击「暂存」可保存到系统，或清除缓存后重新填写。"
                action={
                  <Button size="small" onClick={task.discardRecoveredDraft}>
                    清除缓存
                  </Button>
                }
              />
            ) : null}
            {task.platformFailed ? (
              <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 12 }}
                title="选项来源或人员、部门数据加载失败，部分字段可能无法显示或选择"
                action={
                  <Button size="small" onClick={task.reloadPlatform}>
                    重新加载
                  </Button>
                }
              />
            ) : null}
            {task.actionError ? (
              <Alert
                type="error"
                showIcon
                style={{ marginBottom: 12 }}
                title="操作未完成"
                description={task.actionError}
              />
            ) : null}
            <div ref={bodyRef}>
              <FormRenderer
                form={task.permission.form}
                mode="edit"
                values={task.values}
                onChange={task.handleChange}
                errors={task.errors}
                record={task.currentRecord}
                optionSources={task.optionSources}
                selectCtx={task.selectCtx}
                ctx={task.displayCtx}
                terminal={terminal}
                readOnlyFieldIds={task.readonlyFieldIds}
                currentUserId={task.currentUserId}
                hiddenOptionIds={task.hiddenOptionIds}
              />
            </div>
          </>
        )}
      </Modal>
      <ApprovalActionDialogs task={task} getContainer={getContainer} />
    </>
  );
}
