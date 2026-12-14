import { Input, InputNumber } from 'antd';
import { validateFieldForSave } from '../../../engine/rules/fieldProps';
import {
  countChars,
  normalizeMultiLine,
  normalizeSingleLine,
} from '../../../engine/rules/valueRules';
import type {
  ID,
  LedgerFunction,
  TextareaField,
  TextField,
} from '../../../engine/types';
import { useWorkbench } from '../../WorkbenchContext';
import { HINT_STYLE, PropItem, type UpdateField } from './CommonProps';

export interface TextPropsProps {
  field: TextField | TextareaField;
  onUpdateField: UpdateField;
}

const COUNT_STYLE = { color: 'rgba(0,0,0,0.35)', fontSize: 12 };

/** 当前正式版里该字段是否开启了唯一性（草稿刚开启、未发布时为 false）。 */
function publishedUnique(ledger: LedgerFunction | null, fieldId: ID): boolean {
  if (!ledger || ledger.currentVersion === 0) {
    return false;
  }
  const version = ledger.versions.find(
    (item) => item.version === ledger.currentVersion,
  );
  const target = version?.snapshot.form.fields[fieldId];
  return (
    !!target &&
    (target.type === 'text' || target.type === 'textarea') &&
    target.unique
  );
}

/** 单行文本 / 多行文本的高级属性（PRD 3.3）。 */
export default function TextProps({ field, onUpdateField }: TextPropsProps) {
  const { ledger } = useWorkbench();
  const messages = validateFieldForSave(field);
  const formalUnique = publishedUnique(ledger, field.id);
  const showDedupeEntry = field.unique || formalUnique;
  const update = (mutator: (target: TextField | TextareaField) => void) =>
    onUpdateField(field.id, (target) => {
      if (target.type === 'text' || target.type === 'textarea') {
        mutator(target);
      }
    });
  const isTextarea = field.type === 'textarea';
  const count = isTextarea
    ? countChars(normalizeMultiLine(field.defaultValue))
    : countChars(normalizeSingleLine(field.defaultValue));

  return (
    <>
      {showDedupeEntry ? (
        <div style={{ ...HINT_STYLE, marginBottom: 12 }}>
          {formalUnique && ledger ? (
            <a
              href={`/lowcode-engine/dedupe/${ledger.id}/${field.id}`}
              target="_blank"
              rel="noreferrer"
            >
              处理重复数据
            </a>
          ) : (
            '发布后可处理重复数据'
          )}
        </div>
      ) : null}
      <PropItem
        label="字数限制"
        required
        error={messages.maxLength}
        hint={`最多可输入 ${field.maxLength} 个字符`}
      >
        <InputNumber
          precision={0}
          style={{ width: 140 }}
          value={field.maxLength}
          onChange={(value) => {
            update((target) => {
              target.maxLength = typeof value === 'number' ? value : 0;
            });
          }}
        />
      </PropItem>

      <PropItem label="默认值" error={messages.defaultValue}>
        {isTextarea ? (
          <>
            <Input.TextArea
              autoSize={{ minRows: 2, maxRows: 4 }}
              value={field.defaultValue}
              placeholder="请输入默认值"
              onChange={(event) => {
                const value = event.target.value;
                update((target) => {
                  target.defaultValue = value;
                });
              }}
              onBlur={(event) => {
                const value = normalizeMultiLine(event.target.value);
                update((target) => {
                  target.defaultValue = value;
                });
              }}
            />
            <div style={{ ...COUNT_STYLE, textAlign: 'right', marginTop: 2 }}>
              {count}/{field.maxLength}
            </div>
          </>
        ) : (
          <Input
            value={field.defaultValue}
            placeholder="请输入默认值"
            suffix={
              <span style={COUNT_STYLE}>
                {count}/{field.maxLength}
              </span>
            }
            onChange={(event) => {
              const value = event.target.value;
              update((target) => {
                target.defaultValue = value;
              });
            }}
            onBlur={(event) => {
              const value = normalizeSingleLine(event.target.value);
              update((target) => {
                target.defaultValue = value;
              });
            }}
          />
        )}
      </PropItem>
    </>
  );
}
