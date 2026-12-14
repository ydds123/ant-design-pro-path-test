import { DatePicker, Radio, Select } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import {
  dateRefCandidates,
  validateFieldForPublish,
  validateFieldForSave,
} from '../../../engine/rules/fieldProps';
import { emptySelectSourceCtx } from '../../../engine/rules/selectSource';
import type { DateTimeField, FormConfig } from '../../../engine/types';
import { PropGroup, PropItem, type UpdateField } from './CommonProps';

export interface DateTimePropsProps {
  field: DateTimeField;
  form: FormConfig;
  onUpdateField: UpdateField;
}

const LOGIC_OPTIONS = [
  { label: '常规', value: 'normal' },
  { label: '不小于当前', value: 'notBeforeNow' },
  { label: '在指定日期之后', value: 'after' },
  { label: '在指定日期之前', value: 'before' },
];

const STORAGE_FORMAT = 'YYYY-MM-DD HH:mm:ss';

/** 日期时间的高级属性（PRD 3.3）。 */
export default function DateTimeProps({
  field,
  form,
  onUpdateField,
}: DateTimePropsProps) {
  const messages = validateFieldForSave(field);
  const publishMessages = validateFieldForPublish(
    field,
    form,
    emptySelectSourceCtx(),
  );
  const update = (mutator: (target: DateTimeField) => void) =>
    onUpdateField(field.id, (target) => {
      if (target.type === 'datetime') {
        mutator(target);
      }
    });

  const needsRef = field.logic === 'after' || field.logic === 'before';
  const candidates = dateRefCandidates(form, field.id);
  const defaultValue: Dayjs | null = field.defaultValue
    ? dayjs(field.defaultValue)
    : null;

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

        <PropItem label="逻辑取值" required>
          <Select
            style={{ width: '100%' }}
            value={field.logic}
            options={LOGIC_OPTIONS}
            onChange={(value: DateTimeField['logic']) => {
              update((target) => {
                target.logic = value;
              });
            }}
          />
        </PropItem>

        {needsRef ? (
          <div style={{ paddingLeft: 12 }}>
            <PropItem
              label="参考字段"
              required
              warning={publishMessages.refFieldId}
            >
              <Select
                style={{ width: '100%' }}
                placeholder="请选择参考字段"
                showSearch={{ optionFilterProp: 'label' }}
                allowClear
                value={field.refFieldId ?? undefined}
                options={candidates.map((candidate) => ({
                  label: candidate.name,
                  value: candidate.id,
                }))}
                notFoundContent={
                  candidates.length === 0 ? '暂无可选项' : '未找到匹配选项'
                }
                onChange={(value: string | undefined) => {
                  update((target) => {
                    target.refFieldId = value ?? null;
                  });
                }}
              />
            </PropItem>
          </div>
        ) : null}
      </PropGroup>

      {field.logic === 'normal' ? (
        <PropGroup title="默认值">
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
        </PropGroup>
      ) : null}
    </>
  );
}
