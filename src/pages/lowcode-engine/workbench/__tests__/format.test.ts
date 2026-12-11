import { DASH, fmtDate, fmtDateTime } from '../../shared/format';

describe('时间展示精度（PRD 2.5 / R2 裁定 C-11）', () => {
  it('日期时间统一到分钟', () => {
    expect(fmtDateTime('2026-11-25 16:05:12')).toBe('2026-11-25 16:05');
  });

  it('日期只显示到天，空值显示「—」', () => {
    expect(fmtDate('2026-11-25 16:05:12')).toBe('2026-11-25');
    expect(fmtDateTime(null)).toBe(DASH);
    expect(fmtDateTime('')).toBe(DASH);
  });
});
