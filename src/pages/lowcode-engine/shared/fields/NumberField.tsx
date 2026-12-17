import { Input, InputNumber, Space } from 'antd';
import { formatFieldValue } from '../../engine/rules/fieldDisplay';
import type { FieldEditProps, FieldViewProps } from './registry';

/** 数值录入：单位用 Space.Compact 拼在右侧（不用已弃用的 addonAfter）。 */
export default function NumberField({
  field,
  value,
  onChange,
  error,
  disabled,
  controlId,
  describedBy,
  invalid,
}: FieldEditProps) {
  if (field.type !== 'number') {
    return null;
  }
  return (
    <Space.Compact style={{ width: '100%' }}>
      <InputNumber
        id={controlId}
        aria-describedby={describedBy}
        aria-invalid={invalid ? true : undefined}
        aria-required={field.required || undefined}
        style={{ width: '100%' }}
        controls={false}
        placeholder={`请输入${field.name}`}
        value={typeof value === 'number' ? value : null}
        disabled={disabled}
        status={error ? 'error' : undefined}
        onChange={(next) => onChange(typeof next === 'number' ? next : null)}
      />
      {field.unit.length > 0 ? (
        <Input
          disabled
          value={field.unit}
          style={{ width: 64, textAlign: 'center', pointerEvents: 'none' }}
        />
      ) : null}
    </Space.Compact>
  );
}

export function NumberFieldView({ field, value, ctx }: FieldViewProps) {
  if (field.type !== 'number') {
    return null;
  }
  return <span>{formatFieldValue(field, value, ctx)}</span>;
}
