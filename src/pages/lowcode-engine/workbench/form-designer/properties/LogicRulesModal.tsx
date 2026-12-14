import { DeleteOutlined } from '@ant-design/icons';
import { Button, Modal, Select, Tooltip } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { deepClone } from '../../../engine/clone';
import { logicTargetCandidates } from '../../../engine/rules/logicRules';
import {
  type SelectSourceCtx,
  selectCandidates,
} from '../../../engine/rules/selectSource';
import type {
  CategoryNode,
  CategoryTreeField,
  FormConfig,
  ID,
  LogicRule,
  SelectField,
} from '../../../engine/types';
import { ERROR_STYLE } from './CommonProps';

export interface LogicRulesModalProps {
  open: boolean;
  field: SelectField | CategoryTreeField;
  form: FormConfig;
  selectCtx?: SelectSourceCtx;
  onCancel: () => void;
  onSave: (rules: LogicRule[]) => void;
}

/** 分类树节点按层级展开为触发选项，用全角空格表达深度。 */
function categoryTriggerOptions(
  nodes: CategoryNode[],
): Array<{ value: ID; label: string }> {
  const byParent = new Map<ID | null, CategoryNode[]>();
  for (const node of nodes) {
    const siblings = byParent.get(node.parentId) ?? [];
    siblings.push(node);
    byParent.set(node.parentId, siblings);
  }
  for (const siblings of byParent.values()) {
    siblings.sort((left, right) => left.order - right.order);
  }
  const result: Array<{ value: ID; label: string }> = [];
  const walk = (parentId: ID | null, depth: number) => {
    for (const node of byParent.get(parentId) ?? []) {
      result.push({
        value: node.id,
        label: `${'　'.repeat(depth)}${node.label}`,
      });
      walk(node.id, depth + 1);
    }
  };
  walk(null, 0);
  return result;
}

function createRuleId(existing: ID[]): ID {
  const taken = new Set(existing);
  for (let index = 0; index < 100; index += 1) {
    const candidate = `lr-${Date.now() + index}-${Math.floor(Math.random() * 10000)}`;
    if (!taken.has(candidate)) {
      return candidate;
    }
  }
  return `lr-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

/**
 * 逻辑表单配置（契约 v1.2，参照现有系统 LogicFormConfigDialog）：
 * 每条规则「指定选项（多选）→ 目标字段（多选）」，可增删。
 */
export default function LogicRulesModal({
  open,
  field,
  form,
  selectCtx,
  onCancel,
  onSave,
}: LogicRulesModalProps) {
  const [rules, setRules] = useState<LogicRule[]>([]);
  const [error, setError] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (open) {
      setRules(deepClone(field.logicRules ?? []));
      setError(undefined);
    }
  }, [open, field.logicRules]);

  const triggerOptions = useMemo(() => {
    if (field.type === 'categoryTree') {
      return categoryTriggerOptions(field.nodes);
    }
    if (!selectCtx) {
      return [];
    }
    return selectCandidates(field, selectCtx)
      .items.filter((item) => item.selectable)
      .map((item) => ({ value: item.id, label: item.label }));
  }, [field, selectCtx]);
  const targetOptions = useMemo(
    () =>
      logicTargetCandidates(form, field.id).map((target) => ({
        value: target.id,
        label: target.name,
      })),
    [form, field.id],
  );
  const triggerIds = useMemo(
    () => new Set(triggerOptions.map((option) => option.value)),
    [triggerOptions],
  );

  const patch = (index: number, next: Partial<LogicRule>) => {
    setRules((previous) =>
      previous.map((rule, ruleIndex) =>
        ruleIndex === index ? { ...rule, ...next } : rule,
      ),
    );
    setError(undefined);
  };

  const handleSave = () => {
    if (rules.length === 0) {
      setError('请至少添加一条逻辑规则');
      return;
    }
    for (const [index, rule] of rules.entries()) {
      if (rule.triggerOptionIds.length === 0) {
        setError(`第 ${index + 1} 条逻辑的"指定选项"不能为空`);
        return;
      }
    }
    for (const [index, rule] of rules.entries()) {
      if (rule.targetFieldIds.length === 0) {
        setError(`第 ${index + 1} 条逻辑的"目标字段"不能为空`);
        return;
      }
    }
    for (const [index, rule] of rules.entries()) {
      if (rule.triggerOptionIds.some((id) => !triggerIds.has(id))) {
        setError(
          `第 ${index + 1} 条逻辑的"指定选项"中包含已删除的选项，请重新选择`,
        );
        return;
      }
    }
    onSave(rules);
  };

  return (
    <Modal
      open={open}
      title="逻辑表单"
      okText="确定"
      cancelText="取消"
      width={720}
      onCancel={onCancel}
      onOk={handleSave}
      destroyOnHidden
    >
      <div
        style={{
          fontSize: 13,
          color: 'rgba(0,0,0,0.65)',
          lineHeight: '20px',
          marginBottom: 8,
        }}
      >
        被规则指向的目标字段默认隐藏；源字段选中指定选项时显示。多选时须全部选中才算命中，多条规则之间为「或」。
      </div>
      {rules.length === 0 ? (
        <div
          style={{
            fontSize: 13,
            color: 'rgba(0,0,0,0.45)',
            lineHeight: '20px',
            padding: '8px 0',
          }}
        >
          暂无逻辑规则。新增后，指定选项被选中时才会显示目标字段。
        </div>
      ) : null}
      {rules.map((rule, index) => (
        <div
          key={rule.id}
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr 40px',
            gap: 8,
            alignItems: 'start',
            padding: '8px 0',
            borderBottom: '1px solid #f0f0f0',
          }}
        >
          <div>
            <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.45)' }}>
              第 {index + 1} 条 · 指定选项
            </div>
            <Select
              style={{ width: '100%' }}
              mode="multiple"
              allowClear
              placeholder="请选择指定选项"
              options={triggerOptions}
              value={rule.triggerOptionIds}
              onChange={(value: ID[]) =>
                patch(index, { triggerOptionIds: value })
              }
            />
          </div>
          <div>
            <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.45)' }}>
              目标字段
            </div>
            <Select
              style={{ width: '100%' }}
              mode="multiple"
              allowClear
              placeholder="请选择目标字段"
              options={targetOptions}
              value={rule.targetFieldIds}
              onChange={(value: ID[]) =>
                patch(index, { targetFieldIds: value })
              }
            />
          </div>
          <Tooltip title="删除该规则">
            <Button
              type="text"
              danger
              icon={<DeleteOutlined />}
              aria-label={`删除第 ${index + 1} 条逻辑`}
              style={{ alignSelf: 'end' }}
              onClick={() => {
                setRules((previous) =>
                  previous.filter((_, ruleIndex) => ruleIndex !== index),
                );
                setError(undefined);
              }}
            />
          </Tooltip>
        </div>
      ))}
      {error ? <div style={ERROR_STYLE}>{error}</div> : null}
      <Button
        type="dashed"
        block
        style={{ marginTop: 12 }}
        onClick={() => {
          setRules((previous) => [
            ...previous,
            {
              id: createRuleId(previous.map((rule) => rule.id)),
              triggerOptionIds: [],
              targetFieldIds: [],
            },
          ]);
          setError(undefined);
        }}
      >
        新增规则
      </Button>
    </Modal>
  );
}
