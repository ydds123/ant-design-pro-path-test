import { PlusOutlined, SettingOutlined } from '@ant-design/icons';
import { Alert, Button, Modal, Select, theme } from 'antd';
import { useState } from 'react';
import {
  type ConditionalDefaultsField,
  targetCandidates,
  validateConditionalDefaultsForSave,
} from '../../../engine/rules/conditionalDefaults';
import {
  emptySelectSourceCtx,
  selectCandidates,
} from '../../../engine/rules/selectSource';
import {
  draftToValueSource,
  isValueSourceDraftComplete,
  type ValueSourceDraft,
  valueSourceLabel,
  valueSourceToDraft,
} from '../../../engine/rules/valueSource';
import type {
  CategoryNode,
  ConditionalDefaultRule,
  FormConfig,
  ID,
  OptionSource,
} from '../../../engine/types';
import InfoTip from '../../../shared/InfoTip';
import { HINT_STYLE, type UpdateField } from './CommonProps';
import ValueAssignmentRow from './ValueAssignmentRow';

export interface ConditionalDefaultsEditorProps {
  field: ConditionalDefaultsField;
  form: FormConfig;
  optionSources: OptionSource[];
  onUpdateField: UpdateField;
}

interface TriggerOption {
  label: string;
  value: ID;
}

interface DraftAssignment {
  /** 仅用于列表渲染的稳定 key */
  key: ID;
  targetFieldId?: ID;
  source?: ValueSourceDraft;
}

interface DraftRule {
  /** 仅用于列表渲染的稳定 key */
  key: ID;
  /** null 表示新增 */
  ruleId: ID | null;
  triggerOptionId?: ID;
  assignments: DraftAssignment[];
}

const TRIGGER_COLUMN_WIDTH = 190;
const ACTION_COLUMN_WIDTH = 40;
const COLUMN_GAP = 12;

let keySeq = 0;

function createDraftKey(prefix: string): ID {
  keySeq += 1;
  return `${prefix}-${Date.now()}-${keySeq}`;
}

