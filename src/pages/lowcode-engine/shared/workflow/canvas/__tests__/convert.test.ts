import type {
  ApprovalNode,
  CcNode,
  ConditionNode,
  EndNode,
  StartNode,
  WorkflowConfig,
  WorkflowEdge,
} from '../../../../engine/types';
import {
  canCreateNode,
  canDeleteNode,
  validateConnection,
} from '../connectionRules';
import {
  autoRouteWaypoints,
  buildBpmnXml,
  CC_MARKER,
  diagramFromElements,
  diagramToWorkflow,
  workflowToDiagram,
} from '../convert';
import type { BpmnElementLike, DiagramSnapshot } from '../types';

function sampleConfig(): WorkflowConfig {
  const start: StartNode = {
    id: 'n-start',
    kind: 'start',
    name: '开始',
    position: { x: 80, y: 200 },
    statusOptionId: 'oi-wf-draft',
    fieldPermissions: [],
    fieldDefaults: [],
  };
  const approval: ApprovalNode = {
    id: 'n-approval',
    kind: 'approval',
    name: '部门审批',
    position: { x: 300, y: 200 },
    defaultComment: '同意。',
    statusOptionId: 'oi-wf-processing',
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
        key: 'back',
        label: '退回',
        category: 'other',
        effectAfterNodeId: null,
      },
      {
        key: 'terminate',
        label: '终止',
        category: 'other',
        effectAfterNodeId: null,
      },
    ],
    operationsConfigured: true,
    fieldPermissionsConfigured: true,
    assignee: {
      users: { source: 'fixed', ids: ['u-1'] },
      depts: { source: 'none' },
      posts: { source: 'none' },
      roles: { source: 'none' },
    },
    sign: {
      required: true,
      scope: 'any',
      signers: {
        users: { source: 'none' },
        depts: { source: 'none' },
        posts: { source: 'none' },
        roles: { source: 'none' },
      },
      multiple: false,
    },
    mode: 'ratio',
    ratio: 60,
  };
  const condition: ConditionNode = {
    id: 'n-condition',
    kind: 'condition',
    name: '是否重大',
    position: { x: 520, y: 200 },
  };
  const cc: CcNode = {
    id: 'n-cc',
    kind: 'cc',
    name: '抄送安环部',
    position: { x: 740, y: 200 },
    recipients: {
      users: { source: 'none' },
      depts: { source: 'fixed', ids: ['d-1'] },
      posts: { source: 'none' },
      roles: { source: 'none' },
    },
  };
  const endApproved: EndNode = {
    id: 'n-end',
    kind: 'end',
    name: '通过',
    position: { x: 960, y: 200 },
    result: 'approved',
    statusOptionId: 'oi-wf-approved',
  };
  const endTerminated: EndNode = {
    id: 'n-end-terminate',
    kind: 'end',
    name: '终止',
    position: { x: 960, y: 340 },
    result: 'terminated',
    statusOptionId: 'oi-wf-terminated',
  };
  const edges: WorkflowEdge[] = [
    {
      id: 'e-start-approval',
      sourceId: 'n-start',
      targetId: 'n-approval',
      condition: null,
      isDefault: false,
    },
    {
      id: 'e-approval-condition',
      sourceId: 'n-approval',
      targetId: 'n-condition',
      condition: null,
      isDefault: false,
    },
    {
      id: 'e-condition-default',
      sourceId: 'n-condition',
      targetId: 'n-end',
      condition: null,
      isDefault: true,
      waypoints: [
        { x: 570, y: 225 },
        { x: 640, y: 225 },
        { x: 640, y: 218 },
        { x: 960, y: 218 },
      ],
    },
    {
      id: 'e-approval-cc',
      sourceId: 'n-approval',
      targetId: 'n-cc',
      condition: {
        match: 'all',
        rules: [
          {
            ref: { kind: 'field', fieldId: 'fld-level' },
            op: 'eq',
            value: 'major',
          },
        ],
      },
      isDefault: false,
    },
    {
      id: 'e-cc-end',
      sourceId: 'n-cc',
      targetId: 'n-end',
      condition: null,
      isDefault: false,
    },
    {
      id: 'e-condition-terminate',
      sourceId: 'n-condition',
      targetId: 'n-end-terminate',
      condition: null,
      isDefault: false,
    },
  ];
  return {
    statusSourceId: 'os-wf-status',
    actionStatus: {
      back: 'oi-wf-rejected',
      withdraw: 'oi-wf-withdrawn',
      terminate: 'oi-wf-terminated',
    },
    document: {
      titleFieldId: null,
      codeFieldId: null,
      deptFieldId: null,
    },
    nodes: [start, approval, condition, cc, endApproved, endTerminated],
    edges,
  };
}

