import { Alert, App, Button, Modal, Space } from 'antd';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import type { DisplayCtx } from '../../engine/rules/fieldDisplay';
import {
  type FormValues,
  initialValues,
  normalizeFormValues,
  validateFormValues,
  visibleFormLayout,
} from '../../engine/rules/formValues';
import {
  nodeEditableFieldIds,
  startNodeOf,
} from '../../engine/rules/nodeDefaults';
import { applyNodeValueDefaults } from '../../engine/rules/nodeValueDefault';
import {
  emptyBusinessData,
  type SelectSourceCtx,
} from '../../engine/rules/selectSource';
import { isApprovalInvolved } from '../../engine/rules/workflow';
import { ledgerService } from '../../engine/service';
import type { RuntimeMeta, ServiceError } from '../../engine/serviceContract';
import { useDemoState } from '../../engine/store';
import { nowStr } from '../../engine/time';
import type {
  FieldValue,
  FormConfig,
  ID,
  LedgerRecord,
  OptionSource,
  Role,
} from '../../engine/types';
import RecordDetailView from '../../shared/detail/RecordDetailView';
import { useRecordDetailOps } from '../../shared/detail/useRecordDetailOps';
import FormRenderer from '../../shared/FormRenderer';
import {
  firstErrorFieldId,
  revealField,
  validationCountText,
} from '../../shared/formErrors';
import { useServiceRequest } from '../../shared/useServiceRequest';

export type RecordFormMode = 'create' | 'edit' | 'view';

/** 空业务数据只建一次，避免每次渲染都换引用导致初始值副作用反复触发。 */
const EMPTY_BUSINESS_DATA = emptyBusinessData();

export interface RecordFormModalProps {
  open: boolean;
  mode: RecordFormMode;
  ledgerCode: string;
  record: LedgerRecord | null;
  meta: RuntimeMeta;
  optionSources: OptionSource[];
  displayCtx: DisplayCtx;
  /** 外部校验（如提交前校验）失败时带入的字段错误，用于定位字段 */
  initialErrors?: Record<ID, string>;
  /** 查看状态下表单上方的提示（如选项来源加载失败），由外层提供重试按钮 */
  viewNotice?: ReactNode;
  onCancel: () => void;
  onSaved: (record: LedgerRecord, mode: RecordFormMode) => void;
  onMetaUpdated?: (meta: RuntimeMeta) => void;
  /** 记录已删除或权限失效时，刷新来源列表与入口。 */
  onRefresh?: () => void;
}

/** 正式版表单里是否有可见的单据编号字段（PRD 5.2 的未生成提示）。 */
function hasVisibleSerialNo(form: RuntimeMeta['version']['snapshot']['form']) {
  return visibleFormLayout(form).some((item) => {
    const fields = item.kind === 'group' ? item.fields : [item.field];
    return fields.some((field) => field.type === 'serialNo');
  });
}

/** 暂存不校验必填，但格式、唯一性等其他校验照常做（Q-通用说明决定 3）。 */
function withoutRequiredFields(form: FormConfig): FormConfig {
  const fields: FormConfig['fields'] = {};
  for (const [fieldId, field] of Object.entries(form.fields)) {
    fields[fieldId] = { ...field, required: false };
  }
  return { ...form, fields };
}

/**
 * 新增／编辑／查看浮窗（PRD 4.1、5.1；UX7）：
 * 居中 Modal，宽度用大号宽度 min(1080px, 92vw)，内容区滚动、底部按钮栏固定；
 * 三种状态共用同一容器与底部栏：查看时只有「关闭」，有编辑权限时再显示「编辑」。
 * 纯台账的查看不显示状态栏与流程入口；台账+审批流保留流程信息与「进度」。
 */
