import {
  DeleteOutlined,
  PlusOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { Alert, Button, Modal, Select, Tooltip } from 'antd';
import { useState } from 'react';
import {
  type ConditionalDefaultsField,
  sourceCandidates,
  sourceRefLabel,
  targetCandidates,
  validateConditionalDefaultsForSave,
} from '../../../engine/rules/conditionalDefaults';
import {
  emptySelectSourceCtx,
  selectCandidates,
} from '../../../engine/rules/selectSource';
import type {
  CategoryNode,
  ConditionalDefaultRule,
  FieldRef,
  FormConfig,
  ID,
  OptionSource,
} from '../../../engine/types';
import InfoTip from '../../../shared/InfoTip';
import { HINT_STYLE, type UpdateField } from './CommonProps';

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
  sourceRef?: FieldRef;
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
const ASSIGNMENT_REMOVE_WIDTH = 24;
const COLUMN_GAP = 12;
const HEADER_ACTION_SPACER =
  COLUMN_GAP + ASSIGNMENT_REMOVE_WIDTH + ACTION_COLUMN_WIDTH;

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

function refValue(ref: FieldRef): string {
  return ref.kind === 'system' ? `sys:${ref.key}` : `field:${ref.fieldId}`;
}

/** 选择器、分类树属性面板的「条件默认」区（PRD 5.4，原型 rId216）。 */
export default function ConditionalDefaultsEditor({
  field,
  form,
  optionSources,
  onUpdateField,
}: ConditionalDefaultsEditorProps) {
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
        sourceRef: assignment.sourceRef,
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
      const incomplete = rule.assignments.some(
        (assignment) =>
          Boolean(assignment.targetFieldId) !== Boolean(assignment.sourceRef),
      );
      const complete = rule.assignments.filter(
        (
          assignment,
        ): assignment is DraftAssignment & {
          targetFieldId: ID;
          sourceRef: FieldRef;
        } => Boolean(assignment.targetFieldId && assignment.sourceRef),
      );
      if (incomplete) {
        errors.push(`${label}：请补全影响字段与默认值`);
      }
      if (complete.length === 0) {
        errors.push(`${label}：请至少配置一条影响字段`);
      }
      if (incomplete || complete.length === 0) {
        return;
      }
      nextRules.push({
        id: rule.ruleId ?? createRuleId(),
        triggerOptionId: rule.triggerOptionId,
        assignments: complete.map((assignment) => ({
          targetFieldId: assignment.targetFieldId,
          sourceRef: assignment.sourceRef,
        })),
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
      width={800}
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
      <Button
        type="primary"
        icon={<PlusOutlined />}
        onClick={addRule}
        style={{ marginBottom: 12 }}
      >
        新增规则
      </Button>

      <div
        style={{
          border: '1px solid #f0f0f0',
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
            background: '#fafafa',
            color: 'rgba(0,0,0,0.65)',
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
            影响字段
            <InfoTip
              label="影响字段"
              title="影响字段为空时，自动填入默认值字段的当前值；已有值保持不变"
              fontSize={12}
            />
          </span>
          <span style={{ flex: 1 }}>默认值</span>
          <span
            style={{
              width: HEADER_ACTION_SPACER,
              flex: `0 0 ${HEADER_ACTION_SPACER}px`,
            }}
          />
        </div>

        {draft && draft.length === 0 ? (
          <div
            style={{
              ...HINT_STYLE,
              padding: '20px 12px',
              textAlign: 'center',
              borderTop: '1px solid #f0f0f0',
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
              borderTop: '1px solid #f0f0f0',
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
              {rule.assignments.map((assignment) => {
                const target = assignment.targetFieldId
                  ? form.fields[assignment.targetFieldId]
                  : undefined;
                const sourceOptions = target
                  ? sourceCandidates(form, target)
                  : [];
                const canRemove = rule.assignments.length > 1;
                return (
                  <div
                    key={assignment.key}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: COLUMN_GAP,
                    }}
                  >
                    <Select
                      style={{ flex: 1, minWidth: 0 }}
                      placeholder="请选择影响字段"
                      showSearch={{ optionFilterProp: 'label' }}
                      options={targetOptions.map((item) => ({
                        label: item.name,
                        value: item.id,
                      }))}
                      value={assignment.targetFieldId}
                      notFoundContent="暂无可选项"
                      aria-label="影响字段"
                      onChange={(value: ID) => {
                        setAssignment(rule.key, assignment.key, {
                          targetFieldId: value,
                          sourceRef: undefined,
                        });
                      }}
                    />
                    <Select
                      style={{ flex: 1, minWidth: 0 }}
                      placeholder="请选择默认值"
                      showSearch={{ optionFilterProp: 'label' }}
                      options={sourceOptions.map((ref) => ({
                        label: sourceRefLabel(ref, form),
                        value: refValue(ref),
                      }))}
                      value={
                        assignment.sourceRef
                          ? refValue(assignment.sourceRef)
                          : undefined
                      }
                      notFoundContent="暂无可选项"
                      aria-label="默认值"
                      onChange={(value: string) => {
                        const next = sourceOptions.find(
                          (ref) => refValue(ref) === value,
                        );
                        setAssignment(rule.key, assignment.key, {
                          sourceRef: next,
                        });
                      }}
                    />
                    <span
                      style={{
                        width: ASSIGNMENT_REMOVE_WIDTH,
                        flex: `0 0 ${ASSIGNMENT_REMOVE_WIDTH}px`,
                        display: 'inline-flex',
                        justifyContent: 'center',
                      }}
                    >
                      {canRemove ? (
                        <Tooltip title="删除该影响字段">
                          <Button
                            type="text"
                            size="small"
                            danger
                            aria-label="删除该影响字段"
                            icon={<DeleteOutlined />}
                            style={{ padding: 0 }}
                            onClick={() =>
                              removeAssignment(rule.key, assignment.key)
                            }
                          />
                        </Tooltip>
                      ) : null}
                    </span>
                  </div>
                );
              })}
              <Button
                type="dashed"
                block
                icon={<PlusOutlined />}
                onClick={() => addAssignment(rule.key)}
              >
                添加影响字段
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

      {draftErrors.length > 0 ? (
        <Alert
          type="error"
          showIcon
          style={{ marginTop: 12 }}
          message="请修正以下问题"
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
              border: '1px solid #f0f0f0',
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
                  background: '#e6f4ff',
                  color: '#1677ff',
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
                key={`${rule.id}:${assignment.targetFieldId}:${refValue(assignment.sourceRef)}`}
                style={{ ...HINT_STYLE, fontSize: 12 }}
              >
                {targetName(assignment.targetFieldId)} ←{' '}
                {sourceRefLabel(assignment.sourceRef, form)}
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
