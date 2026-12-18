import type { ModalProps } from 'antd';
import { Alert, App, Button, Input, Modal, Select, theme } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { ledgerService } from '../../engine/service';
import type { ServiceError } from '../../engine/serviceContract';
import type { ID, LedgerRecord, Terminal } from '../../engine/types';
import { useServiceRequest } from '../useServiceRequest';

export interface TransferDialogProps {
  open: boolean;
  taskId: ID;
  terminal?: Terminal;
  /** 操作项开启了审批后生效：标题与按钮用「申请转办」并说明需审批通过后生效 */
  effectAfter?: boolean;
  onCancel: () => void;
  onDone: (record: LedgerRecord) => void;
  onRefresh?: () => void;
  onClose?: () => void;
  getContainer?: ModalProps['getContainer'];
}

/** 转办/申请转办弹窗：选接收人（启用用户，排除自己），填原因（必填）。 */
export default function TransferDialog({
  open,
  taskId,
  terminal = 'web',
  effectAfter = false,
  onCancel,
  onDone,
  onRefresh,
  onClose,
  getContainer,
}: TransferDialogProps) {
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const usersReq = useServiceRequest(
    () => (open ? ledgerService.listUsers() : Promise.resolve([])),
    [open],
  );
  const currentReq = useServiceRequest(
    () => (open ? ledgerService.getCurrentUser() : Promise.resolve(null)),
    [open],
  );
  const [targetUserId, setTargetUserId] = useState<ID | undefined>();
  const [comment, setComment] = useState('');
  const [targetError, setTargetError] = useState<string>();
  const [actionError, setActionError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    setTargetUserId(undefined);
    setComment('');
    setTargetError(undefined);
    setActionError(undefined);
    setSubmitting(false);
  }, [open, taskId]);

  const selfId = currentReq.data?.user.id;
  const options = useMemo(
    () =>
      (usersReq.data ?? [])
        .filter((user) => user.enabled && user.id !== selfId)
        .map((user) => ({ value: user.id, label: user.name })),
    [usersReq.data, selfId],
  );
  const trimmed = comment.trim();
  const actionLabel = effectAfter ? '申请转办' : '转办';

  const handleConfirm = async () => {
    if (submitting) {
      return;
    }
    if (!targetUserId) {
      setTargetError('请选择接收人');
      return;
    }
    if (trimmed.length === 0) {
      return;
    }
    setTargetError(undefined);
    setActionError(undefined);
    setSubmitting(true);
    try {
      const record = await ledgerService.transferTask({
        taskId,
        terminal,
        targetUserId,
        comment: trimmed,
      });
      message.success(effectAfter ? '已申请转办' : '已转办');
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

  const loadingUsers = usersReq.loading || currentReq.loading;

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
            type="primary"
            loading={submitting}
            disabled={trimmed.length === 0}
            onClick={() => void handleConfirm()}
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
          title={effectAfter ? '申请未完成' : '转办未完成'}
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
          htmlFor="transfer-target"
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
          接收人
        </label>
        <Select<ID>
          id="transfer-target"
          style={{ width: '100%' }}
          showSearch={{ optionFilterProp: 'label' }}
          placeholder={loadingUsers ? '正在加载人员…' : '请选择接收人'}
          loading={loadingUsers}
          disabled={submitting}
          status={targetError ? 'error' : undefined}
          options={options}
          value={targetUserId}
          onChange={(next) => {
            setTargetUserId(next);
            setTargetError(undefined);
          }}
        />
        {usersReq.error || currentReq.error ? (
          <div style={{ marginTop: 4, fontSize: 13, color: token.colorError }}>
            人员数据加载失败，
            <Button
              type="link"
              size="small"
              style={{ padding: 0 }}
              onClick={() => {
                if (usersReq.error) {
                  usersReq.reload();
                }
                if (currentReq.error) {
                  currentReq.reload();
                }
              }}
            >
              重新加载
            </Button>
          </div>
        ) : null}
        {targetError ? (
          <div
            role="alert"
            style={{ color: token.colorError, fontSize: 13, marginTop: 4 }}
          >
            {targetError}
          </div>
        ) : null}
      </div>
      <div>
        <label
          htmlFor="transfer-comment"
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
          id="transfer-comment"
          value={comment}
          rows={3}
          maxLength={500}
          showCount
          disabled={submitting}
          placeholder="请输入原因"
          onChange={(event) => setComment(event.target.value)}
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
    </Modal>
  );
}
