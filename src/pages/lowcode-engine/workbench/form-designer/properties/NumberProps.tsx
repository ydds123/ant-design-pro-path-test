import { Input, InputNumber } from 'antd';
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
import {
  HINT_STYLE,
  PropGroup,
  PropItem,
  PropSwitch,
  type UpdateField,
} from './CommonProps';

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
      <PropGroup title="录入约束">
        <PropItem
          label="整数位数上限"
          required
          error={messages.intDigits}
          hint={`整数部分最多 ${field.intDigits} 位`}
        >
          <InputNumber
            precision={0}
            style={{ width: 140 }}
            value={field.intDigits}
            onChange={(value) => {
              update((target) => {
                target.intDigits = typeof value === 'number' ? value : 0;
              });
            }}
          />
        </PropItem>

        <PropSwitch
          label="允许小数"
          hint="开启后允许 0–2 位小数"
          checked={field.allowDecimal}
          onChange={(checked) => {
            update((target) => {
              target.allowDecimal = checked;
            });
          }}
        />

        <PropSwitch
          label="是否允许负数"
          checked={field.allowNegative}
          onChange={(checked) => {
            update((target) => {
              target.allowNegative = checked;
            });
          }}
        />
      </PropGroup>

      <PropGroup title="展示">
        <PropItem label="单位" error={messages.unit} hint="显示在数值后面">
          <Input
            style={{ width: 160 }}
            value={field.unit}
            placeholder="如：次/月"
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
      </PropGroup>

      <PropGroup title="默认值">
        <PropItem
          label="默认值"
          error={messages.defaultValue}
          warning={publishMessages.defaultValue}
        >
          <InputNumber
            controls={false}
            style={{ width: 200 }}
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
      </PropGroup>
    </>
  );
}
