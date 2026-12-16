import {
  DownOutlined,
  RollbackOutlined,
  StopOutlined,
  SwapOutlined,
} from '@ant-design/icons';
import type { MenuProps, ModalProps } from 'antd';
import { Alert, App, Button, Dropdown, Modal, Spin } from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { DisplayCtx } from '../../engine/rules/fieldDisplay';
import {
  type FormValues,
  normalizeFormValues,
  validateFormValues,
} from '../../engine/rules/formValues';
import {
  emptyBusinessData,
  type SelectSourceCtx,
} from '../../engine/rules/selectSource';
import { applyFieldPermissions } from '../../engine/rules/workflow';
import { ledgerService } from '../../engine/service';
import type { ApprovalForm, ServiceError } from '../../engine/serviceContract';
import type {
  FieldValue,
  ID,
  LedgerRecord,
  OptionSource,
  Role,
  Terminal,
} from '../../engine/types';
import FormRenderer from '../FormRenderer';
import {
  firstErrorFieldId,
  revealField,
  validationCountText,
} from '../formErrors';
import { useServiceRequest } from '../useServiceRequest';
import ApprovalConfirm from './ApprovalConfirm';
import BackDialog from './BackDialog';
import TerminateDialog from './TerminateDialog';
import TransferDialog from './TransferDialog';

export type ApprovalModalAction = 'approve' | 'back' | 'terminate' | 'transfer';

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

