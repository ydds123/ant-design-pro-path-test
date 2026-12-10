/**
 * 通用输入规则（PRD 2.5）：文本规范化、字符计数与数值检查。
 * 纯函数，配置端属性面板与运行端表单校验共用。
 */

/** 单行文本：去掉首尾空白，保留中间空格。 */
export function normalizeSingleLine(s: string): string {
  return s.trim();
}

/** 多行文本：去掉首尾空白及首尾空行，保留中间空格与换行。 */
export function normalizeMultiLine(s: string): string {
  return s.replace(/\r\n?/g, '\n').trim();
}

/** 按 Unicode 字符计数（Array.from），换行计 1 个字符。 */
export function countChars(s: string): number {
  return Array.from(s).length;
}

export interface NumberRule {
  /** 整数位数上限（负号和小数点不计入） */
  intDigits: number;
  /** 开启后允许 0–2 位小数 */
  allowDecimal: boolean;
  allowNegative: boolean;
}

export type NumberErrorKind = 'intDigits' | 'decimal' | 'negative';

export interface NumberCheckError {
  kind: NumberErrorKind;
  message: string;
}

/**
 * 数值检查：依次检查整数部分位数 → 小数位 → 负数，返回第一条错误或 null。
 * 小数位按 value 的十进制字符串计算，不做浮点乘除，避免 0.1 + 0.2 这类误差。
 */
export function checkNumberValue(
  value: number,
  rule: NumberRule,
): NumberCheckError | null {
  const text = Math.abs(value).toString();
  const [intPart = '0', fracPart = ''] = text.split('.');
  if (intPart.length > rule.intDigits) {
    return {
      kind: 'intDigits',
      message: `整数部分最多 ${rule.intDigits} 位`,
    };
  }
  if (fracPart.length > 0) {
    if (!rule.allowDecimal) {
      return { kind: 'decimal', message: '不允许小数' };
    }
    if (fracPart.length > 2) {
      return { kind: 'decimal', message: '最多 2 位小数' };
    }
  }
  if (!rule.allowNegative && value < 0) {
    return { kind: 'negative', message: '不允许负数' };
  }
  return null;
}

/** 取值范围说明，负号用 U+2212，如「−99.99 至 99.99」；禁止负数时下限为 0。 */
export function numberRangeText(rule: NumberRule): string {
  const maxInteger = 10 ** rule.intDigits - 1;
  const decimal = rule.allowDecimal ? '.99' : '';
  const max = `${maxInteger}${decimal}`;
  const min = rule.allowNegative ? `\u2212${maxInteger}${decimal}` : '0';
  return `${min} 至 ${max}`;
}
