import {
  WORKFLOW_STATUS_FILTER_OPTIONS,
  WORKFLOW_STATUS_ORDER,
} from '../statusOptions';

describe('状态字典筛选选项（契约 v2.0）', () => {
  it('按默认字典 os-wf-status 的顺序给出七个选项 id 与文字', () => {
    expect(WORKFLOW_STATUS_ORDER).toEqual([
      'oi-wf-draft',
      'oi-wf-pending',
      'oi-wf-processing',
      'oi-wf-approved',
      'oi-wf-rejected',
      'oi-wf-withdrawn',
      'oi-wf-terminated',
    ]);
    expect(WORKFLOW_STATUS_FILTER_OPTIONS).toEqual([
      { value: 'oi-wf-draft', label: '草稿' },
      { value: 'oi-wf-pending', label: '待审批' },
      { value: 'oi-wf-processing', label: '审批中' },
      { value: 'oi-wf-approved', label: '已通过' },
      { value: 'oi-wf-rejected', label: '已驳回' },
      { value: 'oi-wf-withdrawn', label: '已撤回' },
      { value: 'oi-wf-terminated', label: '已终止' },
    ]);
  });
});
