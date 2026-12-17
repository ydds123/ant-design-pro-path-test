import type {
  FlowRecordRow,
  ProgressNode,
  WorkflowDetail,
} from '../../../engine/serviceContract';
import type {
  ApprovalNode,
  EndNode,
  StartNode,
  WorkflowConfig,
  WorkflowInstance,
  WorkflowNode,
} from '../../../engine/types';
import {
  appProgressSteps,
  progressViewMarks,
  reachableFrom,
} from '../progress';

const EMPTY_SPEC = {
  users: { source: 'none' as const },
  depts: { source: 'none' as const },
  posts: { source: 'none' as const },
  roles: { source: 'none' as const },
};

function startNode(id: string, name: string): StartNode {
  return {
    id,
    kind: 'start',
    name,
    position: { x: 0, y: 0 },
    statusOptionId: null,
    fieldPermissions: [],
    fieldDefaults: [],
  };
}

function approvalNode(
  id: string,
  name: string,
  effectAfterNodeId: string | null = null,
): ApprovalNode {
  return {
    id,
    kind: 'approval',
    name,
    position: { x: 0, y: 0 },
    defaultComment: '',
    statusOptionId: null,
    fieldPermissions: [],
    fieldDefaults: [],
    operations: [
      {
        key: 'approve',
        label: '审批',
        category: 'primary',
        effectAfterNodeId: null,
      },
      {
        key: 'draft',
        label: '暂存',
        category: 'primary',
        effectAfterNodeId: null,
      },
      {
        key: 'terminate',
        label: '申请终止',
        category: 'other',
        effectAfterNodeId,
      },
    ],
    operationsConfigured: true,
    fieldPermissionsConfigured: true,
    assignee: EMPTY_SPEC,
    sign: {
      required: false,
      scope: 'any',
      signers: EMPTY_SPEC,
      multiple: false,
    },
    mode: 'any',
    ratio: null,
  };
}

function endNode(
  id: string,
  name: string,
  result: EndNode['result'] = 'approved',
): EndNode {
  return {
    id,
    kind: 'end',
    name,
    position: { x: 0, y: 0 },
    result,
    statusOptionId: null,
  };
}

function definitionWithEffect(): WorkflowConfig {
  return {
    statusSourceId: 'os-wf-status',
    actionStatus: { back: null, withdraw: null, terminate: null },
    document: { titleFieldId: null, codeFieldId: null, deptFieldId: null },
    nodes: [
      startNode('start', '申请阶段'),
      approvalNode('dept', '部门负责人审批', 'terminate-approval'),
      {
        id: 'cond',
        kind: 'condition',
        name: '是否重大检修',
        position: { x: 0, y: 0 },
      },
      approvalNode('equip', '设备部审批'),
      endNode('end', '通过'),
      approvalNode('terminate-approval', '终止审批'),
    ],
    edges: [
      {
        id: 'e-start-dept',
        sourceId: 'start',
        targetId: 'dept',
        condition: null,
        isDefault: false,
      },
      {
        id: 'e-dept-cond',
        sourceId: 'dept',
        targetId: 'cond',
        condition: null,
        isDefault: false,
      },
      {
        id: 'e-dept-effect',
        sourceId: 'dept',
        targetId: 'terminate-approval',
        condition: null,
        isDefault: false,
      },
      {
        id: 'e-cond-equip',
        sourceId: 'cond',
        targetId: 'equip',
        condition: null,
        isDefault: false,
      },
      {
        id: 'e-cond-end',
        sourceId: 'cond',
        targetId: 'end',
        condition: null,
        isDefault: true,
      },
      {
        id: 'e-equip-end',
        sourceId: 'equip',
        targetId: 'end',
        condition: null,
        isDefault: false,
      },
    ],
  };
}

function record(
  seq: number,
  nodeName: string,
  overrides: Partial<FlowRecordRow> = {},
): FlowRecordRow {
  return {
    seq,
    nodeName,
    handlerName: '张三',
    actionLabel: '同意',
    state: 'done',
    comment: null,
    arrivedAt: '2026-12-17 09:00:00',
    completedAt: '2026-12-17 09:05:00',
    durationText: '5分',
    attachments: [],
    signatures: [],
    ...overrides,
  };
}

