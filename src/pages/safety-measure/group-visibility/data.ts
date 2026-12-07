import { loadDemo, readRows, saveDemo } from '../shared';

export const states = [
  '节点字段显隐',
  '默认可见',
  '明确隐藏',
  '恢复可见',
  '任务票',
  '读取中',
  '读取失败',
  '处理中',
  '结果未知',
  '保存后回读失败',
] as const;
export type GroupScene = (typeof states)[number];

export const nodeName = '安全措施办理';
export const singleTicket = '动火作业';
export const taskTickets = ['动火作业', '设备点检票'];

const storageKey = 'node-measures:hot:handling';
const legacyKey = 'node-groups:hot:handling';

export interface NodeMeasure {
  id: string;
  text: string;
  visible: boolean;
}
export interface NodeGroup {
  name: string;
  measures: NodeMeasure[];
}
export type GroupsByTicket = Record<string, NodeGroup[]>;

export function ticketsFor(scene: GroupScene) {
  return scene === '任务票' ? taskTickets : [singleTicket];
}

export function getGroups(ticket: string): NodeGroup[] {
  const hidden = new Set(loadDemo<string[]>(storageKey, []));
  const legacy = new Set(loadDemo<string[]>(legacyKey, []));
  const groups: NodeGroup[] = [];
  for (const row of readRows().filter((item) => item.ticket === ticket)) {
    const name = row.group || '未分组';
    let group = groups.find((item) => item.name === name);
    if (!group) {
      group = { name, measures: [] };
      groups.push(group);
    }
    group.measures.push({
      id: row.id,
      text: row.text,
      visible: !hidden.has(row.id) && !legacy.has(name),
    });
  }
  return groups;
}

export function loadGroups(tickets: string[]): GroupsByTicket {
  return Object.fromEntries(
    tickets.map((ticket) => [ticket, getGroups(ticket)]),
  );
}

export function saveGroups(groupsByTicket: GroupsByTicket) {
  const hidden = Object.values(groupsByTicket).flatMap((groups) =>
    groups.flatMap((group) =>
      group.measures
        .filter((measure) => !measure.visible)
        .map((measure) => measure.id),
    ),
  );
  saveDemo(storageKey, [...new Set(hidden)]);
  saveDemo(legacyKey, []);
}

export function initialGroups(scene: GroupScene): GroupsByTicket {
  const result = loadGroups(ticketsFor(scene));
  for (const groups of Object.values(result)) {
    if (scene === '默认可见' || scene === '恢复可见' || scene === '任务票') {
      for (const group of groups)
        for (const measure of group.measures) measure.visible = true;
    }
    if (scene === '明确隐藏') {
      groups.forEach((group, index) => {
        if (index === 1)
          for (const measure of group.measures) measure.visible = false;
      });
    }
  }
  return result;
}
