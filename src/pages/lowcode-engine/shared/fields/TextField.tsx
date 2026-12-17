import { Input } from 'antd';
import { formatFieldValue } from '../../engine/rules/fieldDisplay';
import type { FieldEditProps, FieldViewProps } from './registry';

/** 单行文本：showCount 用字段字数限制，超出只标红计数，不截断输入（PRD 2.5、3.3）。 */
export default function TextField({
  field,
  value,
  onChange,
  error,
  disabled,
  controlId,
  describedBy,
  invalid,
}: FieldEditProps) {
  if (field.type !== 'text') {
    return null;
  }
  const current = typeof value === 'string' ? value : '';
  return (
    <Input
      id={controlId}
      aria-describedby={describedBy}
      aria-invalid={invalid ? true : undefined}
      aria-required={field.required || undefined}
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

export function TextFieldView({ field, value, ctx }: FieldViewProps) {
  if (field.type !== 'text') {
    return null;
  }
  return <span>{formatFieldValue(field, value, ctx)}</span>;
}
