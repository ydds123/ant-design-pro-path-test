import { ArrowLeftOutlined } from '@ant-design/icons';
import { Alert, App, Button, Tooltip } from 'antd';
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
  FormConfig,
  ID,
  LedgerRecord,
  OptionSource,
  Role,
} from '../../engine/types';
import { APP_PHONE_CONTENT_ID } from '../../shared/detail/DetailTableDrawer';
import FormRenderer from '../../shared/FormRenderer';
import { recordLabel } from '../../shared/recordLabel';
import { useServiceRequest } from '../../shared/useServiceRequest';
import SubmitDialog from '../../shared/workflow/SubmitDialog';
import {
  BLOCK_BUTTON_STYLE,
  ICON_BUTTON_STYLE,
  TEXT_BUTTON_STYLE,
} from './touchTargets';
import { summarizeValidationErrors } from './validationFeedback';

export type AppRecordFormMode = 'create' | 'edit';

/** 空业务数据只建一次，避免每次渲染都换引用导致初始值副作用反复触发。 */
const EMPTY_BUSINESS_DATA = emptyBusinessData();

/** APP 弹窗留在手机外框内：与 FX2 详情抽屉使用同一个手机外框内容容器。 */
function appPhoneContainer(): HTMLElement {
  return document.getElementById(APP_PHONE_CONTENT_ID) ?? document.body;
}

export interface AppRecordFormProps {
  mode: AppRecordFormMode;
  ledgerCode: string;
  record: LedgerRecord | null;
  meta: RuntimeMeta;
  optionSources: OptionSource[];
  displayCtx: DisplayCtx;
  /** 外部校验（如提交前校验）失败时带入的字段错误，用于定位字段 */
  initialErrors?: Record<ID, string>;
  onClose(): void;
  onSaved(record: LedgerRecord, mode: AppRecordFormMode): void;
  onMetaUpdated?(meta: RuntimeMeta): void;
  onRefresh?(): void;
}

/** 正式版表单里是否有可见的单据编号字段（PRD 5.2 的未生成提示）。 */
function hasVisibleSerialNo(form: RuntimeMeta['version']['snapshot']['form']) {
  return visibleFormLayout(form).some((item) => {
    const fields = item.kind === 'group' ? item.fields : [item.field];
    return fields.some((field) => field.type === 'serialNo');
  });
}

/**
 * APP 新增／编辑（PRD 4.2「新增」「查看与编辑」）：外框内整页表单。
 * 保存校验、错误提示与编辑期间发布新版的处理同 Web 的 RecordFormDrawer；
 * 有未保存输入时返回先确认「本次填写尚未保存」。
 */
