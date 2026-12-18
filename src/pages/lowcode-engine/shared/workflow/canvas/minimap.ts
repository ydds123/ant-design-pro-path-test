/**
 * 鸟瞰图（diagram-js-minimap）挂载配置：
 * - 默认收起（minimap.open = false），由画布右下角的按钮展开；
 * - APP 窄屏查看（fitWidth，按画布宽度适配完整流程）不挂载鸟瞰图，避免挤占画布。
 */
export const MINIMAP_CONFIG = { open: false };

export interface MinimapMountInput {
  /** 只读画布按宽度适配（APP 窄屏查看完整流程） */
  fitWidth?: boolean;
}

export function shouldMountMinimap(input: MinimapMountInput): boolean {
  return !input.fitWidth;
}