function nodeEntry(
  node: WorkflowNode,
  state: ProgressNode['state'],
  overrides: Partial<ProgressNode> = {},
): ProgressNode {
  return {
    node,
    state,
    handlerNames: [],
    actionLabel: null,
    comment: null,
    arrivedAt: null,
    completedAt: null,
    durationText: null,
    candidateCount: null,
    openToAll: false,
    modeLabel: null,
    ...overrides,
  };
}

function instance(overrides: Partial<WorkflowInstance> = {}): WorkflowInstance {
  return {
    id: 'wfi-1',
    ledgerId: 'L4',
    recordId: '10026',
    definitionVersion: 1,
    status: 'running',
    currentNodeId: 'dept',
    pendingOperation: null,
    startedBy: 'u-zhangsan',
    startedAt: '2026-12-17 09:00:00',
    endedAt: null,
    ...overrides,
  };
}

describe('reachableFrom', () => {
  it('沿正常出线计算后续可达节点，跳过审批后生效旁路目标', () => {
    const definition = definitionWithEffect();
    const reachable = reachableFrom(definition, 'dept');
    expect(reachable.has('cond')).toBe(true);
    expect(reachable.has('equip')).toBe(true);
    expect(reachable.has('end')).toBe(true);
    expect(reachable.has('terminate-approval')).toBe(false);
    expect(reachable.has('dept')).toBe(false);
  });

  it('当前节点为空或不存在时返回空集合', () => {
    const definition = definitionWithEffect();
    expect(reachableFrom(definition, null).size).toBe(0);
    expect(reachableFrom(definition, 'missing').size).toBe(0);
  });
});

describe('progressViewMarks', () => {
  function detail(instanceValue: WorkflowInstance | null): WorkflowDetail {
    const definition = definitionWithEffect();
    return {
      instance: instanceValue,
      definition,
      nodes: [
        nodeEntry(definition.nodes[0], 'done'),
        nodeEntry(definition.nodes[1], 'active', {
          arrivedAt: '2026-12-17 09:00:00',
        }),
        nodeEntry(definition.nodes[2], 'pending'),
        nodeEntry(definition.nodes[3], 'pending'),
        nodeEntry(definition.nodes[4], 'pending'),
        nodeEntry(definition.nodes[5], 'pending'),
      ],
      edges: definition.edges.map((edge) => ({
        ...edge,
        traversed: edge.id === 'e-start-dept',
      })),
      records: [],
    };
  }

  it('进行中：当前节点后续可达节点不淡化，审批后生效未触发目标与未走过连线淡化', () => {
    const marks = progressViewMarks(detail(instance()));
    expect(marks.currentNodeId).toBe('dept');
    expect(marks.nodeStates.dept).toBe('active');
    expect(marks.traversedEdgeIds).toEqual(['e-start-dept']);
    expect(marks.dimmedNodeIds.has('terminate-approval')).toBe(true);
    expect(marks.dimmedNodeIds.has('cond')).toBe(false);
    expect(marks.dimmedNodeIds.has('equip')).toBe(false);
    expect(marks.dimmedNodeIds.has('end')).toBe(false);
    expect(marks.dimmedEdgeIds.has('e-start-dept')).toBe(false);
    expect(marks.dimmedEdgeIds.has('e-dept-effect')).toBe(true);
  });

  it('流程结束后没有当前节点：待处理与跳过节点全部淡化', () => {
    const finished = detail(
      instance({
        status: 'approved',
        currentNodeId: 'end',
        endedAt: '2026-12-17 10:00:00',
      }),
    );
    finished.nodes = finished.nodes.map((item) =>
      item.node.id === 'dept' ? { ...item, state: 'done' as const } : item,
    );
    const marks = progressViewMarks(finished);
    expect(marks.currentNodeId).toBeNull();
    expect(marks.dimmedNodeIds.has('terminate-approval')).toBe(true);
    expect(marks.dimmedNodeIds.has('cond')).toBe(true);
  });
});

