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
export const sheetNames = {
  data: '措施配置',
  instructions: '填写说明',
  options: '下拉选项',
} as const;

type Field = keyof typeof headers;
type TemplateRow = Record<Field, string | number>;
export type SheetIssue = {
  sheet: string;
  line: number;
  field: (typeof headers)[Field];
  value?: string;
  reason: string;
  next: string;
};

export const messages = {
  read: '读取失败，请重新读取。',
  saved: '已保存，但页面刷新失败，请重新读取。',
  unknown: '暂时无法确认是否已保存，请重新读取核对。',
  issue: ({ line, field, value, reason, next }: SheetIssue) =>
    '第' +
    line +
    '行' +
    field +
    (value === undefined ? '' : `“${value}”`) +
    reason +
    '，' +
    next +
    '。',
};

export const demoHeaderIssue: SheetIssue = {
  sheet: sheetNames.data,
  line: 1,
  field: headers.levels,
  reason: '缺少对应列',
  next: '请下载最新模板后重新导入',
};

export const demoRows: TemplateRow[] = [
  {
    ticket: '动火作业',
    levels: '二级',
    group: '现场准备',
    text: '确认演示区隔离设施完整',
  },
  {
    ticket: '设备点检票',
    levels: '',
    group: '设备准备',
    text: '核对演示设备点检状态',
  },
];

const invalidRows: TemplateRow[] = [
  { ...demoRows[0], ticket: '停用演示票', text: '' },
  { ...demoRows[1], levels: '一级' },
];

const allLevels = new Set(Object.values(ticketLevels).flat());
const refreshTemplate = '请下载最新模板并重新选择后导入';
const replaceFile = '请修改后重新导入';

function firstIssues(row: TemplateRow, line: number) {
  const failures = new Map<Field, SheetIssue>();
  const add = (
    key: Field,
    reason: string,
    next = replaceFile,
    value?: string,
  ) => {
    if (!failures.has(key)) {
      failures.set(key, {
        sheet: sheetNames.data,
        line,
        field: headers[key],
        value,
        reason,
        next,
      });
    }
  };
  const { ticket, group, levels, text } = row;
  const ticketName = typeof ticket === 'string' ? ticket.trim() : '';
  const knownTicket = queryTickets.includes(ticketName);
  const withLevels = knownTicket && hasTicketLevels(ticketName);
  const withoutLevels = knownTicket && !withLevels;
  const levelNames =
    typeof levels === 'string' && levels.trim()
      ? levels.split(',').map((value) => value.trim())
      : [];

  if (typeof ticket === 'string' && !ticketName) add('ticket', '未填写');
  if (withLevels && typeof levels === 'string' && !levels.trim()) {
    add('levels', '未填写');
  }
  if (typeof text === 'string' && !text.trim()) add('text', '未填写');

  for (const key of Object.keys(headers) as Field[]) {
    if ((key !== 'levels' || !withoutLevels) && typeof row[key] !== 'string')
      add(key, '不是文本格式', replaceFile, String(row[key]));
  }
  if (typeof text === 'string' && textLength(text) > 256)
    add('text', '超过256字');
  if (
    !withoutLevels &&
    typeof levels === 'string' &&
    (levels.includes('，') || levelNames.some((value) => !value))
  ) {
    add('levels', '格式有误', '请用英文逗号分隔有效等级后重新导入', levels);
  }

  if (ticketName && !knownTicket) {
    add('ticket', '未在当前可选内容中找到', refreshTemplate, ticketName);
  }
  if (withLevels && levelNames.some((value) => !allLevels.has(value))) {
    add('levels', '未在当前可选内容中找到', refreshTemplate, String(levels));
  }
  if (withoutLevels && String(levels).trim()) {
    add(
      'levels',
      '与所选票种不符',
      '请将该单元格留空后重新导入',
      String(levels),
    );
  }
  if (
    withLevels &&
    levelNames.some((value) => !ticketLevels[ticketName].includes(value))
  ) {
    add('levels', '与所选票种不匹配', refreshTemplate, String(levels));
  }

  return {
    failures: [...failures.values()],
    value: {
      ticket: ticketName,
      levels: [...new Set(levelNames)],
      text: String(text),
      group: String(group).trim() || '未分组',
    },
  };
}

export function checkImport(rows: TemplateRow[], existing: Measure[]) {
  const accepted: Measure[] = [];
  const issues: SheetIssue[] = [];
  for (const [index, draft] of rows.entries()) {
    const line = index + 2;
    const { failures, value } = firstIssues(draft, line);
    if (failures.length) {
      issues.push(...failures);
      continue;
    }
    const record = withConfigRows(
      {
        ...value,
        id: crypto.randomUUID(),
        signers: [],
        editable: true,
        contentType: contentKind(value.text),
      },
      [defaultSignature()],
    );
    if (duplicateOf(record, [...existing, ...accepted])) {
      issues.push({
        sheet: sheetNames.data,
        line,
        field: headers.text,
        reason: '与其他措施重复',
        next: '请核对适用范围和正文后重新导入',
      });
      continue;
    }
    accepted.push(record);
  }
  return { issues, accepted: issues.length ? [] : accepted };
}

export const demoRowIssues = checkImport(invalidRows, []).issues;