function elementsFromSnapshot(
  snapshot: DiagramSnapshot,
  previous: WorkflowConfig,
): BpmnElementLike[] {
  const nodesById = new Map(previous.nodes.map((node) => [node.id, node]));
  const shapes: BpmnElementLike[] = snapshot.shapes.map((shape) => {
    const node = nodesById.get(shape.id);
    return {
      id: shape.id,
      type: shape.type,
      name: shape.name,
      x: shape.x,
      y: shape.y,
      width: shape.width,
      height: shape.height,
      businessObject: {
        $type: shape.type,
        name: shape.name,
        eventDefinitions:
          node?.kind === 'end' && node.result === 'terminated'
            ? [{ $type: 'bpmn:TerminateEventDefinition' }]
            : [],
      },
    };
  });
  const connections: BpmnElementLike[] = snapshot.connections.map(
    (connection) => ({
      id: connection.id,
      type: 'bpmn:SequenceFlow',
      waypoints: connection.waypoints,
      source: { id: connection.sourceId },
      target: { id: connection.targetId },
      businessObject: { $type: 'bpmn:SequenceFlow' },
    }),
  );
  return [...shapes, ...connections];
}

describe('流程画布双向转换（Q02 验收 8.1.1）', () => {
  it('五种节点、终止结束与连线折点转换后再转回，结果不变', () => {
    const config = sampleConfig();
    const diagram = workflowToDiagram(config);
    expect(diagram.shapes).toHaveLength(6);
    expect(diagram.connections).toHaveLength(6);
    const types = diagram.shapes.map((shape) => shape.type);
    expect(types).toEqual([
      'bpmn:StartEvent',
      'bpmn:UserTask',
      'bpmn:ExclusiveGateway',
      'bpmn:ServiceTask',
      'bpmn:EndEvent',
      'bpmn:EndEvent',
    ]);
    expect(
      diagram.shapes.find((shape) => shape.id === 'n-end-terminate')?.terminate,
    ).toBe(true);
    expect(
      diagram.connections.find((item) => item.id === 'e-condition-default')
        ?.waypoints,
    ).toHaveLength(4);

    const elements = elementsFromSnapshot(diagram, config);
    const parsed = diagramFromElements(elements);
    const back = diagramToWorkflow(config, parsed);
    expect(back).toEqual(config);
    // 未带 waypoints 的连线不会凭空多出折点
    expect(
      back.edges.find((edge) => edge.id === 'e-start-approval')?.waypoints,
    ).toBeUndefined();
  });

  it('从元素快照新建流程节点：五种节点、终止结束与默认属性', () => {
    const config = sampleConfig();
    const diagram = workflowToDiagram(config);
    const elements = elementsFromSnapshot(diagram, config);
    const snapshot = diagramFromElements(elements);
    const empty: WorkflowConfig = { ...config, nodes: [], edges: [] };
    const created = diagramToWorkflow(empty, snapshot);
    expect(created.nodes).toHaveLength(6);
    const kinds = created.nodes.map((node) => node.kind);
    expect(kinds).toEqual([
      'start',
      'approval',
      'condition',
      'cc',
      'end',
      'end',
    ]);
    const terminated = created.nodes.find(
      (node): node is EndNode => node.kind === 'end' && node.name === '终止',
    );
    expect(terminated?.result).toBe('terminated');
    const end = created.nodes.find(
      (node): node is EndNode => node.kind === 'end' && node.name === '通过',
    );
    expect(end?.result).toBe('approved');
    expect(created.nodes.every((node) => node.name.length > 0)).toBe(true);
    const approval = created.nodes.find(
      (node): node is ApprovalNode => node.kind === 'approval',
    );
    expect(approval?.mode).toBe('any');
    expect(approval?.operations).toEqual([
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
    ]);
    expect(approval?.operationsConfigured).toBe(false);
    expect(approval?.fieldPermissionsConfigured).toBe(false);
    expect(approval?.sign).toEqual({
      required: false,
      scope: 'any',
      signers: {
        users: { source: 'none' },
        depts: { source: 'none' },
        posts: { source: 'none' },
        roles: { source: 'none' },
      },
      multiple: false,
    });
    expect(created.edges).toHaveLength(6);
    expect(created.edges.every((edge) => edge.condition === null)).toBe(true);
    expect(created.edges.every((edge) => edge.isDefault === false)).toBe(true);
  });

  it('删除画布元素后同步移除节点与相关连线，保留其余业务属性', () => {
    const config = sampleConfig();
    const diagram = workflowToDiagram(config);
    const snapshot: DiagramSnapshot = {
      shapes: diagram.shapes.filter((shape) => shape.id !== 'n-cc'),
      connections: diagram.connections.filter(
        (connection) =>
          connection.sourceId !== 'n-cc' && connection.targetId !== 'n-cc',
      ),
    };
    const next = diagramToWorkflow(config, snapshot);
    expect(next.nodes.some((node) => node.id === 'n-cc')).toBe(false);
    expect(next.edges).toHaveLength(4);
    expect(
      next.edges.find((edge) => edge.id === 'e-approval-cc'),
    ).toBeUndefined();
    expect(next.nodes.find((node) => node.id === 'n-approval')).toEqual(
      config.nodes.find((node) => node.id === 'n-approval'),
    );
  });

  it('生成 BPMN XML：包含五种节点、终止结束、抄送标记与折点', () => {
    const config = sampleConfig();
    const xml = buildBpmnXml(config);
    expect(xml).toContain('<bpmn:startEvent id="n-start"');
    expect(xml).toContain('<bpmn:userTask id="n-approval"');
    expect(xml).toContain('<bpmn:exclusiveGateway id="n-condition"');
    expect(xml).toContain(
      `<bpmn:serviceTask id="n-cc" name="抄送安环部" implementation="${CC_MARKER}"`,
    );
    expect(xml).toContain('<bpmn:endEvent id="n-end"');
    expect(xml).toContain('<bpmn:terminateEventDefinition');
    expect(xml).toContain(
      '<bpmn:sequenceFlow id="e-condition-default" sourceRef="n-condition" targetRef="n-end"',
    );
    expect(xml).toContain('<di:waypoint x="570" y="225" />');
    expect(xml).toContain('bpmndi:BPMNEdge id="e-start-approval_di"');
    // 没有折点的连线自动生成正交折点
    expect(xml).toContain('bpmndi:BPMNEdge id="e-approval-condition_di"');
    expect(xml).toMatch(
      /bpmndi:BPMNEdge id="e-approval-condition_di" bpmnElement="e-approval-condition"><di:waypoint/,
    );
    // 特殊字符转义
    const special = sampleConfig();
    special.nodes[0].name = '开始<&"';
    expect(buildBpmnXml(special)).toContain('name="开始&lt;&amp;&quot;"');
  });

  it('autoRouteWaypoints 生成确定的正交折点', () => {
    const forward = autoRouteWaypoints(
      { x: 0, y: 0, width: 36, height: 36 },
      { x: 200, y: 100, width: 100, height: 80 },
    );
    expect(forward.length).toBeGreaterThanOrEqual(2);
    expect(forward).toEqual(
      autoRouteWaypoints(
        { x: 0, y: 0, width: 36, height: 36 },
        { x: 200, y: 100, width: 100, height: 80 },
      ),
    );
  });
});

