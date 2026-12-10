import {
  formatSerialNo,
  type SerialVar,
  validateSerialNoConfig,
} from '../serialNo';

const DATE = { year: 2026, month: 11, day: 24 };

describe('单据编号（PRD 5.2）', () => {
  it('7. formatSerialNo 按年 → 月 → 日 → 序列号拼接，序列号补足 3 位', () => {
    expect(
      formatSerialNo(
        { prefix: '', suffix: '', vars: ['Y', 'M', 'D', 'SEQ'] },
        DATE,
        1,
      ),
    ).toBe('20261124001');
    expect(
      formatSerialNo(
        { prefix: 'SB-', suffix: '-A', vars: ['Y', 'M', 'D', 'SEQ'] },
        DATE,
        1,
      ),
    ).toBe('SB-20261124001-A');
    const monthOnly: SerialVar[] = ['M', 'SEQ'];
    expect(
      formatSerialNo({ prefix: '', suffix: '', vars: monthOnly }, DATE, 1),
    ).toBe('11001');
  });

  it('7. 变量顺序与勾选顺序无关，前后缀为空时不拼接', () => {
    const reversed: SerialVar[] = ['SEQ', 'D', 'M', 'Y'];
    expect(
      formatSerialNo({ prefix: '', suffix: '', vars: reversed }, DATE, 12),
    ).toBe('20261124012');
    expect(
      formatSerialNo({ prefix: 'X', suffix: '', vars: ['D', 'SEQ'] }, DATE, 7),
    ).toBe('X24007');
  });

  it('保存草稿：前缀或后缀超长、变量组合缺序列号或日期变量各报原文', () => {
    expect(
      validateSerialNoConfig({
        prefix: '前'.repeat(33),
        suffix: '',
        vars: ['Y', 'M', 'D', 'SEQ'],
      }),
    ).toEqual({ prefix: '前缀可留空，填写时限 1 至 32 个字符' });
    expect(
      validateSerialNoConfig({
        prefix: '',
        suffix: '后'.repeat(33),
        vars: ['Y', 'M', 'D', 'SEQ'],
      }),
    ).toEqual({ suffix: '后缀可留空，填写时限 1 至 32 个字符' });
    expect(
      validateSerialNoConfig({ prefix: '', suffix: '', vars: ['SEQ'] }),
    ).toEqual({ vars: '请保留序列号并至少选择一个日期变量' });
    expect(
      validateSerialNoConfig({ prefix: '', suffix: '', vars: ['Y', 'M'] }),
    ).toEqual({ vars: '请保留序列号并至少选择一个日期变量' });
    expect(
      validateSerialNoConfig({
        prefix: '',
        suffix: '',
        vars: ['Y', 'M', 'D', 'SEQ'],
      }),
    ).toEqual({});
  });
});
