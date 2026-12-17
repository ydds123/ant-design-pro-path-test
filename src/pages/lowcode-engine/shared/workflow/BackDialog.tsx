import type { ModalProps } from 'antd';
import { Alert, App, Button, Input, Modal, Select, theme } from 'antd';
import { useEffect, useState } from 'react';
import { ledgerService } from '../../engine/service';
import type { ServiceError } from '../../engine/serviceContract';
import type {
  AttachmentValue,
  ID,
  LedgerRecord,
  Terminal,
} from '../../engine/types';
import ApprovalAttachments from './ApprovalAttachments';

export interface BackDialogProps {
  open: boolean;
  taskId: ID;
  terminal?: Terminal;
  backTargets: Array<{ nodeId: ID; nodeName: string }>;
  /** 默认退回目标（上一节点） */
  defaultTargetId?: ID;
  /** 审批后生效目标节点：退回目标固定为发起节点，不能改 */
  lockedTargetId?: ID | null;
  onCancel: () => void;
  onDone: (record: LedgerRecord) => void;
  onRefresh?: () => void;
  onClose?: () => void;
  getContainer?: ModalProps['getContainer'];
}

/** 退回弹窗：选退回目标节点，填原因（必填），可加附件。 */
export default function BackDialog({
  open,
  taskId,
  terminal = 'web',
  backTargets,
  defaultTargetId,
  lockedTargetId = null,
  onCancel,
  onDone,
  onRefresh,
  onClose,
  getContainer,
}: BackDialogProps) {
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const [targetNodeId, setTargetNodeId] = useState<ID | undefined>();
  const [comment, setComment] = useState('');
  const [attachments, setAttachments] = useState<AttachmentValue[]>([]);
  const [targetError, setTargetError] = useState<string>();
  const [actionError, setActionError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    const fallback =
      backTargets.length > 0
        ? backTargets[backTargets.length - 1]?.nodeId
        : undefined;
    const preferred =
      defaultTargetId &&
      backTargets.some((item) => item.nodeId === defaultTargetId)
        ? defaultTargetId
        : fallback;
    setTargetNodeId(lockedTargetId ?? preferred);
    setComment('');
    setAttachments([]);
    setTargetError(undefined);
    setActionError(undefined);
    setSubmitting(false);
    // 打开时重置
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, taskId, defaultTargetId, lockedTargetId]);

  const trimmed = comment.trim();
  const canSubmit = Boolean(targetNodeId) && trimmed.length > 0;

  const handleConfirm = async () => {
    if (submitting) {
      return;
    }
    let valid = true;
    if (!targetNodeId) {
      setTargetError('请选择退回目标节点');
      valid = false;
    } else {
      setTargetError(undefined);
    }
    if (trimmed.length === 0) {
      valid = false;
    }
    if (!valid) {
      return;
    }
    setActionError(undefined);
    setSubmitting(true);
    try {
      const record = await ledgerService.backTask({
        taskId,
        terminal,
        targetNodeId: lockedTargetId ?? targetNodeId ?? '',
        comment: trimmed,
        attachments,
      });
      message.success('已退回');
      onDone(record);
    } catch (failure) {
      const error = failure as ServiceError;
      if (
        error.code === 'CONFLICT' ||
        error.code === 'FORBIDDEN' ||
        error.code === 'NOT_FOUND'
      ) {
        message.error(error.message);
        onRefresh?.();
        onClose?.();
      } else {
        setActionError(error.message);
        message.error(error.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const targetOptions = lockedTargetId
    ? backTargets.some((item) => item.nodeId === lockedTargetId)
      ? backTargets.filter((item) => item.nodeId === lockedTargetId)
      : [{ nodeId: lockedTargetId, nodeName: lockedTargetId }]
    : backTargets;

  return (
    <Modal
      open={open}
      title="退回"
      width={560}
      getContainer={getContainer}
      onCancel={() => {
        if (!submitting) {
          onCancel();
        }
      }}
      mask={{ closable: false }}
      closable={!submitting}
      keyboard={!submitting}
      footer={
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button disabled={submitting} onClick={onCancel}>
            取消
          </Button>
          <Button
            type="primary"
            loading={submitting}
            disabled={!canSubmit}
            onClick={() => void handleConfirm()}
          >
            {submitting ? '处理中…' : '确认退回'}
          </Button>
        </div>
      }
    >
      {actionError ? (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 12 }}
          title="退回未完成"
          description={actionError}
        />
      ) : null}
      <div style={{ marginBottom: 12 }}>
        <label
          htmlFor="back-target-node"
          style={{
            display: 'block',
            marginBottom: 4,
            lineHeight: '22px',
            fontSize: 13,
            color: token.colorText,
          }}
        >
          <span
            aria-hidden="true"
            style={{ color: token.colorError, marginInlineEnd: 4 }}
          >
            *
          </span>
          退回目标节点
        </label>
        <Select<ID>
          id="back-target-node"
          style={{ width: '100%' }}
          placeholder="请选择退回目标节点"
          value={targetNodeId}
          status={targetError ? 'error' : undefined}
          disabled={submitting || Boolean(lockedTargetId)}
          options={targetOptions.map((item) => ({
            value: item.nodeId,
            label: item.nodeName,
          }))}
          onChange={(next) => {
            setTargetNodeId(next);
            setTargetError(undefined);
          }}
        />
        {targetError ? (
          <div
            role="alert"
            style={{ color: token.colorError, fontSize: 13, marginTop: 4 }}
          >
            {targetError}
          </div>
        ) : null}
      </div>
      <div style={{ marginBottom: 12 }}>
        <label
          htmlFor="back-comment"
          style={{
            display: 'block',
            marginBottom: 4,
            lineHeight: '22px',
            fontSize: 13,
            color: token.colorText,
          }}
        >
          <span
            aria-hidden="true"
            style={{ color: token.colorError, marginInlineEnd: 4 }}
          >
            *
          </span>
          原因
        </label>
        <Input.TextArea
          id="back-comment"
          value={comment}
          rows={3}
          maxLength={500}
          showCount
          disabled={submitting}
          placeholder="请输入原因"
          onChange={(event) => {
            setComment(event.target.value);
          }}
        />
        {trimmed.length === 0 ? (
          <div
            style={{
              color: token.colorTextTertiary,
              fontSize: 13,
              marginTop: 4,
            }}
          >
            请填写原因
          </div>
        ) : null}
      </div>
      <div>
        <div style={{ marginBottom: 4, lineHeight: '22px', fontSize: 13 }}>
          附件
        </div>
        <ApprovalAttachments
          value={attachments}
          onChange={setAttachments}
          disabled={submitting}
        />
      </div>
    </Modal>
  );
}
