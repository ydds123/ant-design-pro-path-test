/**
 * 流程画布自动布局（契约 v2.0）：
 * 按从开始节点出发的层次排布：x = 80 + 层次 × 220，
 * 同一层次的节点 y 依次加 140，起点 y = 200。
 * 迁移与「整理布局」按钮共用；纯函数，返回新的流程配置。
 */
import { deepClone } from '../clone';
import type { ID, WorkflowConfig } from '../types';

export const LAYOUT_START_X = 80;
export const LAYOUT_START_Y = 200;
export const LAYOUT_LEVEL_STEP = 220;
export const LAYOUT_ROW_STEP = 140;

/** 每个节点相对开始节点的层次（BFS 最短距离）；不可达节点排在最后。 */
export function layoutLevels(config: WorkflowConfig): Record<ID, number> {
  const levels: Record<ID, number> = {};
  const start = config.nodes.find((node) => node.kind === 'start');
  if (!start) {
    const result: Record<ID, number> = {};
    for (const node of config.nodes) {
      result[node.id] = 0;
    }
    return result;
  }
  const outgoing = new Map<ID, ID[]>();
  for (const node of config.nodes) {
    outgoing.set(node.id, []);
  }
  for (const edge of config.edges) {
    outgoing.get(edge.sourceId)?.push(edge.targetId);
  }
  const queue: ID[] = [start.id];
  levels[start.id] = 0;
  for (let index = 0; index < queue.length; index += 1) {
    const current = queue[index];
    const nextLevel = (levels[current] ?? 0) + 1;
    for (const target of outgoing.get(current) ?? []) {
      if (levels[target] === undefined) {
        levels[target] = nextLevel;
        queue.push(target);
      }
    }
  }
  const maxReachable = Math.max(0, ...Object.values(levels));
  for (const node of config.nodes) {
    if (levels[node.id] === undefined) {
      levels[node.id] = maxReachable + 1;
    }
  }
  return levels;
}

/** 返回节点坐标已按层次自动排布的新流程配置。 */
export function autoLayout(config: WorkflowConfig): WorkflowConfig {
  const cloned = deepClone(config);
  const levels = layoutLevels(cloned);
  const rowByLevel = new Map<number, number>();
  for (const node of cloned.nodes) {
    const level = levels[node.id] ?? 0;
    const row = rowByLevel.get(level) ?? 0;
    rowByLevel.set(level, row + 1);
    node.position = {
      x: LAYOUT_START_X + level * LAYOUT_LEVEL_STEP,
      y: LAYOUT_START_Y + row * LAYOUT_ROW_STEP,
    };
  }
  return cloned;
}
