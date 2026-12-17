/**
 * WorkflowConfig（契约 v2.0）与 bpmn-js 元素 / BPMN XML 的双向转换（纯函数）。
 * - 节点类型对应：start→bpmn:StartEvent、approval→bpmn:UserTask、
 *   condition→bpmn:ExclusiveGateway、cc→bpmn:ServiceTask（带自定义标记）、
 *   end→bpmn:EndEvent（result=terminated 时带 TerminateEventDefinition）。
 * - 坐标取节点 position（bpmn-js 图形左上角）；连线折点取 edge.waypoints，
 *   没有时按正交路由自动生成。
 * - 业务属性（审批人员、表单内容等）只存在 WorkflowConfig 中，不写进 BPMN 扩展属性。
 */
import { deepClone } from '../../../engine/clone';
import type {
  AssigneeSpec,
  CanvasPosition,
  ID,
  WorkflowConfig,
  WorkflowEdge,
  WorkflowNode,
} from '../../../engine/types';
import type {
  BpmnElementLike,
  CanvasNodeKind,
  DiagramConnection,
  DiagramShape,
  DiagramSnapshot,
} from './types';

export const BPMN_TYPE_BY_KIND: Record<CanvasNodeKind, string> = {
  start: 'bpmn:StartEvent',
  approval: 'bpmn:UserTask',
  condition: 'bpmn:ExclusiveGateway',
  cc: 'bpmn:ServiceTask',
  end: 'bpmn:EndEvent',
};

/** 抄送节点（ServiceTask）的 BPMN 标记，写在 implementation 属性上。 */
export const CC_MARKER = 'lowcode-cc';

const SUPPORTED_TYPES = new Set<string>(Object.values(BPMN_TYPE_BY_KIND));

export function nodeKindFromBpmnType(type: string): CanvasNodeKind | null {
  switch (type) {
    case 'bpmn:StartEvent':
      return 'start';
    case 'bpmn:UserTask':
      return 'approval';
    case 'bpmn:ExclusiveGateway':
      return 'condition';
    case 'bpmn:ServiceTask':
      return 'cc';
    case 'bpmn:EndEvent':
      return 'end';
    default:
      return null;
  }
}

export function isSupportedBpmnType(type: string): boolean {
  return SUPPORTED_TYPES.has(type);
}

/** bpmn-js 默认图形尺寸（与现有系统一致）。 */
export function shapeSizeForType(type: string): {
  width: number;
  height: number;
} {
  switch (type) {
    case 'bpmn:StartEvent':
    case 'bpmn:EndEvent':
      return { width: 36, height: 36 };
    case 'bpmn:ExclusiveGateway':
      return { width: 50, height: 50 };
    case 'bpmn:UserTask':
    case 'bpmn:ServiceTask':
      return { width: 100, height: 80 };
    default:
      return { width: 100, height: 80 };
  }
}

function emptyAssigneeSpec(): AssigneeSpec {
  return {
    users: { source: 'none' },
    depts: { source: 'none' },
    posts: { source: 'none' },
    roles: { source: 'none' },
  };
}

export interface NodeFactoryContext {
  kind: CanvasNodeKind;
  id: ID;
  /** 画布元素上的名称（新拖入的节点可能为空） */
  name: string;
  existingNodes: WorkflowNode[];
}

export interface DiagramToWorkflowOptions {
  createNode?: (context: NodeFactoryContext) => WorkflowNode;
  createEdge?: (context: {
    id: ID;
    sourceId: ID;
    targetId: ID;
  }) => WorkflowEdge;
}

