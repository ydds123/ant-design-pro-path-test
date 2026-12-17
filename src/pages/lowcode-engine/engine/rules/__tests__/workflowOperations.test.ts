import type {
  ApprovalNode,
  NodeOperation,
  WorkflowAction,
  WorkflowConfig,
  WorkflowInstance,
  WorkflowNode,
} from '../../types';
import {
  defaultBackTarget,
  effectTargets,
  NODE_OPERATION_NAMES,
  nextLevelNodes,
  normalOutgoingEdges,
} from '../workflowOperations';

function operation(
  key: NodeOperation['key'],
  effectAfterNodeId: string | null = null,
): NodeOperation {
  return {
    key,
    label: NODE_OPERATION_NAMES[key],
    category: key === 'approve' || key === 'draft' ? 'primary' : 'other',
    effectAfterNodeId,
  };
}

function approval(id: string, operations: NodeOperation[]): ApprovalNode {
  return {
    id,
    kind: 'approval',
    name: id,
    position: { x: 0, y: 0 },
    defaultComment: '',
    statusOptionId: 'oi-wf-processing',
    fieldPermissions: [],
    fieldDefaults: [],
    operations,
    operationsConfigured: true,
    fieldPermissionsConfigured: true,
    assignee: {
      users: { source: 'none' },
      depts: { source: 'none' },
      posts: { source: 'none' },
      roles: { source: 'none' },
    },
    sign: {
      required: false,
      scope: 'any',
      signers: {
        users: { source: 'none' },
        depts: { source: 'none' },
        posts: { source: 'none' },
        roles: { source: 'none' },
      },
      multiple: false,
    },
    mode: 'any',
    ratio: null,
  };
}

function workflowOf(
  nodes: WorkflowNode[],
  edges: Array<[string, string]>,
): WorkflowConfig {
  return {
    statusSourceId: 'os-wf-status',
    actionStatus: { back: null, withdraw: null, terminate: null },
    document: { titleFieldId: null, codeFieldId: null, deptFieldId: null },
    nodes,
    edges: edges.map(([sourceId, targetId], index) => ({
      id: `e-${index}`,
      sourceId,
      targetId,
      condition: null,
      isDefault: false,
    })),
  };
}

function action(
  id: string,
  input: Partial<WorkflowAction> & {
    action: WorkflowAction['action'];
    nodeId: string;
  },
): WorkflowAction {
  return {
    id,
    instanceId: 'wfi-1',
    recordId: '10001',
    taskId: null,
    nodeName: input.nodeId,
    operatorId: 'u-1',
    comment: '',
    attachments: [],
    targetNodeId: null,
    targetNodeName: null,
    transferToId: null,
    ccUserIds: [],
    signatures: [],
    createdAt: '2026-12-17 09:00:00',
    ...input,
  };
}

function instanceOf(
  currentNodeId: string,
  overrides: Partial<WorkflowInstance> = {},
): WorkflowInstance {
  return {
    id: 'wfi-1',
    ledgerId: 'L4',
    recordId: '10001',
    definitionVersion: 1,
    status: 'running',
    currentNodeId,
    pendingOperation: null,
    startedBy: 'u-zhangsan',
    startedAt: '2026-12-17 09:00:00',
    endedAt: null,
    ...overrides,
  };
}

