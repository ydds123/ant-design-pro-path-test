/**
 * 文本唯一性规则（PRD 5.3）：正式版开启唯一性的单行、多行文本在保存时查重。
 * - 新增：值的比较键非空时，本台账未删除记录中已有相同键则报错；
 * - 编辑：该字段实际改了值才查重，排除当前记录；
 * - 查重范围是全台账，不受当前用户数据范围限制。
 */
import type { ID, TextareaField, TextField } from '../../types';
import { isVisibleField } from '../formValues';
import { uniqueKey } from '../uniqueness';
import type { RecordSaveContext, SaveRule } from './types';

/** 正式版中开启唯一性、可见的文本字段（单行、多行）。 */
function uniqueTextFields(ctx: RecordSaveContext) {
  const fields: Array<TextField | TextareaField> = [];
  for (const field of Object.values(ctx.form.fields)) {
    if (field.type !== 'text' && field.type !== 'textarea') {
      continue;
    }
    if (field.unique && isVisibleField(field)) {
      fields.push(field);
    }
  }
  return fields;
}

export function duplicateMessage(fieldName: string): string {
  return `${fieldName}与已有记录重复，请修改后再保存`;
}

export const uniquenessRule: SaveRule = (ctx) => {
  const fieldErrors: Record<ID, string> = {};
  const fields = uniqueTextFields(ctx);
  if (fields.length === 0) {
    return {};
  }

  // 编辑时只在字段实际改了值时才查重：旧记录未修改该文本则跳过（PRD 5.3）。
  const existing = ctx.mode === 'edit' ? ctx.existing : null;
  for (const field of fields) {
    const key = uniqueKey(ctx.values[field.id]);
    if (!key) {
      continue;
    }
    if (existing && uniqueKey(existing.values[field.id]) === key) {
      continue;
    }
    const duplicated = ctx.state.records.some(
      (record) =>
        !record.deleted &&
        record.ledgerId === ctx.ledger.id &&
        record.id !== existing?.id &&
        uniqueKey(record.values[field.id]) === key,
    );
    if (duplicated) {
      fieldErrors[field.id] = duplicateMessage(field.name);
    }
  }

  return Object.keys(fieldErrors).length > 0 ? { fieldErrors } : {};
};
