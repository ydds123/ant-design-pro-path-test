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
import { ledgerService } from '../../engine/service';
import type { RuntimeMeta, ServiceError } from '../../engine/serviceContract';
import type {
  FieldValue,
  FormConfig,
  ID,
  LedgerRecord,
  OptionSource,
  Role,
} from '../../engine/types';
import FormRenderer from '../../shared/FormRenderer';
import { useServiceRequest } from '../../shared/useServiceRequest';
import { ICON_BUTTON_STYLE, TEXT_BUTTON_STYLE } from './touchTargets';
import { summarizeValidationErrors } from './validationFeedback';

export type AppRecordFormMode = 'create' | 'edit';

/** 空业务数据只建一次，避免每次渲染都换引用导致初始值副作用反复触发。 */
const EMPTY_BUSINESS_DATA = emptyBusinessData();

export interface AppRecordFormProps {
  mode: AppRecordFormMode;
  ledgerCode: string;
  record: LedgerRecord | null;
  meta: RuntimeMeta;
  optionSources: OptionSource[];
  displayCtx: DisplayCtx;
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
  onClose,
  onSaved,
  onMetaUpdated,
  onRefresh,
}: AppRecordFormProps) {
  const { message, modal } = App.useApp();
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
  const [errors, setErrors] = useState<Record<ID, string>>({});
  const [submitting, setSubmitting] = useState(false);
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

  const handleSave = async () => {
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
    setSubmitting(true);
    try {
      const saved = await ledgerService.saveRecord({
        ledgerId: runtime.ledger.id,
        recordId: mode === 'edit' ? (record?.id ?? undefined) : undefined,
        baseRev: mode === 'edit' ? record?.rev : undefined,
        values: normalized,
        terminal: 'app',
      });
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
      setSubmitting(false);
    }
  };

  return (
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
          loading={submitting}
          style={TEXT_BUTTON_STYLE}
          onClick={() => {
            void handleSave();
          }}
        >
          {submitting ? '保存中…' : '保存'}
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
    </div>
  );
}
