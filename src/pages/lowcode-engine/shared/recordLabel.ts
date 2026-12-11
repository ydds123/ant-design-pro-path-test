import type { DisplayCtx } from '../engine/rules/fieldDisplay';
import {
  formatFieldValue,
  formatSystemValue,
} from '../engine/rules/fieldDisplay';
import type { FormConfig, ID, LedgerRecord, ListConfig } from '../engine/types';
import { DASH } from './format';

/** 标识对象只需要表单与列表配置；ConfigSnapshot 结构兼容。 */
export interface LabelSource {
  form: FormConfig;
  list: ListConfig;
}

/**
 * 批量操作里标识一个对象（PRD 5.7「按所选对象生成确认框」、R2-C R-20/R-21）：
 * 优先业务编号，其次正式列表首列的值，最后回退到记录 ID。
 */
export function recordLabel(
  record: LedgerRecord,
  source: LabelSource,
  ctx: DisplayCtx,
): string {
  if (record.sys.businessNo) {
    return record.sys.businessNo;
  }
  const column = source.list.columns[0];
  if (column) {
    if (column.ref.kind === 'system') {
      const text = formatSystemValue(column.ref.key, record, ctx);
      return text === DASH ? record.id : text;
    }
    const field = source.form.fields[column.ref.fieldId];
    if (field) {
      const text = formatFieldValue(
        field,
        record.values[column.ref.fieldId],
        ctx,
      );
      return text === DASH ? record.id : text;
    }
  }
  return record.id;
}

/** 结果列表里的对象标识：业务编号／主标题在前，记录 ID 只作补充。 */
export function labelOfId(
  recordId: ID,
  records: LedgerRecord[],
  source: LabelSource,
  ctx: DisplayCtx,
): string {
  const record = records.find((item) => item.id === recordId);
  if (!record) {
    return `记录 ID：${recordId}`;
  }
  return `${recordLabel(record, source, ctx)}（记录 ID：${recordId}）`;
}