const EMPTY_BUSINESS_DATA = emptyBusinessData();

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
  const { message } = App.useApp();
  const approvalReq = useServiceRequest<ApprovalForm | null>(
    () =>
      open && taskId
        ? ledgerService.getApprovalForm(taskId)
        : Promise.resolve(null),
    [open, taskId],
  );
  const sourcesReq = useServiceRequest<OptionSource[]>(
    () => (open ? ledgerService.listOptionSources() : Promise.resolve([])),
    [open],
  );
  const usersReq = useServiceRequest(
    () => (open ? ledgerService.listUsers() : Promise.resolve([])),
    [open],
  );
  const deptsReq = useServiceRequest(
    () => (open ? ledgerService.listDepts() : Promise.resolve([])),
    [open],
  );
  const rolesReq = useServiceRequest<Role[]>(
    () => (open ? ledgerService.listRoles() : Promise.resolve([])),
    [open],
  );
  const businessReq = useServiceRequest(
    () =>
      open
        ? ledgerService.listBusinessData()
        : Promise.resolve(EMPTY_BUSINESS_DATA),
    [open],
  );

  const approval = approvalReq.data ?? undefined;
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
  const [errors, setErrors] = useState<Record<ID, string>>({});
  const [currentRecord, setCurrentRecord] = useState<LedgerRecord | null>(null);
  const [actionError, setActionError] = useState<string>();
  const [pendingAction, setPendingAction] = useState<'draft' | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [approveValues, setApproveValues] = useState<Record<ID, FieldValue>>(
    {},
  );
  const [opDialog, setOpDialog] = useState<
    'back' | 'terminate' | 'transfer' | null
  >(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      setConfirmOpen(false);
      setOpDialog(null);
      return;
    }
    if (!approval) {
      return;
    }
    setValues({ ...approval.record.values });
    setCurrentRecord(approval.record);
    setErrors({});
    setActionError(undefined);
    setPendingAction(null);
    setConfirmOpen(false);
    setApproveValues({});
    setOpDialog(null);
  }, [open, approval]);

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

  const revealErrors = (next: Record<ID, string>) => {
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

  const editableValuesOf = (
    form: NonNullable<typeof permission>['form'],
    editableIds: ID[],
  ) => {
    const picked: FormValues = {};
    for (const fieldId of editableIds) {
      picked[fieldId] = values[fieldId] ?? null;
    }
    return normalizeFormValues(form, picked, 'edit');
  };

  const handleActionFailure = (error: ServiceError, action?: 'draft') => {
    if (error.code === 'VALIDATION') {
      if (permission) {
        const formIssues = (error.issues ?? []).filter(
          (issue) =>
            issue.tab === 'form' &&
            Boolean(permission.form.fields[issue.target]),
        );
        if (formIssues.length > 0) {
          const next: Record<ID, string> = {};
          for (const issue of formIssues) {
            next[issue.target] = issue.message;
          }
          setErrors(next);
          revealErrors(next);
        }
      }
      const text = error.message;
      setActionError(text);
      message.error(text);
      return;
    }
    if (
      error.code === 'CONFLICT' ||
      error.code === 'FORBIDDEN' ||
      error.code === 'NOT_FOUND'
    ) {
      message.error(error.message);
      onRefresh?.();
      approvalReq.reload();
      if (action !== 'draft') {
        onCancel();
      }
      return;
    }
    setActionError(error.message);
    message.error(error.message);
  };

  const handleDraft = async () => {
    if (!approval || !permission || !currentRecord || pendingAction !== null) {
      return;
    }
    const normalized = editableValuesOf(
      permission.form,
      permission.editableFieldIds,
    );
    setActionError(undefined);
    setPendingAction('draft');
    try {
      const saved = await ledgerService.saveTaskDraft({
        taskId: approval.task.id,
        terminal,
        baseRev: currentRecord.rev,
        values: normalized,
      });
      setCurrentRecord(saved);
      setValues((previous) => ({ ...previous, ...normalized }));
      setErrors({});
      message.success('已暂存');
    } catch (failure) {
      handleActionFailure(failure as ServiceError, 'draft');
    } finally {
      setPendingAction(null);
    }
  };

  const handleApproveClick = () => {
    if (!approval || !permission || !currentRecord || pendingAction !== null) {
      return;
    }
    const normalized = editableValuesOf(
      permission.form,
      permission.editableFieldIds,
    );
    const nextValues: FormValues = {
      ...currentRecord.values,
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
    setApproveValues(normalized);
    setConfirmOpen(true);
  };

  const node = approval?.node;
  const operationItems: MenuProps['items'] = [];
  if (node?.operations.back) {
    operationItems.push({
      key: 'back',
      icon: <RollbackOutlined />,
      label: '退回',
    });
  }
  if (node?.operations.terminate) {
    operationItems.push({
      key: 'terminate',
      icon: <StopOutlined />,
      label: '终止',
    });
  }
  if (node?.operations.transfer) {
    operationItems.push({
      key: 'transfer',
      icon: <SwapOutlined />,
      label: '转办',
    });
  }
  const showMore = operationItems.length > 0;

  const busy = pendingAction !== null;
  const title = ledgerName.trim().length > 0 ? `${ledgerName}审批` : '审批';

  const finishAction = (record: LedgerRecord, action: ApprovalModalAction) => {
    setOpDialog(null);
    setConfirmOpen(false);
    onDone?.(record, action);
  };

  return (
    <>
      <Modal
        open={open}
        title={title}
        width={960}
        getContainer={getContainer}
        onCancel={() => {
          if (!busy) {
            onCancel();
          }
        }}
        mask={{ closable: false }}
        closable={!busy}
        keyboard={!busy}
        footer={
          approval && permission ? (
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
                      setActionError(undefined);
                      setOpDialog(key as 'back' | 'terminate' | 'transfer');
                    },
                  }}
                >
                  <Button disabled={busy}>
                    更多 <DownOutlined />
                  </Button>
                </Dropdown>
              ) : null}
              <Button
                loading={pendingAction === 'draft'}
                disabled={busy && pendingAction !== 'draft'}
                onClick={() => void handleDraft()}
              >
                {pendingAction === 'draft' ? '保存中…' : '暂存'}
              </Button>
              <Button
                type="primary"
                disabled={busy}
                onClick={handleApproveClick}
              >
                审批
              </Button>
            </div>
          ) : null
        }
      >
        {approvalReq.error ? (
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
        ) : !approval || !permission || !currentRecord ? (
          <div style={{ padding: 24, textAlign: 'center' }}>
            <Spin />
            <div style={{ marginTop: 8, color: 'rgba(0,0,0,0.45)' }}>
              正在加载审批表单…
            </div>
          </div>
        ) : (
          <>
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
                record={currentRecord}
                optionSources={optionSources}
                selectCtx={selectCtx}
                ctx={displayCtx}
                terminal={terminal}
                readOnlyFieldIds={readonlyFieldIds}
              />
            </div>
          </>
        )}
      </Modal>
      {approval && permission && currentRecord ? (
        <>
          <ApprovalConfirm
            open={confirmOpen}
            taskId={approval.task.id}
            approval={approval}
            values={approveValues}
            baseRev={currentRecord.rev}
            terminal={terminal}
            getContainer={getContainer}
            onCancel={() => setConfirmOpen(false)}
            onDone={(record) => finishAction(record, 'approve')}
            onRefresh={() => {
              onRefresh?.();
              approvalReq.reload();
            }}
            onClose={() => {
              setConfirmOpen(false);
              onCancel();
            }}
            onFieldIssues={(issues) => {
              const next: Record<ID, string> = {};
              for (const issue of issues) {
                if (permission.form.fields[issue.target]) {
                  next[issue.target] = issue.message;
                }
              }
              if (Object.keys(next).length > 0) {
                setErrors(next);
                revealErrors(next);
              }
              setConfirmOpen(false);
            }}
          />
          <BackDialog
            open={opDialog === 'back'}
            taskId={approval.task.id}
            terminal={terminal}
            backTargets={approval.backTargets}
            getContainer={getContainer}
            onCancel={() => setOpDialog(null)}
            onDone={(record) => finishAction(record, 'back')}
            onRefresh={onRefresh}
            onClose={onCancel}
          />
          <TerminateDialog
            open={opDialog === 'terminate'}
            taskId={approval.task.id}
            terminal={terminal}
            getContainer={getContainer}
            onCancel={() => setOpDialog(null)}
            onDone={(record) => finishAction(record, 'terminate')}
            onRefresh={onRefresh}
            onClose={onCancel}
          />
          <TransferDialog
            open={opDialog === 'transfer'}
            taskId={approval.task.id}
            terminal={terminal}
            getContainer={getContainer}
            onCancel={() => setOpDialog(null)}
            onDone={(record) => finishAction(record, 'transfer')}
            onRefresh={onRefresh}
            onClose={onCancel}
          />
        </>
      ) : null}
    </>
  );
}
