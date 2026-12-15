import type { WorkflowDetail } from '../../../engine/serviceContract';
import type {
  WorkflowAction,
  WorkflowConfig,
  WorkflowInstance,
  WorkflowTask,
} from '../../../engine/types';
import {
  buildNodeProgress,
  groupWorkflowInstances,
  INSTANCE_STATUS_KEY,
  WORKFLOW_ACTION_LABELS,
} from '../timeline';

const definition: WorkflowConfig = {
  nodes: [
    { id: 'start', kind: 'start', name: '开始' },
    {
      id: 'dept',
      kind: 'approval',
      name: '部门负责人审批',
      assigneeRules: [],
      mode: 'any',
      ratio: null,
      fieldPermissions: [],
      allowBack: true,
    },
    {
      id: 'equip',
      kind: 'approval',
      name: '设备部审批',
      assigneeRules: [],
      mode: 'any',
      ratio: null,
      fieldPermissions: [],
      allowBack: true,
    },
    { id: 'end', kind: 'end', name: '通过', result: 'approved' },
  ],
  edges: [],
};

function instance(overrides: Partial<WorkflowInstance> = {}): WorkflowInstance {
  return {
    id: 'wfi-1',
    ledgerId: 'L4',
    recordId: '10028',
    definitionVersion: 1,
    status: 'running',
    currentNodeId: 'equip',
    startedBy: 'u-zhangsan',
    startedAt: '2026-12-15 10:05:00',
    endedAt: null,
    selectedAssignees: {},
    ...overrides,
  };
}

function task(overrides: Partial<WorkflowTask>): WorkflowTask {
  return {
    id: 'wft-1',
    instanceId: 'wfi-1',
    nodeId: 'dept',
    nodeName: '部门负责人审批',
    status: 'completed',
    assigneeIds: ['u-sunqi'],
    mode: 'any',
    ratio: null,
    approvedByIds: ['u-sunqi'],
    createdAt: '2026-12-15 10:05:00',
    completedAt: '2026-12-15 10:40:00',
    ...overrides,
  };
}

function action(overrides: Partial<WorkflowAction>): WorkflowAction {
  return {
    id: 'wfa-1',
    instanceId: 'wfi-1',
    recordId: '10028',
    taskId: null,
    nodeId: 'dept',
    nodeName: '部门负责人审批',
    action: 'approve',
    operatorId: 'u-sunqi',
    comment: '',
    attachments: [],
    targetNodeId: null,
    targetNodeName: null,
    ccUserIds: [],
    createdAt: '2026-12-15 10:40:00',
    ...overrides,
  };
}

describe('流程进度（P05 WorkflowTimeline）', () => {
  it('只按审批节点顺序显示：已完成节点为已通过，待办节点为进行中，其余未开始', () => {
    const progress = buildNodeProgress(
      instance(),
      definition,
      [
        task({ id: 'wft-dept', nodeId: 'dept', status: 'completed' }),
        task({
          id: 'wft-equip',
          nodeId: 'equip',
          nodeName: '设备部审批',
          status: 'pending',
          assigneeIds: ['u-lisi'],
          approvedByIds: [],
          completedAt: null,
        }),
      ],
      [action({})],
    );
    expect(progress).toEqual([
      {
        nodeId: 'dept',
        nodeName: '部门负责人审批',
        status: 'passed',
        assigneeIds: ['u-sunqi'],
        time: '2026-12-15 10:40:00',
      },
      {
        nodeId: 'equip',
        nodeName: '设备部审批',
        status: 'inProgress',
        assigneeIds: ['u-lisi'],
        time: null,
      },
    ]);
  });

  it('退回发起人后，执行退回的节点显示已退回，后续节点未开始', () => {
    const progress = buildNodeProgress(
      instance({ status: 'back', currentNodeId: null }),
      definition,
      [
        task({
          id: 'wft-dept',
          nodeId: 'dept',
          status: 'cancelled',
          approvedByIds: [],
          completedAt: null,
        }),
      ],
      [
        action({
          action: 'back',
          targetNodeId: 'start',
          targetNodeName: '发起人',
        }),
      ],
    );
    expect(progress.map((item) => item.status)).toEqual([
      'returned',
      'notStarted',
    ]);
  });

  it('终止后，终止动作所在节点显示已终止', () => {
    const progress = buildNodeProgress(
      instance({ status: 'terminated', currentNodeId: null }),
      definition,
      [
        task({ id: 'wft-dept', nodeId: 'dept', status: 'completed' }),
        task({
          id: 'wft-equip',
          nodeId: 'equip',
          status: 'cancelled',
          approvedByIds: [],
          completedAt: null,
        }),
      ],
      [
        action({ action: 'approve' }),
        action({
          id: 'wfa-term',
          nodeId: 'equip',
          nodeName: '设备部审批',
          action: 'terminate',
          operatorId: 'u-lisi',
        }),
      ],
    );
    expect(progress.map((item) => item.status)).toEqual([
      'passed',
      'terminated',
    ]);
  });

  it('多次提交按实例分组，最近的在上，组内按实例隔离任务与审批记录', () => {
    const first = instance({
      id: 'wfi-1',
      startedAt: '2026-12-15 09:00:00',
    });
    const second = instance({
      id: 'wfi-2',
      startedAt: '2026-12-15 11:00:00',
      currentNodeId: 'dept',
    });
    const detail: WorkflowDetail = {
      instances: [first, second],
      tasks: [
        task({ id: 't1', instanceId: 'wfi-1' }),
        task({ id: 't2', instanceId: 'wfi-2', status: 'pending' }),
      ],
      actions: [
        action({ id: 'a1', instanceId: 'wfi-1' }),
        action({ id: 'a2', instanceId: 'wfi-2', action: 'submit' }),
      ],
      definitions: { 'wfi-1': definition, 'wfi-2': definition },
    };
    const groups = groupWorkflowInstances(detail);
    expect(groups.map((group) => group.instance.id)).toEqual([
      'wfi-2',
      'wfi-1',
    ]);
    expect(groups[0].tasks.map((item) => item.id)).toEqual(['t2']);
    expect(groups[0].actions.map((item) => item.id)).toEqual(['a2']);
    expect(groups[1].tasks.map((item) => item.id)).toEqual(['t1']);
    expect(groups[1].definition.nodes.length).toBe(definition.nodes.length);
  });

  it('动作与实例状态的中文标签齐全', () => {
    expect(WORKFLOW_ACTION_LABELS).toEqual({
      submit: '提交',
      approve: '同意',
      back: '退回',
      withdraw: '撤回',
      terminate: '终止',
      cc: '抄送',
    });
    expect(INSTANCE_STATUS_KEY).toEqual({
      running: 'waiting',
      approved: 'finish',
      back: 'back',
      withdrawn: 'cancel',
      terminated: 'termination',
    });
  });
});
