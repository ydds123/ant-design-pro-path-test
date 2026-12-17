import {
  Button,
  DatePicker,
  Input,
  InputNumber,
  Select,
  TreeSelect,
} from 'antd';
import type { Dayjs } from 'dayjs';
import dayjs from 'dayjs';
import { type ReactNode, useMemo } from 'react';
import {
  emptyBusinessData,
  type SelectSourceCtx,
  selectCandidates,
} from '../../engine/rules/selectSource';
import { ledgerService } from '../../engine/service';
import type { FilterValue } from '../../engine/serviceContract';
import type {
  Dept,
  FormConfig,
  ID,
  OptionItem,
  OptionSource,
  SelectField,
  User,
} from '../../engine/types';
import { useServiceRequest } from '../useServiceRequest';
import type { FilterSpec } from './filterSpec';
import { buildStatusFilterOptions } from './statusOptions';

export interface FilterControlProps {
  spec: FilterSpec;
  value?: FilterValue;
  onChange?: (value: FilterValue | undefined) => void;
  form?: FormConfig;
  /** 控件 id，供查询区 label 的 htmlFor 关联（R2-C）。 */
  controlId?: string;
  /** 无法直接给 id 的复合控件用 aria-labelledby 指向查询区 label。 */
  labelledBy?: string;
  /** 校验提示元素 id（aria-describedby）。 */
  describedBy?: string;
  /** 校验失败时标 aria-invalid。 */
  invalid?: boolean;
  /** 流程状态筛选候选：平台全部字典（未传时由控件自行加载） */
  optionSources?: OptionSource[];
  /** 台账当前使用的状态字典 id，确保其选项进入候选 */
  statusSourceId?: ID;
}

interface TreeOption {
  value: string;
  title: string;
  disabled?: boolean;
  children?: TreeOption[];
}

const NOT_FOUND = '未找到匹配选项';

function placeholderText(spec: FilterSpec, index = 0): string {
  return typeof spec.placeholder === 'string'
    ? spec.placeholder
    : (spec.placeholder[index] ?? '');
}

/** TreeSelect 的树形多选在严格模式下可能回传 `{ value }`，统一取 id。 */
function toIds(value: unknown): string[] {
  if (typeof value === 'string') {
    return [value];
  }
  if (Array.isArray(value)) {
    return value.flatMap((item) => toIds(item));
  }
  if (value && typeof value === 'object') {
    const inner = (value as Record<string, unknown>).value;
    return typeof inner === 'string' ? [inner] : [];
  }
  return [];
}

function emitIds(
  ids: string[],
  onChange: FilterControlProps['onChange'],
): void {
  if (ids.length === 0) {
    onChange?.(undefined);
    return;
  }
  onChange?.({ kind: 'options', ids });
}

function CandidateError({ reload }: { reload: () => void }): ReactNode {
  return (
    <div style={{ marginTop: 4 }}>
      <div style={{ color: '#cf1322', fontSize: 12 }}>候选加载失败</div>
      <Button type="link" size="small" style={{ padding: 0 }} onClick={reload}>
        重新加载
      </Button>
    </div>
  );
}

/** 单行文本框：精确匹配（记录 ID）或包含匹配。 */
function TextControl({
  spec,
  value,
  onChange,
  exact,
  controlId,
  describedBy,
  invalid,
}: FilterControlProps & { exact: boolean }) {
  const current = exact
    ? value?.kind === 'exact'
      ? value.value
      : ''
    : value?.kind === 'text'
      ? value.keyword
      : '';
  return (
    <Input
      id={controlId}
      aria-describedby={describedBy}
      aria-invalid={invalid ? true : undefined}
      allowClear
      placeholder={placeholderText(spec)}
      value={current}
      onChange={(event) => {
        const next = event.target.value;
        if (next === '') {
          onChange?.(undefined);
          return;
        }
        onChange?.(
          exact
            ? { kind: 'exact', value: next }
            : { kind: 'text', keyword: next },
        );
      }}
    />
  );
}