function createFallbackNode(
  context: NodeFactoryContext,
  x: number,
  y: number,
  terminate: boolean,
): WorkflowNode {
  const { id, kind, name } = context;
  const position = { x, y };
  switch (kind) {
    case 'start':
      return {
        id,
        kind,
        name: name || '开始',
        position,
        statusOptionId: null,
        fieldPermissions: [],
        fieldDefaults: [],
      };
    case 'approval':
      return {
        id,
        kind,
        name: name || '审批节点',
        position,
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
        ],
        operationsConfigured: false,
        fieldPermissionsConfigured: false,
        assignee: emptyAssigneeSpec(),
        sign: {
          required: false,
          scope: 'any',
          signers: emptyAssigneeSpec(),
          multiple: false,
        },
        mode: 'any',
        ratio: null,
      };
    case 'condition':
      return { id, kind, name: name || '条件分支', position };
    case 'cc':
      return {
        id,
        kind,
        name: name || '抄送节点',
        position,
        recipients: emptyAssigneeSpec(),
      };
    case 'end':
      return {
        id,
        kind,
        name: name || '结束节点',
        position,
        result: terminate ? 'terminated' : 'approved',
        statusOptionId: null,
      };
  }
}

/** 由两条正交（水平 / 垂直）线段组成的默认折点，结果确定可复现。 */
export function autoRouteWaypoints(
  source: { x: number; y: number; width: number; height: number },
  target: { x: number; y: number; width: number; height: number },
): CanvasPosition[] {
  const sc = {
    x: Math.round(source.x + source.width / 2),
    y: Math.round(source.y + source.height / 2),
  };
  const tc = {
    x: Math.round(target.x + target.width / 2),
    y: Math.round(target.y + target.height / 2),
  };

  if (source.x + source.width + 10 <= target.x) {
    const start = { x: source.x + source.width, y: sc.y };
    const end = { x: target.x, y: tc.y };
    if (start.y === end.y) {
      return [start, end];
    }
    const midX = Math.round((start.x + end.x) / 2);
    return [start, { x: midX, y: start.y }, { x: midX, y: end.y }, end];
  }
  if (target.x + target.width + 10 <= source.x) {
    const start = { x: source.x, y: sc.y };
    const end = { x: target.x + target.width, y: tc.y };
    const topY = Math.round(Math.min(source.y, target.y) - 40);
    return [start, { x: start.x, y: topY }, { x: end.x, y: topY }, end];
  }
  if (source.y + source.height + 10 <= target.y) {
    const start = { x: sc.x, y: source.y + source.height };
    const end = { x: tc.x, y: target.y };
    if (start.x === end.x) {
      return [start, end];
    }
    const midY = Math.round((start.y + end.y) / 2);
    return [start, { x: start.x, y: midY }, { x: end.x, y: midY }, end];
  }
  if (target.y + target.height + 10 <= source.y) {
    const start = { x: sc.x, y: source.y };
    const end = { x: tc.x, y: target.y + target.height };
    if (start.x === end.x) {
      return [start, end];
    }
    const midY = Math.round((start.y + end.y) / 2);
    return [start, { x: start.x, y: midY }, { x: end.x, y: midY }, end];
  }
  // 节点重叠或斜向紧邻：从上方绕行
  const start = { x: sc.x, y: source.y };
  const end = { x: tc.x, y: target.y + target.height };
  const topY = Math.round(Math.min(source.y, target.y) - 40);
  return [start, { x: start.x, y: topY }, { x: end.x, y: topY }, end];
}

function cloneWaypoints(
  waypoints: CanvasPosition[] | undefined,
): CanvasPosition[] | undefined {
  if (!waypoints || waypoints.length < 2) {
    return undefined;
  }
  return waypoints.map((point) => ({ x: point.x, y: point.y }));
}

/** WorkflowConfig → 画布图形 / 连线（不含业务属性）。 */
export function workflowToDiagram(config: WorkflowConfig): DiagramSnapshot {
  const shapes: DiagramShape[] = config.nodes.map((node) => {
    const type = BPMN_TYPE_BY_KIND[node.kind];
    const size = shapeSizeForType(type);
    return {
      id: node.id,
      type,
      name: node.name,
      x: node.position.x,
      y: node.position.y,
      width: size.width,
      height: size.height,
      ...(node.kind === 'end'
        ? { terminate: node.result === 'terminated' }
        : {}),
    };
  });
  const nodeIds = new Set(config.nodes.map((node) => node.id));
  const connections: DiagramConnection[] = config.edges
    .filter((edge) => nodeIds.has(edge.sourceId) && nodeIds.has(edge.targetId))
    .map((edge) => {
      const waypoints = cloneWaypoints(edge.waypoints);
      return {
        id: edge.id,
        type: 'bpmn:SequenceFlow',
        sourceId: edge.sourceId,
        targetId: edge.targetId,
        ...(waypoints ? { waypoints } : {}),
      };
    });
  return { shapes, connections };
}

