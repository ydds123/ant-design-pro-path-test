import type { DateTimeStr } from '../engine/types';

/** 空值占位符（PRD 2.6「显示『—』」）。 */
export const DASH = '—';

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
