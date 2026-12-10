import { isMapValueComplete, polygonCentroid } from '../mapValue';

describe('地图标点 / 标范围的校验与几何辅助（PRD 3.3）', () => {
  it('3. 点模式：0 个点不完整，1 个点完整', () => {
    expect(isMapValueComplete(null, 'point')).toBe(false);
    expect(isMapValueComplete({ mode: 'point', points: [] }, 'point')).toBe(
      false,
    );
    expect(
      isMapValueComplete(
        { mode: 'point', points: [{ x: 0.5, y: 0.5 }] },
        'point',
      ),
    ).toBe(true);
  });

  it('3. 范围模式：2 个点不完整，3 个点完整', () => {
    expect(
      isMapValueComplete(
        {
          mode: 'area',
          points: [
            { x: 0, y: 0 },
            { x: 1, y: 1 },
          ],
        },
        'area',
      ),
    ).toBe(false);
    expect(
      isMapValueComplete(
        {
          mode: 'area',
          points: [
            { x: 0, y: 0 },
            { x: 1, y: 0 },
            { x: 0, y: 1 },
          ],
        },
        'area',
      ),
    ).toBe(true);
  });

  it('3. polygonCentroid 对正方形返回中心', () => {
    const centroid = polygonCentroid([
      { x: 0.2, y: 0.2 },
      { x: 0.8, y: 0.2 },
      { x: 0.8, y: 0.8 },
      { x: 0.2, y: 0.8 },
    ]);
    expect(centroid.x).toBeCloseTo(0.5);
    expect(centroid.y).toBeCloseTo(0.5);
  });

  it('3. 退化（单点、共线）时退回顶点平均', () => {
    expect(polygonCentroid([{ x: 0.3, y: 0.7 }])).toEqual({ x: 0.3, y: 0.7 });
    const collinear = polygonCentroid([
      { x: 0, y: 0 },
      { x: 0.5, y: 0 },
      { x: 1, y: 0 },
    ]);
    expect(collinear.x).toBeCloseTo(0.5);
    expect(collinear.y).toBeCloseTo(0);
    expect(polygonCentroid([])).toEqual({ x: 0, y: 0 });
  });
});
