import {
  availableRoles,
  contentTypes,
  duplicateOf,
  textLength,
  ticketLevels,
} from '../measure-edit/data';
import type { Measure } from '../shared';
import { headers, type SheetIssue } from './data';

export type SheetGrid = { name: string; cells: string[][] };

const requiredHeaders = [
  headers.text,
  headers.content,
  headers.ticket,
  headers.firstSigner,
  headers.levels,
];
const standardHeaders = Object.values(headers) as string[];

function signerColumn(header: string) {
  return (
    header === headers.firstSigner ||
    /^签字人(?:[2-9]|[1-9]\d+)角色$/.test(header)
  );
}

function gridFor(rows: Measure[]) {
  const count = Math.max(2, ...rows.map((row) => row.signers.length));
  const extraSigners = Array.from(
    { length: count - 1 },
    (_, index) => `签字人${index + 2}角色`,
  );
  return [
    [
      ...standardHeaders.slice(0, 4),
      ...extraSigners,
      headers.levels,
      headers.group,
    ],
    ...rows.map((row) => [
      row.text,
      row.contentType || '文本',
      row.ticket,
      ...Array.from({ length: count }, (_, i) =>
        (row.signers[i] || []).join('\n'),
      ),
      row.levels.join('\n'),
      row.group,
    ]),
  ];
}

async function download(name: string, rows: Measure[]) {
  const xlsx = await import('xlsx');
  const cells = gridFor(rows);
  const sheet = xlsx.utils.aoa_to_sheet(cells);
  sheet['!cols'] = cells[0].map((_, i) => ({ wch: i === 0 ? 36 : 20 }));
  const workbook = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(workbook, sheet, '措施配置');
  xlsx.writeFile(workbook, name);
}

export const downloadTemplate = () => download('安全措施导入模板.xlsx', []);
export const exportMeasures = (rows: Measure[]) =>
  download('安全措施配置.xlsx', rows);

export async function readFile(file: File): Promise<SheetGrid[]> {
  if (!/\.xlsx?$/i.test(file.name)) throw new Error('format');
  const xlsx = await import('xlsx');
  const workbook = xlsx.read(await file.arrayBuffer(), { type: 'array' });
  return workbook.SheetNames.map((name) => ({
    name,
    cells: xlsx.utils.sheet_to_json<string[]>(workbook.Sheets[name], {
      header: 1,
      raw: false,
      defval: '',
      blankrows: true,
      range: 0,
    }),
  }));
}

export function exampleSheet(rows: Measure[]): SheetGrid[] {
  return [{ name: '措施配置', cells: gridFor(rows) }];
}

export function checkFile(sheets: SheetGrid[], existing: Measure[]) {
  const issues: SheetIssue[] = [];
  const candidates: Measure[] = [];
  for (const sheet of sheets) {
    const labels = (sheet.cells[0] || []).map((s) => String(s).trim());
    const missing = requiredHeaders.filter((h) => !labels.includes(h));
    const bad = labels.filter(
      (h, i) =>
        h &&
        ((!standardHeaders.includes(h) && !signerColumn(h)) ||
          labels.indexOf(h) !== i),
    );
    if (missing.length || bad.length) {
      issues.push({
        sheet: sheet.name,
        field: [...new Set([...missing, ...bad])].join('、'),
        reason: '表头异常',
      });
      continue;
    }
    const signerColumns = labels
      .map((label, index) => ({ label, index }))
      .filter(({ label }) => signerColumn(label));
    for (let i = 1; i < sheet.cells.length; i++) {
      const values = sheet.cells[i];
      if (!values.some((v) => String(v).trim())) continue;
      const get = (key: string) =>
        String(values[labels.indexOf(key)] ?? '').trim();
      const add = (field: string, reason: string) =>
        issues.push({ sheet: sheet.name, line: i + 1, field, reason });
      const text = String(values[labels.indexOf(headers.text)] ?? '');
      const contentType = get(headers.content);
      const ticket = get(headers.ticket);
      const levels = [
        ...new Set(
          get(headers.levels)
            .split(/[\r\n、]+/)
            .map((v) => v.trim())
            .filter(Boolean),
        ),
      ];
      const group = get(headers.group) || '未分组';
      if (!text.trim() || textLength(text) > 256)
        add(headers.text, text.trim() ? '超过 256 字' : '未填写措施内容');
      if (!contentTypes.includes(contentType))
        add(headers.content, '无法匹配内容类型');
      const allowed = Object.hasOwn(ticketLevels, ticket)
        ? ticketLevels[ticket]
        : [];
      if (!allowed.length) add(headers.ticket, '无法匹配有权管理的票种');
      if (!levels.length || levels.some((v) => !allowed.includes(v)))
        add(
          headers.levels,
          levels.length ? '等级不属于该票种' : '未填写适用作业等级',
        );
      const signers: string[][] = [];
      for (const { label, index } of signerColumns) {
        const roles = [
          ...new Set(
            String(values[index] ?? '')
              .split(/\r?\n/)
              .map((v) => v.trim())
              .filter(Boolean),
          ),
        ];
        if (!roles.length) continue;
        signers.push(roles);
        if (roles.includes('不限角色') && roles.length > 1)
          add(label, '不限角色须单独填写');
        if (roles.some((v) => v !== '不限角色' && !availableRoles.includes(v)))
          add(label, '无法匹配有效角色');
      }
      if (!signers.length) add(headers.firstSigner, '未填写签字人');
      const candidate: Measure = {
        id: crypto.randomUUID(),
        editable: true,
        ticket,
        group,
        text,
        contentType,
        levels,
        signers,
      };
      if (duplicateOf(candidate, existing)) add(headers.text, '与现有配置重复');
      if (duplicateOf(candidate, candidates))
        add(headers.text, '文件内配置重复');
      candidates.push(candidate);
    }
  }
  if (!issues.length && !candidates.length)
    issues.push({
      sheet: sheets[0]?.name || '措施配置',
      line: 2,
      field: headers.text,
      reason: '未填写措施内容',
    });
  return { issues, rows: issues.length ? [] : candidates };
}
