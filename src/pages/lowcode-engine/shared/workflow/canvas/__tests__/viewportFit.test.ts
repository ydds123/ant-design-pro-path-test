import { computeWidthFitViewport, WIDTH_FIT_MIN_SCALE } from '../viewportFit';

describe('computeWidthFitViewport（APP 完整流程按宽度适配）', () => {
  it('按画布宽度缩放，宽度刚好放下整张图，高度足够时上下居中', () => {
    const fit = computeWidthFitViewport(
      { minX: 0, minY: 0, maxX: 600, maxY: 200 },
      { width: 374, height: 600 },
    );
    expect(fit).not.toBeNull();
    if (!fit) {
      return;
    }
    expect(fit.zoom).toBeCloseTo(374 / 600, 6);
    expect(fit.viewbox.width).toBeCloseTo(600, 6);
    expect(fit.viewbox.x).toBeCloseTo(0, 6);
    expect(fit.viewbox.height).toBeCloseTo(600 / fit.zoom, 6);
    expect(fit.viewbox.y).toBeCloseTo(100 - fit.viewbox.height / 2, 6);
  });

  it('按宽度适配小于 0.5 时取 0.5，宽度超出从最左侧开始，高度超出从顶部开始', () => {
    const fit = computeWidthFitViewport(
      { minX: 12, minY: 10, maxX: 2012, maxY: 1510 },
      { width: 374, height: 600 },
    );
    expect(fit).not.toBeNull();
    if (!fit) {
      return;
    }
    expect(fit.zoom).toBe(WIDTH_FIT_MIN_SCALE);
    expect(fit.viewbox.x).toBe(12);
    expect(fit.viewbox.y).toBe(10);
    expect(fit.viewbox.width).toBeCloseTo(374 / 0.5, 6);
    expect(fit.viewbox.height).toBeCloseTo(600 / 0.5, 6);
  });

  it('小图放大不超过最大缩放；无效输入返回 null', () => {
    const fit = computeWidthFitViewport(
      { minX: 0, minY: 0, maxX: 100, maxY: 50 },
      { width: 374, height: 600 },
    );
    expect(fit?.zoom).toBe(3);
    expect(
      computeWidthFitViewport(null, { width: 374, height: 600 }),
    ).toBeNull();
    expect(
      computeWidthFitViewport(
        { minX: 0, minY: 0, maxX: 100, maxY: 50 },
        { width: 0, height: 600 },
      ),
    ).toBeNull();
  });
});
