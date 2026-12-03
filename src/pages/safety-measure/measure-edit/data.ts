import { hasTicketLevels } from '../config-list/data';
import type { Measure } from '../shared';

export { ticketLevels } from '../config-list/data';

export const states = [
  '新建',
  '无作业级别',
  '编辑回显',
  '失效角色',
  '最后一项',
  '重复配置',
  '存量重复',
  '资格未选',
  '超长正文',
  '读取失败',
  '处理中',
  '保存结果未知',
  '已保存回读失败',
] as const;

export const availableRoles = ['制定人', '落实人', '巡检员', '车间班长'];
export const unlimited = '不限角色';
export const stopped = '制定人（已停用）';

export const options = (values: string[]) =>
  values.map((value) => ({ label: value, value }));

export function sameRoles(a: string[], b: string[]) {
  const roles = new Set(a);
  return roles.size === new Set(b).size && b.every((r) => roles.has(r));
}

const groupValue = (row: Measure) => row.group || '未分组';

export function duplicateOf(candidate: Measure, rows: Measure[]) {
  return rows.find(
    (row) =>
      row.id !== candidate.id &&
      row.ticket === candidate.ticket &&
      groupValue(row) === groupValue(candidate) &&
      row.text === candidate.text &&
      (!hasTicketLevels(candidate.ticket) ||
        row.levels.some((level) => candidate.levels.includes(level))),
  );
}

export function sameDuplicateKey(a: Measure, b: Measure) {
  return (
    a.ticket === b.ticket &&
    groupValue(a) === groupValue(b) &&
    a.text === b.text &&
    (!hasTicketLevels(a.ticket) || sameRoles(a.levels, b.levels))
  );
}

export function textLength(text: string) {
  return Array.from(text.replace(/\r\n?/g, '\n').replace(/^ +| +$/g, ''))
    .length;
}

export function roleError(row: Measure) {
  if (row.signers.some((roles) => roles.includes(stopped))) {
    return '该角色已不可用，请重新选择或移除后保存。';
  }
  if (!row.signers.length) return '至少保留一行人员签字。';
  const bad = row.signers.findIndex(
    (roles) =>
      !roles.length ||
      (roles.includes(unlimited) && roles.length > 1) ||
      roles.some(
        (role) => role !== unlimited && !availableRoles.includes(role),
      ),
  );
  if (bad >= 0 || !row.signers.length) {
    return `措施「${row.text}」的签字项「${bad < 0 ? 1 : bad + 1}」配置无效，请至少保留一个合格的签字人配置。`;
  }
  return '';
}

export function duplicateMessage(row: Measure) {
  const scope = hasTicketLevels(row.ticket)
    ? [row.ticket, row.levels.join('、')]
    : [row.ticket];
  return `与已有措施重复：${[...scope, groupValue(row), row.text].join('、')}。请核对后保存。`;
}

export const feedback = {
  read: '读取失败，请重新读取。',
  unknown: '暂时无法确认是否已保存，请重新读取核对。',
  saved: '已保存，但页面刷新失败，请重新读取。',
  length: '措施内容超过 256 字，请修改。',
  invalid: '措施配置异常，请联系配置人员核对。',
};
