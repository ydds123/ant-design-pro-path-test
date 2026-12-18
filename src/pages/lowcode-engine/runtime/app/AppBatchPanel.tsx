import { ArrowLeftOutlined } from '@ant-design/icons';
import { Alert, Button, Checkbox, Empty, Space, Tooltip } from 'antd';
import { useMemo, useState } from 'react';
import {
  effectiveBatchFields,
  isEmptyBatchValue,
  validateBatchValues,
} from '../../engine/rules/batch';
import type { DisplayCtx } from '../../engine/rules/fieldDisplay';
import { formatFieldValue } from '../../engine/rules/fieldDisplay';
import type { FormValues } from '../../engine/rules/formValues';
import { ledgerService } from '../../engine/service';
import type {
  BatchResultItem,
  ServiceError,
} from '../../engine/serviceContract';
import type {
  FieldValue,
  FormConfig,
  ID,
  ListConfig,
  OptionSource,
} from '../../engine/types';
import { FIELD_REGISTRY } from '../../shared/fields/registry';
import { BLOCK_BUTTON_STYLE, ICON_BUTTON_STYLE } from './touchTargets';

type BatchStep = 'select' | 'confirm' | 'result';

const NO_FIELD_HINT = '请选择要批量修改的字段';
const NO_VALUE_HINT = '没有可提交的修改';

export interface AppBatchPanelProps {
  ledgerId: ID;
  form: FormConfig;
  list: ListConfig;
  recordIds: ID[];
  /** A-06：记录 ID → 卡片主标题，结果步用它回显对得回卡片的名称 */
  recordLabels?: Record<ID, string>;
  optionSources: OptionSource[];
  ctx: DisplayCtx;
  onCancel(): void;
  /** 结果步完成后调用：退出批量模式并刷新卡片 */
  onDone(): void;
}

/**
 * APP 批量修改（PRD 4.2「批量模式」、5.7）：选字段 → 填值 → 确认 → 逐条结果与重试。
 * 字段取 APP 端批量白名单的有效字段，提交通道为 terminal='app'；文案同 Web 端。
 */
