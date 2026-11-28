import { blankValues } from '../measureContent';
import {
  alternate,
  implementer,
  maker,
  matchesPerson,
  requiredFieldsFilled,
  type Ticket,
  type TicketMeasure,
  unit,
  validSignature,
} from '../ticket';

export const states = [
  '签字确认',
  '仅监护人',
  '监护人混配',
  '暂无可签人员',
  '无匹配结果',
  '角色全部失效',
  '监护人不可用',
  '内容已变更',
  '资格失效',
  '他人已签',
  '已锁定',
  '读取失败',
  '处理中',
  '结果未知',
  '已保存回读失败',
] as const;
export type SingleState = (typeof states)[number];
export const methods = ['人脸', '定位卡', '账号密码'];
export const signText = {
  none: '暂无可签人员',
  noMatch: '无匹配结果',
  noRoles: '当前无可签人员',
  noGuardian: '监护人不可用，请由申请人更换监护人',
  changed: '内容已变更，请重新核对后再签',
  read: '读取失败，请重新读取。',
  saved: '已保存，但页面刷新失败，请重新读取。',
  unknown: '暂时无法确认是否已保存，请重新读取核对。',
  locked: '当前节点已提交或通过，安全措施只读。',
};

export function submissionRefused(items: string[]) {
  return `以下签字项无法提交，请核对：${items.join('；')}。`;
}

const people = [
  { id: 'maker', name: maker, unit },
  { id: 'worker', name: implementer, unit },
  { id: 'alternate', name: alternate, unit },
];

// The example permit binds its guardian to the selected applicant-side account.
export function candidates(roles: string[]) {
  return people
    .filter((person) => roles.some((role) => matchesPerson(role, person.name)))
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name, 'zh-CN') ||
        a.unit.localeCompare(b.unit, 'zh-CN') ||
        a.id.localeCompare(b.id),
    );
}

export function itemName(row: TicketMeasure, index: number) {
  const labels = row.signers.map(
    (roles, i) =>
      row.signerNames?.[i] ||
      (roles.includes('不限角色') ? '签字人' : roles.join('/')),
  );
  const label = labels[index];
  return labels.filter((other) => other === label).length > 1
    ? `${label}${labels.slice(0, index + 1).filter((other) => other === label).length}`
    : label;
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
) {
  return (
    !ticket.locked &&
    !ticket.hiddenGroups?.includes(row.group) &&
    row.applicability === '涉及' &&
    requiredFieldsFilled(row) &&
    !!row.signers[item] &&
    !validSignature(ticket, row.id, item) &&
    candidates(row.signers[item]).some((p) => p.name === person)
  );
}
