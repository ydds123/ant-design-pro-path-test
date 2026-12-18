import { DatePicker, theme } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useState } from 'react';
import { parseDateTimeMs } from '../../engine/rules/dateCompare';
import { formatFieldValue } from '../../engine/rules/fieldDisplay';
import { nowStr } from '../../engine/time';
import type { FormConfig } from '../../engine/types';
import {
  dateRangeValueError,
  disabledHoursByRange,
  disabledMinutesByRange,
  isDateDisabledByRange,
  resolveDateRangeLimits,
} from './dateRange';
import type { FieldEditProps, FieldViewProps } from './registry';

const EMPTY_FORM: FormConfig = { canvas: [], fields: {} };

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
  formValues,
  form,
}: FieldEditProps) {
  const { token } = theme.useToken();
  const [rangeError, setRangeError] = useState<string | undefined>(undefined);
  if (field.type !== 'datetime') {
    return null;
  }
  const withTime = field.format === 'datetime';
  const now = nowStr();
  const formConfig = form ?? EMPTY_FORM;
  const limits = resolveDateRangeLimits(field, formValues, now);
  const disabledDate = (current: Dayjs | null) =>
    current
      ? isDateDisabledByRange(limits, current.format('YYYY-MM-DD'))
      : false;
  const disabledTime = withTime
    ? (current: Dayjs | null) => {
        if (!current) {
          return {};
        }
        const dateStr = current.format('YYYY-MM-DD');
        return {
          disabledHours: () => disabledHoursByRange(limits, dateStr),
          disabledMinutes: (hour: number) =>
            disabledMinutesByRange(limits, dateStr, hour),
        };
      }
    : undefined;
  const validateRawInput = (raw: string) => {
    const text = raw.trim();
    if (text.length === 0 || parseDateTimeMs(text) === null) {
      return;
    }
    const message = dateRangeValueError(
      field,
      formConfig,
      formValues,
      now,
      text,
    );
    setRangeError(message);
  };
  return (
    <div
      onKeyDownCapture={(event) => {
        if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
          validateRawInput(event.target.value);
        }
      }}
      onBlurCapture={(event) => {
        if (event.target instanceof HTMLInputElement) {
          validateRawInput(event.target.value);
        }
      }}
    >
      <DatePicker
        id={controlId}
        aria-describedby={describedBy}
        aria-invalid={invalid || rangeError ? true : undefined}
        aria-required={field.required || undefined}
        style={{ width: '100%' }}
        value={toDayjs(value)}
        format={withTime ? 'YYYY-MM-DD HH:mm' : 'YYYY-MM-DD'}
        showTime={withTime ? { format: 'HH:mm' } : false}
        placeholder={`请选择${field.name}`}
        disabled={disabled}
        disabledDate={disabledDate}
        disabledTime={disabledTime}
        status={error || rangeError ? 'error' : undefined}
        onChange={(date) => {
          if (!date) {
            setRangeError(undefined);
            onChange(null);
            return;
          }
          const nextValue = withTime
            ? date.format('YYYY-MM-DD HH:mm:00')
            : date.format('YYYY-MM-DD 00:00:00');
          // 手输的超限值在这里拦截：不向上提交，并就地显示超出范围提示。
          const message = dateRangeValueError(
            field,
            formConfig,
            formValues,
            now,
            nextValue,
          );
          if (message) {
            setRangeError(message);
            return;
          }
          setRangeError(undefined);
          onChange(nextValue);
        }}
      />
      {rangeError ? (
        <div
          role="alert"
          style={{ color: token.colorError, fontSize: 12, marginTop: 4 }}
        >
          {rangeError}
        </div>
      ) : null}
    </div>
  );
}

export function DateTimeFieldView({ field, value, ctx }: FieldViewProps) {
  if (field.type !== 'datetime') {
    return null;
  }
  return <span>{formatFieldValue(field, value, ctx)}</span>;
}