function readElementType(element: BpmnElementLike): string {
  return element.businessObject?.$type ?? element.type;
}

function isTerminateEndElement(element: BpmnElementLike): boolean {
  const definitions = element.businessObject?.eventDefinitions ?? [];
  return definitions.some(
    (definition) =>
      definition.$type === 'bpmn:TerminateEventDefinition' ||
      definition.$type === 'terminateEventDefinition',
  );
}

/** bpmn-js 元素列表（elementRegistry.getAll()）→ 画布图形 / 连线快照。 */
export function diagramFromElements(
  elements: BpmnElementLike[],
): DiagramSnapshot {
  const shapes: DiagramShape[] = [];
  const connections: DiagramConnection[] = [];
  for (const element of elements) {
    if (element.labelTarget || element.type === 'label') {
      continue;
    }
    const type = readElementType(element);
    if (type === 'bpmn:SequenceFlow') {
      const sourceId = element.source?.id;
      const targetId = element.target?.id;
      if (!sourceId || !targetId) {
        continue;
      }
      const waypoints = cloneWaypoints(
        (element.waypoints ?? []).map((point) => ({
          x: Math.round(point.x),
          y: Math.round(point.y),
        })),
      );
      connections.push({
        id: element.id,
        type,
        sourceId,
        targetId,
        ...(waypoints ? { waypoints } : {}),
      });
      continue;
    }
    if (!isSupportedBpmnType(type)) {
      continue;
    }
    if (typeof element.x !== 'number' || typeof element.y !== 'number') {
      continue;
    }
    const size = shapeSizeForType(type);
    shapes.push({
      id: element.id,
      type,
      name: element.businessObject?.name ?? element.name ?? '',
      x: Math.round(element.x),
      y: Math.round(element.y),
      width: typeof element.width === 'number' ? element.width : size.width,
      height: typeof element.height === 'number' ? element.height : size.height,
      ...(type === 'bpmn:EndEvent'
        ? { terminate: isTerminateEndElement(element) }
        : {}),
    });
  }
  return { shapes, connections };
}

/**
 * 画布快照 → WorkflowConfig：业务属性沿用 previous 中同 id 的节点 / 连线，
 * 新增元素由 createNode / createEdge 生成默认值；删除的元素随之移除。
 * previous 不被修改。
 */
