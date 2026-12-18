/**
 * 只读流程图节点状态 marker 的挂载目标（纯函数）：
 * 状态着色（done / active / pending / skipped）只作用于节点形状，不挂到 label 元素上，
 * 避免状态样式命中标签的 <text> 导致文字描边 / 重影；整体淡化（dimmed）只改透明度，
 * 标签随节点一起淡化。
 */
export const NODE_DIMMED_MARKER = 'lc-node-dimmed';

export const NODE_STATE_MARKERS = [
  'lc-state-done',
  'lc-state-active',
  'lc-state-pending',
  'lc-state-skipped',
] as const;

/** 返回某个 marker 需要挂载的元素：状态 marker 只挂节点，淡化 marker 同时挂标签。 */
export function markerTargetsForNode<T>(
  node: T,
  labels: readonly T[],
  marker: string,
): T[] {
  if (marker === NODE_DIMMED_MARKER) {
    return [node, ...labels];
  }
  return [node];
}
