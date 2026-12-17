import {
  DownOutlined,
  RollbackOutlined,
  StopOutlined,
  SwapOutlined,
} from '@ant-design/icons';
import type { MenuProps, ModalProps } from 'antd';
import { Alert, Button, Dropdown, Modal, Spin, theme } from 'antd';
import { useRef } from 'react';
import type { ID, LedgerRecord, Terminal } from '../../engine/types';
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

/**
 * 审批弹窗（Web 与 APP 共用）：
 * 标题「{台账名称}审批」，按当前节点表单内容渲染表单；
 * 底部「更多」（本节点开启的退回/终止/转办）、「暂存」、「审批」。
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

  const node = task.approval?.node;
  const operationKeys = new Set(
    (node?.operations ?? []).map((operation) => operation.key),
  );
  const operationItems: MenuProps['items'] = [];
  if (operationKeys.has('back')) {
    operationItems.push({
      key: 'back',
      icon: <RollbackOutlined />,
      label: '退回',
    });
  }
  if (operationKeys.has('terminate')) {
    operationItems.push({
      key: 'terminate',
      icon: <StopOutlined />,
      label: '终止',
    });
  }
  if (operationKeys.has('transfer')) {
    operationItems.push({
      key: 'transfer',
      icon: <SwapOutlined />,
      label: '转办',
    });
  }
  const showMore = operationItems.length > 0;

  const busy = task.busy;
  const title = ledgerName.trim().length > 0 ? `${ledgerName}审批` : '审批';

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
                      task.setActionError(undefined);
                      task.setOpDialog(
                        key as 'back' | 'terminate' | 'transfer',
                      );
                    },
                  }}
                >
                  <Button disabled={busy}>
                    更多 <DownOutlined />
                  </Button>
                </Dropdown>
              ) : null}
              <Button
                loading={task.pendingAction === 'draft'}
                disabled={busy && task.pendingAction !== 'draft'}
                onClick={() => void task.handleDraft()}
              >
                {task.pendingAction === 'draft' ? '保存中…' : '暂存'}
              </Button>
              <Button
                type="primary"
                disabled={busy}
                onClick={task.handleApproveClick}
              >
                审批
              </Button>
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
