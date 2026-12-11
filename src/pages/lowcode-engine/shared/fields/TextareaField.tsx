import { Input } from 'antd';
import { formatFieldValue } from '../../engine/rules/fieldDisplay';
import type { FieldEditProps, FieldViewProps } from './registry';

/** 多行文本：自动高度，showCount 同单行文本（PRD 2.5、3.3）。 */
export default function TextareaField({
  field,
  value,
  onChange,
  error,
  disabled,
  controlId,
  describedBy,
  invalid,
}: FieldEditProps) {
  if (field.type !== 'textarea') {
    return null;
  }
  const current = typeof value === 'string' ? value : '';
  return (
    <Input.TextArea
      id={controlId}
      aria-describedby={describedBy}
      aria-invalid={invalid ? true : undefined}
      aria-required={field.required || undefined}
      autoSize={{ minRows: 3 }}
      placeholder={`请输入${field.name}`}
      value={current}
      disabled={disabled}
      status={error ? 'error' : undefined}
      showCount={{
        formatter: ({ count }) => (
          <span
            style={{
              color: count > field.maxLength ? '#ff4d4f' : undefined,
            }}
          >
            {count}/{field.maxLength}
          </span>
        ),
      }}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

export function TextareaFieldView({ field, value, ctx }: FieldViewProps) {
  if (field.type !== 'textarea') {
    return null;
  }
  return (
    <span style={{ whiteSpace: 'pre-wrap' }}>
      {formatFieldValue(field, value, ctx)}
    </span>
  );
}
