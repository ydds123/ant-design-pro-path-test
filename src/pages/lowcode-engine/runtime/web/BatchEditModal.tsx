import { Alert, Button, Checkbox, Empty, Modal, Space } from 'antd';
import { useEffect, useMemo, useState } from 'react';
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
  LedgerRecord,
  ListConfig,
  OptionSource,
} from '../../engine/types';
import { FIELD_REGISTRY } from '../../shared/fields/registry';
import { labelOfId, recordLabel } from '../../shared/recordLabel';

type BatchStep = 'select' | 'confirm' | 'result';

const NO_FIELD_HINT = '请选择要批量修改的字段';
const NO_VALUE_HINT = '没有可提交的修改';

export interface BatchEditModalProps {
  open: boolean;
  ledgerId: ID;
  form: FormConfig;
  list: ListConfig;
  recordIds: ID[];
  /** 所选记录（用于确认框与结果里显示业务编号或主标题）。 */
  records: LedgerRecord[];
  optionSources: OptionSource[];
  ctx: DisplayCtx;
  onCancel(): void;
  /** 结果步点「完成」后调用：刷新列表与计数。 */
  onDone(): void;
}

/**
 * Web 表单批量修改（PRD 5.7）：选字段 → 填值 → 确认 → 逐条结果与重试。
 * 勾选但未填的字段不提交；未选字段或全部未填时停在本步并提示。
 */
export default function BatchEditModal({
  open,
  ledgerId,
  form,
  list,
  recordIds,
  records,
  optionSources,
  ctx,
  onCancel,
  onDone,
}: BatchEditModalProps) {
  const [step, setStep] = useState<BatchStep>('select');
  const [checked, setChecked] = useState<Set<ID>>(new Set());
  const [values, setValues] = useState<FormValues>({});
  const [errors, setErrors] = useState<Record<ID, string>>({});
  const [hint, setHint] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const [submitValues, setSubmitValues] = useState<FormValues>({});
  const [results, setResults] = useState<BatchResultItem[]>([]);

  const fields = useMemo(
    () => effectiveBatchFields(form, list, 'web'),
    [form, list],
  );

  useEffect(() => {
    if (!open) {
      return;
    }
    setStep('select');
    setChecked(new Set());
    setValues({});
    setErrors({});
    setHint(undefined);
    setSubmitting(false);
    setSubmitValues({});
    setResults([]);
  }, [open]);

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

  const mergeResults = (_targetIds: ID[], items: BatchResultItem[]) => {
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
        terminal: 'web',
        recordIds: targetIds,
        values: submitValues,
      });
      mergeResults(targetIds, items);
    } catch (failure) {
      const error = failure as ServiceError;
      mergeResults(
        targetIds,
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

  const handleClose = () => {
    if (submitting) {
      return;
    }
    if (step === 'result') {
      onDone();
      return;
    }
    onCancel();
  };

  const successCount = results.filter((item) => item.ok).length;
  const failedItems = results.filter((item) => !item.ok);
  const failCount = failedItems.length;

  const footerFor = () => {
    if (step === 'select') {
      return (
        <Space>
          <Button onClick={onCancel}>取消</Button>
          <Button type="primary" onClick={handleNext}>
            下一步
          </Button>
        </Space>
      );
    }
    if (step === 'confirm') {
      return (
        <Space>
          <Button disabled={submitting} onClick={() => setStep('select')}>
            返回修改
          </Button>
          <Button
            type="primary"
            loading={submitting}
            onClick={() => void submit(recordIds)}
          >
            {submitting ? '处理中…' : '确认提交'}
          </Button>
        </Space>
      );
    }
    return (
      <Space>
        {failCount > 0 ? (
          <Button
            loading={submitting}
            onClick={() =>
              void submit(failedItems.map((item) => item.targetId))
            }
          >
            {submitting ? '处理中…' : '重试失败项'}
          </Button>
        ) : null}
        <Button type="primary" disabled={submitting} onClick={onDone}>
          完成
        </Button>
      </Space>
    );
  };

  return (
    <Modal
      open={open}
      width={640}
      title="批量修改"
      onCancel={handleClose}
      mask={{ closable: false }}
      footer={footerFor()}
    >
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
                    onChange={(event) => toggle(field.id, event.target.checked)}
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
          {/* 逐条列出所选对象，便于核对作用范围（PRD 5.7、R-20）。 */}
          <div style={{ marginTop: 16, fontSize: 13 }}>
            所选对象：
            <ul style={{ margin: '4px 0 0', paddingInlineStart: 20 }}>
              {records.map((record) => (
                <li key={record.id} style={{ marginBottom: 2 }}>
                  {recordLabel(record, { form, list }, ctx)}
                </li>
              ))}
            </ul>
          </div>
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
              {`${labelOfId(item.targetId, records, { form, list }, ctx)}：${item.message ?? ''}`}
            </div>
          ))}
        </div>
      ) : null}
    </Modal>
  );
}
