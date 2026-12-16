import { Alert, App, Button, Drawer, Space } from 'antd';
import { useEffect, useRef, useState } from 'react';
import type { DisplayCtx } from '../../engine/rules/fieldDisplay';
import {
  type FormValues,
  initialValues,
  normalizeFormValues,
  validateFormValues,
  visibleFormLayout,
} from '../../engine/rules/formValues';
import {
  emptyBusinessData,
  type SelectSourceCtx,
} from '../../engine/rules/selectSource';
import { isApprovalInvolved } from '../../engine/rules/workflow';
import { ledgerService } from '../../engine/service';
import type {
  RuntimeMeta,
  ServiceError,
  ValidationIssue,
} from '../../engine/serviceContract';
import { useDemoState } from '../../engine/store';
import type {
  FieldValue,
  ID,
  LedgerRecord,
  OptionSource,
  Role,
} from '../../engine/types';
import FormRenderer from '../../shared/FormRenderer';
import {
  firstErrorFieldId,
  revealField,
  validationCountText,
} from '../../shared/formErrors';
import { useServiceRequest } from '../../shared/useServiceRequest';
import SubmitDialog from '../../shared/workflow/SubmitDialog';

export type RecordFormMode = 'create' | 'edit';

/** 空业务数据只建一次，避免每次渲染都换引用导致初始值副作用反复触发。 */
const EMPTY_BUSINESS_DATA = emptyBusinessData();

export interface RecordFormDrawerProps {
  open: boolean;
  mode: RecordFormMode;
  ledgerCode: string;
  record: LedgerRecord | null;
  meta: RuntimeMeta;
  optionSources: OptionSource[];
  displayCtx: DisplayCtx;
  /** 外部校验（如提交前校验）失败时带入的字段错误，用于定位字段 */
  initialErrors?: Record<ID, string>;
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

/**
 * 新增／编辑抽屉（PRD 4.1、5.1）：
 * 保存前做本地校验，服务端校验失败按字段定位；
 * 编辑期间发布了新版时重新读取正式版并按新表单重新显示，保留已填值。
 */
export default function RecordFormDrawer({
  open,
  mode,
  ledgerCode,
  record,
  meta,
  optionSources,
  displayCtx,
  initialErrors,
  onCancel,
  onSaved,
  onMetaUpdated,
  onRefresh,
}: RecordFormDrawerProps) {
  const { message, modal } = App.useApp();
  const currentUserId = useDemoState((state) => state.demo.currentUserId);
  const [runtime, setRuntime] = useState<RuntimeMeta>(meta);
  const [values, setValues] = useState<FormValues>({});
  const [errors, setErrors] = useState<Record<ID, string>>({});
  const [saving, setSaving] = useState<'save' | 'saveSubmit' | null>(null);
  const [pendingSubmit, setPendingSubmit] = useState<LedgerRecord | null>(null);
  const submitting = saving !== null || pendingSubmit !== null;
  const [configUpdated, setConfigUpdated] = useState(false);
  // 打开时的初始值，用于关闭时判断是否有未保存输入（R-18）。
  const [baseline, setBaseline] = useState('{}');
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
  const selectCtx: SelectSourceCtx = {
    optionSources,
    businessData: businessRequest.data ?? EMPTY_BUSINESS_DATA,
    users: displayCtx.users,
    depts: displayCtx.depts,
    roles: rolesRequest.data ?? [],
  };
  // 业务数据异步到达时才补齐默认值，用户已输入时不覆盖。
  const dirtyRef = useRef(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    setRuntime(meta);
    setErrors(initialErrors ?? {});
    setSaving(null);
    setPendingSubmit(null);
    setConfigUpdated(false);
    const next = record
      ? { ...record.values }
      : initialValues(meta.version.snapshot.form, optionSources, selectCtx);
    setValues(next);
    setBaseline(JSON.stringify(next));
    // 只在打开抽屉或切换记录时重置；发布新版后保留用户已填的值。
  }, [open, mode, record?.id]);

  // 业务数据（分析对象等来源的默认选项）到达后补齐初始值：仍等于基线才应用。
  useEffect(() => {
    if (!open || record || dirtyRef.current) {
      return;
    }
    const next = initialValues(
      runtime.version.snapshot.form,
      optionSources,
      selectCtx,
    );
    setValues(next);
    setBaseline(JSON.stringify(next));
  }, [businessRequest.data, rolesRequest.data]);

  const snapshot = runtime.version.snapshot;
  const form = snapshot.form;
  const menuName = snapshot.menu.name;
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