describe('画布连线与节点规则（Q02 验收 8.1.1 规则覆盖）', () => {
  const existingEdges = [{ id: 'e1', sourceId: 'start', targetId: 'approval' }];

  it('允许合法的顺向连接', () => {
    expect(
      validateConnection({
        sourceId: 'approval',
        sourceKind: 'approval',
        targetId: 'end',
        targetKind: 'end',
        existingEdges,
      }),
    ).toEqual({ allowed: true });
  });

  it('不能连到自身', () => {
    expect(
      validateConnection({
        sourceId: 'approval',
        sourceKind: 'approval',
        targetId: 'approval',
        targetKind: 'approval',
        existingEdges,
      }),
    ).toEqual({ allowed: false, reason: 'self' });
  });

  it('不能重复连线', () => {
    expect(
      validateConnection({
        sourceId: 'start',
        sourceKind: 'start',
        targetId: 'approval',
        targetKind: 'approval',
        existingEdges,
      }),
    ).toEqual({ allowed: false, reason: 'duplicate' });
    expect(
      validateConnection({
        sourceId: 'start',
        sourceKind: 'start',
        targetId: 'approval',
        targetKind: 'approval',
        existingEdges,
        ignoreEdgeId: 'e1',
      }),
    ).toEqual({ allowed: true });
  });

  it('不能连向开始节点', () => {
    expect(
      validateConnection({
        sourceId: 'approval',
        sourceKind: 'approval',
        targetId: 'start',
        targetKind: 'start',
        existingEdges,
      }),
    ).toEqual({ allowed: false, reason: 'to-start' });
  });

  it('不能从结束节点连出', () => {
    expect(
      validateConnection({
        sourceId: 'end',
        sourceKind: 'end',
        targetId: 'approval',
        targetKind: 'approval',
        existingEdges,
      }),
    ).toEqual({ allowed: false, reason: 'from-end' });
  });

  it('不支持的节点类型拒绝连接', () => {
    expect(
      validateConnection({
        sourceId: 'x',
        sourceKind: null,
        targetId: 'approval',
        targetKind: 'approval',
        existingEdges,
      }),
    ).toEqual({ allowed: false, reason: 'unsupported-source' });
    expect(
      validateConnection({
        sourceId: 'approval',
        sourceKind: 'approval',
        targetId: 'x',
        targetKind: null,
        existingEdges,
      }),
    ).toEqual({ allowed: false, reason: 'unsupported-target' });
  });

  it('只能有一个开始节点，开始节点不可删除', () => {
    expect(canCreateNode('start', [])).toBe(true);
    expect(canCreateNode('start', ['start', 'approval'])).toBe(false);
    expect(canCreateNode('approval', ['start'])).toBe(true);
    expect(canDeleteNode('start')).toBe(false);
    expect(canDeleteNode('approval')).toBe(true);
  });
});
