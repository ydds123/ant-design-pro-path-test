import {
  currentViewportWidth,
  isNarrowWidth,
  LAYOUT,
  LAYOUT_STORAGE_KEY,
  readLayoutState,
  resolveCollapsed,
  writeLayoutState,
} from '../layout';

describe('表单设计器布局（R2-A 重点第 1 条）', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('左右栏宽度与覆盖层宽度符合布局方案', () => {
    expect(LAYOUT.left).toBe(240);
    expect(LAYOUT.right).toBe(340);
    expect(LAYOUT.rail).toBe(44);
    expect(LAYOUT.rightOverlay).toBe(380);
    expect(LAYOUT.breakpoint).toBe(1360);
  });

  it('窄屏（<1360）右栏默认收起，宽屏默认展开', () => {
    expect(isNarrowWidth(1280)).toBe(true);
    expect(isNarrowWidth(1440)).toBe(false);
    expect(resolveCollapsed({}, 1280)).toEqual({ left: false, right: true });
    expect(resolveCollapsed({}, 1440)).toEqual({ left: false, right: false });
  });

  it('用户显式选择优先：宽屏可收起右栏，窄屏一律收起右栏', () => {
    expect(resolveCollapsed({ right: true }, 1440)).toEqual({
      left: false,
      right: true,
    });
    expect(resolveCollapsed({ right: false }, 1600)).toEqual({
      left: false,
      right: false,
    });
    // 窄屏时右栏交给 380px 覆盖层，不再并排占列宽。
    expect(resolveCollapsed({ right: false }, 1280)).toEqual({
      left: false,
      right: true,
    });
    expect(resolveCollapsed({ left: true }, 1280)).toEqual({
      left: true,
      right: true,
    });
  });

  it('折叠状态写入约定的 localStorage 键并可回读', () => {
    writeLayoutState({ left: true, right: false });
    expect(window.localStorage.getItem(LAYOUT_STORAGE_KEY)).toBe(
      JSON.stringify({ left: true, right: false }),
    );
    expect(readLayoutState()).toEqual({ left: true, right: false });
  });

  it('存储内容损坏时按默认布局处理', () => {
    window.localStorage.setItem(LAYOUT_STORAGE_KEY, '{not json');
    expect(readLayoutState()).toEqual({});
    window.localStorage.setItem(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({ left: true, right: 'yes', other: 1 }),
    );
    expect(readLayoutState()).toEqual({ left: true });
  });

  it('存储不可用时不抛错（只读 / 配额满）', () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(readLayoutState()).toEqual({});
    jest.restoreAllMocks();
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(() => writeLayoutState({ left: true })).not.toThrow();
  });

  it('视口宽度取 window.innerWidth', () => {
    expect(currentViewportWidth()).toBe(window.innerWidth);
  });
});