function toNumber(value: number | string | null): number | undefined {
  if (value === null || value === '') {
    return undefined;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isNaN(parsed) ? undefined : parsed;
}

/** 数值范围：两个输入框，0 是有效值。 */
function NumberRangeControl({
  spec,
  value,
  onChange,
  controlId,
  describedBy,
  invalid,
}: FilterControlProps) {
  const range = value?.kind === 'numberRange' ? value : undefined;
  const emit = (min: number | undefined, max: number | undefined) => {
    if (min === undefined && max === undefined) {
      onChange?.(undefined);
      return;
    }
    onChange?.({ kind: 'numberRange', min, max });
  };
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <InputNumber
        id={controlId}
        aria-label={`${spec.label}最小值`}
        aria-describedby={describedBy}
        aria-invalid={invalid ? true : undefined}
        style={{ flex: 1 }}
        placeholder={placeholderText(spec, 0)}
        value={range?.min}
        onChange={(next) => emit(toNumber(next), range?.max)}
      />
      <span>至</span>
      <InputNumber
        id={controlId ? `${controlId}-max` : undefined}
        aria-label={`${spec.label}最大值`}
        style={{ flex: 1 }}
        placeholder={placeholderText(spec, 1)}
        value={range?.max}
        onChange={(next) => emit(range?.min, toNumber(next))}
      />
    </div>
  );
}

function toDayjs(value: string | undefined): Dayjs | null {
  if (!value) {
    return null;
  }
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed : null;
}

/** 日期或日期时间范围；允许只填一端（PRD 2.7「可单填」）。 */
function DateRangeControl({
  spec,
  value,
  onChange,
  byDate,
  labelledBy,
  describedBy,
  invalid,
}: FilterControlProps & { byDate: boolean }) {
  const range = value?.kind === 'dateRange' ? value : undefined;
  const start = toDayjs(range?.start);
  const end = toDayjs(range?.end);
  return (
    <fieldset
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      aria-invalid={invalid ? true : undefined}
      style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}
    >
      <DatePicker.RangePicker
        style={{ width: '100%' }}
        placeholder={[placeholderText(spec, 0), placeholderText(spec, 1)]}
        showTime={byDate ? false : { format: 'HH:mm' }}
        allowEmpty={[true, true]}
        value={start || end ? [start, end] : null}
        onChange={(dates) => {
          const nextStart = dates?.[0];
          const nextEnd = dates?.[1];
          if (!nextStart && !nextEnd) {
            onChange?.(undefined);
            return;
          }
          onChange?.({
            kind: 'dateRange',
            start: nextStart
              ? byDate
                ? nextStart.format('YYYY-MM-DD 00:00:00')
                : nextStart.format('YYYY-MM-DD HH:mm:00')
              : undefined,
            end: nextEnd
              ? byDate
                ? nextEnd.format('YYYY-MM-DD 23:59:59')
                : nextEnd.format('YYYY-MM-DD HH:mm:59')
              : undefined,
          });
        }}
      />
    </fieldset>
  );
}

/** 状态：来自全部状态字典的选项，多选；按选项所属字典解析标签（Q06-3）。 */
function EnumControl({
  spec,
  value,
  onChange,
  controlId,
  describedBy,
  invalid,
  optionSources,
  statusSourceId,
}: FilterControlProps) {
  const request = useServiceRequest(
    () =>
      optionSources
        ? Promise.resolve(optionSources)
        : ledgerService.listOptionSources(),
    [optionSources],
  );
  const options = useMemo(
    () =>
      buildStatusFilterOptions(
        optionSources ?? request.data ?? [],
        statusSourceId,
      ),
    [optionSources, request.data, statusSourceId],
  );
  const ids = value?.kind === 'options' ? value.ids : [];
  return (
    <Select
      id={controlId}
      aria-describedby={describedBy}
      aria-invalid={invalid ? true : undefined}
      mode="multiple"
      style={{ width: '100%' }}
      placeholder={placeholderText(spec)}
      value={ids}
      options={options}
      notFoundContent="暂无可选项"
      onChange={(next: string[]) => emitIds(next, onChange)}
    />
  );
}

function buildOptionTree(items: OptionItem[]): TreeOption[] {
  const children = new Map<string | null, OptionItem[]>();
  for (const item of items) {
    const list = children.get(item.parentId) ?? [];
    list.push(item);
    children.set(item.parentId, list);
  }
  const build = (parentId: string | null): TreeOption[] =>
    (children.get(parentId) ?? []).map((item) => {
      const nodes = build(item.id);
      return {
        value: item.id,
        title: item.label,
        disabled: !item.selectable,
        children: nodes.length > 0 ? nodes : undefined,
      };
    });
  return build(null);
}

