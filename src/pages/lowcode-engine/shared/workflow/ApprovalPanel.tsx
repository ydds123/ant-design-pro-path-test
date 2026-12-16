import { Alert, App, Button, Input, Modal, Select, Space, Spin } from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { DisplayCtx } from '../../engine/rules/fieldDisplay';
import {
  type FormValues,
  isAttachmentArray,
  normalizeFormValues,
  validateFormValues,
} from '../../engine/rules/formValues';
import {
  emptyBusinessData,
  type SelectSourceCtx,
} from '../../engine/rules/selectSource';
import { applyFieldPermissions } from '../../engine/rules/workflow';
import { ledgerService } from '../../engine/service';
import type { ServiceError } from '../../engine/serviceContract';
import type {
  AttachmentValue,
  FieldValue,
  ID,
  LedgerRecord,
  Terminal,
} from '../../engine/types';
import FormRenderer from '../FormRenderer';
import AttachmentField from '../fields/AttachmentField';
import {
  firstErrorFieldId,
  revealField,
  validationCountText,
} from '../formErrors';
import { useServiceRequest } from '../useServiceRequest';
import { APPROVAL_ATTACHMENT_FIELD } from './approvalAttachments';
import { CONTAINED_MODAL_STYLES, scrollContainerToTop } from './modalContainer';

export type ApprovalPanelAction = 'approve' | 'back' | 'terminate';

export interface ApprovalPanelProps {
  taskId: ID;
  terminal?: Terminal;
  /** 审批动作成功并写完数据后调用（外层据此关闭面板并刷新） */
  onDone?: (record: LedgerRecord, action: ApprovalPanelAction) => void;
  /** CONFLICT / FORBIDDEN / NOT_FOUND 时刷新外层入口与列表 */
  onRefresh?: () => void;
  /** 冲突或无权限时可选关闭面板 */
  onClose?: () => void;
  /** 弹窗渲染容器；APP 端传入手机外框容器，Web 端不传 */
  getContainer?: () => HTMLElement;
}

const COMMENT_MAX = 500;
const EMPTY_BUSINESS_DATA = emptyBusinessData();

interface FieldIssueMap {
  [fieldId: ID]: string;
}

/**
 * 审批面板（Web 与 APP 共用）：
 * getApprovalForm → applyFieldPermissions → FormRenderer（只读字段按查看态渲染），
 * 附审批意见、附件与「同意」「退回」「终止」。
 */
