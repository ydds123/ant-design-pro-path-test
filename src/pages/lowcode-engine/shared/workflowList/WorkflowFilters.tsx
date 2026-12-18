import { Input, Select, theme } from 'antd';
import type { ReactNode } from 'react';
import type { WorkflowFlowFilters } from '../../engine/rules/workflowLedgerQuery';
import type {
  FilterValue,
  WorkflowDocFilters,
} from '../../engine/serviceContract';
import type { ID } from '../../engine/types';

export interface WorkflowFilterOption {
  value: ID;
  label: string;
}

export interface WorkflowFiltersProps {
  value: WorkflowFlowFilters;
  onChange: (next: WorkflowFlowFilters) => void;
  /** 本端（或本台账）的发起人、节点名称、状态候选 */
  filters?: WorkflowDocFilters;
  loading?: boolean;
  /** 流程状态候选（已按字典解析，含同名区分） */
  statusOptions: WorkflowFilterOption[];
  /** 集中页查询区包含「单据名称/编号」关键词输入框 */
  showKeyword?: boolean;
  /** 控件 id 前缀，中心页为 wf-query，台账列表为 lc-approval-query */
  idPrefix?: string;
  /** center = 关键词、发起人、当前节点、流程状态；ledger = 当前节点、流程状态、发起人 */
  variant?: 'center' | 'ledger';
  /** 台账筛选项里已有 sys:taskNodeName 时隐藏流程筛选的「当前节点」 */
  hideNode?: boolean;
  /** 台账筛选项里已有 sys:status 时隐藏流程筛选的「流程状态」 */
  hideStatus?: boolean;
}

function QueryField({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: ReactNode;
}) {
  const { token } = theme.useToken();
  return (
    <div style={{ flex: '1 1 220px', minWidth: 180, maxWidth: 340 }}>
      <label
        htmlFor={htmlFor}
        style={{
          display: 'block',
          marginBottom: 4,
          fontSize: 13,
          fontWeight: 600,
          color: token.colorText,
        }}
      >
        {label}
      </label>
      {children}
    </div>
  );
}

/**
 * 流程筛选三项（当前节点、流程状态、发起人），集中页额外带关键词输入框。
 * 只渲染字段本身，放在调用方的 form / flex 容器中，与台账筛选项、「查询 / 重置」并排。
 */
export default function WorkflowFilters({
  value,
  onChange,
  filters,
  loading = false,
  statusOptions,
  showKeyword = false,
  idPrefix = 'wf-query',
  variant = 'center',
  hideNode = false,
  hideStatus = false,
}: WorkflowFiltersProps) {
  const update = (patch: Partial<WorkflowFlowFilters>) => {
    onChange({ ...value, ...patch });
  };

  const keywordField = showKeyword ? (
    <QueryField label="单据名称/编号" htmlFor={`${idPrefix}-keyword`}>
      <Input
        id={`${idPrefix}-keyword`}
        allowClear
        placeholder="请输入单据名称、编号"
        value={value.keyword ?? ''}
        onChange={(event) => update({ keyword: event.target.value })}
      />
    </QueryField>
  ) : null;

  const initiatorField = (
    <QueryField label="发起人" htmlFor={`${idPrefix}-initiator`}>
      <Select<ID>
        id={`${idPrefix}-initiator`}
        allowClear
        showSearch={{ optionFilterProp: 'label' }}
        style={{ width: '100%' }}
        placeholder="请选择发起人"
        loading={loading}
        options={(filters?.initiators ?? []).map((item) => ({
          value: item.id,
          label: item.name,
        }))}
        value={value.initiatorId}
        onChange={(next) => update({ initiatorId: next })}
      />
    </QueryField>
  );

  const nodeField = (
    <QueryField label="当前节点" htmlFor={`${idPrefix}-node`}>
      <Select<string>
        id={`${idPrefix}-node`}
        allowClear
        style={{ width: '100%' }}
        placeholder="请选择当前节点"
        loading={loading}
        options={(filters?.nodeNames ?? []).map((name) => ({
          value: name,
          label: name,
        }))}
        value={value.nodeName}
        onChange={(next) => update({ nodeName: next })}
      />
    </QueryField>
  );

  const statusField = (
    <QueryField label="流程状态" htmlFor={`${idPrefix}-status`}>
      <Select<ID[]>
        id={`${idPrefix}-status`}
        mode="multiple"
        allowClear
        showSearch={{ optionFilterProp: 'label' }}
        style={{ width: '100%' }}
        placeholder="请选择流程状态"
        loading={loading}
        options={statusOptions}
        value={value.statusOptionIds}
        onChange={(next) => update({ statusOptionIds: next })}
      />
    </QueryField>
  );

  if (variant === 'ledger') {
    return (
      <>
        {hideNode ? null : nodeField}
        {hideStatus ? null : statusField}
        {initiatorField}
      </>
    );
  }

  return (
    <>
      {keywordField}
      {initiatorField}
      {hideNode ? null : nodeField}
      {hideStatus ? null : statusField}
    </>
  );
}

