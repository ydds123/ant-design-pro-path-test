/**
 * 气体分析库的导入 / 导出。
 *
 * 导出：与列表同构的一张 xlsx——列就是列表列，判定依据写成人能读的 `4≤数值≤75 %VOL`，
 * 另加一张「说明」表写导出条件与字段口径（沿用人员定位看板那套导出约定）。
 * 导入：读同一张表，判定依据按导出格式反解，因此「导出 → 改 Excel → 导回」可以闭环。
 *
 * exceljs 体积不小：走动态 import，点按钮时才加载。
 */
import {
  DEFAULT_DETECTION_UNITS,
  DEFAULT_TOXIC_SOURCE,
  GAS_TYPE_LABEL,
} from './constants';
import type {
  DetectionUnitConfig,
  GasAnalysisItem,
  GasFilters,
  GasType,
  ToxicConfig,
} from './data.d';
import {
  buildGasSummary,
  CAS_NO_PATTERN,
  parseOxygenExpression,
  parseRangeExpression,
  parseToxicSummary,
  sortGasTypes,
} from './helpers';

const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const EMPTY_TEXT = '—';

/** 页面列宽 px → Excel 字符宽（11px 字体下约 ÷7），与看板导出保持一致 */
const pxToChars = (px: number) => Math.max(8, Math.round(px / 7));

export interface GasXlsxColumn {
  key: string;
  title: string;
  width: number;
  value: (item: GasAnalysisItem) => string;
}

/**
 * 导出列：与列表页一一对应，判定依据按判断区块拆开（富氧已并入氧气判断）。
 * 判定依据里的单位来自「检测单位配置」，因此列定义要按当前配置生成。
 */
export const buildGasXlsxColumns = (
  units: DetectionUnitConfig = DEFAULT_DETECTION_UNITS,
): GasXlsxColumn[] => [
  { key: 'name', title: '气体名称', width: 160, value: (item) => item.name },
  {
    key: 'casNo',
    title: 'CAS号',
    width: 120,
    value: (item) => item.casNo ?? '',
  },
  {
    key: 'types',
    title: '气体类型',
    width: 200,
    value: (item) =>
      sortGasTypes(item.types)
        .map((type) => GAS_TYPE_LABEL[type])
        .join('、'),
  },
  {
    key: 'combustible',
    title: '可燃判断',
    width: 180,
    value: (item) => summaryText(item, 'combustible', units),
  },
  {
    key: 'toxic',
    title: '有毒判断',
    width: 260,
    value: (item) => summaryText(item, 'toxic', units),
  },
  {
    key: 'oxygen',
    title: '氧气判断',
    width: 300,
    value: (item) => summaryText(item, 'oxygen', units),
  },
  {
    key: 'updatedAt',
    title: '最近更新时间',
    width: 150,
    value: (item) => item.updatedAt ?? '',
  },
];

/** 取某个判断区块在列表里的展示文案；没有该区块时输出「—」 */
const summaryText = (
  item: GasAnalysisItem,
  key: string,
  units: DetectionUnitConfig,
) =>
  buildGasSummary(item, units).find((line) => line.key === key)?.text ??
  EMPTY_TEXT;

/** exceljs 是 CJS：动态 import 后命名空间可能在 default 上 */
export type ExcelJsModule = typeof import('exceljs');

async function loadExcelJs(): Promise<ExcelJsModule> {
  const mod = (await import('exceljs')) as
    | (ExcelJsModule & { default?: ExcelJsModule })
    | undefined;
  return mod?.default ?? (mod as ExcelJsModule);
}

export interface GasXlsxOptions {
  filename: string;
  rows: GasAnalysisItem[];
  /** 导出条件，写成「标签：值」，放进「说明」工作表 */
  meta: string[];
  /** 检测单位配置：判定依据里的单位由它决定 */
  units?: DetectionUnitConfig;
}

/**
 * 组一份导出的工作簿（不落盘，方便单测直接断言表结构）。
 * ExcelJS 作为参数传入，生产走动态 import，单测直接注入。
 */
export function buildGasWorkbook(
  ExcelJS: ExcelJsModule,
  {
    rows,
    meta,
    units = DEFAULT_DETECTION_UNITS,
  }: Omit<GasXlsxOptions, 'filename'>,
) {
  const workbook = new ExcelJS.Workbook();
  const columns = buildGasXlsxColumns(units);

  const sheet = workbook.addWorksheet('气体分析库');
  sheet.columns = columns.map((column) => ({
    header: column.title,
    key: column.key,
    width: pxToChars(column.width),
  }));
  const header = sheet.getRow(1);
  header.font = { bold: true };
  header.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  rows.forEach((item) => {
    const values: Record<string, string> = {};
    columns.forEach((column) => {
      values[column.key] = column.value(item);
    });
    sheet.addRow(values).alignment = {
      horizontal: 'left',
      vertical: 'top',
      wrapText: true,
    };
  });
  if (rows.length > 0) {
    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: rows.length + 1, column: columns.length },
    };
  }

  const notes = workbook.addWorksheet('说明');
  notes.columns = [
    { header: '项目', key: 'label', width: 18 },
    { header: '内容', key: 'value', width: 72 },
  ];
  notes.getRow(1).font = { bold: true };
  meta.forEach((line) => {
    const at = line.indexOf('：');
    const added =
      at > 0
        ? notes.addRow({ label: line.slice(0, at), value: line.slice(at + 1) })
        : notes.addRow({ label: '', value: line });
    added.alignment = { horizontal: 'left', vertical: 'top', wrapText: true };
  });

  return workbook;
}