export default function AppRecordForm({
  mode,
  ledgerCode,
  record,
  meta,
  optionSources,
  displayCtx,
  initialErrors,
  onClose,
  onSaved,
  onMetaUpdated,
  onRefresh,
}: AppRecordFormProps) {
  const { message, modal } = App.useApp();
  const currentUserId = useDemoState((state) => state.demo.currentUserId);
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
  const initial = record
    ? { ...record.values }
    : initialValues(meta.version.snapshot.form, optionSources, selectCtx);
  const [runtime, setRuntime] = useState<RuntimeMeta>(meta);
  const [values, setValues] = useState<FormValues>(initial);
  const [initialJson, setInitialJson] = useState(() => JSON.stringify(initial));
  const [errors, setErrors] = useState<Record<ID, string>>(initialErrors ?? {});
  const [saving, setSaving] = useState<'save' | 'saveSubmit' | null>(null);
  const [pendingSubmit, setPendingSubmit] = useState<LedgerRecord | null>(null);
  const submitting = saving !== null || pendingSubmit !== null;
  const [configUpdated, setConfigUpdated] = useState(false);
  // 业务数据异步到达时才补齐默认值，用户已输入时不覆盖。
  const dirtyRef = useRef(false);

  useEffect(() => {
    if (record || dirtyRef.current) {
      return;
    }
    const next = initialValues(
      runtime.version.snapshot.form,
      optionSources,
      selectCtx,
    );
    setValues(next);
    setInitialJson(JSON.stringify(next));
  }, [businessRequest.data, rolesRequest.data]);

  const snapshot = runtime.version.snapshot;
  const form = snapshot.form;
  const dirty = JSON.stringify(values) !== initialJson;
  dirtyRef.current = dirty;

  const handleChange = (fieldId: ID, value: FieldValue) => {
    setValues((previous) => ({ ...previous, [fieldId]: value }));
  };

  const handleBack = () => {
    if (submitting) {
      return;
    }
    if (!dirty) {
      onClose();
      return;
    }
    // A-11：危险动作放在主按钮，默认焦点在「继续编辑」，Esc 只关闭确认框、不丢输入。
    modal.confirm({
      title: '本次填写尚未保存',
      content: '返回后本次填写的内容将丢失。',
      okText: '放弃并返回',
      okButtonProps: { danger: true },
      cancelText: '继续编辑',
      focusable: { autoFocusButton: 'cancel' },
      onOk: () => onClose(),
    });
  };

  /**
   * A-01：校验失败时提示错误数量并滚动到第一个出错字段（PRD 5.1
   * 「校验不通过时定位到对应字段并保留输入」）。滚动放在下一帧，
   * 保证配置刚更新、字段刚重新渲染时锚点已经存在。
   */
  const revealValidationErrors = (
    nextErrors: Record<ID, string>,
    targetForm: FormConfig,
  ) => {
    const feedback = summarizeValidationErrors(targetForm, nextErrors);
    if (!feedback.message) {
      return;
    }
    message.error(feedback.message);
    if (!feedback.anchorId || typeof window === 'undefined') {
      return;
    }
    const anchorId = feedback.anchorId;
    window.requestAnimationFrame(() => {
      document
        .getElementById(anchorId)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  useEffect(() => {
    if (!initialErrors) {
      return;
    }
    if (Object.values(initialErrors).some(Boolean)) {
      revealValidationErrors(initialErrors, runtime.version.snapshot.form);
    }
    // 只在挂载时定位外部带入的字段错误；后续输入变化由字段 onChange 清除。
  }, []);

  const finishPendingSubmit = (submitted?: LedgerRecord) => {
    const target = submitted ?? pendingSubmit;
    setPendingSubmit(null);
    if (target) {
      onSaved(target, mode);
    }
  };

  /** 提交校验失败时回到表单并定位到出错字段（P05/P06 失败处理）。 */
  const handleSubmitFieldIssues = (issues: ValidationIssue[]) => {
    const next: Record<ID, string> = {};
    const formFields = runtime.version.snapshot.form.fields;
    for (const issue of issues) {
      if (issue.tab === 'form' && formFields[issue.target]) {
        next[issue.target] = issue.message;
      }
    }
    if (Object.keys(next).length === 0) {
      return;
    }
    setPendingSubmit(null);
    setErrors(next);
    window.setTimeout(() => {
      revealValidationErrors(next, runtime.version.snapshot.form);
    }, 0);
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
      revealValidationErrors(localErrors, form);
      return;
    }
    setSaving(submitAfter ? 'saveSubmit' : 'save');
    try {
      const saved = await ledgerService.saveRecord({
        ledgerId: runtime.ledger.id,
        recordId: mode === 'edit' ? (record?.id ?? undefined) : undefined,
        baseRev: mode === 'edit' ? record?.rev : undefined,
        values: normalized,
        terminal: 'app',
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
        let errorForm = form;
        try {
          const latest = await ledgerService.getRuntimeMeta(ledgerCode, 'app');
          if (latest.version.version > runtime.version.version) {
            setRuntime(latest);
            setConfigUpdated(true);
            onMetaUpdated?.(latest);
            errorForm = latest.version.snapshot.form;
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
        revealValidationErrors(next, errorForm);
      } else if (
        error.code === 'CONFLICT' ||
        error.code === 'NOT_FOUND' ||
        error.code === 'FORBIDDEN'
      ) {
        message.error(error.message);
        if (error.code === 'NOT_FOUND') {
          onClose();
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

  const approvalInvolved = isApprovalInvolved(runtime.version.snapshot);
  // 只有创建人能提交（FX6 第 2 节）；新增时当前用户一定是创建人。
  const canSaveAndSubmit =
    approvalInvolved &&
    runtime.allowedOps.includes('submit') &&
    (mode === 'create' || record?.sys.createBy === currentUserId);

  return (
    <>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          background: '#f5f5f5',
          zIndex: 20,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            height: 52,
            flex: '0 0 52px',
            paddingInline: 8,
            background: '#fff',
            borderBottom: '1px solid #f0f0f0',
          }}
        >
          <Tooltip title="返回">
            <Button
              type="text"
              size="small"
              icon={<ArrowLeftOutlined />}
              aria-label="返回"
              style={ICON_BUTTON_STYLE}
              onClick={handleBack}
            />
          </Tooltip>
          <div
            style={{
              flex: 1,
              textAlign: 'center',
              fontSize: 16,
              fontWeight: 600,
            }}
          >
            {mode === 'create' ? '新增' : '编辑'}
          </div>
          <Button
            type="primary"
            size="small"
            loading={saving === 'save'}
            disabled={submitting && saving !== 'save'}
            style={TEXT_BUTTON_STYLE}
            onClick={() => {
              void handleSave(false);
            }}
          >
            {saving === 'save' ? '保存中…' : '保存'}
          </Button>
        </div>
        <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 12 }}>
          {configUpdated ? (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 12 }}
              title="台账配置已更新，已按新版表单重新显示，请核对后重新保存"
            />
          ) : null}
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
            layout="app"
            terminal="app"
          />
        </div>
        {canSaveAndSubmit ? (
          <div
            style={{
              flex: '0 0 auto',
              padding: 12,
              background: '#fff',
              borderTop: '1px solid #f0f0f0',
            }}
          >
            <Button
              block
              type="primary"
              loading={saving === 'saveSubmit'}
              disabled={submitting && saving !== 'saveSubmit'}
              style={BLOCK_BUTTON_STYLE}
              onClick={() => {
                void handleSave(true);
              }}
            >
              {saving === 'saveSubmit' ? '保存中…' : '保存并提交'}
            </Button>
          </div>
        ) : null}
      </div>
      {pendingSubmit ? (
        <SubmitDialog
          open
          ledgerId={runtime.ledger.id}
          recordId={pendingSubmit.id}
          workflow={runtime.version.snapshot.workflow}
          terminal="app"
          recordLabel={recordLabel(
            pendingSubmit,
            runtime.version.snapshot,
            displayCtx,
          )}
          onCancel={() => finishPendingSubmit()}
          onSubmitted={(submitted) => finishPendingSubmit(submitted)}
          onRefresh={() => onRefresh?.()}
          onFieldIssues={handleSubmitFieldIssues}
          getContainer={appPhoneContainer}
        />
      ) : null}
    </>
  );
}
