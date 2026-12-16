import {
  buildWorkflowDocQuery,
  EMPTY_WORKFLOW_CENTER_FILTERS,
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
});
