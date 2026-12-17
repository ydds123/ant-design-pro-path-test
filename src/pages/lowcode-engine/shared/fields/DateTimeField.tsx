import { DatePicker } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { formatFieldValue } from '../../engine/rules/fieldDisplay';
import type { FieldEditProps, FieldViewProps } from './registry';

function toDayjs(value: unknown): Dayjs | null {
  if (typeof value !== 'string' || value.length === 0) {
    return null;
  }
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed : null;
}

/** 日期时间：显示到日或到分钟，值统一存 YYYY-MM-DD HH:mm:ss。 */
export default function DateTimeField({
  field,
  value,
  onChange,
  error,
  disabled,
  controlId,
  describedBy,
  invalid,
}: FieldEditProps) {
  if (field.type !== 'datetime') {
    return null;
  }
  const withTime = field.format === 'datetime';
  return (
    <DatePicker
      id={controlId}
      aria-describedby={describedBy}
      aria-invalid={invalid ? true : undefined}
      aria-required={field.required || undefined}
      style={{ width: '100%' }}
      value={toDayjs(value)}
      format={withTime ? 'YYYY-MM-DD HH:mm' : 'YYYY-MM-DD'}
      showTime={withTime ? { format: 'HH:mm' } : false}
      placeholder={`请选择${field.name}`}
      disabled={disabled}
      status={error ? 'error' : undefined}
      onChange={(date) => {
        if (!date) {
          onChange(null);
          return;
        }
        onChange(
          withTime
            ? date.format('YYYY-MM-DD HH:mm:00')
            : date.format('YYYY-MM-DD 00:00:00'),
        );
      }}
    />
  );
}

export function DateTimeFieldView({ field, value, ctx }: FieldViewProps) {
  if (field.type !== 'datetime') {
    return null;
  }
  return <span>{formatFieldValue(field, value, ctx)}</span>;
}
