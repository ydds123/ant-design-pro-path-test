import { sameRoles } from '../measure-edit/data';
import {
  type ConfigField,
  signatureType,
  toConfigRows,
} from '../measure-edit/fieldRows';
import type { Measure } from '../shared';

export const states = [
  '选择资格',
  '部分已有相同资格',
  '全部已有相同资格',
  '处理中',
  '整批失败',
  '结果未知',
  '已保存回读失败',
] as const;

type Retained = {
  requested: ConfigField;
  retained: ConfigField;
  reason: 'sameRequest' | 'existingRoles' | 'repeatedRoles';
};

export function planAppend(measure: Measure, requested: ConfigField[]) {
  const existing = toConfigRows(measure);
  const additions: ConfigField[] = [];
  const retained: Retained[] = [];
  for (const field of requested) {
    const applied = existing.find((other) => other.id === field.id);
    const matchesRoles = (other: ConfigField) =>
      field.type === signatureType &&
      other.type === signatureType &&
      sameRoles(other.roles, field.roles);
    const existingRoles = existing.find(matchesRoles);
    const repeatedRoles = additions.find(matchesRoles);
    if (applied)
      retained.push({
        requested: field,
        retained: applied,
        reason: 'sameRequest',
      });
    else if (existingRoles)
      retained.push({
        requested: field,
        retained: existingRoles,
        reason: 'existingRoles',
      });
    else if (repeatedRoles)
      retained.push({
        requested: field,
        retained: repeatedRoles,
        reason: 'repeatedRoles',
      });
    else additions.push(field);
  }
  return { existing, additions, retained };
}

export function describeField(field: ConfigField) {
  return field.type === signatureType
    ? `${field.name}（${field.roles.join('/')}）`
    : `${field.name}（${field.type}）`;
}

export function retentionMessage(item: Retained) {
  const requested = describeField(item.requested);
  const kept = describeField(item.retained);
  if (item.reason === 'sameRequest')
    return `本次已追加「${requested}」，无需再次追加。`;
  if (item.reason === 'repeatedRoles')
    return `「${requested}」和本次待追加的「${kept}」签字资格相同，只追加后者。`;
  return `「${requested}」与已有的「${kept}」签字资格相同，保留已有项。`;
}