function createRuleId(): ID {
  return `cdr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function emptyAssignment(): DraftAssignment {
  return { key: createDraftKey('cda') };
}

function emptyRule(): DraftRule {
  return {
    key: createDraftKey('cdr'),
    ruleId: null,
    assignments: [emptyAssignment()],
  };
}

function flattenNodes(
  nodes: CategoryNode[],
  parentId: ID | null = null,
  depth = 1,
): TriggerOption[] {
  const rows: TriggerOption[] = [];
  for (const node of nodes
    .filter((item) => item.parentId === parentId)
    .sort((left, right) => left.order - right.order)) {
    rows.push({
      value: node.id,
      label: `${'　'.repeat(depth - 1)}${node.label}`,
    });
    rows.push(...flattenNodes(nodes, node.id, depth + 1));
  }
  return rows;
}

function triggerOptionsOf(
  field: ConditionalDefaultsField,
  optionSources: OptionSource[],
): TriggerOption[] {
  if (field.type === 'categoryTree') {
    return flattenNodes(field.nodes);
  }
  // 条件默认只对「自定义选项」「数据字典」开放，只需选项来源。
  return selectCandidates(field, emptySelectSourceCtx(optionSources)).items.map(
    (item) => ({
      value: item.id,
      label: item.label,
    }),
  );
}

/** 选择器、分类树属性面板的「条件默认」区（PRD 5.4，契约 v2.2）。 */
export default function ConditionalDefaultsEditor({
  field,
  form,
  optionSources,
  onUpdateField,
}: ConditionalDefaultsEditorProps) {
  const { token } = theme.useToken();
  const [draft, setDraft] = useState<DraftRule[] | null>(null);
  const [draftErrors, setDraftErrors] = useState<string[]>([]);

  const triggerOptions = triggerOptionsOf(field, optionSources);
  const targetOptions = targetCandidates(form, field.id);
  const rules = field.conditionalDefaults;

  let disabledReason: string | undefined;
  if (field.type === 'select' && field.sourceType === null) {
    disabledReason = '请先选择选项来源';
  } else if (field.type === 'categoryTree' && field.nodes.length === 0) {
    disabledReason = '请先添加分类';
  }

  const triggerLabel = (optionId: ID) =>
    triggerOptions.find((option) => option.value === optionId)?.label ??
    optionId;
  const targetName = (targetFieldId: ID) =>
    form.fields[targetFieldId]?.name ?? targetFieldId;

  const openConfig = () => {
    setDraftErrors([]);
    const existing: DraftRule[] = field.conditionalDefaults.map((rule) => ({
      key: createDraftKey('cdr'),
      ruleId: rule.id,
      triggerOptionId: rule.triggerOptionId,
      assignments: rule.assignments.map((assignment) => ({
        key: createDraftKey('cda'),
        targetFieldId: assignment.targetFieldId,
        source: valueSourceToDraft(assignment.source),
      })),
    }));
    setDraft(existing.length > 0 ? existing : [emptyRule()]);
  };

  const closeConfig = () => {
    setDraft(null);
    setDraftErrors([]);
  };

  const mutateDraft = (updater: (rules: DraftRule[]) => DraftRule[]) => {
    setDraft((previous) => (previous ? updater(previous) : previous));
    setDraftErrors([]);
  };

  const addRule = () => {
    mutateDraft((current) => [...current, emptyRule()]);
  };

  const removeRule = (ruleKey: ID) => {
    mutateDraft((current) => current.filter((rule) => rule.key !== ruleKey));
  };

  const setTrigger = (ruleKey: ID, triggerOptionId: ID) => {
    mutateDraft((current) =>
      current.map((rule) =>
        rule.key === ruleKey ? { ...rule, triggerOptionId } : rule,
      ),
    );
  };

  const addAssignment = (ruleKey: ID) => {
    mutateDraft((current) =>
      current.map((rule) =>
        rule.key === ruleKey
          ? { ...rule, assignments: [...rule.assignments, emptyAssignment()] }
          : rule,
      ),
    );
  };

  const removeAssignment = (ruleKey: ID, assignmentKey: ID) => {
    mutateDraft((current) =>
      current.map((rule) =>
        rule.key === ruleKey && rule.assignments.length > 1
          ? {
              ...rule,
              assignments: rule.assignments.filter(
                (item) => item.key !== assignmentKey,
              ),
            }
          : rule,
      ),
    );
  };

  const setAssignment = (
    ruleKey: ID,
    assignmentKey: ID,
    next: Partial<Omit<DraftAssignment, 'key'>>,
  ) => {
    mutateDraft((current) =>
      current.map((rule) =>
        rule.key === ruleKey
          ? {
              ...rule,
              assignments: rule.assignments.map((item) =>
                item.key === assignmentKey ? { ...item, ...next } : item,
              ),
            }
          : rule,
      ),
    );
  };

  const confirmDraft = () => {
    if (!draft) {
      return;
    }
    const errors: string[] = [];
    const nextRules: ConditionalDefaultRule[] = [];
    draft.forEach((rule, index) => {
      const label = `第 ${index + 1} 条规则`;
      if (!rule.triggerOptionId) {
        errors.push(`${label}：请选择触发选项`);
        return;
      }
      const incomplete = rule.assignments.some((assignment) => {
        if (!assignment.targetFieldId && !assignment.source) {
          return false;
        }
        if (!assignment.targetFieldId || !assignment.source) {
          return true;
        }
        return !isValueSourceDraftComplete(assignment.source);
      });
      const complete = rule.assignments
        .map((assignment) => {
          if (!assignment.targetFieldId || !assignment.source) {
            return null;
          }
          const source = draftToValueSource(assignment.source);
          if (!source) {
            return null;
          }
          return { targetFieldId: assignment.targetFieldId, source };
        })
        .filter(
          (
            assignment,
          ): assignment is {
            targetFieldId: ID;
            source: NonNullable<ReturnType<typeof draftToValueSource>>;
          } => assignment !== null,
        );
      if (incomplete) {
        errors.push(`${label}：请补全目标字段与来源`);
      }
      if (complete.length === 0) {
        errors.push(`${label}：请至少配置一条目标字段`);
      }
      if (incomplete || complete.length === 0) {
        return;
      }
      nextRules.push({
        id: rule.ruleId ?? createRuleId(),
        triggerOptionId: rule.triggerOptionId,
        assignments: complete,
      });
    });
    if (errors.length > 0) {
      setDraftErrors(errors);
      return;
    }

    const owner = form.fields[field.id];
    if (!owner || (owner.type !== 'select' && owner.type !== 'categoryTree')) {
      return;
    }
    const nextOwner = { ...owner, conditionalDefaults: nextRules };
    const candidateForm: FormConfig = {
      ...form,
      fields: { ...form.fields, [field.id]: nextOwner },
    };
    const issues = validateConditionalDefaultsForSave(candidateForm).filter(
      (issue) => issue.target === field.id,
    );
    if (issues.length > 0) {
      setDraftErrors([...new Set(issues.map((issue) => issue.message))]);
      return;
    }
    onUpdateField(field.id, (target) => {
      if (target.type === 'select' || target.type === 'categoryTree') {
        target.conditionalDefaults = nextRules;
      }
    });
    setDraft(null);
    setDraftErrors([]);
  };

  const renderModal = () => (
    <Modal
      open={draft !== null}
      width={720}
      title={
        <span style={{ display: 'inline-flex', alignItems: 'center' }}>
          条件默认配置
          <InfoTip
            label="条件默认配置"
            title="设置选择不同选项时，自动为指定字段赋默认值。"
          />
        </span>
      }
      okText="确定"
      cancelText="取消"
      onOk={confirmDraft}
      onCancel={closeConfig}
      destroyOnHidden
    >
      <div
        style={{
          border: `1px solid ${token.colorBorderSecondary}`,
          borderRadius: 8,
          overflow: 'hidden auto',
          maxHeight: '50vh',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: COLUMN_GAP,
            padding: '8px 12px',
            background: token.colorFillAlter,
            color: token.colorTextSecondary,
            fontSize: 13,
            fontWeight: 500,
            position: 'sticky',
            top: 0,
            zIndex: 1,
          }}
        >
          <span
            style={{
              width: TRIGGER_COLUMN_WIDTH,
              flex: `0 0 ${TRIGGER_COLUMN_WIDTH}px`,
            }}
          >
            当本字段选择
          </span>
          <span style={{ flex: 1, display: 'inline-flex', gap: 4 }}>
            目标字段 → 来源
            <InfoTip
              label="目标字段与来源"
              title="目标字段为空时才会写入；已有值保持不变。来源按目标字段类型列出兼容的种类。"
              fontSize={12}
            />
          </span>
          <span
            style={{
              width: ACTION_COLUMN_WIDTH,
              flex: `0 0 ${ACTION_COLUMN_WIDTH}px`,
            }}
          />
        </div>

        {draft && draft.length === 0 ? (
          <div
            style={{
              ...HINT_STYLE,
              padding: '20px 12px',
              textAlign: 'center',
              borderTop: `1px solid ${token.colorBorderSecondary}`,
            }}
          >
            暂无条件默认，点击「新增规则」添加
          </div>
        ) : null}

        {draft?.map((rule) => (
          <div
            key={rule.key}
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: COLUMN_GAP,
              padding: 12,
              borderTop: `1px solid ${token.colorBorderSecondary}`,
            }}
          >
            <div
              style={{
                width: TRIGGER_COLUMN_WIDTH,
                flex: `0 0 ${TRIGGER_COLUMN_WIDTH}px`,
                alignSelf: 'center',
              }}
            >
              <Select
                style={{ width: '100%' }}
                placeholder="请选择触发选项"
                showSearch={{ optionFilterProp: 'label' }}
                options={triggerOptions}
                value={rule.triggerOptionId}
                notFoundContent="未找到匹配选项"
                aria-label="当本字段选择"
                onChange={(value: ID) => setTrigger(rule.key, value)}
              />
            </div>

            <div
              style={{
                flex: 1,
                minWidth: 0,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              {rule.assignments.map((assignment) => (
                <div
                  key={assignment.key}
                  style={{ display: 'flex', alignItems: 'flex-start' }}
                >
                  <ValueAssignmentRow
                    targetFieldId={assignment.targetFieldId}
                    source={assignment.source}
                    targetOptions={targetOptions}
                    form={form}
                    platform={{ optionSources }}
                    optionSources={optionSources}
                    targetPlaceholder="请选择目标字段"
                    targetAriaLabel="目标字段"
                    sourceAriaLabel="来源种类"
                    canRemove={rule.assignments.length > 1}
                    onChange={(next) =>
                      setAssignment(rule.key, assignment.key, next)
                    }
                    onRemove={() => removeAssignment(rule.key, assignment.key)}
                  />
                </div>
              ))}
              <Button
                type="dashed"
                block
                icon={<PlusOutlined />}
                onClick={() => addAssignment(rule.key)}
              >
                新增目标字段
              </Button>
            </div>

            <div
              style={{
                width: ACTION_COLUMN_WIDTH,
                flex: `0 0 ${ACTION_COLUMN_WIDTH}px`,
                textAlign: 'center',
                alignSelf: 'center',
              }}
            >
              <Button
                type="link"
                danger
                size="small"
                style={{ padding: 0, height: 22 }}
                onClick={() => removeRule(rule.key)}
              >
                删除
              </Button>
            </div>
          </div>
        ))}
      </div>

      <div style={{ marginTop: 12 }}>
        <Button type="primary" icon={<PlusOutlined />} onClick={addRule}>
          新增规则
        </Button>
      </div>

      {draftErrors.length > 0 ? (
        <Alert
          type="error"
          showIcon
          style={{ marginTop: 12 }}
          title="请修正以下问题"
          description={
            <div>
              {draftErrors.map((message) => (
                <div key={message}>{message}</div>
              ))}
            </div>
          }
        />
      ) : null}
    </Modal>
  );

  return (
    <div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {disabledReason ? <div style={HINT_STYLE}>{disabledReason}</div> : null}
        {!disabledReason && rules.length === 0 ? (
          <div style={HINT_STYLE}>暂无条件默认，点击「配置」添加规则</div>
        ) : null}
        {rules.map((rule) => (
          <div
            key={rule.id}
            style={{
              border: `1px solid ${token.colorBorderSecondary}`,
              borderRadius: 6,
              padding: '6px 8px',
            }}
          >
            <div style={{ fontSize: 13, lineHeight: '22px' }}>
              当选择{' '}
              <span
                style={{
                  display: 'inline',
                  padding: '1px 6px',
                  borderRadius: 4,
                  background: token.colorPrimaryBg,
                  color: token.colorPrimary,
                  fontWeight: 500,
                  wordBreak: 'break-word',
                }}
              >
                {triggerLabel(rule.triggerOptionId)}
              </span>{' '}
              时
            </div>
            {rule.assignments.map((assignment) => (
              <div
                key={`${rule.id}:${assignment.targetFieldId}:${valueSourceLabel(assignment.source, form)}`}
                style={{ ...HINT_STYLE, fontSize: 12 }}
              >
                {targetName(assignment.targetFieldId)} ←{' '}
                {valueSourceLabel(assignment.source, form)}
              </div>
            ))}
          </div>
        ))}
        <div>
          <Button
            size="small"
            icon={<SettingOutlined />}
            disabled={Boolean(disabledReason)}
            onClick={openConfig}
          >
            配置
          </Button>
        </div>
      </div>
      {renderModal()}
    </div>
  );
}
