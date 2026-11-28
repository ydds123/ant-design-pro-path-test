/**
 * 明细导出（Excel）。
 *
 * 为什么不是 CSV：CSV 只是一段文本，**列宽 / 冻结首行 / 自动筛选 / 单元格类型**全都带不出去，
 * 打开后必然要手工「自动调整列宽 + 分列 + 把时长转成数字」，而且条件说明顶在数据前面，
 * 把表头挤到了第 14 行——那个文件「打开就能看」是做不到的。这里写 xlsx：
 *   · 数据放「报警明细 / 人员快照」工作表，**第一行就是表头**；
 *   · 条件说明另起「说明」工作表（原来是 11 行。挪走之后数据区是干净的一张表，能直接筛选、透视）；
 *   · 列宽沿用页面表格那套（px → Excel 字符宽）；
 *   · 时间戳写成**真日期**，处理时长另给一列**可计算的分钟数**；
 *   · 冻结首行 + 表头自动筛选；
 *   · 单元格一律左对齐 + 自动换行：内容比列宽长就折行（行长不清、不压到隔壁列），
 *     不用手工「自动调整列宽」也能直接读。
 *
 * exceljs 体积不小，走**动态 import**：不打进首屏包，点导出时才加载。
 */
import type { DetailColumn } from './detail';

/** 这几列是时间戳：写进 Excel 要是真日期，否则只能当文本排序 */
const DATE_KEYS = new Set([
  'time',
  'confirmTime',
  'handleTime',
  'autoClear',
  'updated',
]);
/** 这几列是数值：写进去要是数字（能求和/平均），不是字符串 */
const NUMBER_KEYS = new Set(['handleMinutes']);

const DATE_FORMAT = 'yyyy-mm-dd hh:mm:ss';
const NUMBER_FORMAT = '0.0';
/**
 * 单元格默认对齐：左对齐 + 自动换行。
 * 数字也一并左对齐（Excel 默认把数字靠右），整张表从头到尾一个起点才扫得顺；
 * 垂直靠上是为了折行后第一行仍与左侧列对齐。
 */
const DATA_ALIGNMENT = {
  horizontal: 'left',
  vertical: 'top',
  wrapText: true,
} as const;
/** 表头同样左对齐、允许折行（列宽不够时表头也别被切掉），垂直居中更好读 */
const HEADER_ALIGNMENT = {
  horizontal: 'left',
  vertical: 'middle',
  wrapText: true,
} as const;
const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** 页面列宽是 px，Excel 列宽是「默认字体下的字符数」：11px 字体下约 ÷7，兜底 8 */
const pxToChars = (px: number) => Math.max(8, Math.round(px / 7));

/**
 * `2026-09-17 23:48:52` → 墙上时间不变的 Date。
 *
 * **必须用 Date.UTC 构造**：Excel 的日期序列号是时区无关的，exceljs 又按毫秒时间线换算，
 * 直接 `new Date('2026-09-17T23:48:52')`（按本机时区解析）写进去会变成 15:48:52。
 */
function toExcelDate(value: string): Date | null {
  const matched = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(
    value,
  );
  if (!matched) return null;
  const [, y, mo, d, h, mi, s] = matched.map(Number);
  return new Date(Date.UTC(y, mo - 1, d, h, mi, s));
}

/** 单元格取值：时间列转 Date、数值列转 number，其余原样（「—」保持文本） */
function cellValue<T>(column: DetailColumn<T>, row: T): string | number | Date {
  const raw = column.value(row);
  if (DATE_KEYS.has(column.key)) return toExcelDate(raw) ?? raw;
  if (NUMBER_KEYS.has(column.key)) {
    const num = Number(raw);
    return Number.isFinite(num) ? num : raw;
  }
  return raw;
}

/** exceljs 是 CJS：动态 import 后命名空间可能在 default 上，两种形态都兜一下 */
export type ExcelJsModule = typeof import('exceljs');

async function loadExcelJs(): Promise<ExcelJsModule> {
  const mod = (await import('exceljs')) as
    | (ExcelJsModule & { default?: ExcelJsModule })
    | undefined;
  return mod?.default ?? (mod as ExcelJsModule);
}

export interface DetailXlsxOptions<T> {
  filename: string;
  /** 数据工作表名，如「报警明细」「人员快照」 */
  sheetName: string;
  columns: DetailColumn<T>[];
  rows: T[];
  /** 条件说明，写成「标签：值」；拆两列放进「说明」工作表 */
  meta: string[];
}

/**
 * 组一份导出的工作簿（不落盘，方便单测直接断言表结构）。
 * 两张表：`sheetName` 放数据、「说明」放条件。
 *
 * exceljs 作为参数传进来（而不是在这里 import）：生产由 `downloadDetailXlsx` 动态加载，
 * 单测直接把它传进来——jest 是 CJS 环境，模块内的动态 import 会报
 * 「dynamic import callback was invoked without --experimental-vm-modules」。
 */
export function buildDetailWorkbook<T>(
  ExcelJS: ExcelJsModule,
  { sheetName, columns, rows, meta }: Omit<DetailXlsxOptions<T>, 'filename'>,
) {
  const workbook = new ExcelJS.Workbook();

  const sheet = workbook.addWorksheet(sheetName);
  sheet.columns = columns.map((column) => ({
    header: column.title,
    key: column.key,
    // 列宽兜底 14 字符：没声明宽度的列（理论上不该有）也不至于挤成一坨
    width: pxToChars(column.width ?? 100),
  }));
  const header = sheet.getRow(1);
  header.font = { bold: true };
  header.alignment = HEADER_ALIGNMENT;
  // 冻结首行：表头一直在，往下翻不会忘了哪列是什么
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  for (const row of rows) {
    const values: Record<string, unknown> = {};
    for (const column of columns) values[column.key] = cellValue(column, row);
    sheet.addRow(values).alignment = DATA_ALIGNMENT;
  }
  if (rows.length > 0) {
    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: rows.length + 1, column: columns.length },
    };
  }
  columns.forEach((column, index) => {
    const target = sheet.getColumn(index + 1);
    if (DATE_KEYS.has(column.key)) target.numFmt = DATE_FORMAT;
    else if (NUMBER_KEYS.has(column.key)) target.numFmt = NUMBER_FORMAT;
  });

  const notes = workbook.addWorksheet('说明');
  notes.columns = [
    { header: '项目', key: 'label', width: 18 },
    { header: '内容', key: 'value', width: 72 },
  ];
  const notesHeader = notes.getRow(1);
  notesHeader.font = { bold: true };
  notesHeader.alignment = HEADER_ALIGNMENT;
  for (const line of meta) {
    const at = line.indexOf('：');
    const added =
      at > 0
        ? notes.addRow({ label: line.slice(0, at), value: line.slice(at + 1) })
        : notes.addRow({ label: '', value: line });
    added.alignment = DATA_ALIGNMENT;
  }

  return workbook;
}

/** 组表并触发浏览器下载 */
export async function downloadDetailXlsx<T>({
  filename,
  ...opts
}: DetailXlsxOptions<T>): Promise<void> {
  const workbook = buildDetailWorkbook(await loadExcelJs(), opts);
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: XLSX_MIME });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
