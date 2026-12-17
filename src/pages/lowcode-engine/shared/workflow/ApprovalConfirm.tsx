import type { ModalProps } from 'antd';
import { Alert, App, Button, Input, Modal, Select, Tag, theme } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { ledgerService } from '../../engine/service';
import type {
  ApprovalForm,
  ServiceError,
  ValidationIssue,
} from '../../engine/serviceContract';
import type {
  AttachmentValue,
  FieldValue,
  ID,
  LedgerRecord,
  Terminal,
} from '../../engine/types';
import { useServiceRequest } from '../useServiceRequest';
import ApprovalAttachments from './ApprovalAttachments';
import SignaturePad from './SignaturePad';

export interface ApprovalConfirmProps {
  open: boolean;
  taskId: ID;
  approval: ApprovalForm;
  /** 当前节点可编辑字段的规范化值 */
  values: Record<ID, FieldValue>;
  baseRev: number;
  terminal?: Terminal;
  onCancel: () => void;
  onDone: (record: LedgerRecord) => void;
  /** CONFLICT / FORBIDDEN / NOT_FOUND 时刷新外层 */
  onRefresh?: () => void;
  onClose?: () => void;
  /** 表单字段校验问题交给外层定位字段 */
  onFieldIssues?: (issues: ValidationIssue[]) => void;
  getContainer?: ModalProps['getContainer'];
}

/**
 * 审批确认步骤（点「审批」后弹出）：
 * 审批意见（预填默认意见，必填）+ 附件 + 抄送 + 需要签字时的签字区。
 */
