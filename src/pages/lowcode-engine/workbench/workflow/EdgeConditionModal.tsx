import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import {
  App,
  Button,
  Input,
  InputNumber,
  Modal,
  Select,
  Tooltip,
  theme,
} from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import { deepClone } from '../../engine/clone';
import type { SelectSourceCtx } from '../../engine/rules/selectSource';
import type {
  FieldConfig,
  FieldRef,
  FieldValue,
  FormConfig,
  ID,
  WorkflowCondition,
  WorkflowConfig,
  WorkflowEdge,
} from '../../engine/types';
import { workflowCssVars } from '../../shared/workflow/tokens';
import {
  CONDITION_OP_LABELS,
  conditionFieldCandidates,
  conditionFieldKey,
  conditionValueOptions,
  fieldNameByRef,
  hasConditionValue,
  makeConditionValue,
  parseConditionFieldKey,
  selectedOptionId,
  WORKFLOW_CONDITION_MAX,
} from './ops';
import './workflow.css';

export interface EdgeConditionModalProps {
  open: boolean;
  edge: WorkflowEdge | null;
  workflow: WorkflowConfig;
  form: FormConfig;
  selectCtx: SelectSourceCtx;
  onCancel: () => void;
  onSave: (condition: WorkflowCondition | null, isDefault: boolean) => void;
}

type ConditionRuleDraft = WorkflowCondition['rules'][number] & { key: string };

function fieldForRef(form: FormConfig, ref: FieldRef): FieldConfig | null {
  if (ref.kind !== 'field') {
    return null;
  }
  return form.fields[ref.fieldId] ?? null;
}

function ConditionValueControl({
  field,
  value,
  selectCtx,
  onChange,
}: {
  field: FieldConfig | null;
  value: FieldValue;
  selectCtx: SelectSourceCtx;
  onChange: (value: FieldValue) => void;
}) {
  if (!field) {
    return <Input disabled placeholder="请先选择字段" />;
  }
  if (field.type === 'select' || field.type === 'categoryTree') {
    const options = conditionValueOptions(field, selectCtx).map((item) => ({
      value: item.id,
      label: item.label,
    }));
    const selected = selectedOptionId(value);
    return (
      <Select
        showSearch={{ optionFilterProp: 'label' }}
        allowClear
        placeholder="请选择值"
        options={options}
        value={selected ?? undefined}
        onChange={(optionId: ID | undefined) => {
          if (!optionId) {
            onChange(null);
            return;
          }
          onChange(makeConditionValue(field, optionId, selectCtx));
        }}
      />
    );
  }
  if (field.type === 'number') {
    return (
      <InputNumber
        style={{ width: '100%' }}
        value={typeof value === 'number' ? value : null}
        onChange={(next) =>
          onChange(
            typeof next === 'number' && Number.isFinite(next) ? next : null,
          )
        }
      />
    );
  }
  return (
    <Input
      value={typeof value === 'string' ? value : ''}
      placeholder="请输入值"
      onChange={(event) =>
        onChange(event.target.value === '' ? null : event.target.value)
      }
    />
  );
}

/**
 * 连线「逻辑流程配置」弹窗（移植现有 SequenceFlowPanel 的「逻辑流程」）：
 * 每行 表单字段 + 判断方式（等于 / 不等于）+ 值；行间「逻辑关联条件」并且 / 或者；
 * 每行可 添加 / 删除，最多 10 行；底部「不设置逻辑条件」「确定」「取消」。
 */
