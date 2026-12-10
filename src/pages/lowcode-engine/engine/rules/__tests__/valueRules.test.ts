import {
  checkNumberValue,
  countChars,
  normalizeMultiLine,
  normalizeSingleLine,
  numberRangeText,
} from '../valueRules';

describe('通用输入规则（PRD 2.5）', () => {
  it('6. 多行文本去首尾空白与首尾空行，连接数按 Unicode 字符计数', () => {
    expect(normalizeMultiLine('\n\n  a\n b  \n\n')).toBe('a\n b');
    expect(normalizeSingleLine('  一号消防泵  ')).toBe('一号消防泵');
    expect(countChars('a\nb')).toBe(3);
    expect(countChars('巡检点')).toBe(3);
  });

  it('5. numberRangeText 按位数、小数与负数开关生成取值范围', () => {
    expect(
      numberRangeText({
        intDigits: 2,
        allowDecimal: true,
        allowNegative: true,
      }),
    ).toBe('\u221299.99 至 99.99');
    expect(
      numberRangeText({
        intDigits: 2,
        allowDecimal: false,
        allowNegative: false,
      }),
    ).toBe('0 至 99');
    expect(
      numberRangeText({
        intDigits: 2,
        allowDecimal: true,
        allowNegative: false,
      }),
    ).toBe('0 至 99.99');
    expect(
      numberRangeText({
        intDigits: 10,
        allowDecimal: false,
        allowNegative: true,
      }),
    ).toBe('\u22129999999999 至 9999999999');
  });

  it('5. checkNumberValue 依次检查整数位数、小数位与负数', () => {
    const withDecimal: Parameters<typeof checkNumberValue>[1] = {
      intDigits: 2,
      allowDecimal: true,
      allowNegative: true,
    };
    expect(checkNumberValue(1.1, withDecimal)).toBeNull();
    expect(checkNumberValue(1.25, withDecimal)).toBeNull();
    expect(checkNumberValue(99.99, withDecimal)).toBeNull();
    expect(checkNumberValue(-99.99, withDecimal)).toBeNull();
    expect(checkNumberValue(1.255, withDecimal)).toEqual({
      kind: 'decimal',
      message: '最多 2 位小数',
    });

    const integerOnly: Parameters<typeof checkNumberValue>[1] = {
      intDigits: 2,
      allowDecimal: false,
      allowNegative: true,
    };
    expect(checkNumberValue(1.5, integerOnly)).toEqual({
      kind: 'decimal',
      message: '不允许小数',
    });
    expect(checkNumberValue(100, integerOnly)).toEqual({
      kind: 'intDigits',
      message: '整数部分最多 2 位',
    });
    expect(checkNumberValue(-5, integerOnly)).toBeNull();

    const nonNegative: Parameters<typeof checkNumberValue>[1] = {
      intDigits: 2,
      allowDecimal: false,
      allowNegative: false,
    };
    expect(checkNumberValue(-5, nonNegative)).toEqual({
      kind: 'negative',
      message: '不允许负数',
    });
  });

  it('小数位按十进制字符串计算，0.1 + 0.2 不会因浮点乘除误判', () => {
    const rule = {
      intDigits: 2,
      allowDecimal: true,
      allowNegative: true,
    };
    expect(checkNumberValue(0.1, rule)).toBeNull();
    expect(checkNumberValue(0.2, rule)).toBeNull();
  });
});
