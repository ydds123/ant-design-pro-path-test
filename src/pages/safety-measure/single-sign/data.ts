import { blankValues } from '../measureContent';
import { matchesRole, people } from '../people';
import {
  blanksFilled,
  isLocked,
  matchesPerson,
  requiredFieldsFilled,
  signerApplies,
  type Ticket,
  type TicketMeasure,
  validSignature,
} from '../ticket';

export const states = ['人员识别', '签字成功', '识别失败', '签署被拒'] as const;
export type SingleState = (typeof states)[number];
export const recognitionKey = 'pending-recognition';
export const retryBatchKey = 'retry-batch-signing';
export const signText = {
  none: '暂无可签人员',
  noMatch: '无匹配结果',
  changed: '内容已变更，请重新核对后再签',
  read: '读取失败，请重新读取。',
  saved: '已保存，但页面刷新失败，请重新读取。',
  unknown: '暂时无法确认是否已保存，请重新读取核对。',
  locked: '安全措施已确认完成，当前节点只读。',
};

export function submissionRefused(items: string[]) {
  return `以下签字项无法提交，请核对：${items.join('；')}。`;
}

export function candidates(roles: string[]) {
  if (roles.includes('不限角色')) return [];
  return [
    ...new Map(
      people
        .filter((person) => roles.some((role) => matchesRole(person, role)))
        .map((person) => [person.id, person]),
    ).values(),
  ].sort(
    (a, b) =>
      a.name.localeCompare(b.name, 'zh-CN') ||
      a.unit.localeCompare(b.unit, 'zh-CN') ||
      a.id.localeCompare(b.id),
  );
}

export function itemName(row: TicketMeasure, index: number) {
  return row.signerNames?.[index] ?? '';
}

export function sameContent(a: TicketMeasure, b: TicketMeasure) {
  return (
    a.text === b.text &&
    JSON.stringify(blankValues(a)) === JSON.stringify(blankValues(b)) &&
    a.applicability === b.applicability &&
    JSON.stringify(a.fields ?? []) === JSON.stringify(b.fields ?? [])
  );
}

export function inScope(
  ticket: Ticket,
  row: TicketMeasure,
  item: number,
  person: string,
  { ignoreContent = false } = {},
) {
  return (
    !isLocked(ticket) &&
    !ticket.hiddenGroups?.includes(row.group) &&
    !ticket.hiddenMeasures?.includes(row.id) &&
    signerApplies(row, item) &&
    (ignoreContent ||
      row.applicability !== '涉及' ||
      (requiredFieldsFilled(row) && blanksFilled(row))) &&
    !!itemName(row, item).trim() &&
    !validSignature(ticket, row.id, item) &&
    !!row.signers[item]?.some((role) => matchesPerson(role, person))
  );
}
