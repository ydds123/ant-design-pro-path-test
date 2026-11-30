import { blankValues } from '../measureContent';
import { loadDemo, saveDemo } from '../shared';
import {
  changeMeasure,
  demoTicket,
  isLocked,
  type Ticket,
  type TicketMeasure,
} from '../ticket';

export const states = [
  '待确认',
  '待签示例',
  '跨日续填',
  '涉及与不涉及',
  '签字项适用范围',
  '确认中',
  '已完成只读',
  '自定义无等级票',
  '零匹配',
  '分组全隐藏',
  '配置异常',
  '并发修改',
  '读取失败',
  '结果未知',
  '已保存回读失败',
] as const;
export type HandlingState = (typeof states)[number];

const editsKey = 'handling-unsaved';
type Draft = { before: TicketMeasure; after: TicketMeasure };
const drafts = () => loadDemo<Record<string, Draft>>(editsKey, {});

function contentOf(row: TicketMeasure) {
  return JSON.stringify([
    row.text,
    blankValues(row),
    row.applicability,
    row.fields ?? [],
  ]);
}

export function stageDraft(base: TicketMeasure, row: TicketMeasure) {
  const pending = drafts();
  const before = pending[row.id]?.before || base;
  if (contentOf(row) === contentOf(before)) delete pending[row.id];
  else pending[row.id] = { before, after: row };
  saveDemo(editsKey, pending);
}

export function discardDrafts(ids?: readonly string[]) {
  if (!ids) {
    saveDemo(editsKey, {});
    return;
  }
  const pending = drafts();
  for (const id of ids) delete pending[id];
  saveDemo(editsKey, pending);
}

export function draftConflict(ticket: Ticket, ids: string[]) {
  const pending = drafts();
  return ids.some((id) => {
    const row = ticket.measures.find((m) => m.id === id);
    return (
      pending[id] && (!row || contentOf(row) !== contentOf(pending[id].before))
    );
  });
}

function applyDrafts(ticket: Ticket, selected?: readonly string[]) {
  if (isLocked(ticket)) return ticket;
  const pending = drafts();
  return ticket.measures.reduce((result, row) => {
    const edit = pending[row.id];
    if (!edit || (selected && !selected.includes(row.id))) return result;
    return changeMeasure(
      result,
      {
        ...row,
        text: row.text,
        blank: edit.after.blank,
        extraBlanks: edit.after.extraBlanks,
        applicability: edit.after.applicability,
        fields: edit.after.fields,
      },
      { applyingDrafts: true },
    );
  }, ticket);
}

export function workingTicket(ticket: Ticket, ids?: readonly string[]) {
  return applyDrafts(ticket, ids);
}

export function commitDrafts(ticket: Ticket, ids: string[]) {
  const next = applyDrafts(ticket, ids);
  const pending = drafts();
  for (const id of ids) delete pending[id];
  saveDemo(editsKey, pending);
  return next;
}

export function handlingFixture(scene: HandlingState): Ticket {
  if (scene === '已完成只读') return demoTicket('complete');
  if (scene === '签字项适用范围') {
    const ticket = demoTicket('ready');
    ticket.measures = [
      {
        ...ticket.measures[0],
        signers: [['不限角色'], ['制定人', '车间班长'], ['车间班长']],
        signerNames: ['确认人', '制定人', '不涉及说明人'],
        signerApplicabilities: [['涉及', '不涉及'], ['涉及'], ['不涉及']],
      },
    ];
    return ticket;
  }
  if (scene === '自定义无等级票')
    return {
      ...demoTicket('empty'),
      ticketType: '设备点检票',
      level: '',
      measures: [
        {
          id: 'custom-A',
          group: '现场准备',
          text: '核对设备点检标识',
          signers: [['不限角色']],
          signerNames: ['确认人'],
          blank: '',
          applicability: '',
        },
      ],
    };
  if (scene === '确认中') return demoTicket('partial');
  const ticket = demoTicket(scene === '待确认' ? 'empty' : 'ready');
  if (scene === '零匹配') return { ...ticket, measures: [], audit: [] };
  if (scene === '分组全隐藏')
    return {
      ...ticket,
      hiddenGroups: [...new Set(ticket.measures.map((m) => m.group))],
    };
  if (scene === '配置异常') ticket.measures[0].signers = [];
  if (scene === '涉及与不涉及') ticket.measures[1].applicability = '不涉及';
  if (scene === '跨日续填') ticket.measures[1].blank = '2';
  if (scene === '并发修改') {
    const row = ticket.measures[1];
    row.blank = '2';
    stageDraft({ ...row, blank: '1' }, { ...row, blank: '3' });
  }
  return ticket;
}
