import { Input, InputNumber, Switch } from 'antd';
import {
  validateFieldForPublish,
  validateFieldForSave,
} from '../../../engine/rules/fieldProps';
import { emptySelectSourceCtx } from '../../../engine/rules/selectSource';
import {
  normalizeSingleLine,
  numberRangeText,
} from '../../../engine/rules/valueRules';
import type { FormConfig, NumberField } from '../../../engine/types';
import { HINT_STYLE, PropItem, type UpdateField } from './CommonProps';

export interface NumberPropsProps {
  field: NumberField;
  form: FormConfig;
  onUpdateField: UpdateField;
}

/** 数值录入的高级属性（PRD 3.3）。 */
export default function NumberProps({
  field,
  form,
  onUpdateField,
}: NumberPropsProps) {
  const messages = validateFieldForSave(field);
  const publishMessages = validateFieldForPublish(
    field,
    form,
    emptySelectSourceCtx(),
  );
  const update = (mutator: (target: NumberField) => void) =>
    onUpdateField(field.id, (target) => {
      if (target.type === 'number') {
        mutator(target);
      }
    });

  return (
    <>
      <PropItem
        label="整数位数上限"
        required
        error={messages.intDigits}
        hint={`整数部分最多 ${field.intDigits} 位`}
      >
        <InputNumber
          precision={0}
          style={{ width: '100%' }}
          value={field.intDigits}
          onChange={(value) => {
            update((target) => {
              target.intDigits = typeof value === 'number' ? value : 0;
            });
          }}
        />
      </PropItem>

      <PropItem label="单位" error={messages.unit}>
        <Input
          value={field.unit}
          placeholder="请输入单位"
          onChange={(event) => {
            const value = event.target.value;
            update((target) => {
              target.unit = value;
            });
          }}
          onBlur={(event) => {
            const value = normalizeSingleLine(event.target.value);
            update((target) => {
              target.unit = value;
            });
          }}
        />
      </PropItem>

      <PropItem label="允许小数" hint="开启后允许 0–2 位小数">
        <Switch
          checked={field.allowDecimal}
          onChange={(checked) => {
            update((target) => {
              target.allowDecimal = checked;
            });
          }}
        />
      </PropItem>

      <PropItem label="是否允许负数">
        <Switch
          checked={field.allowNegative}
          onChange={(checked) => {
            update((target) => {
              target.allowNegative = checked;
            });
          }}
        />
      </PropItem>

      <PropItem
        label="默认值"
        error={messages.defaultValue}
        warning={publishMessages.defaultValue}
      >
        <InputNumber
          controls={false}
          style={{ width: '100%' }}
          placeholder="请输入默认值"
          value={field.defaultValue}
          onChange={(value) => {
            update((target) => {
              target.defaultValue = typeof value === 'number' ? value : null;
            });
          }}
        />
      </PropItem>

      <div style={{ ...HINT_STYLE, marginTop: 0 }}>
        取值范围：{numberRangeText(field)}
      </div>
    </>
  );
}