export default function ApprovalPanel({
  taskId,
  terminal = 'web',
  onDone,
  onRefresh,
  onClose,
  getContainer,
}: ApprovalPanelProps) {
  const { message } = App.useApp();
  const approvalReq = useServiceRequest(
    () => ledgerService.getApprovalForm(taskId),
    [taskId],
  );
  const sourcesReq = useServiceRequest(
    () => ledgerService.listOptionSources(),
    [],
  );
  const usersReq = useServiceRequest(() => ledgerService.listUsers(), []);
  const deptsReq = useServiceRequest(() => ledgerService.listDepts(), []);
  const rolesReq = useServiceRequest(() => ledgerService.listRoles(), []);
  const businessReq = useServiceRequest(
    () => ledgerService.listBusinessData(),
    [],
  );

  const approval = approvalReq.data;
  const permission = useMemo(
    () =>
      approval
        ? applyFieldPermissions(approval.form, approval.node.fieldPermissions)
        : null,
    [approval],
  );
  const readonlyFieldIds = useMemo(() => {
    if (!permission) {
      return [];
    }
    const editable = new Set(permission.editableFieldIds);
    return Object.keys(permission.form.fields).filter(
      (fieldId) => !editable.has(fieldId),
    );
  }, [permission]);

  const [values, setValues] = useState<FormValues>({});
  const [errors, setErrors] = useState<FieldIssueMap>({});
  const [comment, setComment] = useState('');
  const [attachments, setAttachments] = useState<AttachmentValue[]>([]);
  const [pendingAction, setPendingAction] =
    useState<ApprovalPanelAction | null>(null);
  const [actionError, setActionError] = useState<string>();
  const [backOpen, setBackOpen] = useState(false);
  const [backTarget, setBackTarget] = useState<string>();
  const [backError, setBackError] = useState<string>();
  const [terminateOpen, setTerminateOpen] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!approval) {
      return;
    }
    setValues({ ...approval.record.values });
    setErrors({});
    setComment('');
    setAttachments([]);
    setPendingAction(null);
    setActionError(undefined);
    setBackOpen(false);
    setBackTarget(undefined);
    setBackError(undefined);
    setTerminateOpen(false);
  }, [approval]);

  useEffect(() => {
    if (getContainer && (backOpen || terminateOpen)) {
      scrollContainerToTop(getContainer);
    }
  }, [backOpen, terminateOpen, getContainer]);

  const optionSources = sourcesReq.data ?? [];
  const users = usersReq.data ?? [];
  const depts = deptsReq.data ?? [];
  const roles = rolesReq.data ?? [];
  const selectCtx: SelectSourceCtx = {
    optionSources,
    businessData: businessReq.data ?? EMPTY_BUSINESS_DATA,
    users,
    depts,
    roles,
  };
  const displayCtx: DisplayCtx = {
    users,
    depts,
    currentVersion: approval?.instance.definitionVersion ?? 0,
  };

  const platformFailed = Boolean(
    sourcesReq.error ||
      usersReq.error ||
      deptsReq.error ||
      rolesReq.error ||
      businessReq.error,
  );
  const reloadPlatform = () => {
    if (sourcesReq.error) {
      sourcesReq.reload();
    }
    if (usersReq.error) {
      usersReq.reload();
    }
    if (deptsReq.error) {
      deptsReq.reload();
    }
    if (rolesReq.error) {
      rolesReq.reload();
    }
    if (businessReq.error) {
      businessReq.reload();
    }
  };

  const handleChange = (fieldId: ID, value: FieldValue) => {
    setValues((previous) => ({ ...previous, [fieldId]: value }));
    setErrors((previous) => {
      if (!previous[fieldId]) {
        return previous;
      }
      const next = { ...previous };
      delete next[fieldId];
      return next;
    });
  };

  const revealErrors = (next: FieldIssueMap) => {
    const count = Object.values(next).filter(Boolean).length;
    if (count === 0) {
      return;
    }
    const first = firstErrorFieldId(next);
    if (!first) {
      return;
    }
    setTimeout(() => {
      revealField(bodyRef.current, first);
    }, 0);
  };

  const editableValues = (form: NonNullable<typeof permission>['form']) => {
    const picked: FormValues = {};
    if (!permission) {
      return picked;
    }
    for (const fieldId of permission.editableFieldIds) {
      picked[fieldId] = values[fieldId] ?? null;
    }
    return normalizeFormValues(form, picked, 'edit');
  };

  const handleApprove = async () => {
    if (!approval || !permission || pendingAction !== null) {
      return;
    }
    const normalized = editableValues(permission.form);
    const nextValues: FormValues = {
      ...approval.record.values,
      ...normalized,
    };
    const localErrors = validateFormValues(permission.form, nextValues, {
      mode: 'edit',
      optionSources,
      selectCtx,
    });
    setErrors(localErrors);
    if (Object.keys(localErrors).length > 0) {
      revealErrors(localErrors);
      message.error(validationCountText(Object.keys(localErrors).length));
      return;
    }
    setActionError(undefined);
    setPendingAction('approve');
    try {
      const record = await ledgerService.approveTask({
        taskId,
        terminal,
        baseRev: approval.record.rev,
        values: normalized,
        comment: comment.trim(),
        attachments,
      });
      message.success('审批成功');
      onDone?.(record, 'approve');
    } catch (failure) {
      handleActionFailure('approve', failure as ServiceError);
    } finally {
      setPendingAction(null);
    }
  };

  const handleBack = async () => {
    if (!approval || pendingAction !== null) {
      return;
    }
    if (!backTarget) {
      setBackError('请选择退回目标');
      return;
    }
    setBackError(undefined);
    setActionError(undefined);
    setPendingAction('back');
    try {
      const record = await ledgerService.backTask({
        taskId,
        terminal,
        targetNodeId: backTarget,
        comment: comment.trim(),
        attachments,
      });
      message.success('已退回');
      onDone?.(record, 'back');
    } catch (failure) {
      handleActionFailure('back', failure as ServiceError);
    } finally {
      setPendingAction(null);
    }
  };

  const handleTerminate = async () => {
    if (!approval || pendingAction !== null) {
      return;
    }
    setActionError(undefined);
    setPendingAction('terminate');
    try {
      const record = await ledgerService.terminateTask({
        taskId,
        terminal,
        comment: comment.trim(),
        attachments,
      });
      message.success('已终止');
      onDone?.(record, 'terminate');
    } catch (failure) {
      handleActionFailure('terminate', failure as ServiceError);
    } finally {
      setPendingAction(null);
    }
  };

  const handleActionFailure = (
    action: ApprovalPanelAction,
    error: ServiceError,
  ) => {
    if (error.code === 'VALIDATION') {
      if (!permission) {
        return;
      }
      const formIssues = (error.issues ?? []).filter(
        (issue) =>
          issue.tab === 'form' && Boolean(permission.form.fields[issue.target]),
      );
      const otherIssues = (error.issues ?? []).filter(
        (issue) =>
          !(
            issue.tab === 'form' &&
            Boolean(permission.form.fields[issue.target])
          ),
      );
      if (formIssues.length > 0) {
        const next: FieldIssueMap = {};
        for (const issue of formIssues) {
          next[issue.target] = issue.message;
        }
        setErrors(next);
        revealErrors(next);
        message.error(error.message);
      }
      if (otherIssues.length > 0) {
        const text = otherIssues.map((issue) => issue.message).join('；');
        setActionError(text);
        message.error(text);
        if (action === 'back') {
          setBackError(text);
        }
      } else if (formIssues.length === 0) {
        setActionError(error.message);
        message.error(error.message);
        if (action === 'back') {
          setBackError(error.message);
        }
      }
      return;
    }
    if (
      error.code === 'CONFLICT' ||
      error.code === 'FORBIDDEN' ||
      error.code === 'NOT_FOUND'
    ) {
      message.error(error.message);
      setBackOpen(false);
      setTerminateOpen(false);
      onRefresh?.();
      onClose?.();
      return;
    }
    setActionError(error.message);
    message.error(error.message);
    if (action === 'back') {
      setBackError(error.message);
    }
  };

  if (approvalReq.error) {
    return (
      <Alert
        type="error"
        showIcon
        title="审批表单加载失败，请重新加载"
        description={approvalReq.error.message}
        action={
          <Button size="small" onClick={approvalReq.reload}>
            重新加载
          </Button>
        }
      />
    );
  }
  if (!approval || !permission) {
    return (
      <div style={{ padding: 24, textAlign: 'center' }}>
        <Spin />
        <div style={{ marginTop: 8, color: 'rgba(0,0,0,0.45)' }}>
          正在加载审批表单…
        </div>
      </div>
    );
  }

  const node = approval.node;
  const busy = pendingAction !== null;
  const backTargets = approval.backTargets.map((target) => ({
    value: target.nodeId,
    label: target.nodeName,
  }));

  return (
    <div>
      {platformFailed ? (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 12 }}
          title="选项来源或人员、部门数据加载失败，部分字段可能无法显示或选择"
          action={
            <Button size="small" onClick={reloadPlatform}>
              重新加载
            </Button>
          }
        />
      ) : null}
      {actionError ? (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 12 }}
          title="操作未完成"
          description={actionError}
        />
      ) : null}
      <div ref={bodyRef}>
        <FormRenderer
          form={permission.form}
          mode="edit"
          values={values}
          onChange={handleChange}
          errors={errors}
          record={approval.record}
          optionSources={optionSources}
          selectCtx={selectCtx}
          ctx={displayCtx}
          terminal={terminal}
          readOnlyFieldIds={readonlyFieldIds}
        />
        <div style={{ marginBottom: 16 }}>
          <label
            htmlFor="approval-comment"
            style={{
              display: 'block',
              marginBottom: 4,
              lineHeight: '22px',
              color: 'rgba(0,0,0,0.85)',
            }}
          >
            审批意见
          </label>
          <Input.TextArea
            id="approval-comment"
            value={comment}
            maxLength={COMMENT_MAX}
            showCount
            rows={3}
            placeholder="请输入审批意见"
            onChange={(event) => setComment(event.target.value)}
          />
        </div>
        <div style={{ marginBottom: 16 }}>
          <div
            id="approval-attachments-label"
            style={{ marginBottom: 4, lineHeight: '22px' }}
          >
            附件
          </div>
          <fieldset
            aria-labelledby="approval-attachments-label"
            style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}
          >
            <AttachmentField
              field={APPROVAL_ATTACHMENT_FIELD}
              value={attachments}
              onChange={(value) =>
                setAttachments(isAttachmentArray(value) ? value : [])
              }
              optionSources={optionSources}
              mode="edit"
              record={approval.record}
              ctx={displayCtx}
              terminal={terminal}
            />
          </fieldset>
        </div>
      </div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          gap: 8,
          flexWrap: 'wrap',
          paddingTop: 16,
          borderTop: '1px solid #f0f0f0',
        }}
      >
        <Button
          type="primary"
          loading={pendingAction === 'approve'}
          disabled={busy && pendingAction !== 'approve'}
          onClick={() => void handleApprove()}
        >
          {pendingAction === 'approve' ? '处理中…' : '同意'}
        </Button>
        {node.allowBack ? (
          <Button
            loading={pendingAction === 'back'}
            disabled={busy && pendingAction !== 'back'}
            onClick={() => {
              setActionError(undefined);
              setBackError(undefined);
              setBackOpen(true);
            }}
          >
            {pendingAction === 'back' ? '处理中…' : '退回'}
          </Button>
        ) : null}
        <Button
          danger
          loading={pendingAction === 'terminate'}
          disabled={busy && pendingAction !== 'terminate'}
          onClick={() => {
            setActionError(undefined);
            setTerminateOpen(true);
          }}
        >
          {pendingAction === 'terminate' ? '处理中…' : '终止'}
        </Button>
      </div>

      <Modal
        open={backOpen}
        title="退回"
        width={480}
        getContainer={getContainer}
        style={getContainer ? { maxWidth: '100%' } : undefined}
        styles={getContainer ? CONTAINED_MODAL_STYLES : undefined}
        onCancel={() => {
          if (busy) {
            return;
          }
          setBackOpen(false);
          setBackError(undefined);
        }}
        mask={{ closable: false }}
        closable={!busy}
        keyboard={!busy}
        footer={
          <Space style={{ float: 'right' }}>
            <Button
              disabled={busy}
              onClick={() => {
                setBackOpen(false);
                setBackError(undefined);
              }}
            >
              取消
            </Button>
            <Button
              type="primary"
              loading={pendingAction === 'back'}
              onClick={() => void handleBack()}
            >
              {pendingAction === 'back' ? '处理中…' : '确认退回'}
            </Button>
          </Space>
        }
      >
        <div style={{ marginBottom: 12, color: 'rgba(0,0,0,0.65)' }}>
          退回后由所选目标节点重新处理。
        </div>
        <label
          htmlFor="approval-back-target"
          style={{ display: 'block', marginBottom: 4 }}
        >
          退回目标
        </label>
        <Select
          id="approval-back-target"
          style={{ width: '100%' }}
          placeholder="请选择退回目标"
          value={backTarget}
          options={backTargets}
          status={backError ? 'error' : undefined}
          onChange={(value: string) => {
            setBackTarget(value);
            setBackError(undefined);
          }}
        />
        {backError ? (
          <div
            role="alert"
            style={{ color: '#cf1322', fontSize: 12, marginTop: 4 }}
          >
            {backError}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={terminateOpen}
        title="终止流程"
        width={480}
        getContainer={getContainer}
        style={getContainer ? { maxWidth: '100%' } : undefined}
        styles={getContainer ? CONTAINED_MODAL_STYLES : undefined}
        onCancel={() => {
          if (busy) {
            return;
          }
          setTerminateOpen(false);
        }}
        mask={{ closable: false }}
        closable={!busy}
        keyboard={!busy}
        footer={
          <Space style={{ float: 'right' }}>
            <Button disabled={busy} onClick={() => setTerminateOpen(false)}>
              取消
            </Button>
            <Button
              danger
              loading={pendingAction === 'terminate'}
              onClick={() => void handleTerminate()}
            >
              {pendingAction === 'terminate' ? '处理中…' : '确认终止'}
            </Button>
          </Space>
        }
      >
        <div>终止后流程结束，记录不能再提交，是否继续？</div>
      </Modal>
    </div>
  );
}
