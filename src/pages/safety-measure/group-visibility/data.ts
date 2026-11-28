import { loadDemo, readRows, saveDemo, writeRows } from '../shared';

export const states = [
  '节点字段显隐',
  '默认可见',
  '明确隐藏',
  '恢复可见',
  '读取中',
  '读取失败',
  '处理中',
  '结果未知',
  '保存后回读失败',
] as const;
export type GroupScene = (typeof states)[number];

export const nodeName = '安全措施办理';
export const ticketName = '动火作业';

export interface NodeGroup {
  name: string;
  hidden: boolean;
  measures: { id: string; text: string }[];
}

const storageKey = 'node-groups:hot:handling';

export function getGroups(): NodeGroup[] {
  const hiddenNames = new Set(loadDemo<string[]>(storageKey, []));
  const groups: NodeGroup[] = [];
  for (const row of readRows().filter((item) => item.ticket === ticketName)) {
    const name = row.group || '未分组';
    let group = groups.find((item) => item.name === name);
    if (!group) {
      group = {
        name,
        hidden: hiddenNames.has(name),
        measures: [],
      };
      groups.push(group);
    }
    group.measures.push({ id: row.id, text: row.text });
  }
  return groups;
}

export function saveGroups(groups: NodeGroup[]) {
  saveDemo(
    storageKey,
    groups.filter((group) => group.hidden).map((group) => group.name),
  );
  const ids = groups.flatMap((group) =>
    group.measures.map((measure) => measure.id),
  );
  const rank = new Map(ids.map((id, index) => [id, index]));
  const rows = readRows();
  const positions = rows
    .map((row, index) => (rank.has(row.id) ? index : -1))
    .filter((index) => index >= 0);
  const sorted = positions
    .map((index) => rows[index])
    .sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
  if (
    positions.some((index, position) => rows[index].id !== sorted[position].id)
  ) {
    const updated = [...rows];
    positions.forEach((index, position) => {
      updated[index] = sorted[position];
    });
    writeRows(updated);
  }
}

export function initialGroups(scene: GroupScene) {
  return getGroups().map((group, index) => {
    if (scene === '明确隐藏') return { ...group, hidden: index === 1 };
    if (scene === '默认可见' || scene === '恢复可见')
      return { ...group, hidden: false };
    return group;
  });
}

export function shift<T>(list: T[], index: number, step: number): T[] {
  const copy = [...list];
  [copy[index], copy[index + step]] = [copy[index + step], copy[index]];
  return copy;
}
