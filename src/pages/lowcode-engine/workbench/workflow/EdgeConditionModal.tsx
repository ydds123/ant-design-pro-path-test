import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import {
  Alert,
  Button,
  Input,
  InputNumber,
  Modal,
  Select,
  Switch,
  Tooltip,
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

/** 弹窗内的条件行：比契约值多一个只用于列表渲染的 key。 */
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
 * 出线条件弹窗（参照现有平台 SequenceFlowPanel 的「逻辑流程」）：
 * 每行「字段 + 判断（等于／不等于）+ 值」，值控件按字段类型渲染（选择器用候选、文本、数值），
 * 行间「并且／或者」，最多 10 行；底部「设为默认出线」开关。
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
  const [match, setMatch] = useState<'all' | 'any'>('all');
  const [rules, setRules] = useState<ConditionRuleDraft[]>([]);
  const [isDefault, setIsDefault] = useState(false);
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
    keySeqRef.current += 1;
    const base = edge.condition ? deepClone(edge.condition.rules) : [];
    setRules(
      base.map((rule) => {
        keySeqRef.current += 1;
        return { ...rule, key: `cond-rule-${keySeqRef.current}` };
      }),
    );
    setIsDefault(edge.isDefault);
    setError(undefined);
  }, [open, edge]);

  const fieldCandidates = useMemo(() => conditionFieldCandidates(form), [form]);

  const fieldOptions = useMemo(() => {
    const options = new Map<string, string>();
    for (const field of fieldCandidates) {
      options.set(`f:${field.id}`, field.name);
    }
    for (const rule of rules) {
      const key = conditionFieldKey(rule.ref);
      if (!options.has(key)) {
        options.set(key, `${fieldNameByRef(form, rule.ref)}（不可用）`);
      }
    }
    return Array.from(options, ([value, label]) => ({ value, label }));
  }, [fieldCandidates, form, rules]);

  const sourceName =
    workflow.nodes.find((node) => node.id === edge?.sourceId)?.name ??
    edge?.sourceId ??
    '';
  const targetName =
    workflow.nodes.find((node) => node.id === edge?.targetId)?.name ??
    edge?.targetId ??
    '';

  const updateRule = (index: number, patch: Partial<ConditionRuleDraft>) => {
    setRules((previous) =>
      previous.map((rule, ruleIndex) =>
        ruleIndex === index ? { ...rule, ...patch } : rule,
      ),
    );
    setError(undefined);
  };

  const handleSave = () => {
    if (isDefault) {
      onSave(null, true);
      return;
    }
    if (rules.length > WORKFLOW_CONDITION_MAX) {
      setError(`条件最多 ${WORKFLOW_CONDITION_MAX} 条`);
      return;
    }
    for (const [index, rule] of rules.entries()) {
      if (rule.ref.kind === 'field' && rule.ref.fieldId.trim().length === 0) {
        setError(`第 ${index + 1} 条条件请选择字段`);
        return;
      }
      if (!hasConditionValue(rule.value)) {
        setError(`第 ${index + 1} 条条件请填写值`);
        return;
      }
    }
    if (rules.length === 0) {
      onSave(null, false);
      return;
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

  return (
    <Modal
      open={open}
      title="配置出线条件"
      width={760}
      okText="确定"
      cancelText="取消"
      onCancel={onCancel}
      onOk={handleSave}
      destroyOnHidden
    >
      <div
        style={{
          fontSize: 13,
          lineHeight: '20px',
          color: 'rgba(0,0,0,0.65)',
          marginBottom: 10,
        }}
      >
        出线：{sourceName} → {targetName}
      </div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          marginBottom: 12,
        }}
      >
        <Switch
          checked={isDefault}
          aria-label="设为默认出线"
          onChange={(checked) => {
            setIsDefault(checked);
            setError(undefined);
          }}
        />
        <span style={{ fontSize: 13 }}>设为默认出线</span>
        <span className="lc-wf-hint">默认出线在没有任何条件命中时执行</span>
      </div>
      {isDefault ? (
        <Alert
          type="info"
          showIcon
          title="默认出线无需设置条件，没有任何条件命中时执行"
        />
      ) : (
        <>
          {rules.length === 0 ? (
            <div className="lc-wf-hint" style={{ padding: '8px 0' }}>
              暂无条件，保存后该出线为无条件出线。
            </div>
          ) : null}
          {rules.map((rule, index) => {
            const field = fieldForRef(form, rule.ref);
            return (
              <div key={rule.key}>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 110px 1fr 32px',
                    gap: 8,
                    alignItems: 'start',
                  }}
                >
                  <Select
                    showSearch={{ optionFilterProp: 'label' }}
                    placeholder="请选择字段"
                    options={fieldOptions}
                    value={conditionFieldKey(rule.ref) || undefined}
                    onChange={(value: string) => {
                      const ref = parseConditionFieldKey(value) ?? {
                        kind: 'field',
                        fieldId: '',
                      };
                      updateRule(index, { ref, value: null });
                    }}
                  />
                  <Select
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
                  <Tooltip title="删除该条件">
                    <Button
                      type="text"
                      danger
                      icon={<DeleteOutlined />}
                      aria-label={`删除第 ${index + 1} 条条件`}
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
                </div>
                {index < rules.length - 1 ? (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      margin: '8px 0',
                    }}
                  >
                    <span className="lc-wf-hint">逻辑关系</span>
                    <Select
                      size="small"
                      style={{ width: 96 }}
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
          {error ? (
            <div className="lc-wf-error-text" role="alert">
              {error}
            </div>
          ) : null}
          <Button
            type="dashed"
            block
            icon={<PlusOutlined />}
            disabled={rules.length >= WORKFLOW_CONDITION_MAX}
            style={{ marginTop: 10 }}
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
            新增条件（{rules.length}/{WORKFLOW_CONDITION_MAX}）
          </Button>
        </>
      )}
    </Modal>
  );
}
