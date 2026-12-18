/**
 * APP 列表已选筛选条件标签（UX9）：
 * 把生效的流程筛选、台账字段筛选与分类转成可单独移除的 chips，
 * 同时供筛选按钮的数量角标计数。纯函数，不依赖 React。
 */
import type { ResolvedCategory } from '../../engine/rules/category';
import type { FilterValue } from '../../engine/serviceContract';
import type {
  Dept,
  FormConfig,
  ID,
  OptionSource,
  User,
} from '../../engine/types';
import type { FilterSpec } from '../../shared/filters/filterSpec';
import { fmtDate, fmtDateTime } from '../../shared/format';
import { statusTagOf } from '../../shared/workflow/status';
import type { AppWorkflowFilters } from './appWorkflow';

export interface AppFilterChip {
  key: string;
  label: string;
}

export interface FilterEntryLike {
  key: string;
  spec: FilterSpec;
}

export interface FilterChipSources {
  form?: FormConfig;
  optionSources?: OptionSource[];
  users?: User[];
  depts?: Dept[];
}

const FILTER_KEY_PREFIX = 'filter:';

function labelOfId(
  id: ID,
  spec: FilterSpec,
  sources: FilterChipSources,
): string {
  if (spec.kind === 'user') {
    const user = sources.users?.find((item) => item.id === id);
    if (user) {
      return user.name;
    }
  }
  if (spec.kind === 'dept') {
    const dept = sources.depts?.find((item) => item.id === id);
    if (dept) {
      return dept.name;
    }
  }
  const field =
    spec.fieldId && sources.form ? sources.form.fields[spec.fieldId] : null;
  if (field?.type === 'select') {
    const custom = field.customOptions.find((item) => item.id === id);
    if (custom) {
      return custom.label;
    }
  }
  if (field?.type === 'categoryTree') {
    const node = field.nodes.find((item) => item.id === id);
    if (node) {
      return node.label;
    }
  }
  for (const source of sources.optionSources ?? []) {
    const item = source.items.find((option) => option.id === id);
    if (item) {
      return item.label;
    }
  }
  const user = sources.users?.find((item) => item.id === id);
  if (user) {
    return user.name;
  }
  const dept = sources.depts?.find((item) => item.id === id);
  if (dept) {
    return dept.name;
  }
  return id;
}

/** 单个字段筛选值的可读文本。 */
export function formatFilterValue(
  spec: FilterSpec,
  value: FilterValue,
  sources: FilterChipSources,
): string {
  switch (value.kind) {
    case 'text':
      return value.keyword.trim();
    case 'exact':
      return value.value.trim();
    case 'numberRange': {
      const { min, max } = value;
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
    case 'dateRange': {
      const format = spec.kind === 'dateRange' ? fmtDate : fmtDateTime;
      const start = value.start ? format(value.start) : '';
      const end = value.end ? format(value.end) : '';
      if (start && end) {
        return `${start} ~ ${end}`;
      }
      if (start) {
        return `≥ ${start}`;
      }
      if (end) {
        return `≤ ${end}`;
      }
      return '';
    }
    case 'options':
      return value.ids.map((id) => labelOfId(id, spec, sources)).join('、');
    case 'bool':
      return value.value ? '是' : '否';
    default:
      return '';
  }
}

export function categoryFilterLabel(
  category: string,
  resolved?: ResolvedCategory | null,
): string {
  if (category === 'all') {
    return '';
  }
  if (category === 'uncategorized') {
    return '未分类';
  }
  const node = resolved?.nodes.find((item) => item.id === category);
  return node?.label ?? category;
}

/** 台账（分类 + 字段条件）已选条件标签，按分类、正式筛选项顺序排列。 */
export function ledgerFilterChips(
  category: string,
  filters: Record<string, FilterValue>,
  entries: FilterEntryLike[],
  sources: FilterChipSources,
  resolved?: ResolvedCategory | null,
): AppFilterChip[] {
  const chips: AppFilterChip[] = [];
  if (category !== 'all') {
    chips.push({
      key: 'category',
      label: `分类：${categoryFilterLabel(category, resolved)}`,
    });
  }
  for (const entry of entries) {
    const value = filters[entry.key];
    if (!value) {
      continue;
    }
    const text = formatFilterValue(entry.spec, value, sources);
    if (!text) {
      continue;
    }
    chips.push({
      key: `${FILTER_KEY_PREFIX}${entry.key}`,
      label: `${entry.spec.label}：${text}`,
    });
  }
  return chips;
}

export interface LedgerFilterState {
  category: string;
  filters: Record<string, FilterValue>;
}

/** 移除台账筛选 chips 中的指定条件。 */
export function removeLedgerFilter(
  state: LedgerFilterState,
  chipKey: string,
): LedgerFilterState {
  if (chipKey === 'category') {
    return { category: 'all', filters: state.filters };
  }
  if (chipKey.startsWith(FILTER_KEY_PREFIX)) {
    const key = chipKey.slice(FILTER_KEY_PREFIX.length);
    const next = { ...state.filters };
    delete next[key];
    return { category: state.category, filters: next };
  }
  return state;
}

/** 任务列表流程筛选（关键字、发起人、当前节点、流程状态）的已选条件标签。 */
export function workflowFilterChips(
  filters: AppWorkflowFilters,
  sources: FilterChipSources,
): AppFilterChip[] {
  const chips: AppFilterChip[] = [];
  const keyword = filters.keyword.trim();
  if (keyword) {
    chips.push({ key: 'keyword', label: `单据名称/编号：${keyword}` });
  }
  if (filters.initiatorId) {
    const initiator = sources.users?.find(
      (item) => item.id === filters.initiatorId,
    );
    chips.push({
      key: 'initiator',
      label: `发起人：${initiator?.name ?? filters.initiatorId}`,
    });
  }
  if (filters.nodeName) {
    chips.push({ key: 'node', label: `当前节点：${filters.nodeName}` });
  }
  for (const id of filters.statusOptionIds) {
    const info = statusTagOf(id, sources.optionSources);
    chips.push({
      key: `status:${id}`,
      label: `流程状态：${info?.label ?? id}`,
    });
  }
  return chips;
}

/** 移除任务列表筛选 chips 中的指定条件（状态只移除对应的一项）。 */
export function removeWorkflowFilter(
  filters: AppWorkflowFilters,
  chipKey: string,
): AppWorkflowFilters {
  if (chipKey === 'keyword') {
    return { ...filters, keyword: '' };
  }
  if (chipKey === 'initiator') {
    return { ...filters, initiatorId: undefined };
  }
  if (chipKey === 'node') {
    return { ...filters, nodeName: undefined };
  }
  if (chipKey.startsWith('status:')) {
    const removedId = chipKey.slice('status:'.length);
    return {
      ...filters,
      statusOptionIds: filters.statusOptionIds.filter((id) => id !== removedId),
    };
  }
  return filters;
}