describe('appProgressSteps', () => {
  function baseDetail(overrides: Partial<WorkflowDetail> = {}): WorkflowDetail {
    const definition = definitionWithEffect();
    return {
      instance: instance(),
      definition,
      nodes: [
        nodeEntry(definition.nodes[0], 'done'),
        nodeEntry(definition.nodes[1], 'active', {
          candidateCount: 2,
          modeLabel: '任意一人通过',
          arrivedAt: '2026-12-17 09:00:00',
          durationText: '1小时',
        }),
        nodeEntry(definition.nodes[2], 'pending'),
        nodeEntry(definition.nodes[3], 'pending'),
        nodeEntry(definition.nodes[4], 'pending'),
        nodeEntry(definition.nodes[5], 'pending'),
      ],
      edges: definition.edges.map((edge) => ({ ...edge, traversed: false })),
      records: [
        record(1, '申请阶段', { actionLabel: '提交', comment: '提交' }),
        record(2, '部门负责人审批', {
          handlerName: '孙七',
          actionLabel: '办理中',
          state: 'active',
          comment: null,
          completedAt: null,
          durationText: null,
        }),
        record(3, '设备部审批', {
          handlerName: '-',
          actionLabel: '待办理',
          state: 'pending',
          arrivedAt: null,
          completedAt: null,
          durationText: null,
        }),
      ],
      ...overrides,
    };
  }

  it('只列实际走过的节点与当前节点，不包含未到达的待办理节点', () => {
    const steps = appProgressSteps(baseDetail());
    expect(steps.map((step) => step.nodeName)).toEqual([
      '申请阶段',
      '部门负责人审批',
    ]);
    expect(steps[1].state).toBe('active');
    expect(steps[1].handlerNames).toEqual(['孙七']);
    expect(steps[1].candidateCount).toBe(2);
    expect(steps.some((step) => step.nodeName === '设备部审批')).toBe(false);
  });

  it('同一节点被退回后重走时出现两次', () => {
    const detail = baseDetail({
      instance: instance({ currentNodeId: 'dept' }),
      nodes: [
        nodeEntry(definitionWithEffect().nodes[0], 'done'),
        nodeEntry(definitionWithEffect().nodes[1], 'active'),
        nodeEntry(definitionWithEffect().nodes[2], 'done'),
        nodeEntry(definitionWithEffect().nodes[3], 'done'),
        nodeEntry(definitionWithEffect().nodes[4], 'pending'),
        nodeEntry(definitionWithEffect().nodes[5], 'pending'),
      ],
      records: [
        record(1, '申请阶段', { actionLabel: '提交' }),
        record(2, '部门负责人审批', { actionLabel: '同意' }),
        record(3, '设备部审批', {
          actionLabel: '退回',
          comment: '资料不全',
        }),
        record(4, '部门负责人审批', {
          actionLabel: '办理中',
          state: 'active',
          completedAt: null,
        }),
      ],
    });
    const steps = appProgressSteps(detail);
    expect(
      steps.filter((step) => step.nodeName === '部门负责人审批'),
    ).toHaveLength(2);
    expect(steps.map((step) => step.nodeName)).toEqual([
      '申请阶段',
      '部门负责人审批',
      '设备部审批',
      '部门负责人审批',
    ]);
  });

  it('流程结束后最后一步显示结束节点名称与结果', () => {
    const definition = definitionWithEffect();
    const detail = baseDetail({
      instance: instance({
        status: 'approved',
        currentNodeId: 'end',
        endedAt: '2026-12-17 10:00:00',
      }),
      nodes: [
        nodeEntry(definition.nodes[0], 'done'),
        nodeEntry(definition.nodes[1], 'done'),
        nodeEntry(definition.nodes[2], 'done'),
        nodeEntry(definition.nodes[3], 'skipped'),
        nodeEntry(definition.nodes[4], 'done', {
          arrivedAt: '2026-12-17 09:50:00',
          completedAt: '2026-12-17 10:00:00',
        }),
        nodeEntry(definition.nodes[5], 'skipped'),
      ],
      records: [
        record(1, '申请阶段', { actionLabel: '提交' }),
        record(2, '部门负责人审批', { actionLabel: '同意' }),
      ],
    });
    const steps = appProgressSteps(detail);
    const last = steps[steps.length - 1];
    expect(last.nodeName).toBe('通过');
    expect(last.nodeKind).toBe('end');
    expect(last.resultText).toBe('流程通过');
  });
});