/** 选择器来源：按字段的选择方式多选；有层级用树，无层级用可搜索多选。 */
function SelectOptionsControl({
  spec,
  field,
  value,
  onChange,
  controlId,
  describedBy,
  invalid,
}: FilterControlProps & { field: SelectField }) {
  const sources = useServiceRequest(
    () => ledgerService.listOptionSources(),
    [],
  );
  const business = useServiceRequest(
    () => ledgerService.listBusinessData(),
    [],
  );
  const users = useServiceRequest(() => ledgerService.listUsers(), []);
  const depts = useServiceRequest(() => ledgerService.listDepts(), []);
  const roles = useServiceRequest(() => ledgerService.listRoles(), []);
  const loading =
    sources.loading ||
    business.loading ||
    users.loading ||
    depts.loading ||
    roles.loading;
  const error =
    sources.error ??
    business.error ??
    users.error ??
    depts.error ??
    roles.error;
  const selectCtx: SelectSourceCtx = {
    optionSources: sources.data ?? [],
    businessData: business.data ?? emptyBusinessData(),
    users: users.data ?? [],
    depts: depts.data ?? [],
    roles: roles.data ?? [],
  };
  const { items, hierarchical } = selectCandidates(field, selectCtx);
  const ids = value?.kind === 'options' ? value.ids : [];

  const reload = () => {
    if (sources.error) {
      sources.reload();
    }
    if (business.error) {
      business.reload();
    }
    if (users.error) {
      users.reload();
    }
    if (depts.error) {
      depts.reload();
    }
    if (roles.error) {
      roles.reload();
    }
  };

  if (error) {
    return (
      <div>
        <Input disabled placeholder={placeholderText(spec)} />
        <CandidateError reload={reload} />
      </div>
    );
  }
  if (hierarchical) {
    return (
      <TreeSelect
        id={controlId}
        aria-describedby={describedBy}
        aria-invalid={invalid ? true : undefined}
        multiple
        treeCheckable
        treeCheckStrictly
        showSearch={{ treeNodeFilterProp: 'title' }}
        treeDefaultExpandAll
        style={{ width: '100%' }}
        placeholder={loading ? '正在加载…' : placeholderText(spec)}
        treeData={buildOptionTree(items)}
        value={ids}
        notFoundContent={NOT_FOUND}
        onChange={(next) => emitIds(toIds(next), onChange)}
      />
    );
  }
  return (
    <Select
      id={controlId}
      aria-describedby={describedBy}
      aria-invalid={invalid ? true : undefined}
      mode="multiple"
      showSearch={{ optionFilterProp: 'label' }}
      style={{ width: '100%' }}
      placeholder={placeholderText(spec)}
      value={ids}
      options={items.map((item) => ({ value: item.id, label: item.label }))}
      loading={loading}
      notFoundContent={NOT_FOUND}
      onChange={(next: string[]) => emitIds(next, onChange)}
    />
  );
}

/** 分类树字段：节点取自表单字段配置。 */
function CategoryOptionsControl({
  spec,
  value,
  onChange,
  form,
  controlId,
  describedBy,
  invalid,
}: FilterControlProps) {
  const ids = value?.kind === 'options' ? value.ids : [];
  const field = spec.fieldId ? form?.fields[spec.fieldId] : undefined;
  const nodes = field?.type === 'categoryTree' ? field.nodes : [];
  const items: OptionItem[] = nodes
    .slice()
    .sort((left, right) => left.order - right.order)
    .map((node) => ({
      id: node.id,
      label: node.label,
      parentId: node.parentId,
      order: node.order,
      enabled: true,
      selectable: true,
    }));
  return (
    <TreeSelect
      id={controlId}
      aria-describedby={describedBy}
      aria-invalid={invalid ? true : undefined}
      multiple
      treeCheckable
      treeCheckStrictly
      showSearch={{ treeNodeFilterProp: 'title' }}
      treeDefaultExpandAll
      style={{ width: '100%' }}
      placeholder={placeholderText(spec)}
      treeData={buildOptionTree(items)}
      value={ids}
      notFoundContent={NOT_FOUND}
      onChange={(next) => emitIds(toIds(next), onChange)}
    />
  );
}

/** 部门树：选上级不包含下级。 */
function buildDeptTree(depts: Dept[]): TreeOption[] {
  const children = new Map<string | null, Dept[]>();
  for (const dept of depts) {
    const list = children.get(dept.parentId) ?? [];
    list.push(dept);
    children.set(dept.parentId, list);
  }
  const build = (parentId: string | null): TreeOption[] =>
    (children.get(parentId) ?? [])
      .slice()
      .sort((left, right) => left.order - right.order)
      .map((dept) => {
        const nodes = build(dept.id);
        return {
          value: dept.id,
          title: dept.name,
          children: nodes.length > 0 ? nodes : undefined,
        };
      });
  return build(null);
}

