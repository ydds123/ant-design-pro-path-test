import { Button, Form, Input, Radio, Switch } from 'antd';
import {
  type CSSProperties,
  cloneElement,
  isValidElement,
  type ReactNode,
  useId,
  useState,
} from 'react';
import { DedupeModal } from '../../../dedupe';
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
import { ledgerService } from '../../../engine/service';
import { useDemoState } from '../../../engine/store';
import type { FieldConfig, ID, LedgerFunction } from '../../../engine/types';
import InfoTip from '../../../shared/InfoTip';
import RichTextEditor from '../../../shared/RichTextEditor';
import { useServiceRequest } from '../../../shared/useServiceRequest';
import { useWorkbench } from '../../WorkbenchContext';
import {
  isFieldRequiredLockedByWorkflow,
  WORKFLOW_LOCATE_EVENT,
} from '../../workflow/ops';

/** 属性面板统一的错误、发布提醒与灰字说明样式。 */
export const ERROR_STYLE: CSSProperties = {
  color: '#ff4d4f',
  fontSize: 12,
  marginTop: 2,
  lineHeight: '18px',
};
export const WARNING_STYLE: CSSProperties = {
  color: '#fa8c16',
  fontSize: 12,
  marginTop: 2,
  lineHeight: '18px',
};
export const HINT_STYLE: CSSProperties = {
  color: 'rgba(0,0,0,0.45)',
  fontSize: 12,
  marginTop: 2,
  lineHeight: '18px',
};

/** 属性面板「字段名称」输入框 id：新增字段后页面据此聚焦（R2-A 重点第 2 条）。 */
export const FIELD_NAME_INPUT_ID = 'lc-field-name-input';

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
      label={
        <span style={{ display: 'inline-flex', alignItems: 'center' }}>
          {label}
          {hint ? <InfoTip title={hint} label={label} /> : null}
        </span>
      }
      htmlFor={controlId}
      required={required}
      style={{ marginBottom: 16 }}
    >
      {control}
      {error ? <div style={ERROR_STYLE}>{error}</div> : null}
      {warning ? (
        <div style={WARNING_STYLE}>发布前需处理：{warning}</div>
      ) : null}
    </Form.Item>
  );
}

/** 属性面板内的二级分组标题（如「录入约束」「默认值」）。 */
export function PropGroup({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div style={{ marginBottom: 0 }}>
      <div
        style={{
          fontSize: 12,
          fontWeight: 600,
          color: 'rgba(0,0,0,0.45)',
          margin: '4px 0 12px',
        }}
      >
        {title}
      </div>
      {children}
    </div>
  );
}