export function diagramToWorkflow(
  previous: WorkflowConfig,
  snapshot: DiagramSnapshot,
  options: DiagramToWorkflowOptions = {},
): WorkflowConfig {
  const shapeById = new Map<string, DiagramShape>(
    snapshot.shapes.map((shape) => [shape.id, shape]),
  );

  const nextNodes: WorkflowNode[] = [];
  const keptShapeIds = new Set<string>();

  for (const existing of previous.nodes) {
    const shape = shapeById.get(existing.id);
    if (!shape) {
      continue;
    }
    const kind = nodeKindFromBpmnType(shape.type);
    if (kind !== existing.kind) {
      // 类型变化的元素按新节点处理（例如替换元素）
      continue;
    }
    const updated = deepClone(existing);
    updated.name = shape.name;
    updated.position = { x: shape.x, y: shape.y };
    nextNodes.push(updated);
    keptShapeIds.add(existing.id);
  }

  const existingNodesForFactory = previous.nodes;
  for (const shape of snapshot.shapes) {
    if (keptShapeIds.has(shape.id)) {
      continue;
    }
    const kind = nodeKindFromBpmnType(shape.type);
    if (!kind) {
      continue;
    }
    const context: NodeFactoryContext = {
      kind,
      id: shape.id,
      name: shape.name,
      existingNodes: existingNodesForFactory,
    };
    const created: WorkflowNode = options.createNode
      ? options.createNode(context)
      : createFallbackNode(
          { ...context, name: '' },
          shape.x,
          shape.y,
          Boolean(shape.terminate),
        );
    const name = shape.name.trim().length > 0 ? shape.name : created.name;
    const nextNode: WorkflowNode = {
      ...created,
      id: shape.id,
      name,
      position: { x: shape.x, y: shape.y },
    };
    if (nextNode.kind === 'end' && options.createNode) {
      nextNode.result = shape.terminate ? 'terminated' : 'approved';
    }
    nextNodes.push(nextNode);
  }

  const nodeIds = new Set(nextNodes.map((node) => node.id));
  const connectionById = new Map<string, DiagramConnection>(
    snapshot.connections
      .filter(
        (connection) =>
          connection.type === 'bpmn:SequenceFlow' &&
          nodeIds.has(connection.sourceId) &&
          nodeIds.has(connection.targetId),
      )
      .map((connection) => [connection.id, connection]),
  );

  const nextEdges: WorkflowEdge[] = [];
  const keptEdgeIds = new Set<string>();
  for (const existing of previous.edges) {
    const connection = connectionById.get(existing.id);
    if (!connection) {
      continue;
    }
    const updated = deepClone(existing);
    updated.sourceId = connection.sourceId;
    updated.targetId = connection.targetId;
    const waypoints = cloneWaypoints(connection.waypoints);
    if (waypoints) {
      updated.waypoints = waypoints;
    }
    nextEdges.push(updated);
    keptEdgeIds.add(existing.id);
  }

  for (const connection of connectionById.values()) {
    if (keptEdgeIds.has(connection.id)) {
      continue;
    }
    const waypoints = cloneWaypoints(connection.waypoints);
    const created: WorkflowEdge = options.createEdge
      ? options.createEdge({
          id: connection.id,
          sourceId: connection.sourceId,
          targetId: connection.targetId,
        })
      : {
          id: connection.id,
          sourceId: connection.sourceId,
          targetId: connection.targetId,
          condition: null,
          isDefault: false,
        };
    nextEdges.push(waypoints ? { ...created, waypoints } : { ...created });
  }

  return { ...deepClone(previous), nodes: nextNodes, edges: nextEdges };
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function roundPosition(value: number): number {
  return Math.round(value);
}

/**
 * WorkflowConfig → BPMN XML（仅供 bpmn-js 在内存中渲染，不持久化 XML）。
 * 节点坐标来自 position；连线折点优先用 waypoints，没有时自动布线。
 */
export function buildBpmnXml(config: WorkflowConfig): string {
  const processId = 'Process_lowcode';
  const nodes = config.nodes;
  const nodeById = new Map<ID, WorkflowNode>(
    nodes.map((node) => [node.id, node]),
  );
  const boundsById = new Map<
    ID,
    { x: number; y: number; width: number; height: number }
  >();
  for (const node of nodes) {
    const type = BPMN_TYPE_BY_KIND[node.kind];
    const size = shapeSizeForType(type);
    boundsById.set(node.id, {
      x: roundPosition(node.position.x),
      y: roundPosition(node.position.y),
      width: size.width,
      height: size.height,
    });
  }

  // 标准 BPMN 的流程节点可带 incoming / outgoing 引用；bpmn-auto-layout 依赖这些引用
  // 建立有向图（只写 sequenceFlow 的 sourceRef/targetRef 时 moddle 不会回填节点的 outgoing/incoming）。
  const incomingById = new Map<ID, string[]>();
  const outgoingById = new Map<ID, string[]>();
  for (const edge of config.edges) {
    if (!nodeById.has(edge.sourceId) || !nodeById.has(edge.targetId)) {
      continue;
    }
    const edgeRef = escapeXml(edge.id);
    const incoming = incomingById.get(edge.targetId) ?? [];
    incoming.push(edgeRef);
    incomingById.set(edge.targetId, incoming);
    const outgoing = outgoingById.get(edge.sourceId) ?? [];
    outgoing.push(edgeRef);
    outgoingById.set(edge.sourceId, outgoing);
  }
  const flowRefs = (nodeId: ID): string => {
    const parts: string[] = [];
    for (const edgeId of incomingById.get(nodeId) ?? []) {
      parts.push(`<bpmn:incoming>${edgeId}</bpmn:incoming>`);
    }
    for (const edgeId of outgoingById.get(nodeId) ?? []) {
      parts.push(`<bpmn:outgoing>${edgeId}</bpmn:outgoing>`);
    }
    return parts.join('');
  };
  const wrapElement = (
    openTag: string,
    nodeId: ID,
    innerContent = '',
  ): string => {
    const content = `${flowRefs(nodeId)}${innerContent}`;
    if (content.length === 0) {
      return `${openTag} />`;
    }
    return `${openTag}>${content}</${openTag.slice(1).split(' ')[0]}>`;
  };

  const flowElements: string[] = [];
  const shapesDi: string[] = [];
  for (const node of nodes) {
    const id = escapeXml(node.id);
    const name = escapeXml(node.name);
    const bounds = boundsById.get(node.id);
    if (!bounds) {
      continue;
    }
    switch (node.kind) {
      case 'start':
        flowElements.push(
          wrapElement(`<bpmn:startEvent id="${id}" name="${name}"`, node.id),
        );
        break;
      case 'approval':
        flowElements.push(
          wrapElement(`<bpmn:userTask id="${id}" name="${name}"`, node.id),
        );
        break;
      case 'condition':
        flowElements.push(
          wrapElement(
            `<bpmn:exclusiveGateway id="${id}" name="${name}"`,
            node.id,
          ),
        );
        break;
      case 'cc':
        flowElements.push(
          wrapElement(
            `<bpmn:serviceTask id="${id}" name="${name}" implementation="${CC_MARKER}"`,
            node.id,
          ),
        );
        break;
      case 'end':
        if (node.result === 'terminated') {
          flowElements.push(
            wrapElement(
              `<bpmn:endEvent id="${id}" name="${name}"`,
              node.id,
              `<bpmn:terminateEventDefinition id="${id}_terminateDef" />`,
            ),
          );
        } else {
          flowElements.push(
            wrapElement(`<bpmn:endEvent id="${id}" name="${name}"`, node.id),
          );
        }
        break;
    }
    shapesDi.push(
      `<bpmndi:BPMNShape id="${id}_di" bpmnElement="${id}"><dc:Bounds x="${bounds.x}" y="${bounds.y}" width="${bounds.width}" height="${bounds.height}" /></bpmndi:BPMNShape>`,
    );
  }

  const edgesDi: string[] = [];
  for (const edge of config.edges) {
    const source = nodeById.get(edge.sourceId);
    const target = nodeById.get(edge.targetId);
    const sourceBounds = boundsById.get(edge.sourceId);
    const targetBounds = boundsById.get(edge.targetId);
    if (!source || !target || !sourceBounds || !targetBounds) {
      continue;
    }
    const id = escapeXml(edge.id);
    flowElements.push(
      `<bpmn:sequenceFlow id="${id}" sourceRef="${escapeXml(edge.sourceId)}" targetRef="${escapeXml(edge.targetId)}" />`,
    );
    const waypoints =
      edge.waypoints && edge.waypoints.length >= 2
        ? edge.waypoints
        : autoRouteWaypoints(sourceBounds, targetBounds);
    const points = waypoints
      .map(
        (point) =>
          `<di:waypoint x="${roundPosition(point.x)}" y="${roundPosition(point.y)}" />`,
      )
      .join('');
    edgesDi.push(
      `<bpmndi:BPMNEdge id="${id}_di" bpmnElement="${id}">${points}</bpmndi:BPMNEdge>`,
    );
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" id="Definitions_lowcode" targetNamespace="http://lowcode.demo/bpmn">',
    `<bpmn:process id="${processId}" isExecutable="false">`,
    ...flowElements,
    '</bpmn:process>',
    '<bpmndi:BPMNDiagram id="BPMNDiagram_lowcode">',
    `<bpmndi:BPMNPlane id="BPMNPlane_lowcode" bpmnElement="${processId}">`,
    ...shapesDi,
    ...edgesDi,
    '</bpmndi:BPMNPlane>',
    '</bpmndi:BPMNDiagram>',
    '</bpmn:definitions>',
  ].join('');
}
