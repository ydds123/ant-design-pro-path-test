import { statusTagOf } from '../status';

describe('StatusTag 状态展示规则（P05）', () => {
  it('六种流程状态都有中文文字与固定颜色', () => {
    expect(statusTagOf('draft')).toEqual({ label: '草稿', color: 'default' });
    expect(statusTagOf('waiting')).toEqual({
      label: '审批中',
      color: 'processing',
    });
    expect(statusTagOf('back')).toEqual({ label: '已退回', color: 'warning' });
    expect(statusTagOf('cancel')).toEqual({
      label: '已撤回',
      color: 'default',
    });
    expect(statusTagOf('finish')).toEqual({
      label: '已通过',
      color: 'success',
    });
    expect(statusTagOf('termination')).toEqual({
      label: '已终止',
      color: 'error',
    });
  });

  it('空值不返回标签信息（界面显示「—」）', () => {
    expect(statusTagOf(null)).toBeNull();
    expect(statusTagOf(undefined)).toBeNull();
  });

  it('六种状态文字互不相同', () => {
    const labels = (
      ['draft', 'waiting', 'back', 'cancel', 'finish', 'termination'] as const
    ).map((status) => statusTagOf(status)?.label);
    expect(new Set(labels).size).toBe(6);
  });
});
