import { createSeedStatusSource } from '../../engine/seed';
import { buildStatusFilterOptions } from '../../shared/filters/statusOptions';
import {
  buildWorkflowDocQuery,
  EMPTY_WORKFLOW_CENTER_FILTERS,
  formatCount,
  resolveRowStatus,
  WORKFLOW_TABS,
} from '../query';

describe('流程审批集中页查询参数（Q04 验收 6.1.1）', () => {
  it('五个页签按约定顺序与文案', () => {
    expect(WORKFLOW_TABS).toEqual([
      { key: 'draft', label: '我的暂存' },
      { key: 'started', label: '我发起的' },
      { key: 'todo', label: '我的待办' },
      { key: 'done', label: '我的已办' },
      { key: 'all', label: '全部' },
    ]);
  });

  it('每个页签都按页签、分页与筛选参数构造请求', () => {
    for (const tab of WORKFLOW_TABS) {
      const query = buildWorkflowDocQuery({
        tab: tab.key,
        page: 2,
        pageSize: 20,
        filters: {
          keyword: '  检修 ',
          initiatorId: 'u-zhangsan',
          nodeName: '部门负责人审批',
          statusOptionIds: ['oi-wf-pending', 'oi-wf-processing'],
        },
      });
      expect(query).toEqual({
        tab: tab.key,
        terminal: 'web',
        keyword: '检修',
        initiatorIds: ['u-zhangsan'],
        nodeNames: ['部门负责人审批'],
        statusOptionIds: ['oi-wf-pending', 'oi-wf-processing'],
        page: 2,
        pageSize: 20,
      });
    }
  });

  it('空筛选不传筛选字段', () => {
    expect(
      buildWorkflowDocQuery({
        tab: 'todo',
        page: 1,
        pageSize: 10,
        filters: { ...EMPTY_WORKFLOW_CENTER_FILTERS, keyword: '   ' },
      }),
    ).toEqual({
      tab: 'todo',
      terminal: 'web',
      keyword: undefined,
      initiatorIds: undefined,
      nodeNames: undefined,
      statusOptionIds: undefined,
      page: 1,
      pageSize: 10,
    });
  });

  it('页签数量超过 999 显示 999+', () => {
    expect(formatCount(0)).toBe('0');
    expect(formatCount(999)).toBe('999');
    expect(formatCount(1000)).toBe('999+');
  });

  it('集中页状态行与筛选候选按所属字典解析；同名标签追加字典名（Q06-3）', () => {
    const base = createSeedStatusSource();
    const newStatus = {
      ...base,
      id: 'src-new-status',
      name: '新审批状态',
      items: [
        {
          id: 'new-approved',
          label: '已通过',
          parentId: null,
          order: 1,
          enabled: true,
          selectable: true as const,
          color: 'success' as const,
        },
      ],
    };
    const oldStatus = {
      ...base,
      id: 'src-old-status',
      name: '旧审批状态',
      items: [
        {
          id: 'old-approved',
          label: '已通过',
          parentId: null,
          order: 1,
          enabled: true,
          selectable: true as const,
          color: 'success' as const,
        },
      ],
    };
    const optionSources = [base, newStatus, oldStatus];
    const filters = buildStatusFilterOptions(
      [
        { optionId: 'new-approved', label: '旧标签' },
        { optionId: 'old-approved', label: '旧标签' },
        { optionId: 'oi-wf-draft', label: '草稿' },
      ],
      optionSources,
    );
    expect(filters).toEqual([
      { value: 'new-approved', label: '已通过 · 新审批状态' },
      { value: 'old-approved', label: '已通过 · 旧审批状态' },
      { value: 'oi-wf-draft', label: '草稿' },
    ]);

    // 用旧字典写入的记录即使当前字典是默认字典，也按旧字典标签显示。
    expect(
      resolveRowStatus(
        { optionId: 'old-approved', label: '已通过', color: 'success' },
        optionSources,
      ),
    ).toEqual({ label: '已通过', color: 'success' });
    const oldCustom = {
      ...oldStatus,
      items: [
        {
          ...oldStatus.items[0],
          id: 'old-custom-label',
          label: '旧字典自定义通过',
        },
      ],
    };
    expect(
      resolveRowStatus(
        { optionId: 'old-custom-label', label: '已通过', color: 'success' },
        [base, oldCustom],
      ),
    ).toEqual({ label: '旧字典自定义通过', color: 'success' });
  });
});
