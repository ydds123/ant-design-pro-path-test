import { ArrowLeftOutlined } from '@ant-design/icons';
import { Alert, App, Button } from 'antd';
import { useState } from 'react';
import type { DisplayCtx } from '../../engine/rules/fieldDisplay';
import {
  type FormValues,
  initialValues,
  normalizeFormValues,
  validateFormValues,
  visibleFormLayout,
} from '../../engine/rules/formValues';
import { ledgerService } from '../../engine/service';
import type { RuntimeMeta, ServiceError } from '../../engine/serviceContract';
import type {
  FieldValue,
  ID,
  LedgerRecord,
  OptionSource,
} from '../../engine/types';
import FormRenderer from '../../shared/FormRenderer';

export type AppRecordFormMode = 'create' | 'edit';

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
  const initial = record
    ? { ...record.values }
    : initialValues(meta.version.snapshot.form, optionSources);
  const [runtime, setRuntime] = useState<RuntimeMeta>(meta);
  const [values, setValues] = useState<FormValues>(initial);
  const [initialJson] = useState(() => JSON.stringify(initial));
  const [errors, setErrors] = useState<Record<ID, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [configUpdated, setConfigUpdated] = useState(false);

  const snapshot = runtime.version.snapshot;
  const form = snapshot.form;
  const dirty = JSON.stringify(values) !== initialJson;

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
    modal.confirm({
      title: '本次填写尚未保存',
      okText: '继续编辑',
      cancelText: '放弃',
      onOk: () => undefined,
      onCancel: () => onClose(),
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
    });
    setErrors(localErrors);
    if (Object.keys(localErrors).length > 0) {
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
        try {
          const latest = await ledgerService.getRuntimeMeta(ledgerCode, 'app');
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
        <Button
          type="text"
          size="small"
          icon={<ArrowLeftOutlined />}
          aria-label="返回"
          onClick={handleBack}
        />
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
          ctx={displayCtx}
          layout="app"
          terminal="app"
        />
      </div>
    </div>
  );
}