/** 组表并触发浏览器下载 */
export async function downloadGasXlsx({
  filename,
  ...opts
}: GasXlsxOptions): Promise<void> {
  const workbook = buildGasWorkbook(await loadExcelJs(), opts);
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

/** 读取上传的 xlsx，把第一张表转成「表头 → 值」的对象数组 */
export async function readGasWorkbook(
  file: File,
): Promise<Record<string, string>[]> {
  const ExcelJS = await loadExcelJs();
  const workbook = new ExcelJS.Workbook();
  const buffer = await file.arrayBuffer();
  await workbook.xlsx.load(buffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) {
    return [];
  }
  const headers: string[] = [];
  sheet.getRow(1).eachCell((cell, colNumber) => {
    headers[colNumber] = String(cell.value ?? '').trim();
  });
  const rows: Record<string, string>[] = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) {
      return;
    }
    const record: Record<string, string> = {};
    headers.forEach((title, colNumber) => {
      if (!title) {
        return;
      }
      const value = row.getCell(colNumber).value;
      record[title] =
        value === null || value === undefined ? '' : String(value).trim();
    });
    if (Object.values(record).some((value) => value !== '')) {
      rows.push(record);
    }
  });
  return rows;
}

const TYPE_ALIASES: Record<string, GasType> = {
  可燃: 'combustible',
  combustible: 'combustible',
  有毒: 'toxic',
  toxic: 'toxic',
  氧气: 'oxygen',
  oxygen: 'oxygen',
};

const splitTypes = (text: string) =>
  text.split(/[、,，/|;；\s]+/).filter(Boolean);

export interface GasImportResult {
  items: GasAnalysisItem[];
  /** 逐行问题，导入时提示用户 */
  errors: string[];
}

/**
 * 把导出的表格行反解成记录。
 * 「气体名称」和「CAS号」必填，其余判断配置列留空即视为没配置对应判断区块。
 * 判定依据文本里带的单位只作阅读说明：单位是全库配置，导入时忽略单元格里的单位，
 * 落库后统一使用「检测单位配置」的值。
 */
export const parseGasImportRows = (
  rows: Record<string, string>[],
  createId: () => string,
): GasImportResult => {
  const items: GasAnalysisItem[] = [];
  const errors: string[] = [];

  rows.forEach((row, index) => {
    const line = index + 2; // Excel 行号：表头占第 1 行
    const name = (row['气体名称'] ?? '').trim();
    if (!name) {
      errors.push(`第 ${line} 行：缺少气体名称`);
      return;
    }
    const casNo = (row['CAS号'] ?? row['CAS 号'] ?? '').trim();
    if (!casNo) {
      errors.push(`第 ${line} 行：缺少 CAS 号`);
      return;
    }
    if (!CAS_NO_PATTERN.test(casNo)) {
      errors.push(`第 ${line} 行：CAS 号格式形如 7783-06-4`);
      return;
    }

    const typeText = row['气体类型'] ?? '';
    const tokens = splitTypes(typeText);
    const types: GasType[] = [];
    tokens.forEach((token) => {
      const matched = TYPE_ALIASES[token];
      if (matched) {
        if (!types.includes(matched)) types.push(matched);
      }
    });

    const combustible = parseRangeExpression(row['可燃判断']);
    const oxygen = parseOxygenExpression(row['氧气判断']);
    const toxic = parseToxicSummary(row['有毒判断']);

    items.push({
      id: row['ID']?.trim() || createId(),
      name,
      casNo,
      types: sortGasTypes(types),
      combustible: combustible
        ? {
            lel: combustible.min,
            uel: combustible.max,
          }
        : undefined,
      oxygen: oxygen
        ? {
            min: oxygen.min,
            max: oxygen.max,
            enrichedMax: oxygen.enrichedMax,
          }
        : undefined,
      toxic: toxic
        ? {
            source: DEFAULT_TOXIC_SOURCE,
            limits: toxic.limits as ToxicConfig['limits'],
          }
        : undefined,
      updatedAt: row['最近更新时间'] ?? '',
    });
  });

  return { items, errors };
};

/** 导出条件说明：写清导的是什么、怎么回导 */
export const buildExportMeta = (
  filters: GasFilters,
  total: number,
  units: DetectionUnitConfig = DEFAULT_DETECTION_UNITS,
): string[] => [
  `导出时间：${new Date().toLocaleString('zh-CN', { hour12: false })}`,
  `气体名称 / CAS 号：${filters.keyword || '全部'}`,
  `气体类型：${
    filters.types.length > 0
      ? sortGasTypes(filters.types)
          .map((type) => GAS_TYPE_LABEL[type])
          .join('、')
      : '全部'
  }`,
  `导出行数：${total}`,
  `检测单位配置（全库共用）：可燃 ${units.combustible}、有毒 ${units.toxic}、氧气 ${units.oxygen}`,
  `判定依据写法：4≤数值≤75 ${units.combustible}；不包含边界时写作 4<数值<75；只有一侧时写作 4≤数值 或 数值≤75`,
  `氧气判断写法：常规区间（如 19.5≤数值≤21 ${units.oxygen}）后面可带富氧说明「（富氧环境 数值≤23.5 ${units.oxygen}）」，不写即不做富氧判定`,
  '导入说明：本文件可直接改完再导回，气体名称和 CAS 号必填；气体类型多选用「、」分隔（可燃 / 有毒 / 氧气）；判定依据文本里的单位只作说明，导入后统一使用「检测单位配置」的值',
];
