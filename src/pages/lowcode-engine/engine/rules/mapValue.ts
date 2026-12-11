/**
 * 地图标点 / 标范围的值校验与几何辅助（PRD 3.3）：纯函数。
 * 底图坐标存 0–1 比例，点模式 1 个点，范围模式 ≥ 3 个点（多边形顶点）。
 */
import type { MapValue } from '../types';

export type MapMode = 'point' | 'area';

export interface MapPoint {
  x: number;
  y: number;
}

/** 值是否已按指定方式标记完整：point 需 1 个点，area 需至少 3 个点。 */
export function isMapValueComplete(
  value: MapValue | null,
  mode: MapMode,
): boolean {
  if (!value || value.points.length === 0) {
    return false;
  }
  return mode === 'point' ? value.points.length >= 1 : value.points.length >= 3;
}

/**
 * 多边形顶点的面积质心（鞋带公式）；退化（面积为 0，如单点、共线）时退化为顶点平均值。
 */
export function polygonCentroid(points: MapPoint[]): MapPoint {
  if (points.length === 0) {
    return { x: 0, y: 0 };
  }
  let twiceArea = 0;
  let x = 0;
  let y = 0;
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index];
    const next = points[(index + 1) % points.length];
    const cross = current.x * next.y - next.x * current.y;
    twiceArea += cross;
    x += (current.x + next.x) * cross;
    y += (current.y + next.y) * cross;
  }
  if (Math.abs(twiceArea) < 1e-12) {
    const sum = points.reduce(
      (acc, point) => ({ x: acc.x + point.x, y: acc.y + point.y }),
      { x: 0, y: 0 },
    );
    return { x: sum.x / points.length, y: sum.y / points.length };
  }
  return { x: x / (3 * twiceArea), y: y / (3 * twiceArea) };
}
