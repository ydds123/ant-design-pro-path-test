import { Col, Row } from 'antd';
import type { DisplayCtx } from '../engine/rules/fieldDisplay';
import {
  type FormMode,
  type FormValues,
  visibleFormLayout,
} from '../engine/rules/formValues';
import type {
  FieldConfig,
  FieldValue,
  FormConfig,
  ID,
  LedgerRecord,
  OptionSource,
} from '../engine/types';
import { FIELD_REGISTRY } from './fields/registry';
import TipIcon from './TipIcon';

export interface FormRendererProps {
  form: FormConfig;
  mode: FormMode;
  values: FormValues;
  onChange?(fieldId: ID, value: FieldValue): void;
  errors?: Record<ID, string>;
  /** 新增为 null */
  record: LedgerRecord | null;
  optionSources: OptionSource[];
  ctx: DisplayCtx;
}

interface FieldBlockProps {
  field: FieldConfig;
  mode: FormMode;
  value: FieldValue | undefined;
  error?: string;
  onChange?: (fieldId: ID, value: FieldValue) => void;
  record: LedgerRecord | null;
  optionSources: OptionSource[];
  ctx: DisplayCtx;
}

function FieldBlock({
  field,
  mode,
  value,
  error,
  onChange,
  record,
  optionSources,
  ctx,
}: FieldBlockProps) {
  const entry = FIELD_REGISTRY[field.type];
  const withStar = mode !== 'view' && field.required;
  return (
    <div id={`field-${field.id}`} style={{ marginBottom: 16 }}>
      <div style={{ marginBottom: 4, lineHeight: '22px' }}>
        {withStar ? (
          <span style={{ color: '#ff4d4f', marginInlineEnd: 4 }}>*</span>
        ) : null}
        <span style={{ color: 'rgba(0,0,0,0.85)' }}>{field.name}</span>
        <TipIcon html={field.tipHtml} />
      </div>
      {mode === 'view' ? (
        <entry.View field={field} value={value} record={record} ctx={ctx} />
      ) : (
        <entry.Edit
          field={field}
          value={value}
          onChange={(next) => onChange?.(field.id, next)}
          error={error}
          optionSources={optionSources}
          mode={mode}
          record={record}
          ctx={ctx}
        />
      )}
      {error ? (
        <div style={{ color: '#ff4d4f', fontSize: 12, marginTop: 4 }}>
          {error}
        </div>
      ) : null}
    </div>
  );
}

/**
 * 表单渲染器：按画布分组与字段占比排版，新增、编辑、查看三种模式共用（PRD 3.3、5.1）。
 * 不自带保存按钮，由调用方放置。
 */
export default function FormRenderer({
  form,
  mode,
  values,
  onChange,
  errors,
  record,
  optionSources,
  ctx,
}: FormRendererProps) {
  const layout = visibleFormLayout(form);
  return (
    <div>
      {layout.map((item) => {
        if (item.kind === 'standalone') {
          return (
            <div
              key={item.field.id}
              style={{
                border: '1px solid #f0f0f0',
                borderRadius: 8,
                padding: 12,
                marginBottom: 16,
              }}
            >
              <FieldBlock
                field={item.field}
                mode={mode}
                value={values[item.field.id]}
                error={errors?.[item.field.id]}
                onChange={onChange}
                record={record}
                optionSources={optionSources}
                ctx={ctx}
              />
            </div>
          );
        }
        return (
          <div key={item.id} style={{ marginBottom: 24 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                paddingBottom: 8,
                marginBottom: 16,
                borderBottom: '1px solid #f0f0f0',
              }}
            >
              <span
                style={{
                  width: 3,
                  height: 16,
                  borderRadius: 2,
                  background: '#1677ff',
                  display: 'inline-block',
                }}
              />
              <span style={{ fontSize: 16, fontWeight: 600 }}>{item.name}</span>
            </div>
            <Row gutter={16}>
              {item.fields.map((field) => (
                <Col key={field.id} span={field.widthRatio === 100 ? 24 : 12}>
                  <FieldBlock
                    field={field}
                    mode={mode}
                    value={values[field.id]}
                    error={errors?.[field.id]}
                    onChange={onChange}
                    record={record}
                    optionSources={optionSources}
                    ctx={ctx}
                  />
                </Col>
              ))}
            </Row>
          </div>
        );
      })}
    </div>
  );
}
