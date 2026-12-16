import type { CSSProperties } from 'react';

/** 挂到手机外框容器后把固定定位改为绝对定位，弹窗才不会脱离外框。 */
export const CONTAINED_MODAL_STYLES: Record<string, CSSProperties> = {
  root: { position: 'absolute', inset: 0 },
  mask: { position: 'absolute' },
  wrapper: { position: 'absolute' },
  // 弹窗宽度（如 480/560）大于手机外框时收窄到外框内容区宽度。
  container: { maxWidth: '100%' },
};

/** 打开弹窗前把手机外框内容容器滚回顶部，保证弹窗出现在外框可见区域。 */
export function scrollContainerToTop(getContainer?: () => HTMLElement): void {
  getContainer?.()?.scrollIntoView?.({ block: 'start' });
}
