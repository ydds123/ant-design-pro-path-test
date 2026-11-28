import { stopped, ticketLevels, unlimited } from '../measure-edit/data';
import {
  type ConfigField,
  invalidFieldRows,
  newField,
} from '../measure-edit/fieldRows';
import type { Ticket, TicketMeasure } from '../ticket';

export const states = [
  '选择分组',
  '手工配置签字人',
  '无可见分组',
  '分组读取失败',
  '签字角色失效',
  '打开后锁定',
  '处理中',
  '结果未知',
  '已保存回读失败',
] as const;
export type AddState = (typeof states)[number];
export const addTicketLevels: Record<string, string[]> = {
  ...ticketLevels,
  高处作业: ['一级', '二级'],
};
export const onsiteGroup = '现场新增措施';

export function signerDrafts(scene: AddState): ConfigField[] {
  const signer = (name: string, roles: string[]) => ({
    ...newField(),
    name,
    roles,
  });
  if (scene === '手工配置签字人')
    return [signer('制定人', [unlimited]), signer('落实人', ['监护人'])];
  if (scene === '签字角色失效') return [signer('确认人', [stopped])];
  return [signer('签字人', [unlimited])];
}

export function visibleGroups(ticket: Ticket) {
  return [...new Set(ticket.measures.map((m) => m.group))].filter(
    (group) => !ticket.hiddenGroups?.includes(group),
  );
}

export function manualMeasure(
  text: string,
  group: string,
  signers: ConfigField[],
  ticketType: string,
  level: string,
): TicketMeasure | undefined {
  if (
    !text.trim() ||
    !group ||
    !addTicketLevels[ticketType]?.includes(level) ||
    invalidFieldRows(signers)
  )
    return undefined;
  return {
    id: crypto.randomUUID(),
    ticketType,
    level,
    text,
    group,
    blank: '',
    applicability: '',
    signers: signers.map((signer) => [...signer.roles]),
    signerNames: signers.map((signer) => signer.name.trim()),
  };
}
