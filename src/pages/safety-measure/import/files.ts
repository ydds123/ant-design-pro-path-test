import { queryTickets, ticketLevels } from '../config-list/data';
import { signerSummary } from '../measure-edit/fieldRows';
import type { Measure } from '../shared';
import { headers, sheetNames } from './data';
import { makeWorkbook } from './workbook';

export const exportFilename = '安全措施配置.xlsx';
export const templateFilename = '安全措施导入模板.xlsx';

function saveFile(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function importTemplateWorkbook() {
  const levels = queryTickets.map((ticket) => ticketLevels[ticket] ?? []);
  const values = levels.flat();
  const optionRows = Array.from(
    { length: Math.max(queryTickets.length, values.length) },
    (_, index) => [queryTickets[index] ?? '', values[index] ?? ''],
  );
  const optionRef = `'${sheetNames.options}'!`;
  const names: Record<string, string> = {
    TicketChoices: `${optionRef}$A$2:$A$${queryTickets.length + 1}`,
    LevelChoicesEmpty: `${optionRef}$B$${values.length + 2}`,
  };
  let row = 2;
  levels.forEach((values, index) => {
    names[`LevelChoices${index + 1}`] = values.length
      ? `${optionRef}$B$${row}:$B$${row + values.length - 1}`
      : names.LevelChoicesEmpty;
    row += values.length;
  });
  const withLevels = queryTickets.find(
    (ticket) => ticketLevels[ticket]?.length,
  );
  const withoutLevels = queryTickets
    .filter((ticket) => !ticketLevels[ticket]?.length)
    .at(-1);
  const examples: string[][] = [];
  if (withLevels) {
    examples.push([
      withLevels,
      ticketLevels[withLevels].slice(0, 2).join(','),
      '演示准备',
      '核对演示围栏是否就位',
    ]);
  }
  if (withoutLevels) {
    examples.push([withoutLevels, '', '演示准备', '检查演示设备铭牌']);
  }
  return makeWorkbook(
    [
      {
        name: sheetNames.data,
        rows: [Object.values(headers), ...examples],
        widths: [19, 20, 20, 48],
        validations: [
          { range: 'A2:A1048576', source: 'TicketChoices' },
          {
            range: 'B2:B1048576',
            source:
              'INDIRECT(IFERROR("LevelChoices"&MATCH($A2,TicketChoices,0),"LevelChoicesEmpty"))',
            allowTyping: true,
          },
        ],
      },
      {
        name: sheetNames.instructions,
        rows: [
          ['字段', '填写说明'],
          ['第一行', '保留表头，从第二行开始填写。模板随附的是演示示例。'],
          ['票种', '从下拉列表内选择票种。'],
          [
            '作业级别',
            '选择票种后可下拉选一个等级；多个等级用英文逗号隔开。无等级票留空。',
          ],
          ['分组', '可留空，系统归入未分组。'],
          ['措施内容', '填写正文，最多 256 字。Excel 填空位写法待确认。'],
          ['更新选项', '以导入时的可选项为准。选项失效时重新下载模板。'],
        ],
        widths: [18, 70],
      },
      {
        name: sheetNames.options,
        rows: [['票种', '作业级别'], ...optionRows],
        hidden: true,
      },
    ],
    names,
  );
}

export function downloadTemplate() {
  saveFile(importTemplateWorkbook(), templateFilename);
}

export function configurationWorkbook(rows: Measure[]) {
  return makeWorkbook([
    {
      name: sheetNames.data,
      rows: [
        [...Object.values(headers), '签字人'],
        ...rows.map((row) => [
          row.ticket,
          row.levels.join('、') || '-',
          row.group || '未分组',
          row.text,
          signerSummary(row),
        ]),
      ],
      widths: [19, 20, 20, 48, 45],
    },
  ]);
}

export function exportMeasures(rows: Measure[]) {
  if (rows.length) saveFile(configurationWorkbook(rows), exportFilename);
}
