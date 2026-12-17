import type { ModalProps } from 'antd';
import { Alert, App, Button, Input, Modal, Select, theme } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import {
  initialSignMethod,
  type SignRecognitionMethod,
  signMethodTitle,
} from '../../engine/rules/workflowSign';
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
  SignMethod,
  Terminal,
} from '../../engine/types';
import { useServiceRequest } from '../useServiceRequest';
import ApprovalAttachments from './ApprovalAttachments';
import ApprovalSignStep from './sign/ApprovalSignStep';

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
 * 审批确认弹窗（Web 与 APP 共用）：
 * 第一步：审批意见（预填默认意见，必填）+ 附件 + 抄送；
 * 第二步（节点需要签字时）：签字步骤（模拟识别 → 结果卡确认 / 无签名先手写补录 → 单签自动提交、多签签字完毕提交）。
 * 签字步骤取消回到审批确认，已填的意见、附件、抄送保留。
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
  const signRequired = approval.node.sign.required;

  const [step, setStep] = useState<'confirm' | 'sign'>('confirm');
  const [activeMethod, setActiveMethod] = useState<SignRecognitionMethod>(
    initialSignMethod(approval.signatureMethod),
  );
  const [signStepCount, setSignStepCount] = useState(0);
  const [backConfirmOpen, setBackConfirmOpen] = useState(false);
  const [comment, setComment] = useState(approval.node.defaultComment ?? '');
  const [commentError, setCommentError] = useState<string>();
  const [attachments, setAttachments] = useState<AttachmentValue[]>([]);
  const [ccUserIds, setCcUserIds] = useState<ID[]>([]);
  const [actionError, setActionError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    setStep('confirm');
    setActiveMethod(initialSignMethod(approval.signatureMethod));
    setSignStepCount(0);
    setBackConfirmOpen(false);
    setComment(approval.node.defaultComment ?? '');
    setCommentError(undefined);
    setAttachments([]);
    setCcUserIds([]);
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

  const leaveSignStep = () => {
    setStep('confirm');
    setSignStepCount(0);
    setBackConfirmOpen(false);
    setActionError(undefined);
  };

  const requestBack = () => {
    if (submitting) {
      return;
    }
    if (approval.node.sign.multiple && signStepCount > 0) {
      setBackConfirmOpen(true);
      return;
    }
    leaveSignStep();
  };

  const submitApprove = async (
    signatures: Array<{ userId: ID; method: SignMethod }>,
  ) => {
    if (submitting) {
      return;
    }
    setActionError(undefined);
    setSubmitting(true);
    try {
      const record = await ledgerService.approveTask({
        taskId,
        terminal,
        baseRev,
        values,
        comment: comment.trim(),
        attachments,
        ccUserIds,
        signatures,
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
        if (formIssues.length > 0 && onFieldIssues) {
          if (step === 'sign') {
            setStep('confirm');
          }
          onFieldIssues(formIssues);
        } else if (signIssue || formIssues.length === 0) {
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

  const handleConfirmClick = () => {
    if (submitting) {
      return;
    }
    const trimmed = comment.trim();
    if (trimmed.length === 0) {
      setCommentError('请输入审批意见');
      return;
    }
    setCommentError(undefined);
    setActionError(undefined);
    if (signRequired) {
      setActiveMethod(initialSignMethod(approval.signatureMethod));
      setSignStepCount(0);
      setStep('sign');
      return;
    }
    void submitApprove([]);
  };

  const onModalCancel = () => {
    if (submitting) {
      return;
    }
    if (step === 'sign') {
      requestBack();
      return;
    }
    onCancel();
  };

  return (
    <>
      <Modal
        open={open}
        title={step === 'sign' ? signMethodTitle(activeMethod) : '审批确认'}
        width={720}
        getContainer={getContainer}
        wrapClassName={step === 'sign' ? 'lc-sign-step-wrap' : undefined}
        styles={{
          body:
            step === 'sign' && terminal === 'app'
              ? {
                  overflowX: 'hidden',
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                }
              : {
                  maxHeight: '60vh',
                  overflowX: 'hidden',
                  overflowY: 'auto',
                },
        }}
        onCancel={onModalCancel}
        mask={{ closable: false }}
        closable={!submitting}
        keyboard={!submitting}
        footer={
          step === 'sign' ? null : (
            <div
              style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}
            >
              <Button disabled={submitting} onClick={onCancel}>
                取消
              </Button>
              <Button
                type="primary"
                loading={submitting}
                onClick={handleConfirmClick}
              >
                {submitting ? '处理中…' : '确认'}
              </Button>
            </div>
          )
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

        {step === 'sign' ? (
          <ApprovalSignStep
            approval={approval}
            method={activeMethod}
            mixed={approval.signatureMethod === 'mixed'}
            onMethodChange={setActiveMethod}
            submitting={submitting}
            onSubmit={(signatures) => {
              void submitApprove(
                signatures.map((item) => ({
                  userId: item.userId,
                  method: item.method,
                })),
              );
            }}
            onBack={requestBack}
            onSignedCountChange={setSignStepCount}
            getContainer={getContainer}
          />
        ) : (
          <>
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
                  style={{
                    color: token.colorError,
                    fontSize: 13,
                    marginTop: 4,
                  }}
                >
                  {commentError}
                </div>
              ) : null}
            </div>

            <div style={{ marginBottom: 12 }}>
              <div
                style={{ marginBottom: 4, lineHeight: '22px', fontSize: 13 }}
              >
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
                <div
                  style={{
                    marginTop: 4,
                    fontSize: 13,
                    color: token.colorError,
                  }}
                >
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
          </>
        )}
      </Modal>

      <Modal
        open={backConfirmOpen}
        title="提示"
        width={560}
        getContainer={getContainer}
        destroyOnHidden
        onCancel={() => setBackConfirmOpen(false)}
        mask={{ closable: false }}
        footer={
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button onClick={() => setBackConfirmOpen(false)}>取消</Button>
            <Button type="primary" onClick={leaveSignStep}>
              确定
            </Button>
          </div>
        }
      >
        确定不保存签字?
      </Modal>
    </>
  );
}