/** 开关行：标签在左、开关在右，说明在下一行。 */
export function PropSwitch({
  label,
  required,
  checked,
  disabled,
  hint,
  footer,
  onChange,
}: {
  label: string;
  required?: boolean;
  checked: boolean;
  disabled?: boolean;
  hint?: string;
  footer?: ReactNode;
  onChange?: (checked: boolean) => void;
}) {
  return (
    <div style={{ marginBottom: 16 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          minHeight: 32,
        }}
      >
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            fontSize: 13,
            color: 'rgba(0,0,0,0.75)',
          }}
        >
          {required ? (
            <span style={{ color: '#ff4d4f', marginInlineEnd: 4 }}>*</span>
          ) : null}
          {label}
          {hint ? <InfoTip title={hint} label={label} /> : null}
        </span>
        <span
          style={{
            display: 'inline-flex',
            opacity: disabled ? 0.45 : 1,
            filter: disabled ? 'grayscale(1)' : undefined,
          }}
        >
          <Switch
            aria-label={label}
            checked={checked}
            disabled={disabled}
            onChange={onChange}
          />
        </span>
      </div>
      {footer ? <div style={{ marginTop: 2 }}>{footer}</div> : null}
    </div>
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
  const { ledger, snapshot, gotoTab } = useWorkbench();
  const requiredLockedByWorkflow = isFieldRequiredLockedByWorkflow(snapshot);
  const currentUserId = useDemoState((state) => state.demo.currentUserId);
  const [dedupeOpen, setDedupeOpen] = useState(false);
  const messages = validateFieldForSave(field);
  const update = (mutator: FieldMutator) => onUpdateField(field.id, mutator);
  const isSystem = field.type === 'system';
  const categoryLocked =
    field.type === 'categoryTree' && field.requiredLockedByCategory;
  const isTextLike = field.type === 'text' || field.type === 'textarea';
  const uniqueChecked =
    field.type === 'text' || field.type === 'textarea' ? field.unique : false;
  const formalUnique = isTextLike ? publishedUnique(ledger, field.id) : false;
  const showDedupeEntry = isTextLike && (uniqueChecked || formalUnique);
  const dedupeReq = useServiceRequest(
    () =>
      formalUnique && ledger
        ? ledgerService.listDuplicateGroups(ledger.id, field.id)
        : Promise.resolve([]),
    [formalUnique, ledger?.id, field.id, currentUserId],
  );
  const duplicateGroups = (dedupeReq.data ?? []).filter(
    (group) => group.records.length >= 2,
  );
  const duplicateTotal = duplicateGroups.reduce(
    (sum, group) => sum + group.records.length,
    0,
  );
  let dedupeSummary: string | null = null;
  if (formalUnique && ledger && !dedupeReq.error) {
    if (dedupeReq.data !== undefined) {
      dedupeSummary =
        duplicateGroups.length > 0
          ? `检测到 ${duplicateGroups.length} 组重复数据，涉及 ${duplicateTotal} 条记录。`
          : '当前没有可处理的重复记录';
    } else if (dedupeReq.loading) {
      dedupeSummary = '正在统计重复数据…';
    }
  }
  const closeDedupe = () => {
    setDedupeOpen(false);
    dedupeReq.reload();
  };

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
        <PropSwitch
          label="必填"
          required
          checked={categoryLocked ? true : field.required}
          disabled={categoryLocked || requiredLockedByWorkflow}
          hint={
            categoryLocked
              ? '列表分类来源为「自定义新增分类」，必填锁定开启'
              : field.type === 'serialNo'
                ? '必填时，取号失败不保存记录'
                : undefined
          }
          footer={
            requiredLockedByWorkflow ? (
              <div style={HINT_STYLE}>
                <div>由流程配置：开始节点和各审批节点的表单内容</div>
                <Button
                  type="link"
                  size="small"
                  style={{ padding: 0, height: 'auto' }}
                  onClick={() => {
                    gotoTab('workflow');
                    const startNode = snapshot.workflow.nodes.find(
                      (node) => node.kind === 'start',
                    );
                    const target = startNode?.id ?? 'workflow';
                    window.setTimeout(() => {
                      window.dispatchEvent(
                        new CustomEvent<string>(WORKFLOW_LOCATE_EVENT, {
                          detail: target,
                        }),
                      );
                    }, 0);
                  }}
                >
                  去流程配置
                </Button>
              </div>
            ) : undefined
          }
          onChange={(checked) => {
            update((target) => {
              target.required = checked;
            });
          }}
        />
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

      {isTextLike ? (
        <>
          <PropSwitch
            label="唯一性校验"
            checked={uniqueChecked}
            hint="发布后按正式规则校验，历史重复走独立入口"
            onChange={(checked) => {
              update((target) => {
                if (target.type === 'text' || target.type === 'textarea') {
                  target.unique = checked;
                }
              });
            }}
          />
          {showDedupeEntry ? (
            <div style={{ ...HINT_STYLE, marginTop: -10, marginBottom: 16 }}>
              {formalUnique && ledger ? (
                <>
                  <div>
                    <Button
                      type="link"
                      size="small"
                      style={{ padding: 0, height: 'auto' }}
                      onClick={() => setDedupeOpen(true)}
                    >
                      处理重复数据
                    </Button>
                  </div>
                  {dedupeSummary ? (
                    <div style={{ marginTop: 4, color: 'rgba(0,0,0,0.65)' }}>
                      {dedupeSummary}
                    </div>
                  ) : null}
                </>
              ) : (
                '发布后可处理重复数据'
              )}
            </div>
          ) : null}
        </>
      ) : null}
      {dedupeOpen && ledger ? (
        <DedupeModal
          ledgerId={ledger.id}
          fieldId={field.id}
          onCancel={closeDedupe}
        />
      ) : null}
    </>
  );
}
