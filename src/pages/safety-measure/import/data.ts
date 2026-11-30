import {
  hasTicketLevels,
  queryTickets,
  ticketLevels,
} from '../config-list/data';
import { duplicateOf, textLength } from '../measure-edit/data';
import { defaultSignature, withConfigRows } from '../measure-edit/fieldRows';
import { contentKind } from '../measureContent';
import type { Measure } from '../shared';

export const states = [
  '选择文件',
  '已选文件',
  '文件格式错误',
  '表头错误',
  '逐行错误',
  '处理中',
  '导入成功',
  '读取失败',
  '结果未知',
  '已保存回读失败',
] as const;

export const demoFilename = '示例措施.xlsx';

export const headers = {
  ticket: '票种',
  levels: '作业级别',
  group: '分组',
  text: '措施内容',
} as const;

export const messages = {
  read: '读取失败，请重新读取。',
  saved: '已保存，但页面刷新失败，请重新读取。',
  unknown: '暂时无法确认是否已保存，请重新读取核对。',
  header: (columns: string) => `文件未导入，请检查表头：${columns}。`,
  row: (line: number, field: string, reason: string) =>
    `文件未导入。第 ${line} 行「${field}」：${reason}。`,
};

export type SheetIssue = {
  sheet: string;
  line?: number;
  field: string;
  reason: string;
};

export const demoHeaderIssue: SheetIssue = {
  sheet: '措施配置',
  field: headers.levels,
  reason: '缺少列',
};

type TemplateRow = Pick<Measure, 'ticket' | 'levels' | 'group' | 'text'>;
export const demoRows: TemplateRow[] = [
  {
    ticket: '动火作业',
    levels: ['二级'],
    group: '现场准备',
    text: '确认演示区隔离设施完整',
  },
  {
    ticket: '设备点检票',
    levels: [],
    group: '设备准备',
    text: '核对演示设备点检状态',
  },
];
const invalidRows: TemplateRow[] = [
  { ...demoRows[0], levels: [] },
  { ...demoRows[1], levels: ['一级'] },
];

export function checkImport(rows: TemplateRow[], existing: Measure[]) {
  const accepted: Measure[] = [];
  const issues: SheetIssue[] = [];
  for (const [index, draft] of rows.entries()) {
    const line = index + 2;
    const issue = (field: string, reason: string) =>
      issues.push({ sheet: '措施配置', line, field, reason });
    if (!queryTickets.includes(draft.ticket)) {
      issue(headers.ticket, '请选择有效票种');
      continue;
    }
    const withLevels = hasTicketLevels(draft.ticket);
    if (
      withLevels
        ? !draft.levels.length ||
          draft.levels.some(
            (level) => !ticketLevels[draft.ticket].includes(level),
          )
        : draft.levels.length > 0
    ) {
      issue(
        headers.levels,
        withLevels ? '请选择有效作业级别' : '该票种的作业级别须留空',
      );
      continue;
    }
    if (!draft.text.trim() || textLength(draft.text) > 256) {
      issue(headers.text, '请输入 1–256 个字符的措施内容');
      continue;
    }
    const record = withConfigRows(
      {
        ...draft,
        id: crypto.randomUUID(),
        group: draft.group.trim() || '未分组',
        signers: [],
        editable: true,
        contentType: contentKind(draft.text),
      },
      [defaultSignature()],
    );
    if (duplicateOf(record, [...existing, ...accepted])) {
      issue(headers.text, '与其他措施重复');
      continue;
    }
    accepted.push(record);
  }
  return { issues, accepted: issues.length ? [] : accepted };
}

export const demoRowIssues = checkImport(invalidRows, []).issues;
