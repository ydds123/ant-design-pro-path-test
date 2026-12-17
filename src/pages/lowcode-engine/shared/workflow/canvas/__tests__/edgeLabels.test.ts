import type { WorkflowNode } from '../../../../engine/types';
import {
  clearElkEdgeLabelRects,
  conditionNameRect,
  edgeLabelSize,
  lookupElkEdgeLabelRect,
  placeEdgeLabel,
  rectsIntersect,
  registerElkEdgeLabelRect,
} from '../edgeLabels';

beforeEach(() => {
  clearElkEdgeLabelRects();
});

describe('edgeLabels（连线标签尺寸与位置）', () => {
  it('标签尺寸按 12px 字号估算：中文 12px、其他 7px，加 10px 横向内边距，高 18px', () => {
    expect(edgeLabelSize('默认')).toEqual({ width: 12 * 2 + 10, height: 18 });
    expect(edgeLabelSize('C1 默认')).toEqual({
      width: 7 * 2 + 7 + 12 * 2 + 10,
      height: 18,
    });
  });

  it('手动布局：放在最长水平线段的中点上方 4px', () => {
    const placement = placeEdgeLabel({
      points: [
        { x: 0, y: 100 },
        { x: 100, y: 100 },
        { x: 100, y: 50 },
        { x: 300, y: 50 },
      ],
      label: '默认',
    });
    expect(placement.rect).toEqual({
      x: 183,
      y: 28,
      width: 34,
      height: 18,
    });
  });

  it('标签框与节点外框相交时，沿线段往终点方向挪到不相交', () => {
    const obstacle = { x: 120, y: 70, width: 50, height: 40 };
    const placement = placeEdgeLabel({
      points: [
        { x: 0, y: 100 },
        { x: 300, y: 100 },
      ],
      label: '默认',
      obstacles: [obstacle],
    });
    expect(placement.rect).toEqual({
      x: 173,
      y: 78,
      width: 34,
      height: 18,
    });
    expect(rectsIntersect(placement.rect, obstacle)).toBe(false);
    // 比初始中点位置更靠近终点。
    expect(placement.rect.x).toBeGreaterThan(183 - 34 / 2);
  });

  it('优先使用 elkjs 算出的标签位置；折点变化后缓存失效', () => {
    const points = [
      { x: 0, y: 100 },
      { x: 300, y: 100 },
    ];
    const elkRect = { x: 220, y: 70, width: 34, height: 18 };
    registerElkEdgeLabelRect('e-1', points, elkRect);
    expect(lookupElkEdgeLabelRect('e-1', points)).toEqual(elkRect);
    expect(
      lookupElkEdgeLabelRect('e-1', [
        { x: 0, y: 120 },
        { x: 300, y: 120 },
      ]),
    ).toBeNull();

    const placement = placeEdgeLabel({
      points,
      label: '默认',
      elkRect,
      obstacles: [{ x: 0, y: 80, width: 100, height: 60 }],
    });
    expect(placement.rect).toEqual(elkRect);
  });

  it('没有水平线段（审批后生效的竖直连线）时，标签放在最长线段中点右侧 4px', () => {
    const placement = placeEdgeLabel({
      points: [
        { x: 50, y: 0 },
        { x: 50, y: 120 },
      ],
      label: '申请终止',
    });
    expect(placement.rect).toEqual({
      x: 54,
      y: 51,
      width: 58,
      height: 18,
    });
  });

  it('紧凑模式：竖直段把标签居中放在线段上，并留在指定外框内', () => {
    const bounds = { minX: 0, minY: 0, maxX: 417, maxY: 200 };
    const placement = placeEdgeLabel({
      points: [
        { x: 150, y: 40 },
        { x: 150, y: 100 },
      ],
      label: '属地意见 等于 非隐患',
      bounds,
      compact: true,
    });
    expect(placement.rect).toEqual({
      x: 84,
      y: 61,
      width: 132,
      height: 18,
    });
    expect(placement.rect.x).toBeGreaterThanOrEqual(bounds.minX);
    expect(placement.rect.x + placement.rect.width).toBeLessThanOrEqual(
      bounds.maxX,
    );
  });

  it('条件节点名称位于菱形上方', () => {
    const condition: WorkflowNode = {
      id: 'cond',
      kind: 'condition',
      name: 'C1 现场是否处理',
      position: { x: 100, y: 100 },
    };
    const rect = conditionNameRect(condition);
    expect(rect).not.toBeNull();
    expect((rect?.y ?? 0) + (rect?.height ?? 0)).toBeLessThanOrEqual(100);
    expect((rect?.x ?? 0) + (rect?.width ?? 0) / 2).toBeCloseTo(125, 5);
  });
});
