import {
  INSTANCE_STATUS_KEY,
  NODE_PROGRESS_COLORS,
  NODE_PROGRESS_LABELS,
  WORKFLOW_ACTION_LABELS,
} from '../timeline';

describe('审批进度展示常量（契约 v2.0）', () => {
  it('流转动作包含转办，且各动作为中文标签', () => {
    expect(WORKFLOW_ACTION_LABELS).toEqual({
      submit: '提交',
      request: '申请',
      approve: '同意',
      back: '退回',
      withdraw: '撤回',
      terminate: '终止',
      transfer: '转办',
      cc: '抄送',
    });
  });

  it('实例状态映射到默认状态字典选项 id', () => {
    expect(INSTANCE_STATUS_KEY).toEqual({
      running: 'oi-wf-processing',
      approved: 'oi-wf-approved',
      back: 'oi-wf-rejected',
      withdrawn: 'oi-wf-withdrawn',
      terminated: 'oi-wf-terminated',
    });
  });

  it('流程节点四种状态都有中文标签与颜色', () => {
    expect(NODE_PROGRESS_LABELS).toEqual({
      done: '已完成',
      active: '进行中',
      pending: '未完成',
      skipped: '未经过',
    });
    expect(Object.keys(NODE_PROGRESS_COLORS)).toEqual([
      'done',
      'active',
      'pending',
      'skipped',
    ]);
  });
});
