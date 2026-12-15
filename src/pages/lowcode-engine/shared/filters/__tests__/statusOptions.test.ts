import {
  WORKFLOW_STATUS_FILTER_OPTIONS,
  WORKFLOW_STATUS_ORDER,
} from '../statusOptions';

describe('状态枚举筛选选项（P05）', () => {
  it('按契约六种状态顺序给出界面文字选项', () => {
    expect(WORKFLOW_STATUS_ORDER).toEqual([
      'draft',
      'waiting',
      'back',
      'cancel',
      'finish',
      'termination',
    ]);
    expect(WORKFLOW_STATUS_FILTER_OPTIONS).toEqual([
      { value: 'draft', label: '草稿' },
      { value: 'waiting', label: '审批中' },
      { value: 'back', label: '已退回' },
      { value: 'cancel', label: '已撤回' },
      { value: 'finish', label: '已通过' },
      { value: 'termination', label: '已终止' },
    ]);
  });
});
