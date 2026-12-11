import type { ValidationIssue } from '../serviceContract';
import type { FormConfig, ListConfig } from '../types';
import {
  CATEGORY_FIELD_REQUIRED_MESSAGE,
  categoryFormIssues,
} from './category';
import type { DraftValidationInput } from './draftValidation';
import { isColumnSourceValid, LIST_COLUMN_MAX, refKey } from './listColumns';

/** 列宽校验文案（PRD 3.4「列与显示」异常表原文）。 */
export const COLUMN_WIDTH_MESSAGE = '请输入 80 至 600 之间的整数列宽';
/** 列来源失效提醒（PRD 3.4 原文）。 */
export const COLUMN_INVALID_MESSAGE = '该字段已不可用，请删除或更换展示列';
/** 启用 APP 但缺少主标题提醒（PRD 3.4 原文）。 */
export const APP_TITLE_MESSAGE = '请选择一个可展示的字段作为 APP 主标题';

function columnWidthValid(width: number): boolean {
  return Number.isInteger(width) && width >= 80 && width <= 600;
}

/** 列表部分的保存草稿校验（阻止保存，PRD 3.4 页面异常）。 */
export function validateListForSave(
  input: DraftValidationInput,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  for (const column of input.snapshot.list.columns) {
    if (!columnWidthValid(column.width)) {
      issues.push({
        tab: 'list',
        target: `column:${refKey(column.ref)}`,
        message: COLUMN_WIDTH_MESSAGE,
      });
    }
  }
  const category = input.snapshot.list.category;
  if (category && !category.fieldId) {
    issues.push({
      tab: 'list',
      target: 'list.category',
      message: CATEGORY_FIELD_REQUIRED_MESSAGE,
    });
  }
  return issues;
}

/** 启用 APP 时是否已有且仅有一个有效主标题（「版本」不可作主标题）。 */
function hasAppTitle(list: ListConfig, form: FormConfig): boolean {
  return list.columns.some(
    (column) =>
      column.appStyle === 'title' &&
      !(column.ref.kind === 'system' && column.ref.key === 'version') &&
      isColumnSourceValid(column.ref, form),
  );
}

/**
 * 可存草稿、但发布前须处理的提醒（PRD 3.4：草稿可保存，发布前须补齐）。
 */
export function collectListWarnings(
  input: DraftValidationInput,
): ValidationIssue[] {
  const { list, form, menu } = input.snapshot;
  const warnings: ValidationIssue[] = [];

  for (const column of list.columns) {
    if (!isColumnSourceValid(column.ref, form)) {
      warnings.push({
        tab: 'list',
        target: `column:${refKey(column.ref)}`,
        message: COLUMN_INVALID_MESSAGE,
      });
    }
  }

  if (list.columns.length > LIST_COLUMN_MAX) {
    warnings.push({
      tab: 'list',
      target: 'list.columns',
      message: `当前已有 ${list.columns.length} 列，超过 30 列上限，请删减后再发布`,
    });
  }

  if (menu.supportApp && list.columns.length > 0 && !hasAppTitle(list, form)) {
    warnings.push({
      tab: 'list',
      target: 'list.appStyle',
      message: APP_TITLE_MESSAGE,
    });
  }

  warnings.push(...categoryFormIssues(input.snapshot));

  return warnings;
}