export default function EdgeConditionModal({
  open,
  edge,
  workflow,
  form,
  selectCtx,
  onCancel,
  onSave,
}: EdgeConditionModalProps) {
  const { modal } = App.useApp();
  const { token } = theme.useToken();
  const [match, setMatch] = useState<'all' | 'any'>('all');
  const [rules, setRules] = useState<ConditionRuleDraft[]>([]);
  const [error, setError] = useState<string | undefined>(undefined);
  const keySeqRef = useRef(0);

  const nextRuleKey = () => {
    keySeqRef.current += 1;
    return `cond-rule-${keySeqRef.current}`;
  };

  useEffect(() => {
    if (!open || !edge) {
      return;
    }
    setMatch(edge.condition?.match ?? 'all');
    const base = edge.condition ? deepClone(edge.condition.rules) : [];
    if (base.length === 0) {
      keySeqRef.current += 1;
      setRules([
        {
          key: `cond-rule-${keySeqRef.current}`,
          ref: { kind: 'field', fieldId: '' },
          op: 'eq',
          value: null,
        },
      ]);
    } else {
      setRules(
        base.map((rule) => {
          keySeqRef.current += 1;
          return { ...rule, key: `cond-rule-${keySeqRef.current}` };
        }),
      );
    }
    setError(undefined);
  }, [open, edge]);

  const fieldCandidates = useMemo(() => conditionFieldCandidates(form), [form]);

  const fieldOptions = useMemo(() => {
    const options = new Map<string, string>();
    for (const field of fieldCandidates) {
      options.set(`f:${field.id}`, field.name);
    }
    for (const rule of rules) {
      if (rule.ref.kind === 'field' && rule.ref.fieldId.trim().length === 0) {
        continue;
      }
      const key = conditionFieldKey(rule.ref);
      if (!options.has(key)) {
        options.set(key, `${fieldNameByRef(form, rule.ref)}（不可用）`);
      }
    }
    return Array.from(options, ([value, label]) => ({ value, label }));
  }, [fieldCandidates, form, rules]);

  const source = workflow.nodes.find((node) => node.id === edge?.sourceId);
  const target = workflow.nodes.find((node) => node.id === edge?.targetId);
  const sourceIsCondition = source?.kind === 'condition';

  const updateRule = (index: number, patch: Partial<ConditionRuleDraft>) => {
    setRules((previous) =>
      previous.map((rule, ruleIndex) =>
        ruleIndex === index ? { ...rule, ...patch } : rule,
      ),
    );
    setError(undefined);
  };

  const handleSave = () => {
    if (rules.length > WORKFLOW_CONDITION_MAX) {
      setError(`条件最多 ${WORKFLOW_CONDITION_MAX} 条`);
      return;
    }
    for (const rule of rules) {
      if (rule.ref.kind === 'field' && rule.ref.fieldId.trim().length === 0) {
        setError('请选择字段');
        return;
      }
      if (!hasConditionValue(rule.value)) {
        setError('请选择值');
        return;
      }
    }
    onSave(
      {
        match,
        rules: rules.map((rule) => ({
          ref: rule.ref,
          op: rule.op,
          value: rule.value,
        })),
      },
      false,
    );
  };

  const handleClear = () => {
    modal.confirm({
      title: '提示',
      content: '确定要清除逻辑条件吗？',
      okText: '确定',
      cancelText: '取消',
      onOk: () => {
        onSave(null, sourceIsCondition);
      },
    });
  };

  return (
    <Modal
      open={open}
      title="逻辑流程配置"
      width={720}
      destroyOnHidden
      onCancel={onCancel}
      styles={{
        body: {
          maxHeight: '60vh',
          overflowX: 'hidden',
          overflowY: 'auto',
        },
      }}
      footer={
        <div className="lc-wf-condition-footer">
          <Button danger onClick={handleClear}>
            不设置逻辑条件
          </Button>
          <div style={{ display: 'flex', gap: 8 }}>
            <Button type="primary" onClick={handleSave}>
              确定
            </Button>
            <Button onClick={onCancel}>取消</Button>
          </div>
        </div>
      }
    >
      <div style={workflowCssVars(token)}>
        <div className="lc-wf-condition-head">
          <span>表单字段</span>
          <span>判断方式</span>
          <span>值</span>
          <span />
        </div>
        {rules.map((rule, index) => {
          const field = fieldForRef(form, rule.ref);
          const fieldKey = conditionFieldKey(rule.ref);
          const selectValue =
            rule.ref.kind === 'field' && rule.ref.fieldId.trim().length === 0
              ? undefined
              : fieldKey;
          return (
            <div key={rule.key} className="lc-wf-condition-block">
              <div className="lc-wf-condition-row">
                <Select
                  showSearch={{ optionFilterProp: 'label' }}
                  placeholder="请选择"
                  aria-label={`第 ${index + 1} 条条件字段`}
                  options={fieldOptions}
                  value={selectValue}
                  onChange={(value: string) => {
                    const ref = parseConditionFieldKey(value) ?? {
                      kind: 'field',
                      fieldId: '',
                    };
                    updateRule(index, { ref, value: null });
                  }}
                />
                <Select
                  aria-label={`第 ${index + 1} 条条件判断方式`}
                  options={[
                    { value: 'eq', label: CONDITION_OP_LABELS.eq },
                    { value: 'ne', label: CONDITION_OP_LABELS.ne },
                  ]}
                  value={rule.op}
                  onChange={(value: 'eq' | 'ne') =>
                    updateRule(index, { op: value })
                  }
                />
                <ConditionValueControl
                  field={field}
                  value={rule.value}
                  selectCtx={selectCtx}
                  onChange={(value) => updateRule(index, { value })}
                />
                <div className="lc-wf-condition-row-actions">
                  {rules.length < WORKFLOW_CONDITION_MAX ? (
                    <Tooltip title="在下方新增条件">
                      <Button
                        type="text"
                        size="small"
                        icon={<PlusOutlined />}
                        aria-label={`在第 ${index + 1} 条后新增条件`}
                        style={{ paddingInline: 0 }}
                        onClick={() => {
                          setRules((previous) => {
                            const next = previous.slice();
                            next.splice(index + 1, 0, {
                              key: nextRuleKey(),
                              ref: { kind: 'field', fieldId: '' },
                              op: 'eq',
                              value: null,
                            });
                            return next;
                          });
                          setError(undefined);
                        }}
                      />
                    </Tooltip>
                  ) : null}
                  {rules.length > 1 ? (
                    <Tooltip title="删除条件">
                      <Button
                        type="text"
                        size="small"
                        danger
                        icon={<DeleteOutlined />}
                        aria-label={`删除第 ${index + 1} 条条件`}
                        style={{ paddingInline: 0 }}
                        onClick={() => {
                          setRules((previous) =>
                            previous.filter(
                              (_item, ruleIndex) => ruleIndex !== index,
                            ),
                          );
                          setError(undefined);
                        }}
                      />
                    </Tooltip>
                  ) : null}
                </div>
              </div>
              {index < rules.length - 1 ? (
                <div className="lc-wf-condition-logic">
                  <span>逻辑关联条件</span>
                  <Select
                    size="small"
                    style={{ width: 120 }}
                    aria-label={`第 ${index + 1} 条逻辑关联条件`}
                    value={match}
                    options={[
                      { value: 'all', label: '并且' },
                      { value: 'any', label: '或者' },
                    ]}
                    onChange={(value: 'all' | 'any') => setMatch(value)}
                  />
                </div>
              ) : null}
            </div>
          );
        })}
        {rules.length < WORKFLOW_CONDITION_MAX ? (
          <Button
            type="dashed"
            block
            icon={<PlusOutlined />}
            style={{ marginTop: 8 }}
            onClick={() => {
              setRules((previous) => [
                ...previous,
                {
                  key: nextRuleKey(),
                  ref: { kind: 'field', fieldId: '' },
                  op: 'eq',
                  value: null,
                },
              ]);
              setError(undefined);
            }}
          >
            新增条件
          </Button>
        ) : null}
        {error ? (
          <div className="lc-wf-error-text" role="alert">
            {error}
          </div>
        ) : null}
        <div className="lc-wf-hint" style={{ marginTop: 8 }}>
          连线：{source?.name || source?.id || '—'} →{' '}
          {target?.name || target?.id || '—'}
          ；最多 {WORKFLOW_CONDITION_MAX} 条，按行顺序取第一条命中的条件。
        </div>
      </div>
    </Modal>
  );
}