export type WorkflowFilterField = 'keyword' | 'initiator' | 'node' | 'status';

export interface WorkflowFilterControlProps {
  field: WorkflowFilterField;
  /** 统一筛选值：文本类为 text，人员/状态为 options */
  value?: FilterValue;
  onChange(value: FilterValue | undefined): void;
  filters?: WorkflowDocFilters;
  loading?: boolean;
  statusOptions: WorkflowFilterOption[];
  id: string;
  describedBy?: string;
  invalid?: boolean;
}

/**
 * 单个流程筛选控件（不带 label），供效果页筛选区方案 A 的条目渲染；
 * 控件 id 沿用集中页的 `-keyword/-initiator/-node/-status` 后缀。
 */
export function WorkflowFilterControl({
  field,
  value,
  onChange,
  filters,
  loading = false,
  statusOptions,
  id,
  describedBy,
  invalid,
}: WorkflowFilterControlProps) {
  const ariaProps = {
    id,
    'aria-describedby': describedBy,
    'aria-invalid': invalid ? true : undefined,
  };
  if (field === 'keyword') {
    const current = value?.kind === 'text' ? value.keyword : '';
    return (
      <Input
        {...ariaProps}
        allowClear
        placeholder="请输入单据名称、编号"
        value={current}
        onChange={(event) => {
          const next = event.target.value;
          onChange(next ? { kind: 'text', keyword: next } : undefined);
        }}
      />
    );
  }
  if (field === 'node') {
    const current = value?.kind === 'text' ? value.keyword : undefined;
    return (
      <Select<string>
        {...ariaProps}
        allowClear
        style={{ width: '100%' }}
        placeholder="请选择当前节点"
        loading={loading}
        options={(filters?.nodeNames ?? []).map((name) => ({
          value: name,
          label: name,
        }))}
        value={current}
        onChange={(next) =>
          onChange(
            next !== undefined && next.length > 0
              ? { kind: 'text', keyword: next }
              : undefined,
          )
        }
      />
    );
  }
  if (field === 'status') {
    const current = value?.kind === 'options' ? value.ids : [];
    return (
      <Select<ID[]>
        {...ariaProps}
        mode="multiple"
        allowClear
        showSearch={{ optionFilterProp: 'label' }}
        style={{ width: '100%' }}
        placeholder="请选择流程状态"
        loading={loading}
        options={statusOptions}
        value={current}
        onChange={(next) =>
          onChange(next.length > 0 ? { kind: 'options', ids: next } : undefined)
        }
      />
    );
  }
  const current = value?.kind === 'options' ? value.ids[0] : undefined;
  return (
    <Select<ID>
      {...ariaProps}
      allowClear
      showSearch={{ optionFilterProp: 'label' }}
      style={{ width: '100%' }}
      placeholder="请选择发起人"
      loading={loading}
      options={(filters?.initiators ?? []).map((item) => ({
        value: item.id,
        label: item.name,
      }))}
      value={current}
      onChange={(next) =>
        onChange(next ? { kind: 'options', ids: [next] } : undefined)
      }
    />
  );
}
