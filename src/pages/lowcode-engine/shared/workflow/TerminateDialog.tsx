import type { ModalProps } from 'antd';
import { Alert, App, Button, Input, Modal, theme } from 'antd';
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

export interface TerminateDialogProps {
  open: boolean;
  taskId: ID;
  terminal?: Terminal;
  /** 操作项开启了审批后生效：标题与按钮用「申请终止」并说明需审批通过后生效 */
  effectAfter?: boolean;
  onCancel: () => void;
  onDone: (record: LedgerRecord) => void;
  onRefresh?: () => void;
  onClose?: () => void;
  getContainer?: ModalProps['getContainer'];
}

/** 终止/申请终止弹窗：填原因（必填），可加附件。 */
export default function TerminateDialog({
  open,
  taskId,
  terminal = 'web',
  effectAfter = false,
  onCancel,
  onDone,
  onRefresh,
  onClose,
  getContainer,
}: TerminateDialogProps) {
  const { message, modal } = App.useApp();
  const { token } = theme.useToken();
  const [comment, setComment] = useState('');
  const [attachments, setAttachments] = useState<AttachmentValue[]>([]);
  const [actionError, setActionError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    setComment('');
    setAttachments([]);
    setActionError(undefined);
    setSubmitting(false);
  }, [open, taskId]);

  const trimmed = comment.trim();
  const actionLabel = effectAfter ? '申请终止' : '终止';

  const submit = async () => {
    if (submitting) {
      return;
    }
    if (trimmed.length === 0) {
      return;
    }
    setActionError(undefined);
    setSubmitting(true);
    try {
      const record = await ledgerService.terminateTask({
        taskId,
        terminal,
        comment: trimmed,
        attachments,
      });
      message.success(effectAfter ? '已申请终止' : '已终止');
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

  const handleConfirm = () => {
    if (submitting || trimmed.length === 0) {
      return;
    }
    modal.confirm({
      title: effectAfter ? '申请终止' : '终止流程',
      content: effectAfter
        ? '需审批通过后生效，是否继续？'
        : '终止后流程结束，记录不能再提交，是否继续？',
      okText: effectAfter ? '申请终止' : '确认终止',
      cancelText: '取消',
      okButtonProps: { danger: true },
      getContainer,
      onOk: () => submit(),
    });
  };

  return (
    <Modal
      open={open}
      title={actionLabel}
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
            danger
            type="primary"
            loading={submitting}
            disabled={trimmed.length === 0}
            onClick={handleConfirm}
          >
            {submitting ? '处理中…' : actionLabel}
          </Button>
        </div>
      }
    >
      {actionError ? (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 12 }}
          title={effectAfter ? '申请未完成' : '终止未完成'}
          description={actionError}
        />
      ) : null}
      {effectAfter ? (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          title="需审批通过后生效"
        />
      ) : null}
      <div style={{ marginBottom: 12 }}>
        <label
          htmlFor="terminate-comment"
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
          id="terminate-comment"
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
