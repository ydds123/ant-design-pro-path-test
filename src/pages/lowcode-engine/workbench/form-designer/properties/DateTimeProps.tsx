import { DatePicker, Radio, theme } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { dateRangeSummary } from '../../../engine/rules/dateCompare';
import { validateFieldForSave } from '../../../engine/rules/fieldProps';
import type { DateTimeField, FormConfig } from '../../../engine/types';
import { PropGroup, PropItem, type UpdateField } from './CommonProps';

export interface DateTimePropsProps {
  field: DateTimeField;
  form: FormConfig;
  onUpdateField: UpdateField;
}

const STORAGE_FORMAT = 'YYYY-MM-DD HH:mm:ss';

/** 日期时间的高级属性（PRD 3.3）。 */
export default function DateTimeProps({
  field,
  form,
  onUpdateField,
}: DateTimePropsProps) {
  const { token } = theme.useToken();
  const messages = validateFieldForSave(field);
  const update = (mutator: (target: DateTimeField) => void) =>
    onUpdateField(field.id, (target) => {
      if (target.type === 'datetime') {
        mutator(target);
      }
    });

  const rangeSummary = dateRangeSummary(field, form);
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

        <PropItem label="逻辑取值" hint="取值范围由字段规则配置，此处只读预览">
          <div
            style={{
              padding: '4px 11px',
              border: `1px solid ${token.colorBorder}`,
              borderRadius: 6,
              minHeight: 32,
              lineHeight: '22px',
              fontSize: 13,
              color: token.colorText,
              whiteSpace: 'normal',
              wordBreak: 'break-all',
            }}
          >
            {rangeSummary}
          </div>
        </PropItem>
      </PropGroup>

      {field.valueDefault.mode === 'manual' ? (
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
