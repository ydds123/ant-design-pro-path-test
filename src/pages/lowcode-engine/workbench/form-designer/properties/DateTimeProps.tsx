import { DatePicker, Input, InputNumber, Radio, Select } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import {
  dateRefCandidates,
  validateFieldForSave,
} from '../../../engine/rules/fieldProps';
import type {
  DateBound,
  DateTimeField,
  FormConfig,
  ID,
} from '../../../engine/types';
import { useWorkbench } from '../../WorkbenchContext';
import { PropGroup, PropItem, type UpdateField } from './CommonProps';
import {
  autoRangeMessage,
  boundReferenceOptions,
  isBoundReferenceInvalid,
} from './dateRangeConfig';
import NodeValueDefaultEditor from './NodeValueDefaultEditor';

export interface DateTimePropsProps {
  field: DateTimeField;
  form: FormConfig;
  onUpdateField: UpdateField;
}

const STORAGE_FORMAT = 'YYYY-MM-DD HH:mm:ss';

interface BoundEditorProps {
  label: '最早' | '最晚';
  field: DateTimeField;
  form: FormConfig;
  bound: DateBound | null;
  onChange: (next: DateBound | null) => void;
}

function BoundEditor({
  label,
  field,
  form,
  bound,
  onChange,
}: BoundEditorProps) {
  const candidates = dateRefCandidates(form, field.id);
  const kind = bound?.kind ?? 'none';
  const invalidReference = isBoundReferenceInvalid(field, form, bound);
  return (
    <PropItem
      label={label}
      warning={
        invalidReference
          ? '参考日期字段已不可用，请重选参考字段或修改取值范围'
          : undefined
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <Select
          aria-label={`${label}范围`}
          style={{ width: '100%' }}
          value={kind}
          options={[
            { value: 'none', label: '不限' },
            { value: 'now', label: '当前时间' },
            {
              value: 'field',
              label: '参照字段',
              disabled: candidates.length === 0 && kind !== 'field',
            },
          ]}
          onChange={(value: 'none' | 'now' | 'field') => {
            if (value === 'none') {
              onChange(null);
              return;
            }
            if (value === 'now') {
              onChange({ kind: 'now' });
              return;
            }
            const preserved =
              bound?.kind === 'field' &&
              candidates.some((candidate) => candidate.id === bound.fieldId)
                ? bound.fieldId
                : candidates[0]?.id;
            if (!preserved) {
              return;
            }
            onChange({
              kind: 'field',
              fieldId: preserved,
              offset:
                bound?.kind === 'field'
                  ? bound.offset
                  : { value: 0, unit: 'hour' },
            });
          }}
        />
        {bound?.kind === 'field' ? (
          <>
            <Select
              aria-label={`${label}参照字段`}
              style={{ width: '100%' }}
              placeholder="请选择参照字段"
              value={bound.fieldId}
              options={boundReferenceOptions(field, form, bound)}
              onChange={(fieldId: ID) => onChange({ ...bound, fieldId })}
            />
            <div style={{ display: 'flex', gap: 8 }}>
              <InputNumber
                aria-label={`${label}偏移值`}
                style={{ flex: 1, minWidth: 0 }}
                step={1}
                value={bound.offset.value}
                onChange={(value) =>
                  onChange({
                    ...bound,
                    offset: {
                      ...bound.offset,
                      value: typeof value === 'number' ? value : 0,
                    },
                  })
                }
              />
              <Select
                aria-label={`${label}偏移单位`}
                style={{ width: 96 }}
                value={bound.offset.unit}
                options={[
                  { value: 'hour', label: '小时' },
                  { value: 'day', label: '天' },
                ]}
                onChange={(unit: 'hour' | 'day') =>
                  onChange({
                    ...bound,
                    offset: { ...bound.offset, unit },
                  })
                }
              />
            </div>
          </>
        ) : null}
      </div>
    </PropItem>
  );
}

/** 日期时间的高级属性（PRD 3.3；契约 v3.0 取值范围与节点取值）。 */
export default function DateTimeProps({
  field,
  form,
  onUpdateField,
}: DateTimePropsProps) {
  const { snapshot } = useWorkbench();
  const messages = validateFieldForSave(field);
  const update = (mutator: (target: DateTimeField) => void) =>
    onUpdateField(field.id, (target) => {
      if (target.type === 'datetime') {
        mutator(target);
      }
    });

  const defaultValue: Dayjs | null = field.defaultValue
    ? dayjs(field.defaultValue)
    : null;
  const placeholder = autoRangeMessage(field, form);

  return (
    <>
      <PropGroup title="显示与取值">
        <PropItem label="显示格式" required>
          <Radio.Group
            value={field.format}
            options={[
              { label: '年月日', value: 'date' },
              { label: '年月日时分', value: 'datetime' },
            ]}
            onChange={(event) => {
              const value = event.target.value as DateTimeField['format'];
              update((target) => {
                target.format = value;
              });
            }}
          />
        </PropItem>

        <BoundEditor
          label="最早"
          field={field}
          form={form}
          bound={field.range.min}
          onChange={(next) =>
            update((target) => {
              target.range.min = next;
            })
          }
        />

        <BoundEditor
          label="最晚"
          field={field}
          form={form}
          bound={field.range.max}
          onChange={(next) =>
            update((target) => {
              target.range.max = next;
            })
          }
        />

        <PropItem
          label="超出范围提示"
          hint="留空时按上面的边界自动生成提示文案，最多 100 字"
        >
          <Input
            value={field.rangeMessage}
            placeholder={placeholder}
            maxLength={100}
            allowClear
            onChange={(event) => {
              const value = event.target.value;
              update((target) => {
                target.rangeMessage = value;
              });
            }}
          />
        </PropItem>
      </PropGroup>

      <PropGroup title="默认值">
        <NodeValueDefaultEditor
          field={field}
          snapshot={snapshot}
          onUpdateField={onUpdateField}
        />
        {field.valueDefault.mode === 'manual' ? (
          <PropItem
            label="默认值"
            error={messages.defaultValue}
            hint={
              field.format === 'datetime'
                ? '保存为年月日时分秒，显示到分钟'
                : '保存为年月日时分秒，显示到日'
            }
          >
            <DatePicker
              style={{ width: '100%' }}
              placeholder="请选择默认值"
              format={
                field.format === 'datetime' ? 'YYYY-MM-DD HH:mm' : 'YYYY-MM-DD'
              }
              showTime={
                field.format === 'datetime' ? { format: 'HH:mm' } : undefined
              }
              value={defaultValue}
              onChange={(value) => {
                const next = value ? value.format(STORAGE_FORMAT) : null;
                update((target) => {
                  target.defaultValue = next;
                });
              }}
            />
          </PropItem>
        ) : null}
      </PropGroup>
    </>
  );
}
