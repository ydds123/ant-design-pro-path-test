import { Form, Input, Radio, Switch } from 'antd';
import {
  type CSSProperties,
  cloneElement,
  isValidElement,
  type ReactNode,
  useId,
} from 'react';
import {
  FIELD_NAME_MAX,
  validateFieldForSave,
} from '../../../engine/rules/fieldProps';
import {
  isRichTextEmpty,
  sanitizeRichTextValue,
} from '../../../engine/rules/richText';
import {
  countChars,
  normalizeSingleLine,
} from '../../../engine/rules/valueRules';
import type { FieldConfig, ID } from '../../../engine/types';
import RichTextEditor from '../../../shared/RichTextEditor';

/** 属性面板统一的错误、发布提醒与灰字说明样式。 */
export const ERROR_STYLE: CSSProperties = {
  color: '#ff4d4f',
  fontSize: 12,
  marginTop: 4,
  lineHeight: '18px',
};
export const WARNING_STYLE: CSSProperties = {
  color: '#fa8c16',
  fontSize: 12,
  marginTop: 4,
  lineHeight: '18px',
};
export const HINT_STYLE: CSSProperties = {
  color: 'rgba(0,0,0,0.45)',
  fontSize: 12,
  marginTop: 4,
  lineHeight: '18px',
};

/** 属性面板「字段名称」输入框 id：新增字段后页面据此聚焦（R2-A 重点第 2 条）。 */
export const FIELD_NAME_INPUT_ID = 'lc-field-name-input';

export type FieldMutator = (field: FieldConfig) => void;
export type UpdateField = (fieldId: ID, mutator: FieldMutator) => void;

export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        position: 'sticky',
        top: -12,
        zIndex: 2,
        paddingTop: 4,
        paddingBottom: 6,
        marginBottom: 10,
        background: '#fff',
        fontSize: 13,
        fontWeight: 600,
        borderBottom: '1px solid #f0f0f0',
      }}
    >
      {children}
    </div>
  );
}

export interface PropItemProps {
  label: string;
  /** 关联控件 id，让读屏与点击标签能定位到输入控件。 */
  htmlFor?: string;
  /** 必填属性在标签前显示红色 * */
  required?: boolean;
  error?: string;
  /** 发布前提醒（橙字，前缀「发布前需处理：」） */
  warning?: string;
  hint?: string;
  children: ReactNode;
}

export function PropItem({
  label,
  htmlFor,
  required,
  error,
  warning,
  hint,
  children,
}: PropItemProps) {
  // 未显式指定时给首个控件补一个 id，让 Form.Item 的 label 能关联到它（R2 通用说明裁定）。
  const generatedId = `lc-prop-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const controlId = htmlFor ?? generatedId;
  const control = isValidElement<{ id?: string }>(children)
    ? cloneElement(children, { id: children.props.id ?? controlId })
    : children;
  return (
    <Form.Item
      label={label}
      htmlFor={controlId}
      required={required}
      style={{ marginBottom: 12 }}
    >
      {control}
      {hint ? <div style={HINT_STYLE}>{hint}</div> : null}
      {error ? <div style={ERROR_STYLE}>{error}</div> : null}
      {warning ? (
        <div style={WARNING_STYLE}>发布前需处理：{warning}</div>
      ) : null}
    </Form.Item>
  );
}

export interface CommonPropsProps {
  field: FieldConfig;
  onUpdateField: UpdateField;
}

/** 基础属性区：字段名称、必填、状态、字段占比、提示内容（PRD 3.3「字段属性」）。 */
export default function CommonProps({
  field,
  onUpdateField,
}: CommonPropsProps) {
  const messages = validateFieldForSave(field);
  const update = (mutator: FieldMutator) => onUpdateField(field.id, mutator);
  const isSystem = field.type === 'system';
  const categoryLocked =
    field.type === 'categoryTree' && field.requiredLockedByCategory;

  return (
    <>
      <PropItem
        label="字段名称"
        htmlFor={FIELD_NAME_INPUT_ID}
        required
        error={messages.name}
      >
        <Input
          id={FIELD_NAME_INPUT_ID}
          value={field.name}
          placeholder="请输入字段名称"
          suffix={
            <span style={{ color: 'rgba(0,0,0,0.35)', fontSize: 12 }}>
              {countChars(field.name)}/{FIELD_NAME_MAX}
            </span>
          }
          onChange={(event) => {
            const value = event.target.value;
            update((target) => {
              target.name = value;
            });
          }}
          onBlur={(event) => {
            const value = normalizeSingleLine(event.target.value);
            update((target) => {
              target.name = value;
            });
          }}
        />
      </PropItem>

      {isSystem ? null : (
        <PropItem
          label="必填"
          required
          hint={
            field.type === 'serialNo' ? '必填时，取号失败不保存记录' : undefined
          }
        >
          {categoryLocked ? (
            <>
              <Switch checked disabled />
              <div style={HINT_STYLE}>
                列表分类来源为「自定义新增分类」，必填锁定开启
              </div>
            </>
          ) : (
            <Switch
              checked={field.required}
              onChange={(checked) => {
                update((target) => {
                  target.required = checked;
                });
              }}
            />
          )}
        </PropItem>
      )}

      {isSystem ? null : (
        <PropItem label="状态" required>
          <Radio.Group
            value={field.status}
            options={[
              { label: '启用', value: 'enabled' },
              { label: '停用', value: 'disabled' },
            ]}
            onChange={(event) => {
              const value = event.target.value as FieldConfig['status'];
              update((target) => {
                target.status = value;
              });
            }}
          />
        </PropItem>
      )}

      {field.type === 'customTable' ? null : (
        <PropItem label="字段占比" required>
          <Radio.Group
            value={field.widthRatio}
            options={[
              { label: '50%', value: 50 },
              { label: '100%', value: 100 },
            ]}
            onChange={(event) => {
              const value = event.target.value === 100 ? 100 : 50;
              update((target) => {
                target.widthRatio = value;
              });
            }}
          />
        </PropItem>
      )}

      <PropItem label="提示内容">
        <RichTextEditor
          allowImage
          value={field.tipHtml}
          placeholder="请输入提示内容"
          onChange={(html) => {
            // 提示内容也允许插图（R1-A 第 4 条）：保存前按富文本规则清洗，图片算作有内容。
            const cleaned = sanitizeRichTextValue(html);
            update((target) => {
              target.tipHtml = isRichTextEmpty(cleaned) ? '' : cleaned;
            });
          }}
        />
      </PropItem>

      {field.type === 'text' || field.type === 'textarea' ? (
        <PropItem
          label="唯一性校验"
          hint="发布后按正式规则校验，历史重复通过独立入口处理"
        >
          <Switch
            checked={field.unique}
            onChange={(checked) => {
              update((target) => {
                if (target.type === 'text' || target.type === 'textarea') {
                  target.unique = checked;
                }
              });
            }}
          />
        </PropItem>
      ) : null}
    </>
  );
}
