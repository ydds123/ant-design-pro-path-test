/**
 * 自定义表格明细规则（PRD 5.6）：表头校验、明细行校验与模板初始化。
 * 纯函数，不依赖 React；配置端属性弹窗、运行端明细抽屉与 service 共用。
 */

import { deepClone } from '../clone';
import type {
  CustomTableField,
  DateTimeStr,
  DetailColumn,
  DetailRow,
  ID,
  OptionRef,
  OptionSource,
} from '../types';
import { validOptionItems } from './formValues';
import { countChars, normalizeSingleLine } from './valueRules';

/** 明细列名上限（PRD 5.6「列名 1–32」）。 */
export const DETAIL_COLUMN_NAME_MAX = 32;

/** 列类型的中文名，顺序与 DETAIL_COLUMN_TYPES 一致。 */
export const DETAIL_COLUMN_TYPE_LABELS: Record<DetailColumn['type'], string> = {
  text: '单行文本',
  textarea: '多行文本',
  number: '数值',
  date: '日期',
  select: '选择器',
};

/** APP 对应位置的中文名（PRD 5.6）。 */
export const DETAIL_APP_POSITION_LABELS: Record<
  DetailColumn['appPosition'],
  string
> = {
  group: '分组',
  listTitle: '列表标题',
  detail: '详情数据',
};

export const DETAIL_COLUMN_ERRORS = {
  nameRequired: '请输入列名',
  nameMax: `列名最多 ${DETAIL_COLUMN_NAME_MAX} 个字符`,
  nameDuplicate: '列名不能重复',
  sourceRequired: '请选择选项来源',
  batchEditable: 'APP 批改列须可编辑',
} as const;

function isRemoved(column: DetailColumn): boolean {
  return column.removed;
}

function isBlank(value: unknown): boolean {
  if (value === null || value === undefined) {
    return true;
  }
  if (typeof value === 'string') {
    return value.trim().length === 0;
  }
  return false;
}

function isOptionRef(value: unknown): value is OptionRef {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    'id' in value &&
    'sourceId' in value &&
    'label' in value
  );
}

function isValidNumber(value: unknown): boolean {
  if (typeof value === 'number') {
    return Number.isFinite(value);
  }
  if (typeof value !== 'string') {
    return false;
  }
  const text = value.trim();
  if (text.length === 0) {
    return false;
  }
  return Number.isFinite(Number(text));
}

function hasValidOption(
  value: unknown,
  column: DetailColumn,
  optionSources: OptionSource[],
): boolean {
  if (!isOptionRef(value)) {
    return false;
  }
  const sourceId = column.sourceId;
  if (!sourceId) {
    return false;
  }
  const source = optionSources.find((item) => item.id === sourceId);
  if (!source?.enabled || value.sourceId !== sourceId) {
    return false;
  }
  return validOptionItems(source).some((item) => item.id === value.id);
}

/**
 * 表头校验（PRD 5.6）：
 * - 列名 1–32，同一表格内未移除的列之间不重名；
 * - 选择器列须选来源；
 * - 「可批量修改」为 true 时「可编辑」必须为 true（APP 批改列须可编辑）。
 * 返回 colId → 错误文案。
 */
export function validateDetailColumns(
  columns: DetailColumn[],
): Record<ID, string> {
  const errors: Record<ID, string> = {};
  const names = new Set<string>();
  for (const column of columns) {
    if (isRemoved(column)) {
      continue;
    }
    const name = normalizeSingleLine(column.name);
    if (name.length === 0) {
      errors[column.id] = DETAIL_COLUMN_ERRORS.nameRequired;
    } else if (countChars(name) > DETAIL_COLUMN_NAME_MAX) {
      errors[column.id] = DETAIL_COLUMN_ERRORS.nameMax;
    } else if (names.has(name)) {
      errors[column.id] = DETAIL_COLUMN_ERRORS.nameDuplicate;
    } else {
      names.add(name);
    }
    if (column.type === 'select' && !column.sourceId) {
      errors[column.id] ??= DETAIL_COLUMN_ERRORS.sourceRequired;
    }
    if (column.batchEditable && !column.editable) {
      errors[column.id] ??= DETAIL_COLUMN_ERRORS.batchEditable;
    }
  }
  return errors;
}

/**
 * 明细行校验（PRD 5.6）：逐个未移除列检查必填为空、数值无法解析、
 * 选择器值不在来源有效项中。返回 `${rowId}:${colId}` → 「{列名}：{原因}」。
 */
export function validateDetailRows(
  columns: DetailColumn[],
  rows: Array<Pick<DetailRow, 'id' | 'cells'>>,
  optionSources: OptionSource[],
): Record<string, string> {
  const errors: Record<string, string> = {};
  const visibleColumns = columns.filter((column) => !isRemoved(column));
  for (const row of rows) {
    for (const column of visibleColumns) {
      const value = row.cells?.[column.id];
      const key = `${row.id}:${column.id}`;
      if (isBlank(value)) {
        if (column.required) {
          errors[key] = `${column.name}：请填写`;
        }
        continue;
      }
      if (column.type === 'number' && !isValidNumber(value)) {
        errors[key] = `${column.name}：请输入有效数值`;
        continue;
      }
      if (
        column.type === 'select' &&
        !hasValidOption(value, column, optionSources)
      ) {
        errors[key] = `${column.name}：选项已失效，请重新选择`;
      }
    }
  }
  return errors;
}

/**
 * 按模板生成一份新明细（不写入状态，PRD 5.6）：
 * 行序与预置内容一致；只包含未移除列的格子；行 id 由调用方生成。
 */
export function rowsFromTemplate(
  field: CustomTableField,
  recordId: ID,
  now: DateTimeStr,
  idGen: () => ID,
): DetailRow[] {
  const columns = field.columns.filter((column) => !isRemoved(column));
  return field.presetRows.map((preset, index) => {
    const cells: Record<ID, unknown> = {};
    for (const column of columns) {
      if (Object.hasOwn(preset, column.id)) {
        cells[column.id] = deepClone(preset[column.id]);
      }
    }
    return {
      id: idGen(),
      recordId,
      fieldId: field.id,
      cells,
      order: index,
      deleted: false,
      updatedAt: now,
    };
  });
}
