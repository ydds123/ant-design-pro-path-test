import { Col, Row } from 'antd';
import { applyConditionalDefaults } from '../engine/rules/conditionalDefaults';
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
  SystemFieldKey,
} from '../engine/types';
import { FIELD_REGISTRY } from './fields/registry';
import TipIcon from './TipIcon';

type SysValues = Partial<Record<SystemFieldKey, FieldValue>>;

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
  /** 条件默认的来源系统字段值；不传时按记录（编辑）或空对象（新增）推导。 */
  sysValues?: SysValues;
}

/** 从记录与显示上下文推导条件默认可用的系统字段值（PRD 5.4）。 */
function recordSysValues(
  record: LedgerRecord | null,
  ctx: DisplayCtx,
): SysValues {
  if (!record) {
    return {};
  }
  const userName = (id: ID) =>
    ctx.users.find((user) => user.id === id)?.name ?? id;
  const deptName = (id: ID) =>
    ctx.depts.find((dept) => dept.id === id)?.name ?? id;
  return {
    createBy: userName(record.sys.createBy),
    updateBy: userName(record.sys.updateBy),
    createDept: deptName(record.sys.createDeptId),
    updateDept: deptName(record.sys.updateDeptId),
    businessNo: record.sys.businessNo,
    createTime: record.sys.createTime,
    updateTime: record.sys.updateTime,
  };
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
  sysValues,
}: FormRendererProps) {
  const layout = visibleFormLayout(form);

  /**
   * 选择器/分类树改选后执行条件默认（PRD 5.4）：
   * 先把本次改选合并进当前值，再计算赋值，对每个被赋值的目标逐个通知父组件。
   */
  const handleFieldChange = (fieldId: ID, value: FieldValue) => {
    if (!onChange) {
      return;
    }
    onChange(fieldId, value);
    const field = form.fields[fieldId];
    if (
      !field ||
      (field.type !== 'select' && field.type !== 'categoryTree') ||
      field.conditionalDefaults.length === 0
    ) {
      return;
    }
    const current = { ...values, [fieldId]: value };
    const next = applyConditionalDefaults(
      form,
      current,
      fieldId,
      sysValues ?? recordSysValues(record, ctx),
    );
    for (const targetId of Object.keys(next)) {
      if (
        targetId !== fieldId &&
        JSON.stringify(next[targetId]) !== JSON.stringify(current[targetId])
      ) {
        onChange(targetId, next[targetId]);
      }
    }
  };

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
                onChange={handleFieldChange}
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
                    onChange={handleFieldChange}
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
