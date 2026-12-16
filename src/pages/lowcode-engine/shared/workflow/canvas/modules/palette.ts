/**
 * 关闭 bpmn-js 内置 Palette：demo 的左栏「流程组件库」是 React 面板，
 * 拖拽 / 点击创建统一走 create.start（行为与现有 CustomPaletteProvider 一致）。
 */
interface PaletteLike {
  registerProvider(provider: PaletteProviderLike): void;
}

interface PaletteProviderLike {
  getPaletteEntries(): Record<string, never>;
}

export default class EmptyPaletteProvider implements PaletteProviderLike {
  static $inject = ['palette'];

  constructor(palette: PaletteLike) {
    palette.registerProvider(this);
  }

  getPaletteEntries(): Record<string, never> {
    return {};
  }
}
