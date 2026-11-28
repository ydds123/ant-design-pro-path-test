import { sameRoles } from '../measure-edit/data';
import {
  type ConfigField,
  signatureType,
  toConfigRows,
} from '../measure-edit/fieldRows';
import type { Measure } from '../shared';

export const states = [
  '选择资格',
  '部分跳过',
  '全部跳过',
  '处理中',
  '整批失败',
  '结果未知',
  '已保存回读失败',
] as const;

export function planAppend(measure: Measure, requested: ConfigField[]) {
  const existing = toConfigRows(measure);
  const additions: ConfigField[] = [];
  const skipped: ConfigField[] = [];
  for (const field of requested) {
    const seen = [...existing, ...additions];
    const duplicate = seen.some(
      (item) =>
        item.id === field.id ||
        (field.type === signatureType &&
          item.type === signatureType &&
          sameRoles(item.roles, field.roles)),
    );
    if (duplicate) skipped.push(field);
    else additions.push(field);
  }
  return { existing, additions, skipped };
}

export function describeField(field: ConfigField) {
  return field.type === signatureType
    ? `${field.name}（${field.roles.join('/')}）`
    : `${field.name}（${field.type}）`;
}
