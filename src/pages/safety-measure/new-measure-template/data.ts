import { availableRoles, unlimited } from '../measure-edit/data';
import { loadDemo, saveDemo } from '../shared';

export const states = [
  '选择票种',
  '已配置',
  '未配置',
  '读取中',
  '读取失败',
  '签字项无效',
  '处理中',
  '结果未知',
  '保存后回读失败',
] as const;
export type TemplateScene = (typeof states)[number];

export interface Template {
  fields: { name: string; type: string; value: string }[];
  signers: { key: string; roles: string[] }[];
}

export function emptyTemplate(): Template {
  return { fields: [], signers: [{ key: 'item-a', roles: [] }] };
}

export function fixture(): Template {
  return {
    fields: [{ name: '灭火器数量', type: '单行文本', value: '' }],
    signers: [
      { key: 'item-a', roles: ['制定人'] },
      { key: 'item-b', roles: ['落实人'] },
    ],
  };
}

export function readTemplate(ticket: string): Template | null {
  return loadDemo<Template | null>(
    `template:${ticket}`,
    ticket === '动火作业' ? fixture() : null,
  );
}

export function saveTemplate(ticket: string, template: Template) {
  saveDemo(`template:${ticket}`, template);
}

export function invalidSigner(template: Template) {
  return template.signers.findIndex(
    ({ roles }) =>
      !roles.length ||
      roles.some(
        (role) =>
          !availableRoles.includes(role) &&
          (role !== unlimited || roles.length !== 1),
      ),
  );
}