export default function RecordFormModal({
  open,
  mode,
  ledgerCode,
  record,
  meta,
  optionSources,
  displayCtx,
  initialErrors,
  viewNotice,
  onCancel,
  onSaved,
  onMetaUpdated,
  onRefresh,
}: RecordFormModalProps) {
  const { message, modal } = App.useApp();
  const currentUserId = useDemoState((state) => state.demo.currentUserId);
  const [runtime, setRuntime] = useState<RuntimeMeta>(meta);
  const [activeMode, setActiveMode] = useState<RecordFormMode>(mode);
  const [liveRecord, setLiveRecord] = useState<LedgerRecord | null>(record);
  const [values, setValues] = useState<FormValues>({});
  const [errors, setErrors] = useState<Record<ID, string>>({});
  const [saving, setSaving] = useState<'draft' | 'submit' | null>(null);
  const [persistedRecord, setPersistedRecord] = useState<LedgerRecord | null>(
    record,
  );
  const submitting = saving !== null;
  const [configUpdated, setConfigUpdated] = useState(false);
  // 打开时的初始值，用于关闭时判断是否有未保存输入（R-18）。
  const [baseline, setBaseline] = useState('{}');
  const [detailRefreshKey, setDetailRefreshKey] = useState(0);
  const bodyRef = useRef<HTMLDivElement>(null);

  // 业务数据（分析对象、分析单元、管控措施等）与角色：默认值与候选项都需要（FX3 第 1 节）。
  const businessRequest = useServiceRequest(
    () => ledgerService.listBusinessData(),
    [],
  );
  const rolesRequest = useServiceRequest<Role[]>(
    () => ledgerService.listRoles(),
    [],
  );
  const detail = useRecordDetailOps({
    meta: runtime,
    record: liveRecord,
    currentUserId,
    enabled: open && activeMode === 'view',
    refreshKey: detailRefreshKey,
  });
  const selectCtx: SelectSourceCtx = {
    optionSources,
    businessData: businessRequest.data ?? EMPTY_BUSINESS_DATA,
    users: displayCtx.users,
    depts: displayCtx.depts,
    roles: rolesRequest.data ?? [],
  };
  // 业务数据异步到达时才补齐默认值，用户已输入时不覆盖。
  const dirtyRef = useRef(false);

  /** 新增表单初始值：字段默认值 + 开始节点字段「节点取值」（只填可编辑且为空的字段）。 */
  const buildCreateValues = (
    targetSnapshot: RuntimeMeta['version']['snapshot'],
    sourceCtx: SelectSourceCtx,
  ): FormValues => {
    const targetForm = targetSnapshot.form;
    const base = initialValues(targetForm, optionSources, sourceCtx);
    const startNode = startNodeOf(targetSnapshot.workflow.nodes);
    if (!startNode) {
      return base;
    }
    const now = nowStr();
    const currentUser =
      displayCtx.users.find((user) => user.id === currentUserId) ?? null;
    return applyNodeValueDefaults({
      form: targetForm,
      values: base,
      nodeId: startNode.id,
      actor: currentUser
        ? { id: currentUser.id, name: currentUser.name }
        : null,
      time: now,
      editableFieldIds: nodeEditableFieldIds(
        targetForm,
        startNode.fieldPermissions,
      ),
    });
  };

  useEffect(() => {
    if (!open) {
      return;
    }
    setRuntime(meta);
    setErrors(initialErrors ?? {});
    setSaving(null);
    setActiveMode(mode);
    setPersistedRecord(record);
    setLiveRecord(record);
    setConfigUpdated(false);
    const next = record
      ? { ...record.values }
      : buildCreateValues(meta.version.snapshot, selectCtx);
    setValues(next);
    setBaseline(JSON.stringify(next));
    // 只在打开浮窗或切换记录时重置；发布新版后保留用户已填的值。
  }, [open, mode, record?.id]);

  // 外层刷新记录（如流程操作后）时同步查看内容；编辑中不覆盖当前填写。
  useEffect(() => {
    if (!open) {
      return;
    }
    setLiveRecord(record);
  }, [record, open]);

  // 业务数据（分析对象等来源的默认选项）到达后补齐初始值：仍等于基线才应用。
  useEffect(() => {
    if (!open || record || activeMode !== 'create' || dirtyRef.current) {
      return;
    }
    const next = buildCreateValues(runtime.version.snapshot, selectCtx);
    setValues(next);
    setBaseline(JSON.stringify(next));
  }, [businessRequest.data, rolesRequest.data, currentUserId]);

  const snapshot = runtime.version.snapshot;
  const form = snapshot.form;
  const menuName = snapshot.menu.name;
  const approvalInvolved = isApprovalInvolved(snapshot);
  const dirty = JSON.stringify(values) !== baseline;
  dirtyRef.current = dirty;

  const handleChange = (fieldId: ID, value: FieldValue) => {
    setValues((previous) => ({ ...previous, [fieldId]: value }));
  };

  /** 校验失败后滚动／聚焦到第一个错误字段，并提示错误数量（R-16）。 */
  const revealErrors = (next: Record<ID, string>) => {
    const count = Object.values(next).filter(Boolean).length;
    if (count === 0) {
      return;
    }
    message.error(validationCountText(count));
    const first = firstErrorFieldId(next);
    if (!first) {
      return;
    }
    // 等错误文案渲染完成后再定位。
    setTimeout(() => {
      revealField(bodyRef.current, first);
    }, 0);
  };

  const reloadLatestMeta = async () => {
    try {
      const latest = await ledgerService.getRuntimeMeta(ledgerCode, 'web');
      setRuntime(latest);
      onMetaUpdated?.(latest);
    } catch {
      // 重新读取失败时保留当前配置，后续仍由外层刷新兜底。
    }
  };

  const requestClose = () => {
    if (submitting) {
      return;
    }
    if (activeMode === 'view' || !dirty) {
      onCancel();
      return;
    }
    modal.confirm({
      title: '表单尚未保存，是否放弃本次输入？',
      okText: '放弃',
      cancelText: '继续编辑',
      okButtonProps: { danger: true },
      onOk: () => onCancel(),
    });
  };

  /** 从查看切到编辑（底部「编辑」按钮或提交校验失败带出字段错误时）。 */
  const enterEdit = (nextErrors?: Record<ID, string>) => {
    const target = liveRecord ?? record;
    if (!target) {
      return;
    }
    setPersistedRecord(target);
    setValues({ ...target.values });
    setBaseline(JSON.stringify(target.values));
    setErrors(nextErrors ?? {});
    setConfigUpdated(false);
    setSaving(null);
    setActiveMode('edit');
  };

  /** 查看触发的编辑保存后停留在查看；从列表打开的新增/编辑照旧交给外层关闭。 */
  const finishSaved = (saved: LedgerRecord, savedMode: 'create' | 'edit') => {
    if (mode === 'view') {
      setLiveRecord(saved);
      setPersistedRecord(saved);
      setActiveMode('view');
      setDetailRefreshKey((value) => value + 1);
      onRefresh?.();
      onSaved(saved, savedMode);
      return;
    }
    onSaved(saved, savedMode);
  };

  const handleDetailChanged = () => {
    setDetailRefreshKey((value) => value + 1);
    const targetId = liveRecord?.id ?? record?.id;
    if (targetId) {
      void ledgerService
        .getRecord(runtime.ledger.id, targetId)
        .then((fresh) => setLiveRecord(fresh))
        .catch(() => {
          // 记录已删除或权限失效时由外层 onRefresh 刷新列表与入口。
        });
    }
    onRefresh?.();
  };

  const handleSave = async (submitAfter: boolean) => {
    if (submitting) {
      return;
    }
    const editMode: 'create' | 'edit' =
      activeMode === 'create' ? 'create' : 'edit';
    const normalized = normalizeFormValues(form, values, editMode);
    const validationForm =
      submitAfter || !approvalInvolved ? form : withoutRequiredFields(form);
    const localErrors = validateFormValues(validationForm, normalized, {
      mode: editMode,
      optionSources,
      selectCtx,
    });
    setErrors(localErrors);
    if (Object.keys(localErrors).length > 0) {
      revealErrors(localErrors);
      return;
    }
    setSaving(submitAfter ? 'submit' : 'draft');
    try {
      const saved = await ledgerService.saveRecord({
        ledgerId: runtime.ledger.id,
        recordId: persistedRecord?.id,
        baseRev: persistedRecord?.rev,
        values: normalized,
        terminal: 'web',
      });
      setPersistedRecord(saved);
      if (submitAfter) {
        try {
          const submitted = await ledgerService.submitRecord({
            ledgerId: runtime.ledger.id,
            recordId: saved.id,
            terminal: 'web',
          });
          message.success('已提交审批');
          finishSaved(submitted, editMode);
        } catch (submitFailure) {
          const submitError = submitFailure as ServiceError;
          if (submitError.code === 'VALIDATION') {
            const next: Record<ID, string> = {};
            for (const issue of submitError.issues) {
              if (issue.tab === 'form' && form.fields[issue.target]) {
                next[issue.target] = issue.message;
              }
            }
            if (Object.keys(next).length > 0) {
              setErrors(next);
              revealErrors(next);
            }
          }
          message.error(submitError.message);
        }
        return;
      }
      if (approvalInvolved) {
        message.success('已暂存');
      } else if (editMode === 'create') {
        if (hasVisibleSerialNo(form) && saved.sys.businessNo === null) {
          message.warning('记录已保存，业务编号未生成。');
        } else {
          message.success('创建成功');
        }
      } else {
        message.success('保存成功');
      }
      finishSaved(saved, editMode);
    } catch (failure) {
      const error = failure as ServiceError;
      if (error.code === 'VALIDATION') {
        try {
          const latest = await ledgerService.getRuntimeMeta(ledgerCode, 'web');
          if (latest.version.version > runtime.version.version) {
            setRuntime(latest);
            setConfigUpdated(true);
            onMetaUpdated?.(latest);
          }
        } catch {
          // 重新读取失败时保留原表单，字段错误仍按原配置显示。
        }
        const next: Record<ID, string> = {};
        for (const issue of error.issues) {
          if (issue.target) {
            next[issue.target] = issue.message;
          }
        }
        setErrors(next);
        revealErrors(next);
      } else if (
        error.code === 'CONFLICT' ||
        error.code === 'NOT_FOUND' ||
        error.code === 'FORBIDDEN'
      ) {
        message.error(error.message);
        if (error.code === 'NOT_FOUND') {
          onCancel();
        }
        onRefresh?.();
      } else {
        message.error(
          error.message.endsWith('。')
            ? error.message
            : `保存失败：${error.message}。请核对后重试`,
        );
      }
    } finally {
      setSaving(null);
    }
  };

  const errorCount = Object.values(errors).filter(Boolean).length;
  // 提交只给创建人；新增时当前用户就是创建人（Q04 第 4 节、决定 11）。
  const canSubmit =
    approvalInvolved &&
    runtime.allowedOps.includes('submit') &&
    (activeMode === 'create' || record?.sys.createBy === currentUserId);

  // 外部带入字段错误时，等表单渲染完成后定位到第一个出错字段。
  useEffect(() => {
    if (!open || !initialErrors || activeMode === 'view') {
      return;
    }
    const count = Object.values(initialErrors).filter(Boolean).length;
    if (count === 0) {
      return;
    }
    setTimeout(() => {
      revealErrors(initialErrors);
    }, 0);
  }, [open, record?.id, initialErrors, activeMode]);

  const title =
    activeMode === 'create'
      ? `新增${menuName}记录`
      : activeMode === 'edit'
        ? `编辑${menuName}记录`
        : `${menuName}详情`;

  const footer =
    activeMode === 'view' ? (
      <Space>
        <Button onClick={onCancel}>关闭</Button>
        {detail.canEdit ? (
          <Button type="primary" onClick={() => enterEdit()}>
            编辑
          </Button>
        ) : null}
      </Space>
    ) : (
      <Space>
        <Button onClick={requestClose} disabled={submitting}>
          取消
        </Button>
        {approvalInvolved ? (
          <>
            <Button
              loading={saving === 'draft'}
              disabled={submitting && saving !== 'draft'}
              onClick={() => void handleSave(false)}
            >
              {saving === 'draft' ? '保存中…' : '暂存'}
            </Button>
            {canSubmit ? (
              <Button
                type="primary"
                loading={saving === 'submit'}
                disabled={submitting && saving !== 'submit'}
                onClick={() => void handleSave(true)}
              >
                {saving === 'submit' ? '处理中…' : '提交'}
              </Button>
            ) : null}
          </>
        ) : (
          <Button
            type="primary"
            loading={saving === 'draft'}
            disabled={submitting && saving !== 'draft'}
            onClick={() => void handleSave(false)}
          >
            {saving === 'draft' ? '保存中…' : '保存'}
          </Button>
        )}
      </Space>
    );

  return (
    <Modal
      open={open}
      title={title}
      width="min(1080px, 92vw)"
      onCancel={requestClose}
      mask={{ closable: false }}
      // 提交中不允许关闭，避免用户误以为已取消（R-17）。
      closable={!submitting}
      keyboard={!submitting}
      styles={{
        body: {
          maxHeight: '60vh',
          overflowX: 'hidden',
          overflowY: 'auto',
        },
      }}
      footer={footer}
    >
      {activeMode === 'view' ? (
        liveRecord ? (
          <RecordDetailView
            meta={runtime}
            record={liveRecord}
            optionSources={optionSources}
            displayCtx={displayCtx}
            todoTaskId={detail.todoTaskId}
            pendingOperationKey={detail.pendingOperationKey}
            flowOps={detail.flowOps}
            notice={viewNotice}
            refreshKey={detailRefreshKey}
            onChanged={handleDetailChanged}
            onMetaReload={() => void reloadLatestMeta()}
            onRequestEdit={(nextErrors) => enterEdit(nextErrors)}
          />
        ) : null
      ) : (
        <>
          {configUpdated ? (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 16 }}
              title="台账配置已更新，已按新版表单重新显示，请核对后重新保存"
            />
          ) : null}
          {errorCount > 0 ? (
            <Alert
              type="error"
              showIcon
              style={{ marginBottom: 16 }}
              title={validationCountText(errorCount)}
            />
          ) : null}
          <div ref={bodyRef}>
            <FormRenderer
              form={form}
              mode={activeMode === 'create' ? 'create' : 'edit'}
              values={values}
              onChange={handleChange}
              errors={errors}
              record={record}
              optionSources={optionSources}
              selectCtx={selectCtx}
              ctx={displayCtx}
              currentUserId={currentUserId}
            />
          </div>
        </>
      )}
    </Modal>
  );
}
