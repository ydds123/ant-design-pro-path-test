/**
 * 关闭 bpmn-js 内置 Palette：demo 的左栏「流程组件库」是 React 面板，
 * 拖拽 / 点击创建统一走 create.start（行为与现有 CustomPaletteProvider 一致）。
 */
interface PaletteLike {
  registerProvider(provider: PaletteProviderLike): void;
}

interface PaletteEntry {
  group?: string;
  separator?: boolean;
}

interface PaletteProviderLike {
  getPaletteEntries(): Record<string, PaletteEntry>;
}

export default class EmptyPaletteProvider implements PaletteProviderLike {
  static $inject = ['palette'];

  constructor(palette: PaletteLike) {
    palette.registerProvider(this);
  }

  getPaletteEntries(): Record<string, PaletteEntry> {
    // 保留一个分组占位（CSS 已隐藏内置 Palette）；否则 lasso 工具激活时
    // diagram-js Palette.updateToolHighlight 会因找不到 tools 分组而报错。
    return {
      'palette-placeholder': { group: 'tools', separator: true },
    };
  }
}
