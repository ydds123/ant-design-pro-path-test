import { contentKind } from '../measureContent';
import type { Measure } from '../shared';
import { headers } from './data';

function saveFile(url: string, name: string) {
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
}

export function downloadTemplate() {
  saveFile('/safety-measure/import-template.xlsx', '安全措施导入模板.xlsx');
}

function csvCell(value: string) {
  // Keep free-text cells literal when the CSV is opened in a spreadsheet.
  const literal = /^[\s]*[=+@-]/.test(value) ? `'${value}` : value;
  return `"${literal.replaceAll('"', '""')}"`;
}

export function exportMeasures(rows: Measure[]) {
  const signerCount = rows.reduce(
    (count, row) => Math.max(count, row.signers.length),
    2,
  );
  const signerHeaders = Array.from({ length: signerCount }, (_, index) =>
    index === 0 ? headers.firstSigner : `签字人${index + 1}角色`,
  );
  const cells = [
    [
      headers.text,
      '措施内容类型',
      headers.ticket,
      ...signerHeaders,
      headers.levels,
      headers.group,
    ],
    ...rows.map((row) => [
      row.text,
      contentKind(row.text),
      row.ticket,
      ...signerHeaders.map((_, i) => (row.signers[i] || []).join('\n')),
      row.levels.join('\n'),
      row.group,
    ]),
  ];
  const csv = cells.map((row) => row.map(csvCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(
    new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }),
  );
  saveFile(url, '安全措施配置.csv');
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
