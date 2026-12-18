import { App } from 'antd';
import type { RefObject } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { DisplayCtx } from '../../engine/rules/fieldDisplay';
import {
  type FormValues,
  normalizeFormValues,
  validateFormValues,
} from '../../engine/rules/formValues';
import {
  applyNodeDefaults,
  hiddenOptionIdsForNode,
} from '../../engine/rules/nodeDefaults';
import {
  emptyBusinessData,
  type SelectSourceCtx,
} from '../../engine/rules/selectSource';
import { applyFieldPermissions } from '../../engine/rules/workflow';
import { ledgerService } from '../../engine/service';
import type { ApprovalForm, ServiceError } from '../../engine/serviceContract';
import { useDemoState } from '../../engine/store';
import { nowStr } from '../../engine/time';
import type {
  FieldValue,
  ID,
  LedgerRecord,
  OptionSource,
  Role,
  Terminal,
} from '../../engine/types';
import {
  firstErrorFieldId,
  revealField,
  validationCountText,
} from '../formErrors';
import { useServiceRequest } from '../useServiceRequest';
import {
  clearApprovalDraftCache,
  readApprovalDraftCache,
  writeApprovalDraftCache,
} from './approvalDraftCache';

export type ApprovalTaskAction = 'approve' | 'back' | 'terminate' | 'transfer';

export type ApprovalOpDialog = 'back' | 'terminate' | 'transfer' | null;

export interface UseApprovalTaskOptions {
  open: boolean;
  taskId: ID | null;
  terminal?: Terminal;
  /** 用于把校验错误滚动/聚焦到第一个出错字段 */
  bodyRef?: RefObject<HTMLDivElement | null>;
  onCancel: () => void;
  onDone?: (record: LedgerRecord, action: ApprovalTaskAction) => void;
  onRefresh?: () => void;
}

export type UseApprovalTaskResult = ReturnType<typeof useApprovalTask>;

const EMPTY_BUSINESS_DATA = emptyBusinessData();

/**
 * 审批弹窗与 APP 审批页共用的状态与动作逻辑（从 ApprovalModal 抽出）：
 * 读取审批表单与平台数据 → 按当前节点字段权限渲染 → 暂存 / 校验后打开确认 /
 * 退回、终止、转办状态与刷新处理。
 */