function DeptControl({
  spec,
  value,
  onChange,
  controlId,
  describedBy,
  invalid,
}: FilterControlProps) {
  const request = useServiceRequest(() => ledgerService.listDepts(), []);
  const ids = value?.kind === 'options' ? value.ids : [];
  return (
    <div>
      <TreeSelect
        id={controlId}
        aria-describedby={describedBy}
        aria-invalid={invalid ? true : undefined}
        multiple
        treeCheckable
        treeCheckStrictly
        showSearch={{ treeNodeFilterProp: 'title' }}
        treeDefaultExpandAll
        style={{ width: '100%' }}
        placeholder={request.loading ? '正在加载…' : placeholderText(spec)}
        treeData={buildDeptTree(request.data ?? [])}
        value={ids}
        notFoundContent={NOT_FOUND}
        onChange={(next) => emitIds(toIds(next), onChange)}
      />
      {request.error ? <CandidateError reload={request.reload} /> : null}
    </div>
  );
}

/** 人员树：部门节点不可选，人员显示「姓名（部门）」，每个人员只出现一次。 */
export function buildUserTree(depts: Dept[], users: User[]): TreeOption[] {
  const deptChildren = new Map<string | null, Dept[]>();
  for (const dept of depts) {
    const list = deptChildren.get(dept.parentId) ?? [];
    list.push(dept);
    deptChildren.set(dept.parentId, list);
  }
  const usersOf = new Map<ID, User[]>();
  for (const user of users) {
    const list = usersOf.get(user.deptId) ?? [];
    list.push(user);
    usersOf.set(user.deptId, list);
  }
  const deptIds = new Set(depts.map((dept) => dept.id));
  const build = (parentId: string | null): TreeOption[] => {
    const deptNodes = (deptChildren.get(parentId) ?? [])
      .slice()
      .sort((left, right) => left.order - right.order)
      .map((dept) => {
        const people = (usersOf.get(dept.id) ?? []).map((user) => ({
          value: user.id,
          title: `${user.name}（${dept.name}）`,
        }));
        const children = [...build(dept.id), ...people];
        return {
          value: `dept:${dept.id}`,
          title: dept.name,
          disabled: true,
          children: children.length > 0 ? children : undefined,
        };
      });
    // 部门树里找不到的孤儿人员放在根级，避免筛选不到。
    const loose =
      parentId === null
        ? users
            .filter((user) => !deptIds.has(user.deptId))
            .map((user) => ({ value: user.id, title: user.name }))
        : [];
    return [...deptNodes, ...loose];
  };
  return build(null);
}

function UserControl({
  spec,
  value,
  onChange,
  controlId,
  describedBy,
  invalid,
}: FilterControlProps) {
  const users = useServiceRequest(() => ledgerService.listUsers(), []);
  const depts = useServiceRequest(() => ledgerService.listDepts(), []);
  const ids = value?.kind === 'options' ? value.ids : [];
  const error = users.error ?? depts.error;
  return (
    <div>
      <TreeSelect
        id={controlId}
        aria-describedby={describedBy}
        aria-invalid={invalid ? true : undefined}
        multiple
        treeCheckable
        treeCheckStrictly
        showSearch={{ treeNodeFilterProp: 'title' }}
        treeDefaultExpandAll
        style={{ width: '100%' }}
        placeholder={
          users.loading || depts.loading ? '正在加载…' : placeholderText(spec)
        }
        treeData={buildUserTree(depts.data ?? [], users.data ?? [])}
        value={ids}
        notFoundContent={NOT_FOUND}
        onChange={(next) => emitIds(toIds(next), onChange)}
      />
      {error ? (
        <CandidateError
          reload={() => {
            if (users.error) {
              users.reload();
            }
            if (depts.error) {
              depts.reload();
            }
          }}
        />
      ) : null}
    </div>
  );
}

/** 按筛选规格渲染控件；无筛选控件时返回 null。 */
export function FilterControl(props: FilterControlProps) {
  switch (props.spec.kind) {
    case 'exactText':
      return <TextControl {...props} exact />;
    case 'containsText':
      return <TextControl {...props} exact={false} />;
    case 'numberRange':
      return <NumberRangeControl {...props} />;
    case 'dateRange':
      return <DateRangeControl {...props} byDate />;
    case 'dateTimeRange':
      return <DateRangeControl {...props} byDate={false} />;
    case 'enum':
      return <EnumControl {...props} />;
    case 'options': {
      const field = props.spec.fieldId
        ? props.form?.fields[props.spec.fieldId]
        : undefined;
      if (field?.type === 'select') {
        return <SelectOptionsControl {...props} field={field} />;
      }
      if (field?.type === 'categoryTree') {
        return <CategoryOptionsControl {...props} />;
      }
      return null;
    }
    case 'user':
      return <UserControl {...props} />;
    case 'dept':
      return <DeptControl {...props} />;
    default:
      return null;
  }
}
