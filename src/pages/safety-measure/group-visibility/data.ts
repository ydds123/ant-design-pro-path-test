import { loadDemo, readRows, saveDemo } from '../shared';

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
}

export function initialGroups(scene: GroupScene) {
  return getGroups().map((group, index) => {
    if (scene === '明确隐藏') return { ...group, hidden: index === 1 };
    if (scene === '默认可见' || scene === '恢复可见')
      return { ...group, hidden: false };
    return group;
  });
}
