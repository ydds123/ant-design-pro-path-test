/**
 * 只读流程图的初始视角（纯函数）：
 * - APP「查看完整流程」按画布宽度适配：缩放到画布宽度刚好放下整张图，最小 0.5；
 * - 缩放到最小仍比画布宽时，从最左侧开始显示（可拖动 / 滚动查看）；
 * - 高度超出画布时从顶部开始显示，上下滚动查看；高度能放下时上下居中。
 */
export const WIDTH_FIT_MIN_SCALE = 0.5;
export const VIEW_SCALE_MAX = 3;

export interface ContentBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}

export interface Viewbox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WidthFitResult {
  zoom: number;
  viewbox: Viewbox;
}

export function computeWidthFitViewport(
  content: ContentBounds | null,
  viewport: ViewportSize,
  maxScale = VIEW_SCALE_MAX,
): WidthFitResult | null {
  if (!content || viewport.width <= 0 || viewport.height <= 0) {
    return null;
  }
  const contentWidth = Math.max(1, content.maxX - content.minX);
  const contentHeight = Math.max(1, content.maxY - content.minY);
  const rawZoom = viewport.width / contentWidth;
  const zoom = Math.min(maxScale, Math.max(WIDTH_FIT_MIN_SCALE, rawZoom));
  const boxWidth = viewport.width / zoom;
  const boxHeight = viewport.height / zoom;
  const midX = (content.minX + content.maxX) / 2;
  const midY = (content.minY + content.maxY) / 2;
  const x = contentWidth <= boxWidth ? midX - boxWidth / 2 : content.minX;
  const y = contentHeight <= boxHeight ? midY - boxHeight / 2 : content.minY;
  return {
    zoom,
    viewbox: { x, y, width: boxWidth, height: boxHeight },
  };
}
