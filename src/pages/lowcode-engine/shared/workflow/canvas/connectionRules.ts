/**
 * 流程画布连线 / 创建 / 删除规则（纯函数）。
 * 规则来源：Q02 规格第 2 节「只能有一个开始节点；不能连到自己、不能重复连线、
 * 不能连向开始节点、不能从结束节点连出」。
 * 现有系统没有对应规则可复用，按规格用 bpmn-js 规则禁止（非法时不出现可连接高亮）。
 */
import type { CanvasNodeKind } from './types';

export type ConnectionRejectReason =
  | 'self'
  | 'duplicate'
  | 'to-start'
  | 'from-end'
  | 'unsupported-source'
  | 'unsupported-target';

export interface ConnectionRuleEdge {
  id: string;
  sourceId: string;
  targetId: string;
}

export interface ConnectionRuleInput {
  sourceId: string;
  sourceKind: CanvasNodeKind | null;
  targetId: string;
  targetKind: CanvasNodeKind | null;
  existingEdges: ConnectionRuleEdge[];
  /** 重新连接时忽略当前连线自身 */
  ignoreEdgeId?: string;
}

export type ConnectionRuleResult =
  | { allowed: true }
  | { allowed: false; reason: ConnectionRejectReason };

export function validateConnection(
  input: ConnectionRuleInput,
): ConnectionRuleResult {
  if (!input.sourceKind) {
    return { allowed: false, reason: 'unsupported-source' };
  }
  if (!input.targetKind) {
    return { allowed: false, reason: 'unsupported-target' };
  }
  if (input.sourceId === input.targetId) {
    return { allowed: false, reason: 'self' };
  }
  if (input.sourceKind === 'end') {
    return { allowed: false, reason: 'from-end' };
  }
  if (input.targetKind === 'start') {
    return { allowed: false, reason: 'to-start' };
  }
  const duplicate = input.existingEdges.some(
    (edge) =>
      edge.id !== input.ignoreEdgeId &&
      edge.sourceId === input.sourceId &&
      edge.targetId === input.targetId,
  );
  if (duplicate) {
    return { allowed: false, reason: 'duplicate' };
  }
  return { allowed: true };
}

/** 开始节点唯一：已经有开始节点时不允许再创建开始节点。 */
export function canCreateNode(
  kind: CanvasNodeKind,
  existingKinds: CanvasNodeKind[],
): boolean {
  if (kind !== 'start') {
    return true;
  }
  return !existingKinds.includes('start');
}

/** 开始节点不可删除，其余节点允许删除（并清理关联连线）。 */
export function canDeleteNode(kind: CanvasNodeKind): boolean {
  return kind !== 'start';
}
