import { Checkbox, Input, Radio } from 'antd';
import { validateFieldForSave } from '../../../engine/rules/fieldProps';
import {
  formatSerialNo,
  SERIAL_TEXT_MAX,
  SERIAL_VARS,
  type SerialVar,
} from '../../../engine/rules/serialNo';
import { normalizeSingleLine } from '../../../engine/rules/valueRules';
import { nowStr, parseBiz } from '../../../engine/time';
import type { SerialNoField } from '../../../engine/types';
import { PropItem, type UpdateField } from './CommonProps';

export interface SerialNoPropsProps {
  field: SerialNoField;
  onUpdateField: UpdateField;
}

const VAR_LABELS: Record<SerialVar, string> = {
  Y: '年',
  M: '月',
  D: '日',
  SEQ: '序列号',
};

const READONLY_STYLE = {
  fontFamily: 'SFMono-Regular, Consolas, Menlo, monospace',
  fontSize: 13,
};

/** 单据编号的高级属性与拼接预览（PRD 3.3、5.2）。 */
export default function SerialNoProps({
  field,
  onUpdateField,
}: SerialNoPropsProps) {
  const messages = validateFieldForSave(field);
  const update = (mutator: (target: SerialNoField) => void) =>
    onUpdateField(field.id, (target) => {
      if (target.type === 'serialNo') {
        mutator(target);
      }
    });

  const today = parseBiz(nowStr());
  const example = formatSerialNo(
    { prefix: field.prefix, suffix: field.suffix, vars: field.vars },
    { year: today.year(), month: today.month() + 1, day: today.date() },
    1,
  );

  return (
    <>
      <PropItem label="系统绑定">
        <span style={{ fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>
          业务编号
        </span>
      </PropItem>

      <PropItem label="前缀" error={messages.prefix}>
        <Input
          value={field.prefix}
          placeholder="选填"
          maxLength={SERIAL_TEXT_MAX + 10}
          onChange={(event) => {
            const value = event.target.value;
            update((target) => {
              target.prefix = value;
            });
          }}
          onBlur={(event) => {
            const value = normalizeSingleLine(event.target.value);
            update((target) => {
              target.prefix = value;
            });
          }}
        />
      </PropItem>

      <PropItem label="规则变量" required error={messages.vars}>
        <Checkbox.Group
          value={field.vars}
          options={SERIAL_VARS.map((key) => ({
            label: VAR_LABELS[key],
            value: key,
          }))}
          onChange={(values) => {
            const next = SERIAL_VARS.filter((key) =>
              (values as string[]).includes(key),
            );
            update((target) => {
              target.vars = next;
            });
          }}
        />
      </PropItem>

      <PropItem label="后缀" error={messages.suffix}>
        <Input
          value={field.suffix}
          placeholder="选填"
          maxLength={SERIAL_TEXT_MAX + 10}
          onChange={(event) => {
            const value = event.target.value;
            update((target) => {
              target.suffix = value;
            });
          }}
          onBlur={(event) => {
            const value = normalizeSingleLine(event.target.value);
            update((target) => {
              target.suffix = value;
            });
          }}
        />
      </PropItem>

      <PropItem label="编号示例">
        <div style={READONLY_STYLE}>{example}</div>
      </PropItem>

      <PropItem label="规则来源" required>
        <Radio.Group
          value={field.ruleSource}
          options={[{ label: '按创建时间', value: 'createTime' }]}
          onChange={() => {
            update((target) => {
              target.ruleSource = 'createTime';
            });
          }}
        />
      </PropItem>
    </>
  );
}
