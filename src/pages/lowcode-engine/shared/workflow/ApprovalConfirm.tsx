import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import type { ModalProps } from 'antd';
import {
  Alert,
  App,
  Button,
  Input,
  Modal,
  Select,
  Tag,
  Tooltip,
  theme,
} from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  SIGN_OVER_LIMIT_HINT,
  signedSignerIds,
  signOverLimit,
  validateSignatures,
} from '../../engine/rules/workflowSigning';
import { ledgerService } from '../../engine/service';
import type {
  ApprovalForm,
  ServiceError,
  ValidationIssue,
} from '../../engine/serviceContract';
import { useDemoState } from '../../engine/store';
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

interface UnlimitedSignatureBlock {
  id: string;
  /** null 表示默认本人姓名；改过的签字人姓名只在弹窗显示，不存储 */
  name: string | null;
  image: string | null;
}

/**
 * 审批确认步骤（点「审批」后弹出）：
 * 审批意见（预填默认意见，必填）+ 附件 + 抄送 + 需要签字时的签字区。
 * 签字区：不限签字（默认本人姓名可改；多签可「添加签字」追加、可删除）；
 * 指定签字（从 signers 选择；单签签一人即可；多签范围内都签完，超过 10 人至少一笔）。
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
  const currentUserId = useDemoState((state) => state.demo.currentUserId);
  const usersReq = useServiceRequest(
    () => (open ? ledgerService.listUsers() : Promise.resolve([])),
    [open],
  );
  const signers = approval.signers;
  const signConfig = approval.node.sign;
  const signRequired = signConfig.required;
  const unlimited = signConfig.scope === 'any';
  const nextBlockRef = useRef(2);

  const [comment, setComment] = useState(approval.node.defaultComment ?? '');
  const [commentError, setCommentError] = useState<string>();
  const [attachments, setAttachments] = useState<AttachmentValue[]>([]);
  const [ccUserIds, setCcUserIds] = useState<ID[]>([]);
  const [signerId, setSignerId] = useState<ID | undefined>(signers[0]?.userId);
  const [signatures, setSignatures] = useState<Record<ID, string>>({});
  const [blocks, setBlocks] = useState<UnlimitedSignatureBlock[]>([
    { id: 'sig-1', name: null, image: null },
  ]);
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
    setSignerId(signers[0]?.userId);
    setSignatures({});
    nextBlockRef.current = 2;
    setBlocks([{ id: 'sig-1', name: null, image: null }]);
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
  const currentUserName =
    usersReq.data?.find((user) => user.id === currentUserId)?.name ?? '';

  const activeSignerId = signerId ?? signers[0]?.userId;
  const currentSignature = activeSignerId
    ? (signatures[activeSignerId] ?? null)
    : null;

  const signatureList = unlimited
    ? blocks.flatMap((block) =>
        block.image
          ? [{ userId: currentUserId ?? '', image: block.image }]
          : [],
      )
    : Object.entries(signatures).flatMap(([userId, image]) =>
        image ? [{ userId, image }] : [],
      );
  const signValidation = validateSignatures({
    sign: signConfig,
    signers,
    signatures: signatureList,
  });
  const signReady = !signRequired || signValidation.ok;
  const overLimit = signOverLimit(signConfig, signers);
  const signedInRange = signedSignerIds(signers, signatureList);
  const designatedMultiIncomplete =
    signRequired &&
    signConfig.scope === 'designated' &&
    signConfig.multiple &&
    !overLimit &&
    !signReady;

  const updateBlock = (id: string, patch: Partial<UnlimitedSignatureBlock>) => {
    setBlocks((previous) =>
      previous.map((block) =>
        block.id === id ? { ...block, ...patch } : block,
      ),
    );
    if (patch.image) {
      setSignError(undefined);
    }
  };
  const addBlock = () => {
    if (!signConfig.multiple) {
      return;
    }
    const id = `sig-${nextBlockRef.current}`;
    nextBlockRef.current += 1;
    setBlocks((previous) => [...previous, { id, name: null, image: null }]);
  };
  const removeBlock = (id: string) => {
    setBlocks((previous) =>
      previous.length <= 1
        ? previous
        : previous.filter((block) => block.id !== id),
    );
  };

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
    if (signRequired && !signValidation.ok) {
      setSignError('请完成签字');
      valid = false;
    } else {
      setSignError(undefined);
    }
    if (!valid) {
      return;
    }
    const finalSignatures = signatureList;
    setActionError(undefined);
    setSubmitting(true);
    try {
      const record = await ledgerService.approveTask({
        taskId,
        terminal,
        baseRev,
        values,
        comment: trimmed,
        attachments,
        ccUserIds,
        signatures: finalSignatures,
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
          // APP 审批确认弹窗在手机外框内，留出头部和底部按钮空间，避免确认按钮被裁切
          maxHeight: terminal === 'app' ? '50vh' : '60vh',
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
            disabled={submitting || (signRequired && !signReady)}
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
          {unlimited ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {blocks.map((block) => {
                const displayName = block.name ?? currentUserName;
                return (
                  <div
                    key={block.id}
                    style={{
                      padding: 8,
                      border: `1px solid ${token.colorBorderSecondary}`,
                      borderRadius: 8,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'flex-end',
                        gap: 8,
                        marginBottom: 8,
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <label
                          htmlFor={`approval-signer-name-${block.id}`}
                          style={{
                            display: 'block',
                            marginBottom: 4,
                            fontSize: 13,
                            color: token.colorText,
                          }}
                        >
                          签字人姓名
                        </label>
                        <Input
                          id={`approval-signer-name-${block.id}`}
                          value={displayName}
                          maxLength={20}
                          disabled={submitting}
                          placeholder="请输入签字人姓名"
                          onChange={(event) =>
                            updateBlock(block.id, {
                              name: event.target.value,
                            })
                          }
                        />
                      </div>
                      {signConfig.multiple ? (
                        <Tooltip
                          title={
                            blocks.length <= 1 ? '至少保留一块签字' : '删除签字'
                          }
                        >
                          <span>
                            <Button
                              danger
                              type="text"
                              icon={<DeleteOutlined />}
                              aria-label="删除签字"
                              disabled={submitting || blocks.length <= 1}
                              onClick={() => removeBlock(block.id)}
                            />
                          </span>
                        </Tooltip>
                      ) : null}
                    </div>
                    <SignaturePad
                      value={block.image}
                      disabled={submitting}
                      ariaLabel={`${displayName || '签字'}签字板`}
                      onChange={(image) => updateBlock(block.id, { image })}
                    />
                  </div>
                );
              })}
              {signConfig.multiple ? (
                <Button
                  type="dashed"
                  block
                  icon={<PlusOutlined />}
                  disabled={submitting}
                  onClick={addBlock}
                >
                  添加签字
                </Button>
              ) : null}
            </div>
          ) : (
            <div>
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
                      style={{ marginInlineEnd: 8, fontSize: 13 }}
                    >
                      签字人
                    </label>
                    <Select<ID>
                      id="approval-confirm-signer"
                      style={{ width: 220 }}
                      showSearch={{ optionFilterProp: 'label' }}
                      value={activeSignerId}
                      disabled={submitting}
                      options={signers.map((item) => ({
                        value: item.userId,
                        label: item.name,
                      }))}
                      onChange={(next) => {
                        setSignerId(next);
                        if (!signConfig.multiple) {
                          setSignatures({});
                        }
                        setSignError(undefined);
                      }}
                    />
                  </div>
                )}
              </div>
              {overLimit ? (
                <div
                  style={{
                    marginBottom: 8,
                    fontSize: 13,
                    color: token.colorTextSecondary,
                  }}
                >
                  {SIGN_OVER_LIMIT_HINT}
                </div>
              ) : null}
              {activeSignerId ? (
                <SignaturePad
                  value={currentSignature}
                  disabled={submitting}
                  ariaLabel={`${
                    signers.find((item) => item.userId === activeSignerId)
                      ?.name ?? ''
                  }签字板`}
                  onChange={(image) => {
                    if (!activeSignerId) {
                      return;
                    }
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
              {signConfig.multiple ? (
                <div
                  style={{
                    marginTop: 8,
                    color: token.colorTextTertiary,
                    fontSize: 12,
                  }}
                >
                  {`已签 ${signedInRange.length} / ${signers.length} 人${
                    designatedMultiIncomplete ? '，需全部签完才能确定' : ''
                  }`}
                </div>
              ) : null}
            </div>
          )}
          {signRequired && !signReady ? (
            <div
              role="alert"
              style={{ color: token.colorError, fontSize: 13, marginTop: 4 }}
            >
              请完成签字
            </div>
          ) : signError ? (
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
