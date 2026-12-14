import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { App, Button, Modal, Select, Tooltip } from 'antd';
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
import { ERROR_STYLE, HINT_STYLE, type UpdateField } from './CommonProps';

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
  /** 仅用于弹窗内列表渲染的稳定 key */
  key: ID;
  targetFieldId?: ID;
  sourceRef?: FieldRef;
}

interface DraftRule {
  /** null 表示新增 */
  ruleId: ID | null;
  triggerOptionId?: ID;
  assignments: DraftAssignment[];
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

function createRuleId(): ID {
  return `cdr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function createAssignmentKey(): ID {
  return `cda-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function emptyAssignment(): DraftAssignment {
  return { key: createAssignmentKey() };
}

/** 选择器、分类树属性面板的「条件默认」区（PRD 5.4，原型 rId216）。 */
export default function ConditionalDefaultsEditor({
  field,
  form,
  optionSources,
  onUpdateField,
}: ConditionalDefaultsEditorProps) {
  const { modal } = App.useApp();
  const [draft, setDraft] = useState<DraftRule | null>(null);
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

  const openAdd = () => {
    setDraftErrors([]);
    setDraft({
      ruleId: null,
      triggerOptionId: undefined,
      assignments: [emptyAssignment()],
    });
  };

  const openEdit = (rule: ConditionalDefaultRule) => {
    setDraftErrors([]);
    setDraft({
      ruleId: rule.id,
      triggerOptionId: rule.triggerOptionId,
      assignments: rule.assignments.map((assignment) => ({
        key: createAssignmentKey(),
        targetFieldId: assignment.targetFieldId,
        sourceRef: assignment.sourceRef,
      })),
    });
  };

  const removeRule = (ruleId: ID) => {
    modal.confirm({
      title: '删除条件默认',
      content: '删除后该触发选项的赋值规则不再生效，是否继续？',
      okText: '删除',
      okButtonProps: { danger: true },
      cancelText: '取消',
      onOk: () => {
        onUpdateField(field.id, (target) => {
          if (target.type === 'select' || target.type === 'categoryTree') {
            target.conditionalDefaults = target.conditionalDefaults.filter(
              (item) => item.id !== ruleId,
            );
          }
        });
      },
    });
  };

  const setAssignment = (index: number, next: Omit<DraftAssignment, 'key'>) => {
    setDraft((previous) => {
      if (!previous) {
        return previous;
      }
      const assignments = previous.assignments.map((item, itemIndex) =>
        itemIndex === index ? { ...item, ...next } : item,
      );
      return { ...previous, assignments };
    });
  };

  const addAssignment = () => {
    setDraft((previous) =>
      previous
        ? {
            ...previous,
            assignments: [...previous.assignments, emptyAssignment()],
          }
        : previous,
    );
  };

  const removeAssignment = (index: number) => {
    setDraft((previous) =>
      previous && previous.assignments.length > 1
        ? {
            ...previous,
            assignments: previous.assignments.filter(
              (_, itemIndex) => itemIndex !== index,
            ),
          }
        : previous,
    );
  };

  const confirmDraft = () => {
    if (!draft) {
      return;
    }
    const errors: string[] = [];
    if (!draft.triggerOptionId) {
      errors.push('请选择触发选项');
    }
    const assignments = draft.assignments.filter(
      (assignment) => assignment.targetFieldId && assignment.sourceRef,
    );
    if (assignments.length === 0) {
      errors.push('请至少配置一条赋值');
    }
    if (errors.length > 0) {
      setDraftErrors(errors);
      return;
    }
    if (!draft.triggerOptionId) {
      return;
    }
    const candidateRule: ConditionalDefaultRule = {
      id: draft.ruleId ?? createRuleId(),
      triggerOptionId: draft.triggerOptionId,
      assignments: assignments.map((assignment) => ({
        targetFieldId: assignment.targetFieldId as ID,
        sourceRef: assignment.sourceRef as FieldRef,
      })),
    };
    const nextRules = draft.ruleId
      ? field.conditionalDefaults.map((rule) =>
          rule.id === draft.ruleId ? candidateRule : rule,
        )
      : [...field.conditionalDefaults, candidateRule];
    const owner = form.fields[field.id];
    if (!owner || (owner.type !== 'select' && owner.type !== 'categoryTree')) {
      return;
    }
    const nextOwner = { ...owner, conditionalDefaults: nextRules };
    const candidateForm: FormConfig = {
      ...form,
      fields: { ...form.fields, [field.id]: nextOwner },
    };
    // 弹窗内先拦截本规则的重复目标；循环引用由保存草稿统一校验并定位。
    const duplicateIssues = validateConditionalDefaultsForSave(
      candidateForm,
    ).filter(
      (issue) =>
        issue.target === field.id &&
        issue.message.startsWith('同一条件不能重复写同一目标'),
    );
    if (duplicateIssues.length > 0) {
      setDraftErrors(duplicateIssues.map((issue) => issue.message));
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

  const renderDraft = () => {
    if (!draft) {
      return null;
    }
    return (
      <Modal
        open
        width={720}
        title={draft.ruleId ? '编辑条件默认' : '添加条件默认'}
        okText="确定"
        cancelText="取消"
        onOk={confirmDraft}
        onCancel={() => {
          setDraft(null);
          setDraftErrors([]);
        }}
        destroyOnHidden
      >
        <div style={{ marginBottom: 12 }}>
          <div style={{ marginBottom: 4 }}>触发选项</div>
          <Select
            style={{ width: '100%' }}
            placeholder="请选择触发选项"
            showSearch={{ optionFilterProp: 'label' }}
            options={triggerOptions}
            value={draft.triggerOptionId}
            notFoundContent="未找到匹配选项"
            onChange={(value: ID) => {
              setDraft((previous) =>
                previous ? { ...previous, triggerOptionId: value } : previous,
              );
            }}
          />
        </div>

        <div style={{ marginBottom: 4 }}>赋值</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {draft.assignments.map((assignment, index) => {
            const target = assignment.targetFieldId
              ? form.fields[assignment.targetFieldId]
              : undefined;
            const sourceOptions = target ? sourceCandidates(form, target) : [];
            return (
              <div
                key={assignment.key}
                style={{ display: 'flex', alignItems: 'center', gap: 8 }}
              >
                <Select
                  style={{ flex: 1 }}
                  placeholder="目标字段"
                  showSearch={{ optionFilterProp: 'label' }}
                  options={targetOptions.map((item) => ({
                    label: item.name,
                    value: item.id,
                  }))}
                  value={assignment.targetFieldId}
                  notFoundContent="暂无可选项"
                  onChange={(value: ID) => {
                    setAssignment(index, {
                      targetFieldId: value,
                      sourceRef: undefined,
                    });
                  }}
                />
                <span style={HINT_STYLE}>←</span>
                <Select
                  style={{ flex: 1 }}
                  placeholder="来源字段"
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
                  onChange={(value: string) => {
                    const next = sourceOptions.find(
                      (ref) => refValue(ref) === value,
                    );
                    setAssignment(index, {
                      targetFieldId: assignment.targetFieldId,
                      sourceRef: next,
                    });
                  }}
                />
                <Tooltip
                  title={
                    draft.assignments.length <= 1
                      ? '至少保留一条赋值'
                      : '删除该赋值'
                  }
                >
                  <span style={{ display: 'inline-flex' }}>
                    <Button
                      type="text"
                      danger
                      aria-label="删除赋值"
                      icon={<DeleteOutlined />}
                      disabled={draft.assignments.length <= 1}
                      onClick={() => removeAssignment(index)}
                    />
                  </span>
                </Tooltip>
              </div>
            );
          })}
        </div>
        <Button
          type="dashed"
          block
          style={{ marginTop: 8 }}
          onClick={addAssignment}
        >
          新增赋值
        </Button>

        {draftErrors.length > 0 ? (
          <div style={{ ...ERROR_STYLE, marginTop: 12 }}>
            {draftErrors.map((message) => (
              <div key={message}>{message}</div>
            ))}
          </div>
        ) : null}
      </Modal>
    );
  };

  return (
    <div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {disabledReason ? <div style={HINT_STYLE}>{disabledReason}</div> : null}
        {!disabledReason && rules.length === 0 ? (
          <div style={HINT_STYLE}>暂无条件默认，点击「添加规则」配置</div>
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
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <span style={{ fontSize: 13 }}>
                当选择 {triggerLabel(rule.triggerOptionId)} 时
              </span>
              <span style={{ display: 'inline-flex', gap: 4 }}>
                <Button type="link" size="small" onClick={() => openEdit(rule)}>
                  编辑
                </Button>
                <Tooltip title="删除该条件默认">
                  <Button
                    type="text"
                    size="small"
                    danger
                    icon={<DeleteOutlined />}
                    aria-label="删除条件默认规则"
                    onClick={() => removeRule(rule.id)}
                  />
                </Tooltip>
              </span>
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
            icon={<PlusOutlined />}
            disabled={Boolean(disabledReason)}
            onClick={openAdd}
          >
            添加规则
          </Button>
        </div>
      </div>
      {renderDraft()}
    </div>
  );
}
