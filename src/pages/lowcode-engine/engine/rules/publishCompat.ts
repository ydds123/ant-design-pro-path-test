/**
 * 发布时的存量兼容检查（PRD 5.1「改版与历史数据」、VR-06）：纯函数。
 * 正式版有单位的数值字段，改换或清除单位会影响已存值，须新建字段。
 */
import type { ValidationIssue } from '../serviceContract';
import type { ConfigSnapshot, FieldValue, LedgerRecord } from '../types';

function hasValue(value: FieldValue | undefined): boolean {
  if (value === null || value === undefined) {
    return false;
  }
  if (typeof value === 'string') {
    return value.trim().length > 0;
  }
  if (Array.isArray(value)) {
    return value.length > 0;
  }
  // 0 是有效数值。
  return true;
}

/**
 * 字段在未删除的记录里是否有值（0 视为有效数值）。
 * 删除字段前用它判断：没有值可以直接删除，不必二次确认。
 */
export function fieldHasRecordValues(
  fieldId: string,
  records: LedgerRecord[],
): boolean {
  return records.some(
    (record) => !record.deleted && hasValue(record.values[fieldId]),
  );
}

/**
 * 首发或字段是新增的：不检查。
 * 正式版有单位，草稿改了或清空了单位，且本台账有任一未删除记录该字段有值 → 报错。
 */
export function validatePublishCompat(
  snapshot: ConfigSnapshot,
  published: ConfigSnapshot | null,
  records: LedgerRecord[],
): ValidationIssue[] {
  if (!published) {
    return [];
  }
  const issues: ValidationIssue[] = [];
  for (const field of Object.values(snapshot.form.fields)) {
    if (field.type !== 'number') {
      continue;
    }
    const previous = published.form.fields[field.id];
    if (!previous || previous.type !== 'number') {
      continue;
    }
    const previousUnit = previous.unit.trim();
    if (previousUnit.length === 0 || previousUnit === field.unit.trim()) {
      continue;
    }
    if (fieldHasRecordValues(field.id, records)) {
      issues.push({
        tab: 'form',
        target: field.id,
        message: `${field.name}已有数据，不能修改或清除单位，请新建字段`,
      });
    }
  }
  return issues;
}
