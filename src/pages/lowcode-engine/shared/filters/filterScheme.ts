/**
 * 效果页筛选区方案 A 的纯规则（用户 12-18 反馈 §六）：
 * 首行最多 3 个筛选项，其余收进「更多筛选」浮层；已生效条件可单独移除或清空。
 */
import type { FilterValue } from '../../engine/serviceContract';
import type {
  BusinessSourceType,
  Dept,
  FormConfig,
  ID,
  OptionItem,
  OptionSource,
  SelectField,
  User,
} from '../../engine/types';
import { fmtDate, fmtDateTime } from '../format';
import type { FilterSpec } from './filterSpec';

/** 首行直接展示的筛选项数量。 */
export const PRIMARY_FILTER_COUNT = 3;

export interface FilterSchemeEntry {
  key: string;
  label: string;
  /** 控件 id（label 的 htmlFor、错误提示 aria-describedby 使用） */
  controlId: string;
  /** 校验已填写的值，返回错误文案 */
  validate?(value: FilterValue): string | undefined;
  /** 已生效 Tag 中展示的值文案 */
  tagText(value: FilterValue): string;
}

/** 空条件：不参与查询，也不显示为 Tag。 */
export function isFilterValueEmpty(value: FilterValue | undefined): boolean {
  if (!value) {
    return true;
  }
  switch (value.kind) {
    case 'text':
      return value.keyword.trim().length === 0;
    case 'exact':
      return value.value.trim().length === 0;
    case 'numberRange':
      return value.min === undefined && value.max === undefined;
    case 'dateRange':
      return !value.start && !value.end;
    case 'options':
      return value.ids.length === 0;
    case 'bool':
      return false;
    default:
      return false;
  }
}

/** 数值、日期区间的通用校验（与原查询区一致）。 */
export function validateFilterValue(
  spec: FilterSpec,
  value: FilterValue,
): string | undefined {
  if (value.kind === 'numberRange') {
    if (
      (value.min !== undefined && Number.isNaN(value.min)) ||
      (value.max !== undefined && Number.isNaN(value.max))
    ) {
      return '请输入有效数值';
    }
    if (
      value.min !== undefined &&
      value.max !== undefined &&
      value.min > value.max
    ) {
      return '最小值不能大于最大值';
    }
  }
  if (value.kind === 'dateRange') {
    if (value.start && value.end && value.start > value.end) {
      return spec.kind === 'dateRange'
        ? '开始日期不能晚于结束日期'
        : '开始时间不能晚于结束时间';
    }
  }
  return undefined;
}

/** 校验全部已填写的筛选项，返回 key → 错误文案。 */
export function validateFilterEntries(
  entries: readonly FilterSchemeEntry[],
  values: Record<string, FilterValue>,
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const entry of entries) {
    const value = values[entry.key];
    if (!value || isFilterValueEmpty(value)) {
      continue;
    }
    const message = entry.validate?.(value);
    if (message) {
      errors[entry.key] = message;
    }
  }
  return errors;
}

export function splitFilterEntries<T>(entries: readonly T[]): {
  primary: T[];
  more: T[];
} {
  return {
    primary: entries.slice(0, PRIMARY_FILTER_COUNT),
    more: entries.slice(PRIMARY_FILTER_COUNT),
  };
}

/** 浮层「确定」：以当前主筛选项值为基础，用浮层草稿覆盖指定 key。 */
export function mergeFilterValues(
  base: Record<string, FilterValue>,
  draft: Record<string, FilterValue>,
  keys: readonly string[],
): Record<string, FilterValue> {
  const next: Record<string, FilterValue> = { ...base };
  for (const key of keys) {
    const value = draft[key];
    if (value === undefined || isFilterValueEmpty(value)) {
      delete next[key];
    } else {
      next[key] = value;
    }
  }
  return next;
}

/** 移除单个已生效条件。 */
export function omitFilterValue(
  values: Record<string, FilterValue>,
  key: string,
): Record<string, FilterValue> {
  const next: Record<string, FilterValue> = { ...values };
  delete next[key];
  return next;
}

export interface ActiveFilterTag {
  entry: FilterSchemeEntry;
  value: FilterValue;
  text: string;
}

