/**
 * 单据编号（PRD 5.2）：拼接预览与配置校验。
 * 正式取号由 T12 复用本文件的 formatSerialNo。
 */
import type { ID, SerialNoField } from '../types';
import { normalizeSingleLine } from './valueRules';

export type SerialVar = 'Y' | 'M' | 'D' | 'SEQ';

/** 变量固定顺序：年 → 月 → 日 → 序列号。 */
export const SERIAL_VARS: SerialVar[] = ['Y', 'M', 'D', 'SEQ'];

/** PRD 5.2：前后缀选填，填写时各限 1–32 字符。 */
export const SERIAL_TEXT_MAX = 32;

export interface SerialNoConfig {
  prefix: string;
  suffix: string;
  vars: SerialVar[];
}

export interface SerialNoDate {
  year: number;
  month: number;
  day: number;
}

/**
 * 所选日期变量组成的周期片段（PRD 5.2）：按 年 → 月 → 日 顺序拼接。
 * ['Y','M','D'] → '20261124'；['M'] → '11'；['Y'] → '2026'；无日期变量 → ''。
 */
export function serialPeriod(
  vars: SerialNoField['vars'],
  date: SerialNoDate,
): string {
  const parts: string[] = [];
  if (vars.includes('Y')) {
    parts.push(String(date.year));
  }
  if (vars.includes('M')) {
    parts.push(pad(date.month, 2));
  }
  if (vars.includes('D')) {
    parts.push(pad(date.day, 2));
  }
  return parts.join('');
}

/** 单据编号计数键，存在 DemoState.serialCounters。 */
export function serialCounterKey(
  ledgerId: ID,
  fieldId: ID,
  period: string,
): string {
  return `${ledgerId}:${fieldId}:${period}`;
}

function pad(value: number, length: number): string {
  return String(value).padStart(length, '0');
}

/**
 * 变量固定按 年 → 月 → 日 → 序列号 的顺序拼接，与勾选顺序无关；前后缀为空时跳过。
 * 序列号补足 3 位。
 */
export function formatSerialNo(
  cfg: SerialNoConfig,
  date: SerialNoDate,
  seq: number,
): string {
  const parts: string[] = [];
  if (cfg.vars.includes('Y')) {
    parts.push(String(date.year));
  }
  if (cfg.vars.includes('M')) {
    parts.push(pad(date.month, 2));
  }
  if (cfg.vars.includes('D')) {
    parts.push(pad(date.day, 2));
  }
  if (cfg.vars.includes('SEQ')) {
    parts.push(pad(seq, 3));
  }
  return `${cfg.prefix}${parts.join('')}${cfg.suffix}`;
}

/** 5.2 保存草稿的两条校验，返回 { prefix?, suffix?, vars? } 错误文案。 */
export function validateSerialNoConfig(cfg: {
  prefix: string;
  suffix: string;
  vars: string[];
}): Partial<Record<'prefix' | 'suffix' | 'vars', string>> {
  const errors: Partial<Record<'prefix' | 'suffix' | 'vars', string>> = {};
  if (normalizeSingleLine(cfg.prefix).length > SERIAL_TEXT_MAX) {
    errors.prefix = '前缀可留空，填写时限 1 至 32 个字符';
  }
  if (normalizeSingleLine(cfg.suffix).length > SERIAL_TEXT_MAX) {
    errors.suffix = '后缀可留空，填写时限 1 至 32 个字符';
  }
  const hasSerial = cfg.vars.includes('SEQ');
  const hasDate =
    cfg.vars.includes('Y') || cfg.vars.includes('M') || cfg.vars.includes('D');
  if (!hasSerial || !hasDate) {
    errors.vars = '请保留序列号并至少选择一个日期变量';
  }
  return errors;
}