  const requestClose = () => {
    if (submitting) {
      return;
    }
    if (!dirty) {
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

  const handleSave = async (submitAfter: boolean) => {
    if (submitting) {
      return;
    }
    const normalized = normalizeFormValues(form, values, mode);
    const localErrors = validateFormValues(form, normalized, {
      mode,
      optionSources,
      selectCtx,
    });
    setErrors(localErrors);
    if (Object.keys(localErrors).length > 0) {
      revealErrors(localErrors);
      return;
    }
    setSaving(submitAfter ? 'saveSubmit' : 'save');
    try {
      const saved = await ledgerService.saveRecord({
        ledgerId: runtime.ledger.id,
        recordId: mode === 'edit' ? (record?.id ?? undefined) : undefined,
        baseRev: mode === 'edit' ? record?.rev : undefined,
        values: normalized,
        terminal: 'web',
      });
      if (submitAfter) {
        setPendingSubmit(saved);
      } else {
        if (mode === 'create') {
          if (hasVisibleSerialNo(form) && saved.sys.businessNo === null) {
            message.warning('记录已保存，业务编号未生成。');
          } else {
            message.success('创建成功');
          }
        } else {
          message.success('保存成功');
        }
        onSaved(saved, mode);
      }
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

  const finishPendingSubmit = (submitted?: LedgerRecord) => {
    const target = submitted ?? pendingSubmit;
    setPendingSubmit(null);
    if (target) {
      onSaved(target, mode);
    }
  };

  /** 提交校验失败时回到编辑表单并定位到出错字段（P05 失败处理）。 */
  const handleSubmitFieldIssues = (issues: ValidationIssue[]) => {
    const next: Record<ID, string> = {};
    const formFields = runtime.version.snapshot.form.fields;
    for (const issue of issues) {
      if (issue.tab === 'form' && formFields[issue.target]) {
        next[issue.target] = issue.message;
      }
    }
    setPendingSubmit(null);
    if (Object.keys(next).length === 0) {
      return;
    }
    setErrors(next);
    setTimeout(() => {
      const count = Object.values(next).filter(Boolean).length;
      if (count > 0) {
        message.error(validationCountText(count));
      }
      const first = firstErrorFieldId(next);
      if (first) {
        revealField(bodyRef.current, first);
      }
    }, 0);
  };

  const errorCount = Object.values(errors).filter(Boolean).length;
  const approvalInvolved = isApprovalInvolved(runtime.version.snapshot);
  // 只有创建人能提交（FX6 第 2 节）；新增时当前用户一定是创建人。
  const canSaveAndSubmit =
    approvalInvolved &&
    runtime.allowedOps.includes('submit') &&
    (mode === 'create' || record?.sys.createBy === currentUserId);

  // 外部带入字段错误时，等表单渲染完成后定位到第一个出错字段。
  useEffect(() => {
    if (!open || !initialErrors) {
      return;
    }
    const count = Object.values(initialErrors).filter(Boolean).length;
    if (count === 0) {
      return;
    }
    setTimeout(() => {
      revealErrors(initialErrors);
    }, 0);
  }, [open, record?.id, initialErrors]);

  return (
    <>
      <Drawer
        open={open}
        size={800}
        title={`${mode === 'create' ? '新增' : '编辑'}${menuName}记录`}
        onClose={requestClose}
        mask={{ closable: false }}
        // 提交中不允许关闭，避免用户误以为已取消（R-17）。
        closable={!submitting}
        keyboard={!submitting}
        footer={
          <Space style={{ float: 'right' }}>
            <Button onClick={requestClose} disabled={submitting}>
              取消
            </Button>
            <Button
              type="primary"
              loading={saving === 'save'}
              disabled={submitting && saving !== 'save'}
              onClick={() => void handleSave(false)}
            >
              {saving === 'save' ? '保存中…' : '保存'}
            </Button>
            {canSaveAndSubmit ? (
              <Button
                type="primary"
                loading={saving === 'saveSubmit'}
                disabled={submitting && saving !== 'saveSubmit'}
                onClick={() => void handleSave(true)}
              >
                {saving === 'saveSubmit' ? '保存中…' : '保存并提交'}
              </Button>
            ) : null}
          </Space>
        }
      >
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
            mode={mode}
            values={values}
            onChange={handleChange}
            errors={errors}
            record={record}
            optionSources={optionSources}
            selectCtx={selectCtx}
            ctx={displayCtx}
          />
        </div>
      </Drawer>
      {pendingSubmit ? (
        <SubmitDialog
          open
          ledgerId={runtime.ledger.id}
          recordId={pendingSubmit.id}
          workflow={runtime.version.snapshot.workflow}
          terminal="web"
          onCancel={() => finishPendingSubmit()}
          onSubmitted={(submitted) => finishPendingSubmit(submitted)}
          onRefresh={() => onRefresh?.()}
          onFieldIssues={handleSubmitFieldIssues}
        />
      ) : null}
    </>
  );
}
