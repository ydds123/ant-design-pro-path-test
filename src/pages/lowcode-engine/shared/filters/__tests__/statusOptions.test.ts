import { createSeedStatusSource } from '../../../engine/seed';
import {
  buildStatusFilterOptions,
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

  it('台账列表筛选候选按全部状态字典生成，同名标签追加字典名（Q06-3）', () => {
    const base = createSeedStatusSource();
    const custom = {
      ...base,
      id: 'os-custom-status',
      name: '检修审批状态',
      items: [
        {
          id: 'custom-reviewing',
          label: '审核中',
          parentId: null,
          order: 1,
          enabled: true,
          selectable: true as const,
          color: 'processing' as const,
        },
        {
          id: 'custom-pending',
          label: '待审批',
          parentId: null,
          order: 2,
          enabled: true,
          selectable: true as const,
          color: 'warning' as const,
        },
      ],
    };
    const options = buildStatusFilterOptions([base, custom], custom.id);
    expect(options.find((item) => item.value === 'custom-reviewing')).toEqual({
      value: 'custom-reviewing',
      label: '审核中',
    });
    // 默认字典与自定义字典同名标签都用「 · 字典名」区分，避免括号套括号。
    expect(options.find((item) => item.value === 'oi-wf-pending')).toEqual({
      value: 'oi-wf-pending',
      label: '待审批 · 流程状态（通用）',
    });
    expect(options.find((item) => item.value === 'custom-pending')).toEqual({
      value: 'custom-pending',
      label: '待审批 · 检修审批状态',
    });
    // 没有平台字典数据时退回默认七项。
    expect(buildStatusFilterOptions(undefined)).toEqual(
      WORKFLOW_STATUS_FILTER_OPTIONS,
    );
  });
});
