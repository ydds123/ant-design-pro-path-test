import { sameRoles } from '../measure-edit/data';
import {
  type ConfigField,
  fieldApplicability,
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

export function sameSignatureScope(left: ConfigField, right: ConfigField) {
  return (
    left.type === signatureType &&
    right.type === signatureType &&
    sameRoles(left.roles, right.roles) &&
    sameRoles(fieldApplicability(left), fieldApplicability(right))
  );
}

export function planAppend(measure: Measure, requested: ConfigField[]) {
  const existing = toConfigRows(measure);
  const additions: ConfigField[] = [];
  const retained: Retained[] = [];
  for (const field of requested) {
    const applied = existing.find((other) => other.id === field.id);
    const matchesScope = (other: ConfigField) =>
      sameSignatureScope(field, other);
    const existingRoles = existing.find(matchesScope);
    const repeatedRoles = additions.find(matchesScope);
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
    ? `${field.name}（${field.roles.join('/')}，${fieldApplicability(field).join('、')}）`
    : `${field.name}（${field.type}）`;
}

export function retentionMessage(item: Retained) {
  const requested = describeField(item.requested);
  const kept = describeField(item.retained);
  if (item.reason === 'sameRequest')
    return `本次已追加「${requested}」，无需再次追加。`;
  if (item.reason === 'repeatedRoles')
    return `「${requested}」和本次待追加的「${kept}」签字资格及适用范围相同，只追加后者。`;
  return `「${requested}」与已有的「${kept}」签字资格及适用范围相同，保留已有项。`;
}
