/**
 * 流程布局体检（发布前提示，不阻断发布；纯函数）：
 * 1. 节点外框重叠；
 * 2. 连线穿过非端点节点；
 * 3. 连线交叉数超过节点数。
 */
import {
  autoRouteWaypoints,
  BPMN_TYPE_BY_KIND,
  shapeSizeForType,
} from '../../shared/workflow/canvas/convert';
import type {
  CanvasPosition,
  ID,
  WorkflowConfig,
  WorkflowEdge,
} from '../types';

export interface WorkflowLayoutLintResult {
  nodeCount: number;
  /** 节点外框重叠的对数 */
  overlapCount: number;
  /** 连线穿过非端点节点的（连线 × 节点）处数 */
  throughNodeCount: number;
  /** 不同连线之间的交叉点数 */
  crossingCount: number;
  hasProblem: boolean;
}

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const EPSILON = 1e-6;

function nodeRects(config: WorkflowConfig): Map<ID, Rect> {
  const result = new Map<ID, Rect>();
  for (const node of config.nodes) {
    const size = shapeSizeForType(BPMN_TYPE_BY_KIND[node.kind]);
    result.set(node.id, {
      x: node.position.x,
      y: node.position.y,
      width: size.width,
      height: size.height,
    });
  }
  return result;
}

function edgeWaypoints(
  edge: WorkflowEdge,
  rects: Map<ID, Rect>,
): CanvasPosition[] {
  if (edge.waypoints && edge.waypoints.length >= 2) {
    return edge.waypoints;
  }
  const source = rects.get(edge.sourceId);
  const target = rects.get(edge.targetId);
  if (!source || !target) {
    return [];
  }
  return autoRouteWaypoints(source, target);
}

function overlaps(first: Rect, second: Rect): boolean {
  const left = Math.max(first.x, second.x);
  const right = Math.min(first.x + first.width, second.x + second.width);
  const top = Math.max(first.y, second.y);
  const bottom = Math.min(first.y + first.height, second.y + second.height);
  return right - left > EPSILON && bottom - top > EPSILON;
}

/** 线段是否穿过矩形内部（只接触边界不算）。 */
function segmentCrossesRectInterior(
  start: CanvasPosition,
  end: CanvasPosition,
  rect: Rect,
): boolean {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const interval = (
    origin: number,
    direction: number,
    min: number,
    max: number,
  ): [number, number] | null => {
    if (Math.abs(direction) < EPSILON) {
      return origin > min + EPSILON && origin < max - EPSILON ? [0, 1] : null;
    }
    const first = (min - origin) / direction;
    const second = (max - origin) / direction;
    const low = Math.min(first, second);
    const high = Math.max(first, second);
    const clippedLow = Math.max(0, low);
    const clippedHigh = Math.min(1, high);
    return clippedHigh - clippedLow > EPSILON
      ? [clippedLow, clippedHigh]
      : null;
  };
  const xInterval = interval(start.x, dx, rect.x, rect.x + rect.width);
  if (!xInterval) {
    return false;
  }
  const yInterval = interval(start.y, dy, rect.y, rect.y + rect.height);
  if (!yInterval) {
    return false;
  }
  const low = Math.max(xInterval[0], yInterval[0]);
  const high = Math.min(xInterval[1], yInterval[1]);
  return high - low > EPSILON;
}

function segmentCrossPoint(
  firstStart: CanvasPosition,
  firstEnd: CanvasPosition,
  secondStart: CanvasPosition,
  secondEnd: CanvasPosition,
): CanvasPosition | null {
  const rX = firstEnd.x - firstStart.x;
  const rY = firstEnd.y - firstStart.y;
  const sX = secondEnd.x - secondStart.x;
  const sY = secondEnd.y - secondStart.y;
  const denominator = rX * sY - rY * sX;
  if (Math.abs(denominator) < EPSILON) {
    return null;
  }
  const t =
    ((secondStart.x - firstStart.x) * sY -
      (secondStart.y - firstStart.y) * sX) /
    denominator;
  const u =
    ((secondStart.x - firstStart.x) * rY -
      (secondStart.y - firstStart.y) * rX) /
    denominator;
  if (t <= EPSILON || t >= 1 - EPSILON || u <= EPSILON || u >= 1 - EPSILON) {
    return null;
  }
  return {
    x: firstStart.x + t * rX,
    y: firstStart.y + t * rY,
  };
}

export function layoutHintMessage(result: WorkflowLayoutLintResult): string {
  return `流程图布局较乱（节点重叠 ${result.overlapCount} 处、连线穿过节点 ${result.throughNodeCount} 处），建议点「一键整理」`;
}

export function lintWorkflowLayout(
  config: WorkflowConfig,
): WorkflowLayoutLintResult {
  const rects = nodeRects(config);
  const nodeCount = config.nodes.length;

  let overlapCount = 0;
  for (let first = 0; first < config.nodes.length; first += 1) {
    for (let second = first + 1; second < config.nodes.length; second += 1) {
      const firstRect = rects.get(config.nodes[first].id);
      const secondRect = rects.get(config.nodes[second].id);
      if (firstRect && secondRect && overlaps(firstRect, secondRect)) {
        overlapCount += 1;
      }
    }
  }

  const polylines = config.edges.map((edge) => edgeWaypoints(edge, rects));

  let throughNodeCount = 0;
  config.edges.forEach((edge, edgeIndex) => {
    const points = polylines[edgeIndex];
    if (points.length < 2) {
      return;
    }
    for (const node of config.nodes) {
      if (node.id === edge.sourceId || node.id === edge.targetId) {
        continue;
      }
      const rect = rects.get(node.id);
      if (!rect) {
        continue;
      }
      for (let index = 1; index < points.length; index += 1) {
        if (
          segmentCrossesRectInterior(points[index - 1], points[index], rect)
        ) {
          throughNodeCount += 1;
          break;
        }
      }
    }
  });

  let crossingCount = 0;
  for (let first = 0; first < polylines.length; first += 1) {
    for (let second = first + 1; second < polylines.length; second += 1) {
      const firstPoints = polylines[first];
      const secondPoints = polylines[second];
      if (firstPoints.length < 2 || secondPoints.length < 2) {
        continue;
      }
      const seen = new Set<string>();
      for (let a = 1; a < firstPoints.length; a += 1) {
        for (let b = 1; b < secondPoints.length; b += 1) {
          const point = segmentCrossPoint(
            firstPoints[a - 1],
            firstPoints[a],
            secondPoints[b - 1],
            secondPoints[b],
          );
          if (!point) {
            continue;
          }
          const key = `${Math.round(point.x * 100)}:${Math.round(point.y * 100)}`;
          if (!seen.has(key)) {
            seen.add(key);
            crossingCount += 1;
          }
        }
      }
    }
  }

  return {
    nodeCount,
    overlapCount,
    throughNodeCount,
    crossingCount,
    hasProblem:
      nodeCount > 0 &&
      (overlapCount > 0 || throughNodeCount > 0 || crossingCount > nodeCount),
  };
}