/** 按筛选项顺序列出已生效条件（与列顺序一致）。 */
export function activeFilterEntries(
  entries: readonly FilterSchemeEntry[],
  applied: Record<string, FilterValue>,
): ActiveFilterTag[] {
  const result: ActiveFilterTag[] = [];
  for (const entry of entries) {
    const value = applied[entry.key];
    if (!value || isFilterValueEmpty(value)) {
      continue;
    }
    result.push({
      entry,
      value,
      text: entry.tagText(value).trim(),
    });
  }
  return result;
}

export interface FilterLabelContext {
  form: FormConfig;
  optionSources: OptionSource[];
  users: User[];
  depts: Dept[];
  businessData?: Record<BusinessSourceType, OptionItem[]>;
}

function selectOptionLabelMap(
  field: SelectField,
  ctx: FilterLabelContext,
): Map<ID, string> {
  const map = new Map<ID, string>();
  for (const option of field.customOptions) {
    map.set(option.id, option.label);
  }
  if (field.sourceType === 'dict' && field.sourceId) {
    const source = ctx.optionSources.find((item) => item.id === field.sourceId);
    for (const option of source?.items ?? []) {
      map.set(option.id, option.label);
    }
  }
  if (field.sourceType === 'employee') {
    for (const user of ctx.users) {
      map.set(user.id, user.name);
    }
  }
  if (field.sourceType === 'dept') {
    for (const dept of ctx.depts) {
      map.set(dept.id, dept.name);
    }
  }
  if (
    ctx.businessData &&
    field.sourceType &&
    field.sourceType !== 'custom' &&
    field.sourceType !== 'dict' &&
    field.sourceType !== 'employee' &&
    field.sourceType !== 'dept'
  ) {
    for (const item of ctx.businessData[field.sourceType] ?? []) {
      map.set(item.id, item.label);
    }
  }
  return map;
}

function optionLabelsFor(
  spec: FilterSpec,
  ctx: FilterLabelContext,
): Map<ID, string> {
  if (spec.kind === 'user') {
    return new Map(ctx.users.map((user) => [user.id, user.name]));
  }
  if (spec.kind === 'dept') {
    return new Map(ctx.depts.map((dept) => [dept.id, dept.name]));
  }
  if (spec.fieldId) {
    const field = ctx.form.fields[spec.fieldId];
    if (field?.type === 'categoryTree') {
      return new Map(field.nodes.map((node) => [node.id, node.label]));
    }
    if (field?.type === 'select') {
      return selectOptionLabelMap(field, ctx);
    }
  }
  const map = new Map<ID, string>();
  for (const source of ctx.optionSources) {
    for (const item of source.items) {
      if (!map.has(item.id)) {
        map.set(item.id, item.label);
      }
    }
  }
  return map;
}

function formatRange(
  value: Extract<FilterValue, { kind: 'numberRange' }>,
): string {
  const min = value.min;
  const max = value.max;
  if (min !== undefined && max !== undefined) {
    return `${min} ~ ${max}`;
  }
  if (min !== undefined) {
    return `≥ ${min}`;
  }
  if (max !== undefined) {
    return `≤ ${max}`;
  }
  return '';
}

/** 把筛选值转成 Tag 上的可读文本。 */
export function describeFilterValue(
  spec: FilterSpec,
  value: FilterValue,
  ctx: FilterLabelContext,
): string {
  switch (value.kind) {
    case 'text':
      return value.keyword.trim();
    case 'exact':
      return value.value.trim();
    case 'numberRange':
      return formatRange(value);
    case 'dateRange': {
      const format = spec.kind === 'dateRange' ? fmtDate : fmtDateTime;
      const start = value.start ? format(value.start) : '';
      const end = value.end ? format(value.end) : '';
      if (start && end) {
        return `${start} ~ ${end}`;
      }
      return start ? `≥ ${start}` : `≤ ${end}`;
    }
    case 'options': {
      const labels = optionLabelsFor(spec, ctx);
      const resolved = value.ids.map((id) => labels.get(id));
      if (
        resolved.length > 0 &&
        resolved.every((label): label is string => Boolean(label))
      ) {
        return resolved.join('、');
      }
      return `${value.ids.length} 项`;
    }
    case 'bool':
      return value.value ? '是' : '否';
    default:
      return '';
  }
}