export default function AppBatchPanel({
  ledgerId,
  form,
  list,
  recordIds,
  recordLabels = {},
  optionSources,
  ctx,
  onCancel,
  onDone,
}: AppBatchPanelProps) {
  const [step, setStep] = useState<BatchStep>('select');
  const [checked, setChecked] = useState<Set<ID>>(new Set());
  const [values, setValues] = useState<FormValues>({});
  const [errors, setErrors] = useState<Record<ID, string>>({});
  const [hint, setHint] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const [submitValues, setSubmitValues] = useState<FormValues>({});
  const [results, setResults] = useState<BatchResultItem[]>([]);

  const fields = useMemo(
    () => effectiveBatchFields(form, list, 'app'),
    [form, list],
  );

  const toggle = (fieldId: ID, next: boolean) => {
    setChecked((previous) => {
      const copy = new Set(previous);
      if (next) {
        copy.add(fieldId);
      } else {
        copy.delete(fieldId);
      }
      return copy;
    });
  };

  const changeValue = (fieldId: ID, value: FieldValue) => {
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

  const handleNext = () => {
    const chosen = fields.filter((field) => checked.has(field.id));
    if (chosen.length === 0) {
      setHint(NO_FIELD_HINT);
      return;
    }
    const filled: FormValues = {};
    for (const field of chosen) {
      const value = values[field.id];
      if (!isEmptyBatchValue(value)) {
        filled[field.id] = value;
      }
    }
    if (Object.keys(filled).length === 0) {
      setHint(NO_VALUE_HINT);
      return;
    }
    const nextErrors = validateBatchValues(form, filled, optionSources);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setHint(undefined);
      return;
    }
    setSubmitValues(filled);
    setHint(undefined);
    setStep('confirm');
  };

  const mergeResults = (items: BatchResultItem[]) => {
    setResults((previous) => {
      const map = new Map(previous.map((item) => [item.targetId, item]));
      for (const item of items) {
        map.set(item.targetId, item);
      }
      const ordered: BatchResultItem[] = [];
      for (const recordId of recordIds) {
        const item = map.get(recordId);
        if (item) {
          ordered.push(item);
        }
      }
      return ordered;
    });
  };

  const submit = async (targetIds: ID[]) => {
    if (submitting || targetIds.length === 0) {
      return;
    }
    setSubmitting(true);
    try {
      const items = await ledgerService.batchUpdateRecords({
        ledgerId,
        terminal: 'app',
        recordIds: targetIds,
        values: submitValues,
      });
      mergeResults(items);
    } catch (failure) {
      const error = failure as ServiceError;
      mergeResults(
        targetIds.map((targetId) => ({
          targetId,
          ok: false,
          message: error.message,
        })),
      );
    } finally {
      setSubmitting(false);
      setStep('result');
    }
  };

  const successCount = results.filter((item) => item.ok).length;
  const failedItems = results.filter((item) => !item.ok);
  const failCount = failedItems.length;

  const handleBack = () => {
    if (submitting) {
      return;
    }
    if (step === 'select') {
      onCancel();
      return;
    }
    if (step === 'confirm') {
      setStep('select');
      return;
    }
    onDone();
  };

  const footer = () => {
    if (step === 'select') {
      return (
        <Space style={{ width: '100%', justifyContent: 'flex-end' }}>
          <Button style={BLOCK_BUTTON_STYLE} onClick={onCancel}>
            取消
          </Button>
          <Button
            type="primary"
            style={BLOCK_BUTTON_STYLE}
            onClick={handleNext}
          >
            下一步
          </Button>
        </Space>
      );
    }
    if (step === 'confirm') {
      return (
        <Space style={{ width: '100%', justifyContent: 'flex-end' }}>
          <Button
            disabled={submitting}
            style={BLOCK_BUTTON_STYLE}
            onClick={() => setStep('select')}
          >
            返回修改
          </Button>
          <Button
            type="primary"
            loading={submitting}
            style={BLOCK_BUTTON_STYLE}
            onClick={() => {
              void submit(recordIds);
            }}
          >
            {submitting ? '处理中…' : '确认提交'}
          </Button>
        </Space>
      );
    }
    return (
      <Space style={{ width: '100%', justifyContent: 'flex-end' }}>
        {failCount > 0 ? (
          <Button
            loading={submitting}
            style={BLOCK_BUTTON_STYLE}
            onClick={() => {
              void submit(failedItems.map((item) => item.targetId));
            }}
          >
            {submitting ? '处理中…' : '重试失败项'}
          </Button>
        ) : null}
        <Button
          type="primary"
          disabled={submitting}
          style={BLOCK_BUTTON_STYLE}
          onClick={onDone}
        >
          完成
        </Button>
      </Space>
    );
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
          批量修改
        </div>
        <span style={{ display: 'inline-block', width: 32 }} />
      </div>
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 12 }}>
        {step === 'select' ? (
          <div>
            {hint ? (
              <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 12 }}
                title={hint}
              />
            ) : null}
            {fields.length === 0 ? (
              <Empty description="暂无可批量修改的字段" />
            ) : (
              fields.map((field) => {
                const Edit = FIELD_REGISTRY[field.type].Edit;
                const selected = checked.has(field.id);
                const error = errors[field.id];
                return (
                  <div
                    key={field.id}
                    style={{
                      padding: '12px 0',
                      borderBottom: '1px solid #f0f0f0',
                    }}
                  >
                    <Checkbox
                      checked={selected}
                      onChange={(event) =>
                        toggle(field.id, event.target.checked)
                      }
                    >
                      {field.name}
                    </Checkbox>
                    {selected ? (
                      <div style={{ marginTop: 8 }}>
                        <Edit
                          field={field}
                          value={values[field.id]}
                          onChange={(value) => changeValue(field.id, value)}
                          error={error}
                          optionSources={optionSources}
                          formValues={values}
                          mode="edit"
                          record={null}
                          ctx={ctx}
                          terminal="app"
                        />
                        {error ? (
                          <div
                            style={{
                              color: '#ff4d4f',
                              fontSize: 12,
                              marginTop: 4,
                            }}
                          >
                            {error}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
        ) : null}
        {step === 'confirm' ? (
          <div>
            <div style={{ marginBottom: 12, fontSize: 14 }}>
              {`将修改 ${recordIds.length} 条记录的以下字段`}
            </div>
            <ul style={{ margin: 0, paddingInlineStart: 20 }}>
              {fields
                .filter((field) => submitValues[field.id] !== undefined)
                .map((field) => (
                  <li key={field.id} style={{ marginBottom: 4 }}>
                    {`${field.name}：${formatFieldValue(
                      field,
                      submitValues[field.id],
                      ctx,
                    )}`}
                  </li>
                ))}
            </ul>
          </div>
        ) : null}
        {step === 'result' ? (
          <div>
            <div style={{ marginBottom: 12, fontSize: 14 }}>
              {`已成功 ${successCount} 项，失败 ${failCount} 项`}
            </div>
            {failedItems.map((item) => (
              <div
                key={item.targetId}
                style={{ color: '#ff4d4f', fontSize: 13, marginBottom: 4 }}
              >
                {`${
                  recordLabels[item.targetId] ?? `记录 ${item.targetId}`
                }：${item.message ?? ''}`}
              </div>
            ))}
          </div>
        ) : null}
      </div>
      <div
        style={{
          flex: '0 0 auto',
          padding: 12,
          background: '#fff',
          borderTop: '1px solid #f0f0f0',
        }}
      >
        {footer()}
      </div>
    </div>
  );
}
