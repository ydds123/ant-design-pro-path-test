import {
  categoryFilterLabel,
  type FilterChipSources,
  formatFilterValue,
  ledgerFilterChips,
  removeLedgerFilter,
  removeWorkflowFilter,
  workflowFilterChips,
} from '../filterChipModel';

const SOURCES: FilterChipSources = {
  optionSources: [
    {
      id: 'os-wf-status',
      name: '流程状态',
      kind: 'dict',
      selectMode: 'single',
      hierarchical: false,
      enabled: true,
      items: [
        {
          id: 'oi-wf-pending',
          label: '待审批',
          parentId: null,
          order: 1,
          enabled: true,
          selectable: true,
          color: 'warning',
        },
      ],
    },
  ],
  users: [
    {
      id: 'u-zhangsan',
      name: '张三',
      deptId: 'd-it',
      roleIds: [],
      postIds: [],
      enabled: true,
    },
  ],
  depts: [
    {
      id: 'd-it',
      name: '信息部',
      parentId: null,
      order: 1,
      enabled: true,
      leaderId: null,
    },
  ],
};

const ENTRIES = [
  {
    key: 'f:name',
    spec: {
      kind: 'containsText' as const,
      label: '设备名称',
      placeholder: '请输入设备名称关键词',
    },
  },
  {
    key: 'f:count',
    spec: {
      kind: 'numberRange' as const,
      label: '数量',
      placeholder: ['最小值', '最大值'] as [string, string],
    },
  },
  {
    key: 'sys:createTime',
    spec: {
      kind: 'dateTimeRange' as const,
      label: '创建时间',
      placeholder: ['开始时间', '结束时间'] as [string, string],
    },
  },
  {
    key: 'f:dept',
    spec: {
      kind: 'dept' as const,
      label: '部门',
      placeholder: '请选择部门',
    },
  },
  {
    key: 'sys:status',
    spec: {
      kind: 'enum' as const,
      label: '流程状态',
      placeholder: '请选择流程状态',
    },
  },
];

describe('UX9 已选筛选条件标签与筛选计数', () => {
  it('流程筛选：关键字、发起人、当前节点、流程状态都能生成标签并单独移除', () => {
    const filters = {
      keyword: ' 泵 ',
      initiatorId: 'u-zhangsan',
      nodeName: '部门负责人审批',
      statusOptionIds: ['oi-wf-pending'],
    };
    const chips = workflowFilterChips(filters, SOURCES);
    expect(chips.map((chip) => chip.label)).toEqual([
      '单据名称/编号：泵',
      '发起人：张三',
      '当前节点：部门负责人审批',
      '流程状态：待审批',
    ]);
    expect(chips.map((chip) => chip.key)).toEqual([
      'keyword',
      'initiator',
      'node',
      'status:oi-wf-pending',
    ]);

    expect(removeWorkflowFilter(filters, 'keyword').keyword).toBe('');
    expect(
      removeWorkflowFilter(filters, 'initiator').initiatorId,
    ).toBeUndefined();
    expect(removeWorkflowFilter(filters, 'node').nodeName).toBeUndefined();
    expect(
      removeWorkflowFilter(filters, 'status:oi-wf-pending').statusOptionIds,
    ).toEqual([]);
    expect(workflowFilterChips(filters, SOURCES)).toHaveLength(4);
  });

  it('台账筛选：分类与字段条件生成标签，label/value 可读，移除只影响对应条件', () => {
    const filters = {
      'f:name': { kind: 'text' as const, keyword: '空压机' },
      'f:count': { kind: 'numberRange' as const, min: 1, max: 5 },
      'sys:createTime': {
        kind: 'dateRange' as const,
        start: '2026-12-01 00:00:00',
        end: '2026-12-18 23:59:59',
      },
      'f:dept': { kind: 'options' as const, ids: ['d-it'] },
      'sys:status': { kind: 'options' as const, ids: ['oi-wf-pending'] },
    };
    const chips = ledgerFilterChips(
      'uncategorized',
      filters,
      ENTRIES,
      SOURCES,
      null,
    );
    expect(chips.map((chip) => chip.label)).toEqual([
      '分类：未分类',
      '设备名称：空压机',
      '数量：1 ~ 5',
      '创建时间：2026-12-01 00:00 ~ 2026-12-18 23:59',
      '部门：信息部',
      '流程状态：待审批',
    ]);
    expect(
      formatFilterValue(
        ENTRIES[1].spec,
        { kind: 'numberRange', min: 3 },
        SOURCES,
      ),
    ).toBe('≥ 3');
    expect(
      formatFilterValue(
        ENTRIES[1].spec,
        { kind: 'numberRange', max: 3 },
        SOURCES,
      ),
    ).toBe('≤ 3');
    expect(
      formatFilterValue(
        ENTRIES[2].spec,
        { kind: 'dateRange', start: '2026-12-01 00:00:00' },
        SOURCES,
      ),
    ).toBe('≥ 2026-12-01 00:00');

    const withoutCategory = removeLedgerFilter(
      { category: 'node-a', filters },
      'category',
    );
    expect(withoutCategory.category).toBe('all');
    expect(withoutCategory.filters).toBe(filters);

    const withoutName = removeLedgerFilter(
      { category: 'node-a', filters },
      'filter:f:name',
    );
    expect(withoutName.category).toBe('node-a');
    expect(withoutName.filters['f:name']).toBeUndefined();
    expect(withoutName.filters['f:count']).toEqual(filters['f:count']);

    expect(
      categoryFilterLabel('node-a', {
        sourceKey: 's',
        fieldId: 'f',
        hierarchical: false,
        nodes: [{ id: 'node-a', label: '生产设备', parentId: null, order: 1 }],
      }),
    ).toBe('生产设备');
  });
});
