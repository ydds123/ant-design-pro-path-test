/**
 * 运行端查询规则（PRD 2.7、3.4、4.1、5.5）：筛选匹配与排序。纯函数，不依赖 React。
 * 筛选 key 与列引用一致：`sys:<key>` 或 `f:<fieldId>`。
 */
import type { FilterValue, RecordQuery } from '../serviceContract';
import type {
  FieldConfig,
  FieldValue,
  FormConfig,
  LedgerRecord,
  OptionRef,
  SystemFieldKey,
} from '../types';
import { normalizeSingleLine } from './valueRules';

/** 条件为空：未填的条件跳过（PRD 2.7）。 */
function isEmptyFilter(value: FilterValue): boolean {
  switch (value.kind) {
    case 'text':
      return normalizeSingleLine(value.keyword).length === 0;
    case 'exact':
      return normalizeSingleLine(value.value).length === 0;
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

function containsText(
  recordValue: FieldValue | undefined,
  keyword: string,
): boolean {
  if (typeof recordValue !== 'string') {
    return false;
  }
  return recordValue.includes(normalizeSingleLine(keyword));
}

function matchNumberRange(
  recordValue: FieldValue | undefined,
  value: Extract<FilterValue, { kind: 'numberRange' }>,
): boolean {
  if (typeof recordValue !== 'number' || Number.isNaN(recordValue)) {
    return false;
  }
  if (value.min !== undefined && recordValue < value.min) {
    return false;
  }
  if (value.max !== undefined && recordValue > value.max) {
    return false;
  }
  return true;
}

/** 年月日按日比较：开始日 00:00:00 至结束日 23:59:59，含首尾（PRD 2.7）。 */
function matchDateRange(
  recordValue: FieldValue | undefined,
  value: Extract<FilterValue, { kind: 'dateRange' }>,
): boolean {
  if (typeof recordValue !== 'string' || recordValue.length === 0) {
    return false;
  }
  const day = recordValue.slice(0, 10);
  const start = value.start ? value.start.slice(0, 10) : undefined;
  const end = value.end ? value.end.slice(0, 10) : undefined;
  if (start && day < start) {
    return false;
  }
  if (end && day > end) {
    return false;
  }
  return true;
}

/** 年月日时分按分钟比较：含开始分钟第 0 秒至结束分钟第 59 秒（PRD 2.7）。 */
function matchMinuteRange(
  recordValue: FieldValue | undefined,
  value: Extract<FilterValue, { kind: 'dateRange' }>,
): boolean {
  if (typeof recordValue !== 'string' || recordValue.length === 0) {
    return false;
  }
  const minute = recordValue.slice(0, 16);
  const start = value.start ? value.start.slice(0, 16) : undefined;
  const end = value.end ? value.end.slice(0, 16) : undefined;
  if (start && minute < start) {
    return false;
  }
  if (end && minute > end) {
    return false;
  }
  return true;
}

function optionIdsOf(recordValue: FieldValue | undefined): string[] {
  if (!Array.isArray(recordValue)) {
    return [];
  }
  return recordValue.flatMap((entry) => {
    if (
      typeof entry === 'object' &&
      entry !== null &&
      'id' in entry &&
      typeof (entry as OptionRef).id === 'string'
    ) {
      return [(entry as OptionRef).id];
    }
    return [];
  });
}

function matchOptions(
  recordValue: FieldValue | undefined,
  ids: string[],
): boolean {
  const selected = new Set(ids);
  return optionIdsOf(recordValue).some((id) => selected.has(id));
}

function matchSystem(
  record: LedgerRecord,
  key: SystemFieldKey,
  value: FilterValue,
): boolean {
  switch (key) {
    case 'id':
      return (
        value.kind === 'exact' && record.id === normalizeSingleLine(value.value)
      );
    case 'createDept':
    case 'updateDept': {
      if (value.kind !== 'options') {
        return false;
      }
      const deptId =
        key === 'createDept'
          ? record.sys.createDeptId
          : record.sys.updateDeptId;
      return value.ids.includes(deptId);
    }
    case 'createBy':
    case 'updateBy': {
      if (value.kind !== 'options') {
        return false;
      }
      const userId =
        key === 'createBy' ? record.sys.createBy : record.sys.updateBy;
      return value.ids.includes(userId);
    }
    case 'createTime': {
      if (value.kind !== 'dateRange') {
        return false;
      }
      return matchMinuteRange(record.sys.createTime, value);
    }
    case 'updateTime': {
      if (value.kind !== 'dateRange') {
        return false;
      }
      return matchMinuteRange(record.sys.updateTime, value);
    }
    case 'businessNo':
      return (
        value.kind === 'text' &&
        containsText(record.sys.businessNo, value.keyword)
      );
    case 'status': {
      const status = record.sys.status;
      if (status === null) {
        return false;
      }
      if (value.kind === 'options') {
        return value.ids.includes(status);
      }
      if (value.kind === 'exact') {
        return status === normalizeSingleLine(value.value);
      }
      return false;
    }
    case 'taskNodeName':
      return (
        value.kind === 'text' &&
        containsText(record.sys.taskNodeName, value.keyword)
      );
    case 'taskAssignee': {
      if (value.kind !== 'options') {
        return false;
      }
      const assignees = record.sys.taskAssignee;
      if (!assignees || assignees.length === 0) {
        return false;
      }
      return assignees.some((userId) => value.ids.includes(userId));
    }
    case 'version':
      return false;
    default:
      return false;
  }
}

function matchField(
  recordValue: FieldValue | undefined,
  field: FieldConfig,
  value: FilterValue,
): boolean {
  switch (field.type) {
    case 'text':
    case 'textarea':
      return value.kind === 'text' && containsText(recordValue, value.keyword);
    case 'number':
      return (
        value.kind === 'numberRange' && matchNumberRange(recordValue, value)
      );
    case 'datetime':
      if (value.kind !== 'dateRange') {
        return false;
      }
      return field.format === 'date'
        ? matchDateRange(recordValue, value)
        : matchMinuteRange(recordValue, value);
    case 'select':
    case 'categoryTree':
      return value.kind === 'options' && matchOptions(recordValue, value.ids);
    default:
      return false;
  }
}

/**
 * 单条记录是否命中某个筛选条件（PRD 2.7）。条件为空视为跳过；
 * 已填条件时，空值记录不匹配。
 */
export function matchFilter(
  record: LedgerRecord,
  refKey: string,
  value: FilterValue,
  form: FormConfig,
): boolean {
  if (isEmptyFilter(value)) {
    return true;
  }
  if (refKey.startsWith('sys:')) {
    return matchSystem(
      record,
      refKey.slice('sys:'.length) as SystemFieldKey,
      value,
    );
  }
  if (refKey.startsWith('f:')) {
    const field = form.fields[refKey.slice('f:'.length)];
    if (!field) {
      return false;
    }
    return matchField(record.values[field.id], field, value);
  }
  return false;
}

function sortText(value: FieldValue | undefined): string {
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number') {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value
      .flatMap((entry) => {
        if (
          typeof entry === 'object' &&
          entry !== null &&
          'label' in entry &&
          typeof (entry as OptionRef).label === 'string'
        ) {
          return [(entry as OptionRef).label];
        }
        return [];
      })
      .join('、');
  }
  return '';
}

function isSortEmpty(value: FieldValue | undefined): boolean {
  return (
    value === null ||
    value === undefined ||
    (typeof value === 'string' && value.trim().length === 0) ||
    (Array.isArray(value) && value.length === 0)
  );
}

function systemSortValue(
  record: LedgerRecord,
  key: SystemFieldKey,
): FieldValue | undefined {
  switch (key) {
    case 'id':
      return record.id;
    case 'createDept':
      return record.sys.createDeptId;
    case 'updateDept':
      return record.sys.updateDeptId;
    case 'createBy':
      return record.sys.createBy;
    case 'updateBy':
      return record.sys.updateBy;
    case 'createTime':
      return record.sys.createTime;
    case 'updateTime':
      return record.sys.updateTime;
    case 'businessNo':
      return record.sys.businessNo;
    case 'version':
      return record.sys.version === null ? null : String(record.sys.version);
    default:
      // 状态、当前任务节点名称、办理人恒为空。
      return null;
  }
}

interface SortKey {
  empty: boolean;
  /** 数值列用 number，其余用 string */
  value: string | number;
}

function sortKeyOf(
  record: LedgerRecord,
  refKey: string,
  form: FormConfig,
): SortKey {
  let raw: FieldValue | undefined;
  let field: FieldConfig | undefined;
  if (refKey.startsWith('sys:')) {
    raw = systemSortValue(
      record,
      refKey.slice('sys:'.length) as SystemFieldKey,
    );
  } else if (refKey.startsWith('f:')) {
    field = form.fields[refKey.slice('f:'.length)];
    raw = field ? record.values[field.id] : undefined;
  }
  if (isSortEmpty(raw)) {
    return { empty: true, value: '' };
  }
  if (field?.type === 'number' && typeof raw === 'number') {
    return { empty: false, value: raw };
  }
  if (refKey === 'sys:id' && typeof raw === 'string' && /^\d+$/.test(raw)) {
    return { empty: false, value: Number(raw) };
  }
  return { empty: false, value: sortText(raw) };
}

function compareIdDesc(a: LedgerRecord, b: LedgerRecord): number {
  if (/^\d+$/.test(a.id) && /^\d+$/.test(b.id)) {
    return Number(b.id) - Number(a.id);
  }
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
}

/**
 * 排序（PRD 3.4）：升序、降序都把空值放最后；同值（含都为空）按记录 ID 降序。
 */
export function compareRecords(
  a: LedgerRecord,
  b: LedgerRecord,
  sort: RecordQuery['sort'],
  form: FormConfig,
): number {
  const left = sortKeyOf(a, sort.refKey, form);
  const right = sortKeyOf(b, sort.refKey, form);
  if (left.empty || right.empty) {
    if (left.empty && right.empty) {
      return compareIdDesc(a, b);
    }
    return left.empty ? 1 : -1;
  }
  let result: number;
  if (typeof left.value === 'number' && typeof right.value === 'number') {
    result = left.value - right.value;
  } else {
    const leftText = String(left.value);
    const rightText = String(right.value);
    result = leftText < rightText ? -1 : leftText > rightText ? 1 : 0;
  }
  if (result !== 0) {
    return sort.order === 'asc' ? result : -result;
  }
  return compareIdDesc(a, b);
}
