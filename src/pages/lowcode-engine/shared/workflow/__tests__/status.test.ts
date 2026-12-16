import { resolveStatusOption } from '../../../engine/rules/workflowStatus';
import { createSeedStatusSource } from '../../../engine/seed';
import { statusTagOf } from '../status';

const OPTION_IDS = {
  draft: 'oi-wf-draft',
  pending: 'oi-wf-pending',
  processing: 'oi-wf-processing',
  approved: 'oi-wf-approved',
  rejected: 'oi-wf-rejected',
  withdrawn: 'oi-wf-withdrawn',
  terminated: 'oi-wf-terminated',
};

describe('StatusTag 状态展示规则（契约 v2.0）', () => {
  it('默认状态字典七种状态都有中文文字与颜色', () => {
    expect(statusTagOf(OPTION_IDS.draft)).toEqual({
      label: '草稿',
      color: 'default',
    });
    expect(statusTagOf(OPTION_IDS.pending)).toEqual({
      label: '待审批',
      color: 'warning',
    });
    expect(statusTagOf(OPTION_IDS.processing)).toEqual({
      label: '审批中',
      color: 'processing',
    });
    expect(statusTagOf(OPTION_IDS.approved)).toEqual({
      label: '已通过',
      color: 'success',
    });
    expect(statusTagOf(OPTION_IDS.rejected)).toEqual({
      label: '已驳回',
      color: 'error',
    });
    expect(statusTagOf(OPTION_IDS.withdrawn)).toEqual({
      label: '已撤回',
      color: 'default',
    });
    expect(statusTagOf(OPTION_IDS.terminated)).toEqual({
      label: '已终止',
      color: 'error',
    });
  });

  it('按台账选用的状态字典返回文字与颜色', () => {
    const custom = {
      ...createSeedStatusSource(),
      id: 'src-custom-status',
      items: [
        {
          id: 'custom-1',
          label: '我的状态',
          parentId: null,
          order: 10,
          enabled: true,
          selectable: true,
          color: 'processing' as const,
        },
      ],
    };
    expect(statusTagOf('custom-1', [custom], 'src-custom-status')).toEqual({
      label: '我的状态',
      color: 'processing',
    });
  });

  it('空值不返回标签信息（界面显示「—」）', () => {
    expect(statusTagOf(null)).toBeNull();
    expect(statusTagOf(undefined)).toBeNull();
  });

  it('用旧字典写入的记录按旧字典显示标签与颜色，不回退默认标签（Q06-3）', () => {
    const current = {
      ...createSeedStatusSource(),
      id: 'src-new-status',
      name: '新审批状态',
      items: [
        {
          id: 'new-processing',
          label: '新审批中',
          parentId: null,
          order: 1,
          enabled: true,
          selectable: true as const,
          color: 'processing' as const,
        },
      ],
    };
    const old = {
      ...createSeedStatusSource(),
      id: 'src-old-status',
      name: '旧审批状态',
      items: [
        {
          id: 'old-approved',
          label: '旧字典通过',
          parentId: null,
          order: 1,
          enabled: true,
          selectable: true as const,
          color: 'success' as const,
        },
      ],
    };
    const sources = [current, old];
    expect(statusTagOf('old-approved', sources)).toEqual({
      label: '旧字典通过',
      color: 'success',
    });
    expect(
      resolveStatusOption('old-approved', { optionSources: sources }),
    ).toEqual({
      optionId: 'old-approved',
      label: '旧字典通过',
      color: 'success',
      sourceId: 'src-old-status',
      sourceName: '旧审批状态',
    });
    expect(resolveStatusOption(null, { optionSources: sources })).toBeNull();
  });
});
