/**
 * 流程画布（bpmn-js）与 WorkflowConfig 之间的纯数据模型。
 * 本文件不依赖 DOM 与 bpmn-js 运行时，供转换、规则、测试共用。
 */
import type { CanvasPosition } from '../../../engine/types';

export type CanvasNodeKind = 'start' | 'approval' | 'condition' | 'cc' | 'end';

/** 从画布读取到的图形（坐标单位 px，缩放 100% 时）。 */
export interface DiagramShape {
  id: string;
  /** bpmn-js 元素类型，如 bpmn:UserTask */
  type: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** 结束事件是否带 TerminateEventDefinition */
  terminate?: boolean;
}

/** 从画布读取到的连线。waypoints 为空表示配置里未存折点。 */
export interface DiagramConnection {
  id: string;
  type: string;
  sourceId: string;
  targetId: string;
  waypoints?: CanvasPosition[];
}

export interface DiagramSnapshot {
  shapes: DiagramShape[];
  connections: DiagramConnection[];
}

/** 只读画布（审批进度 / 流程节点）的节点状态。 */
export type FlowNodeState = 'done' | 'active' | 'pending' | 'skipped';

/** 节点或连线被选中的目标。 */
export type CanvasSelection =
  | { kind: 'node'; id: string }
  | { kind: 'edge'; id: string };

/** 兼容 bpmn-js 元素对象的最小结构（用于纯函数读取）。 */
export interface BpmnElementLike {
  id: string;
  type: string;
  name?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  labelTarget?: unknown;
  waypoints?: Array<{ x: number; y: number }>;
  source?: { id?: string } | null;
  target?: { id?: string } | null;
  businessObject?: {
    $type?: string;
    name?: string;
    eventDefinitions?: Array<{ $type?: string }>;
  } | null;
}
