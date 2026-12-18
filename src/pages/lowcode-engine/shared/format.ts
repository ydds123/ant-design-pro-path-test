import type { AttachmentValue, DateTimeStr, FieldValue } from '../engine/types';

/** 空值占位符（PRD 2.6「显示『—』」）。 */
export const DASH = '—';

/** 多个附件文件名之间的分隔符（用户 12-18 反馈：逗号分隔）。 */
export const ATTACHMENT_NAME_SEPARATOR = ', ';

function missing(value: string | null | undefined): boolean {
  return value === null || value === undefined || value === '';
}

/** YYYY-MM-DD */
export function fmtDate(value: DateTimeStr | null | undefined): string {
  return missing(value) ? DASH : String(value).slice(0, 10);
}

/** YYYY-MM-DD HH:mm（PRD 2.5 的日期时间展示精度） */
export function fmtDateTime(value: DateTimeStr | null | undefined): string {
  return missing(value) ? DASH : String(value).slice(0, 16);
}

/** YYYY-MM-DD HH:mm:ss（发布等需要到秒的位置） */
export function fmtDateTimeSec(value: DateTimeStr | null | undefined): string {
  return missing(value) ? DASH : String(value).slice(0, 19);
}

/** 版本标签：3 → V3；0 / null / undefined → — */
export function versionLabel(version: number | null | undefined): string {
  return version ? `V${version}` : DASH;
}

/** 附件值中的文件名列表（只取结构合法的项）。 */
export function attachmentFileNames(value: FieldValue | undefined): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const names: string[] = [];
  for (const item of value) {
    if (
      typeof item === 'object' &&
      item !== null &&
      'fileName' in item &&
      typeof (item as AttachmentValue).fileName === 'string'
    ) {
      const name = (item as AttachmentValue).fileName;
      if (name.length > 0) {
        names.push(name);
      }
    }
  }
  return names;
}

/** 附件列展示文本：文件名以逗号分隔，空值返回「—」。 */
export function formatAttachmentNames(value: FieldValue | undefined): string {
  const names = attachmentFileNames(value);
  return names.length > 0 ? names.join(ATTACHMENT_NAME_SEPARATOR) : DASH;
}

/**
 * 附件按文件名包含关键字匹配（用户 12-18：附件筛选为文件名包含）。
 * 纯函数，供服务端 queryRecords 规则与测试复用。
 */
export function attachmentMatchesKeyword(
  value: FieldValue | undefined,
  keyword: string,
): boolean {
  const trimmed = keyword.trim();
  if (trimmed.length === 0) {
    return true;
  }
  return attachmentFileNames(value).some((name) => name.includes(trimmed));
}

/** 表格列宽计算输入：`fixed` 为真表示固定列，不参与最后一列自适应填满。 */
export interface TableColumnWidth {
  key: string;
  width: number;
  fixed?: boolean;
}

export interface TableLayout {
  /** 横向滚动区宽度（px）：列宽合计，或容器宽度（列宽合计不足时） */
  scrollWidth: number;
  /** 按列 key 给出最终列宽 */
  widths: Record<string, number>;
}

export const DEFAULT_TABLE_COLUMN_WIDTH = 160;

function normalizedColumnWidth(width: number): number {
  return Number.isFinite(width) && width > 0
    ? width
    : DEFAULT_TABLE_COLUMN_WIDTH;
}

/**
 * 表格横向滚动宽度与最后一列自适应（用户 12-18 图 16 截断问题）：
 * - 列宽合计不足表格宽度时，最后一个非固定列撑满剩余宽度；
 * - 列宽合计超出时，滚动区宽度严格等于列宽合计，避免最右侧列被截断。
 */
export function computeTableLayout(
  columns: readonly TableColumnWidth[],
  containerWidth: number,
): TableLayout {
  const widths: Record<string, number> = {};
  let total = 0;
  let flexibleKey: string | null = null;
  for (const column of columns) {
    const width = normalizedColumnWidth(column.width);
    widths[column.key] = width;
    total += width;
    if (!column.fixed) {
      flexibleKey = column.key;
    }
  }
  if (
    containerWidth > total &&
    flexibleKey !== null &&
    widths[flexibleKey] !== undefined
  ) {
    widths[flexibleKey] = widths[flexibleKey] + (containerWidth - total);
    return { widths, scrollWidth: containerWidth };
  }
  return { widths, scrollWidth: total };
}