export function useApprovalTask({
  open,
  taskId,
  terminal = 'web',
  bodyRef,
  onCancel,
  onDone,
  onRefresh,
}: UseApprovalTaskOptions) {
  const { message } = App.useApp();
  const currentUserId = useDemoState((state) => state.demo.currentUserId);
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
  const [opDialog, setOpDialog] = useState<ApprovalOpDialog>(null);
  const [recoveredFromCache, setRecoveredFromCache] = useState(false);
  const defaultsAppliedRef = useRef<ID | null>(null);
  const valuesRef = useRef<FormValues>({});
  const editSeqRef = useRef(0);

  useEffect(() => {
    if (!open) {
      setConfirmOpen(false);
      setOpDialog(null);
      setRecoveredFromCache(false);
      defaultsAppliedRef.current = null;
      return;
    }
    if (!approval || !permission) {
      return;
    }
    const baseValues: FormValues = { ...approval.record.values };
    let nextValues: FormValues = baseValues;
    let recovered = false;
    const cached = readApprovalDraftCache({
      taskId: approval.task.id,
      terminal,
      userId: currentUserId,
    });
    if (cached) {
      const restored: FormValues = {};
      let differs = false;
      for (const fieldId of permission.editableFieldIds) {
        if (!permission.form.fields[fieldId]) {
          continue;
        }
        if (!Object.hasOwn(cached.values, fieldId)) {
          continue;
        }
        const cachedValue = cached.values[fieldId];
        restored[fieldId] = cachedValue;
        if (
          JSON.stringify(cachedValue) !== JSON.stringify(baseValues[fieldId])
        ) {
          differs = true;
        }
      }
      if (differs) {
        nextValues = { ...baseValues, ...restored };
        recovered = true;
      } else {
        clearApprovalDraftCache({
          taskId: approval.task.id,
          terminal,
          userId: currentUserId,
        });
      }
    }
    valuesRef.current = nextValues;
    setValues(nextValues);
    setCurrentRecord(approval.record);
    setRecoveredFromCache(recovered);
    setErrors({});
    setActionError(undefined);
    setPendingAction(null);
    setConfirmOpen(false);
    setApproveValues({});
    setOpDialog(null);
    defaultsAppliedRef.current = null;
  }, [open, approval, permission, terminal, currentUserId]);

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

  const hiddenOptionIds = useMemo(
    () =>
      approval
        ? hiddenOptionIdsForNode(approval.form, approval.node.fieldPermissions)
        : {},
    [approval],
  );

  // 打开审批表单时按当前节点默认值预填一次；预填后用户可修改，切换选项不再触发。
  useEffect(() => {
    if (!open || !approval || !permission) {
      return;
    }
    const taskKey = approval.task.id;
    if (defaultsAppliedRef.current === taskKey) {
      return;
    }
    if (
      sourcesReq.loading ||
      usersReq.loading ||
      deptsReq.loading ||
      rolesReq.loading ||
      businessReq.loading
    ) {
      return;
    }
    const assignments = approval.node.fieldDefaults ?? [];
    if (assignments.length === 0) {
      defaultsAppliedRef.current = taskKey;
      return;
    }
    const now = nowStr();
    const currentUser = users.find((user) => user.id === currentUserId) ?? null;
    const currentDept = currentUser
      ? (depts.find((dept) => dept.id === currentUser.deptId) ?? null)
      : null;
    const userName = (id: ID) =>
      users.find((user) => user.id === id)?.name ?? id;
    const deptName = (id: ID) =>
      depts.find((dept) => dept.id === id)?.name ?? id;
    const record = approval.record;
    const sysValues = {
      createBy: userName(record.sys.createBy),
      updateBy: userName(record.sys.updateBy),
      createDept: deptName(record.sys.createDeptId),
      updateDept: deptName(record.sys.updateDeptId),
      createTime: record.sys.createTime,
      updateTime: record.sys.updateTime,
      businessNo: record.sys.businessNo,
    };
    defaultsAppliedRef.current = taskKey;
    const nextDefaults = applyNodeDefaults<FormValues>({
      form: approval.form,
      values: valuesRef.current,
      assignments,
      editableFieldIds: permission.editableFieldIds,
      ctx: {
        currentUser,
        currentDept,
        now,
        users,
        depts,
        roles,
        optionSources,
        businessData: businessReq.data ?? EMPTY_BUSINESS_DATA,
        sysValues,
      },
    });
    valuesRef.current = nextDefaults;
    setValues(nextDefaults);
  }, [
    open,
    approval,
    permission,
    currentUserId,
    sourcesReq.loading,
    usersReq.loading,
    deptsReq.loading,
    rolesReq.loading,
    businessReq.loading,
    businessReq.data,
    users,
    depts,
    roles,
    optionSources,
  ]);

  const cacheDraftValues = (source: FormValues) => {
    if (!approval || !permission) {
      return;
    }
    const editableValues: Record<ID, FieldValue> = {};
    for (const fieldId of permission.editableFieldIds) {
      if (!permission.form.fields[fieldId]) {
        continue;
      }
      editableValues[fieldId] = source[fieldId] ?? null;
    }
    writeApprovalDraftCache({
      taskId: approval.task.id,
      recordId: approval.record.id,
      terminal,
      userId: currentUserId,
      values: editableValues,
    });
  };

  const clearDraftCache = () => {
    const id = approval?.task.id ?? taskId;
    if (!id) {
      return;
    }
    clearApprovalDraftCache({
      taskId: id,
      terminal,
      userId: currentUserId,
    });
  };

  const handleChange = (fieldId: ID, value: FieldValue) => {
    const nextValues = { ...valuesRef.current, [fieldId]: value };
    valuesRef.current = nextValues;
    editSeqRef.current += 1;
    setValues(nextValues);
    cacheDraftValues(nextValues);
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
      revealField(bodyRef?.current ?? null, first);
    }, 0);
  };

  const editableValuesOf = (
    form: NonNullable<typeof permission>['form'],
    editableIds: ID[],
    source: FormValues = valuesRef.current,
  ) => {
    const picked: FormValues = {};
    for (const fieldId of editableIds) {
      picked[fieldId] = source[fieldId] ?? null;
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
      if (error.code !== 'CONFLICT') {
        clearDraftCache();
        setRecoveredFromCache(false);
      }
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
    const editSeqAtStart = editSeqRef.current;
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
      if (editSeqRef.current === editSeqAtStart) {
        valuesRef.current = { ...valuesRef.current, ...normalized };
        setValues(valuesRef.current);
        clearDraftCache();
        setRecoveredFromCache(false);
      } else {
        // 保存期间又有新输入：保留最新输入并继续写入本地缓存。
        cacheDraftValues(valuesRef.current);
      }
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

  const finishAction = (record: LedgerRecord, action: ApprovalTaskAction) => {
    clearDraftCache();
    setRecoveredFromCache(false);
    setOpDialog(null);
    setConfirmOpen(false);
    onDone?.(record, action);
  };

  const handleConfirmFieldIssues = (
    issues: { target: ID; message: string }[],
  ) => {
    if (!permission) {
      return;
    }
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
  };

  const confirmRefresh = () => {
    onRefresh?.();
    approvalReq.reload();
  };

  const confirmClose = () => {
    setConfirmOpen(false);
    onCancel();
  };

  const discardRecoveredDraft = () => {
    if (!approval || !permission) {
      return;
    }
    clearDraftCache();
    const baseValues = {
      ...(currentRecord ?? approval.record).values,
    };
    valuesRef.current = baseValues;
    setValues(baseValues);
    setErrors({});
    setRecoveredFromCache(false);
  };

  const busy = pendingAction !== null;

  return {
    terminal,
    approvalReq,
    approval,
    permission,
    readonlyFieldIds,
    hiddenOptionIds,
    currentUserId,
    values,
    errors,
    currentRecord,
    recoveredFromCache,
    discardRecoveredDraft,
    actionError,
    setActionError,
    pendingAction,
    confirmOpen,
    setConfirmOpen,
    approveValues,
    opDialog,
    setOpDialog,
    optionSources,
    users,
    depts,
    roles,
    selectCtx,
    displayCtx,
    platformFailed,
    reloadPlatform,
    handleChange,
    handleDraft,
    handleApproveClick,
    finishAction,
    handleConfirmFieldIssues,
    confirmRefresh,
    confirmClose,
    busy,
    message,
  };
}