export default function ApprovalConfirm({
  open,
  taskId,
  approval,
  values,
  baseRev,
  terminal = 'web',
  onCancel,
  onDone,
  onRefresh,
  onClose,
  onFieldIssues,
  getContainer,
}: ApprovalConfirmProps) {
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const usersReq = useServiceRequest(
    () => (open ? ledgerService.listUsers() : Promise.resolve([])),
    [open],
  );
  const signers = approval.signers;
  const signRequired = approval.node.sign.required;

  const [comment, setComment] = useState(approval.node.defaultComment ?? '');
  const [commentError, setCommentError] = useState<string>();
  const [attachments, setAttachments] = useState<AttachmentValue[]>([]);
  const [ccUserIds, setCcUserIds] = useState<ID[]>([]);
  const [signerId, setSignerId] = useState<ID | undefined>(signers[0]?.userId);
  const [signatures, setSignatures] = useState<Record<ID, string>>({});
  const [signError, setSignError] = useState<string>();
  const [actionError, setActionError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    setComment(approval.node.defaultComment ?? '');
    setCommentError(undefined);
    setAttachments([]);
    setCcUserIds([]);
    setSignerId(approval.signers[0]?.userId);
    setSignatures({});
    setSignError(undefined);
    setActionError(undefined);
    setSubmitting(false);
    // 每次打开确认步骤时按当前节点重置
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, taskId, approval.node.id]);

  const userOptions = useMemo(
    () =>
      (usersReq.data ?? [])
        .filter((user) => user.enabled)
        .map((user) => ({ value: user.id, label: user.name })),
    [usersReq.data],
  );

  const activeSignerId = signerId ?? signers[0]?.userId;
  const currentSignature = activeSignerId
    ? (signatures[activeSignerId] ?? null)
    : null;

  const handleConfirm = async () => {
    if (submitting) {
      return;
    }
    const trimmed = comment.trim();
    let valid = true;
    if (trimmed.length === 0) {
      setCommentError('请输入审批意见');
      valid = false;
    } else {
      setCommentError(undefined);
    }
    const signatureImages = Object.entries(signatures).filter(
      ([, image]) => image.length > 0,
    );
    if (signRequired && signatureImages.length === 0) {
      setSignError('请完成签字');
      valid = false;
    } else {
      setSignError(undefined);
    }
    if (!valid) {
      return;
    }
    setActionError(undefined);
    setSubmitting(true);
    try {
      // v2.5 手写板签字最小适配：先把本次手写的签名图片写入签名库，再提交签字人与识别方式。
      for (const [userId, image] of signatureImages) {
        await ledgerService.saveUserSignature({ userId, image });
      }
      const record = await ledgerService.approveTask({
        taskId,
        terminal,
        baseRev,
        values,
        comment: trimmed,
        attachments,
        ccUserIds,
        signatures: signatureImages.map(([userId]) => ({
          userId,
          method: 'handwrite' as const,
        })),
      });
      message.success('审批成功');
      onDone(record);
    } catch (failure) {
      const error = failure as ServiceError;
      if (error.code === 'VALIDATION') {
        const issues = error.issues ?? [];
        const signIssue = issues.some(
          (issue) => issue.message === '请完成签字',
        );
        const formIssues = issues.filter(
          (issue) =>
            issue.tab === 'form' &&
            issue.target !== 'attachments' &&
            issue.message !== '请完成签字',
        );
        if (signIssue) {
          setSignError('请完成签字');
        }
        if (formIssues.length > 0 && onFieldIssues) {
          onFieldIssues(formIssues);
        }
        if (!signIssue && formIssues.length === 0) {
          setActionError(error.message);
        }
        message.error(error.message);
      } else if (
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

  return (
    <Modal
      open={open}
      title="审批确认"
      width={720}
      getContainer={getContainer}
      styles={{
        body: {
          maxHeight: '60vh',
          overflowX: 'hidden',
          overflowY: 'auto',
        },
      }}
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
            onClick={() => void handleConfirm()}
          >
            {submitting ? '处理中…' : '确认'}
          </Button>
        </div>
      }
    >
      {actionError ? (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 12 }}
          title="审批未完成"
          description={actionError}
        />
      ) : null}

      <div style={{ marginBottom: 12 }}>
        <label
          htmlFor="approval-confirm-comment"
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
          审批意见
        </label>
        <Input.TextArea
          id="approval-confirm-comment"
          value={comment}
          rows={3}
          maxLength={500}
          showCount
          disabled={submitting}
          status={commentError ? 'error' : undefined}
          placeholder="请输入审批意见"
          onChange={(event) => {
            setComment(event.target.value);
            if (event.target.value.trim().length > 0) {
              setCommentError(undefined);
            }
          }}
        />
        {commentError ? (
          <div
            role="alert"
            style={{ color: token.colorError, fontSize: 13, marginTop: 4 }}
          >
            {commentError}
          </div>
        ) : null}
      </div>

      <div style={{ marginBottom: 12 }}>
        <div style={{ marginBottom: 4, lineHeight: '22px', fontSize: 13 }}>
          附件
        </div>
        <ApprovalAttachments
          value={attachments}
          onChange={setAttachments}
          disabled={submitting}
        />
      </div>

      <div style={{ marginBottom: 12 }}>
        <label
          htmlFor="approval-confirm-cc"
          style={{
            display: 'block',
            marginBottom: 4,
            lineHeight: '22px',
            fontSize: 13,
            color: token.colorText,
          }}
        >
          抄送
        </label>
        <Select<ID[]>
          id="approval-confirm-cc"
          mode="multiple"
          allowClear
          showSearch={{ optionFilterProp: 'label' }}
          style={{ width: '100%' }}
          placeholder="请选择抄送人员"
          disabled={submitting}
          loading={usersReq.loading}
          options={userOptions}
          value={ccUserIds}
          onChange={(next) => setCcUserIds(next)}
        />
        {usersReq.error ? (
          <div style={{ marginTop: 4, fontSize: 13, color: token.colorError }}>
            人员数据加载失败，
            <Button
              type="link"
              size="small"
              style={{ padding: 0 }}
              onClick={usersReq.reload}
            >
              重新加载
            </Button>
          </div>
        ) : null}
      </div>

      {signRequired ? (
        <div style={{ marginBottom: 8 }}>
          <div
            style={{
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
            签字
          </div>
          <div style={{ marginBottom: 8 }}>
            {signers.length <= 1 ? (
              signers[0] ? (
                <Tag color="blue">{signers[0].name}</Tag>
              ) : (
                <span style={{ color: token.colorError, fontSize: 13 }}>
                  暂无可用签字人
                </span>
              )
            ) : (
              <div>
                <label
                  htmlFor="approval-confirm-signer"
                  style={{ marginInlineEnd: 8 }}
                >
                  签字人
                </label>
                <Select<ID>
                  id="approval-confirm-signer"
                  style={{ width: 220 }}
                  value={activeSignerId}
                  disabled={submitting}
                  options={signers.map((item) => ({
                    value: item.userId,
                    label: item.name,
                  }))}
                  onChange={(next) => {
                    setSignerId(next);
                    setSignError(undefined);
                  }}
                />
              </div>
            )}
          </div>
          {activeSignerId ? (
            <SignaturePad
              value={currentSignature}
              disabled={submitting}
              ariaLabel={`${signers.find((item) => item.userId === activeSignerId)?.name ?? ''}签字板`}
              onChange={(image) => {
                setSignatures((previous) => {
                  const next = { ...previous };
                  if (image) {
                    next[activeSignerId] = image;
                  } else {
                    delete next[activeSignerId];
                  }
                  return next;
                });
                if (image) {
                  setSignError(undefined);
                }
              }}
            />
          ) : null}
          {signers.length > 1 ? (
            <div
              style={{
                marginTop: 8,
                color: token.colorTextTertiary,
                fontSize: 12,
              }}
            >
              {`已签 ${Object.keys(signatures).length} / ${signers.length} 人，可切换签字人继续签字`}
            </div>
          ) : null}
          {signError ? (
            <div
              role="alert"
              style={{ color: token.colorError, fontSize: 13, marginTop: 4 }}
            >
              {signError}
            </div>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}
