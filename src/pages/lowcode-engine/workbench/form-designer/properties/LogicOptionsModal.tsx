import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { Button, Modal, Select, Tooltip, theme } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import {
  type SelectSourceCtx,
  selectCandidates,
} from '../../../engine/rules/selectSource';
import type {
  FormConfig,
  ID,
  OptionVisibilityRule,
  SelectField,
} from '../../../engine/types';
import { ERROR_STYLE, HINT_STYLE } from './CommonProps';
import { conditionFieldCandidates } from './optionRuleValidation';

export interface LogicOptionsModalProps {
  open: boolean;
  field: SelectField;
  form: FormConfig;
  selectCtx: SelectSourceCtx;
  onCancel: () => void;
  onSave: (rules: OptionVisibilityRule[]) => void;
}

interface DraftCondition {
  key: ID;
  fieldId?: ID;
  op: 'in' | 'notIn';
  optionIds: ID[];
}

interface DraftRow {
  optionId: ID;
  label: string;
  ruleId: ID | null;
  conditions: DraftCondition[];
}

interface ValueOption {
  value: ID;
  label: string;
}

let keySeq = 0;

function nextKey(prefix: string): ID {
  keySeq += 1;
  return `${prefix}-${Date.now()}-${keySeq}`;
}

function createRuleId(): ID {
  keySeq += 1;
  return `or-${Date.now()}-${keySeq}`;
}

function buildRows(
  field: SelectField,
  options: Array<{ id: ID; label: string }>,
): DraftRow[] {
  const rulesByOption = new Map<ID, OptionVisibilityRule[]>();
  for (const rule of field.optionRules) {
    const list = rulesByOption.get(rule.optionId) ?? [];
    list.push(rule);
    rulesByOption.set(rule.optionId, list);
  }
  return options.map((option) => {
    const rules = rulesByOption.get(option.id) ?? [];
    return {
      optionId: option.id,
      label: option.label,
      ruleId: rules[0]?.id ?? null,
      conditions: rules.flatMap((rule) =>
        rule.conditions.map((condition) => ({
          key: nextKey('cond'),
          fieldId: condition.fieldId,
          op: condition.op,
          optionIds: [...condition.optionIds],
        })),
      ),
    };
  });
}

/**
 * 逻辑选项配置（契约 v3.0，720 宽弹窗）：
 * 每个选项一行，可加显示条件；每条条件 = 字段 + 等于任一/不等于任一 + 选项值（多选）；条件之间为「且」。
 */