describe('节点操作纯函数（契约 v2.3）', () => {
  const start: WorkflowNode = {
    id: 'start',
    kind: 'start',
    name: '开始',
    position: { x: 0, y: 0 },
    statusOptionId: null,
    fieldPermissions: [],
    fieldDefaults: [],
  };
  const condition: WorkflowNode = {
    id: 'cond',
    kind: 'condition',
    name: '条件',
    position: { x: 0, y: 0 },
  };
  const cc: WorkflowNode = {
    id: 'cc',
    kind: 'cc',
    name: '抄送',
    position: { x: 0, y: 0 },
    recipients: {
      users: { source: 'none' },
      depts: { source: 'none' },
      posts: { source: 'none' },
      roles: { source: 'none' },
    },
  };
  const end: WorkflowNode = {
    id: 'end',
    kind: 'end',
    name: '结束',
    position: { x: 0, y: 0 },
    result: 'approved',
    statusOptionId: null,
  };

  function sampleWorkflow(): WorkflowConfig {
    const a = approval('a', [
      operation('approve'),
      operation('draft'),
      operation('transfer', 'b'),
      operation('terminate', 'outside'),
    ]);
    const b = approval('b', [operation('approve'), operation('draft')]);
    const outside = approval('outside', [
      operation('approve'),
      operation('draft'),
    ]);
    return workflowOf(
      [start, a, condition, b, cc, end, outside],
      [
        ['start', 'a'],
        ['a', 'cond'],
        ['a', 'b'],
        ['a', 'cc'],
        ['a', 'end'],
        ['cond', 'b'],
        ['cond', 'end'],
      ],
    );
  }

  it('nextLevelNodes 只返回出线直接指向的审批节点与条件节点，按出线顺序去重', () => {
    const workflow = sampleWorkflow();
    expect(nextLevelNodes(workflow, 'a').map((node) => node.id)).toEqual([
      'cond',
      'b',
    ]);
    expect(nextLevelNodes(workflow, 'start').map((node) => node.id)).toEqual([
      'a',
    ]);
    expect(nextLevelNodes(workflow, 'end')).toEqual([]);
    const duplicated = workflowOf(
      [start, condition, end],
      [
        ['start', 'cond'],
        ['start', 'cond'],
        ['start', 'end'],
      ],
    );
    expect(nextLevelNodes(duplicated, 'start').map((node) => node.id)).toEqual([
      'cond',
    ]);
  });

  it('effectTargets 收集各操作项的审批后生效目标', () => {
    const node = approval('a', [
      operation('approve'),
      operation('transfer', 'b'),
      operation('terminate', 'cond'),
      operation('back', 'end'),
    ]);
    expect([...effectTargets(node)].sort()).toEqual(['b', 'cond', 'end']);
    expect(
      effectTargets(approval('a', [operation('approve'), operation('draft')])),
    ).toEqual(new Set());
  });

  it('normalOutgoingEdges 去掉指向生效目标的出线；条件节点目标也跳过', () => {
    const workflow = sampleWorkflow();
    const a = workflow.nodes.find(
      (node): node is ApprovalNode =>
        node.id === 'a' && node.kind === 'approval',
    );
    if (!a) {
      throw new Error('缺少审批节点');
    }
    expect(
      normalOutgoingEdges(workflow, 'a').map((edge) => edge.targetId),
    ).toEqual(['cond', 'cc', 'end']);
    // 条件节点作为生效目标同样被跳过，且条件节点本身没有生效目标
    a.operations = [
      operation('approve'),
      operation('draft'),
      operation('transfer', 'b'),
      operation('terminate', 'cond'),
    ];
    expect(
      normalOutgoingEdges(workflow, 'a').map((edge) => edge.targetId),
    ).toEqual(['cc', 'end']);
    expect(
      normalOutgoingEdges(workflow, 'cond').map((edge) => edge.targetId),
    ).toEqual(['b', 'end']);
  });

  it('defaultBackTarget 取把任务送到本节点的上一节点；没有则为开始节点', () => {
    const actions = [
      action('a1', { action: 'submit', nodeId: 'start' }),
      action('a2', {
        action: 'approve',
        nodeId: 'a',
        taskId: 't-a',
      }),
    ];
    expect(defaultBackTarget(instanceOf('b'), actions, 't-b')).toBe('a');
    expect(defaultBackTarget(instanceOf('a'), actions, 't-a')).toBe('start');
    // 当前节点会签中已有部分同意记录，不影响上一节点
    const partial = [
      ...actions,
      action('a3', {
        action: 'approve',
        nodeId: 'b',
        taskId: 't-b',
      }),
      action('a4', {
        action: 'cc',
        nodeId: 'cc',
      }),
      action('a5', {
        action: 'transfer',
        nodeId: 'b',
        taskId: 't-b',
        transferToId: 'u-2',
      }),
    ];
    expect(defaultBackTarget(instanceOf('b'), partial, 't-b')).toBe('a');
    // 条件节点不产生流转动作，上一节点仍是送任务的审批节点
    expect(defaultBackTarget(instanceOf('b'), partial, 't-b')).toBe('a');
    // 待生效操作申请也可把任务送到审批节点
    const requested = [
      ...actions,
      action('a6', {
        action: 'request',
        nodeId: 'b',
        taskId: 't-b',
        requestedOperation: 'terminate',
      }),
    ];
    expect(defaultBackTarget(instanceOf('terminal'), requested, 't-term')).toBe(
      'b',
    );
  });

  it('defaultBackTarget 忽略退回动作，退回到上一节点后默认仍取其上一节点或开始', () => {
    const actions = [
      action('a1', { action: 'submit', nodeId: 'start' }),
      action('a2', {
        action: 'approve',
        nodeId: 'a',
        taskId: 't-a',
      }),
      action('a3', {
        action: 'back',
        nodeId: 'b',
        taskId: 't-b',
        targetNodeId: 'a',
      }),
    ];
    expect(defaultBackTarget(instanceOf('a'), actions, 't-a2')).toBe('start');
  });

  it('defaultBackTarget 只处理当前实例的流转记录', () => {
    const actions = [
      action('a1', {
        action: 'submit',
        nodeId: 'start',
        instanceId: 'wfi-2',
      }),
      action('a2', {
        action: 'approve',
        nodeId: 'a',
        instanceId: 'wfi-2',
        taskId: 't-a2',
      }),
      action('a3', { action: 'submit', nodeId: 'start' }),
    ];
    expect(defaultBackTarget(instanceOf('a'), actions, 't-a')).toBe('start');
  });
});