export default function LogicOptionsModal({
  open,
  field,
  form,
  selectCtx,
  onCancel,
  onSave,
}: LogicOptionsModalProps) {
  const { token } = theme.useToken();
  const [rows, setRows] = useState<DraftRow[]>([]);
  const [error, setError] = useState<string | undefined>(undefined);

  const ownOptions = useMemo(
    () =>
      selectCandidates(field, selectCtx)
        .items.filter((item) => item.selectable)
        .map((item) => ({ id: item.id, label: item.label })),
    [field, selectCtx],
  );
  const conditionFields = useMemo(
    () => conditionFieldCandidates(form, field.id),
    [form, field.id],
  );
  const conditionFieldOptions = useMemo(() => {
    const result = new Map<ID, ValueOption[]>();
    for (const candidate of conditionFields) {
      result.set(
        candidate.id,
        selectCandidates(candidate, selectCtx)
          .items.filter((item) => item.selectable)
          .map((item) => ({ value: item.id, label: item.label })),
      );
    }
    return result;
  }, [conditionFields, selectCtx]);

  useEffect(() => {
    if (open) {
      setRows(buildRows(field, ownOptions));
      setError(undefined);
    }
    // 只在弹窗打开或字段规则变化时初始化为草稿，避免编辑时被外部刷新覆盖。
  }, [open, field, ownOptions]);

  const patchRow = (optionId: ID, mutator: (row: DraftRow) => DraftRow) => {
    setRows((previous) =>
      previous.map((row) => (row.optionId === optionId ? mutator(row) : row)),
    );
    setError(undefined);
  };

  const addCondition = (row: DraftRow) => {
    patchRow(row.optionId, (target) => ({
      ...target,
      conditions: [
        ...target.conditions,
        { key: nextKey('cond'), fieldId: undefined, op: 'in', optionIds: [] },
      ],
    }));
  };

  const patchCondition = (
    optionId: ID,
    key: ID,
    mutator: (condition: DraftCondition) => DraftCondition,
  ) => {
    patchRow(optionId, (row) => ({
      ...row,
      conditions: row.conditions.map((condition) =>
        condition.key === key ? mutator(condition) : condition,
      ),
    }));
  };

  const removeCondition = (optionId: ID, key: ID) => {
    patchRow(optionId, (row) => ({
      ...row,
      conditions: row.conditions.filter((condition) => condition.key !== key),
    }));
  };

  const handleSave = () => {
    const rules: OptionVisibilityRule[] = [];
    for (const row of rows) {
      if (row.conditions.length === 0) {
        continue;
      }
      for (const [index, condition] of row.conditions.entries()) {
        const label = `「${row.label}」的第 ${index + 1} 条条件`;
        if (!condition.fieldId) {
          setError(`${label}请选择字段`);
          return;
        }
        const conditionField = conditionFields.find(
          (item) => item.id === condition.fieldId,
        );
        if (!conditionField) {
          setError(`${label}的条件字段已失效，请重新选择`);
          return;
        }
        if (condition.optionIds.length === 0) {
          setError(`${label}请选择选项`);
          return;
        }
        const validIds = new Set(
          (conditionFieldOptions.get(condition.fieldId) ?? []).map(
            (item) => item.value,
          ),
        );
        if (condition.optionIds.some((id) => !validIds.has(id))) {
          setError(`${label}的选项已失效，请重新选择`);
          return;
        }
      }
      rules.push({
        id: row.ruleId ?? createRuleId(),
        optionId: row.optionId,
        conditions: row.conditions.map((condition) => ({
          fieldId: condition.fieldId as ID,
          op: condition.op,
          optionIds: [...condition.optionIds],
        })),
      });
    }
    onSave(rules);
  };

  return (
    <Modal
      open={open}
      title="逻辑选项"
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
          color: token.colorTextSecondary,
          lineHeight: '20px',
          marginBottom: 12,
        }}
      >
        不满足条件时不提供该选项，已有的值照常显示
      </div>
      {rows.length === 0 ? (
        <div style={{ ...HINT_STYLE, fontSize: 13, padding: '12px 0' }}>
          暂无可选项，请先配置选项来源和选项。
        </div>
      ) : (
        <div
          style={{
            maxHeight: '60vh',
            overflowY: 'auto',
            paddingInlineEnd: 4,
          }}
        >
          {rows.map((row) => (
            <div
              key={row.optionId}
              style={{
                padding: '12px 0',
                borderBottom: `1px solid ${token.colorBorderSecondary}`,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  marginBottom: 8,
                }}
              >
                <span style={{ fontSize: 13, fontWeight: 500 }}>
                  {row.label}
                </span>
                <span
                  style={{
                    fontSize: 12,
                    color: token.colorTextTertiary,
                  }}
                >
                  {row.conditions.length > 0
                    ? `${row.conditions.length} 条条件（且）`
                    : '无条件，始终提供'}
                </span>
              </div>
              {row.conditions.map((condition) => (
                <div
                  key={condition.key}
                  style={{
                    display: 'grid',
                    gridTemplateColumns:
                      'minmax(0, 1fr) 124px minmax(0, 1.3fr) 32px',
                    gap: 8,
                    alignItems: 'start',
                    marginBottom: 8,
                  }}
                >
                  <Select
                    aria-label="条件字段"
                    placeholder="选择字段"
                    style={{ width: '100%' }}
                    value={condition.fieldId}
                    options={conditionFields.map((item) => ({
                      value: item.id,
                      label: item.name,
                    }))}
                    onChange={(value: ID) =>
                      patchCondition(row.optionId, condition.key, (target) => ({
                        ...target,
                        fieldId: value,
                        optionIds: [],
                      }))
                    }
                  />
                  <Select
                    aria-label="比较方式"
                    style={{ width: '100%' }}
                    value={condition.op}
                    options={[
                      { value: 'in', label: '等于任一' },
                      { value: 'notIn', label: '不等于任一' },
                    ]}
                    onChange={(value: 'in' | 'notIn') =>
                      patchCondition(row.optionId, condition.key, (target) => ({
                        ...target,
                        op: value,
                      }))
                    }
                  />
                  <Select
                    aria-label="条件选项"
                    mode="multiple"
                    allowClear
                    placeholder="选择选项"
                    style={{ width: '100%' }}
                    value={condition.optionIds}
                    options={
                      condition.fieldId
                        ? (conditionFieldOptions.get(condition.fieldId) ?? [])
                        : []
                    }
                    notFoundContent="暂无可选项"
                    onChange={(value: ID[]) =>
                      patchCondition(row.optionId, condition.key, (target) => ({
                        ...target,
                        optionIds: value,
                      }))
                    }
                  />
                  <Tooltip title="删除条件">
                    <Button
                      type="text"
                      danger
                      icon={<DeleteOutlined />}
                      aria-label="删除条件"
                      onClick={() =>
                        removeCondition(row.optionId, condition.key)
                      }
                    />
                  </Tooltip>
                </div>
              ))}
              <Button
                type="dashed"
                block
                icon={<PlusOutlined />}
                onClick={() => addCondition(row)}
              >
                新增条件
              </Button>
            </div>
          ))}
        </div>
      )}
      {error ? (
        <div role="alert" style={ERROR_STYLE}>
          {error}
        </div>
      ) : null}
    </Modal>
  );
}
