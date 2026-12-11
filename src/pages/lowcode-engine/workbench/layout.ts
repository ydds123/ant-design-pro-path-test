import {
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

/**
 * 工作台三栏布局常量（R2 布局方案 4.4）：
 * 表单设计器与「页面与列表配置」共用左右栏宽度，切页签时左边缘不跳动。
 */
export const LAYOUT = {
  /** 左栏组件库宽度。 */
  left: 240,
  /** 宽屏时右栏属性面板宽度。 */
  right: 340,
  /** 收起后的图标条宽度。 */
  rail: 44,
  /** 窄屏展开属性面板时的覆盖层宽度。 */
  rightOverlay: 380,
  /** 三栏之间、画布与边缘之间的间距。 */
  gap: 12,
  /** 画布内边距。 */
  pad: 8,
  /** 窄屏断点：视口小于该宽度时右栏默认收起。 */
  breakpoint: 1360,
  /** 画布最小可用宽度。 */
  canvasMin: 480,
} as const;

/** 折叠状态持久化键（布局方案第 5 节第 2 条）。 */
export const LAYOUT_STORAGE_KEY = 'lowcode-layout:v1';

/** 视口底部保留的空隙，避免画布贴住浏览器底边。 */
const VIEWPORT_BOTTOM_GAP = 36;
/** 填充高度的下限，保证小屏下三栏仍可用。 */
const MIN_FILL_HEIGHT = 360;

/** 用户显式切换过的折叠状态；未出现的键按断点默认值处理。 */
export interface CollapsedOverrides {
  left?: boolean;
  right?: boolean;
}

export interface ResolvedCollapsed {
  left: boolean;
  right: boolean;
}

function asBoolean(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
}

/** 读取折叠状态；localStorage 不可用或内容损坏时返回空对象。 */
export function readLayoutState(): CollapsedOverrides {
  try {
    const raw = window.localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (!raw) {
      return {};
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return {};
    }
    const record = parsed as Record<string, unknown>;
    const result: CollapsedOverrides = {};
    const left = asBoolean(record.left);
    const right = asBoolean(record.right);
    if (left !== undefined) {
      result.left = left;
    }
    if (right !== undefined) {
      result.right = right;
    }
    return result;
  } catch {
    return {};
  }
}

/** 写入折叠状态；写入失败（隐私模式、配额满）时静默忽略。 */
export function writeLayoutState(state: CollapsedOverrides): void {
  try {
    window.localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 布局记忆是增强能力，存储不可用时按默认布局继续。
  }
}

/** 当前视口宽度；SSR 或非浏览器环境按宽屏处理。 */
export function currentViewportWidth(): number {
  if (typeof window === 'undefined') {
    return LAYOUT.breakpoint;
  }
  return window.innerWidth;
}

/** 断点是否属于窄屏（右栏默认收起）。 */
export function isNarrowWidth(width: number): boolean {
  return width < LAYOUT.breakpoint;
}

/**
 * 解析实际折叠状态：窄屏时右栏一律收起（需要时用覆盖层展开），
 * 宽屏时按用户显式选择，未选择则展开。
 */
export function resolveCollapsed(
  overrides: CollapsedOverrides,
  width: number,
): ResolvedCollapsed {
  const narrow = isNarrowWidth(width);
  return {
    left: overrides.left ?? false,
    right: narrow ? true : (overrides.right ?? false),
  };
}

export interface DesignerLayoutState {
  /** 视口宽度。 */
  width: number;
  narrow: boolean;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  /** 窄屏下属性面板覆盖层是否展开。 */
  rightOverlayOpen: boolean;
  toggleLeft(): void;
  toggleRight(): void;
  closeRightOverlay(): void;
}

/** 表单设计器三栏折叠与断点状态（折叠状态写入 localStorage）。 */
export function useDesignerLayout(): DesignerLayoutState {
  const [width, setWidth] = useState(currentViewportWidth);
  const [overrides, setOverrides] =
    useState<CollapsedOverrides>(readLayoutState);
  const [rightOverlayOpen, setRightOverlayOpen] = useState(false);

  useEffect(() => {
    const onResize = () => setWidth(currentViewportWidth());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const narrow = isNarrowWidth(width);
  const resolved = resolveCollapsed(overrides, width);

  // 视口变宽后覆盖层没有意义，直接关闭。
  useEffect(() => {
    if (!narrow) {
      setRightOverlayOpen(false);
    }
  }, [narrow]);

  const persist = (next: CollapsedOverrides) => {
    setOverrides(next);
    writeLayoutState(next);
  };

  const toggleLeft = () => {
    persist({ ...overrides, left: !resolved.left });
  };

  const toggleRight = () => {
    if (narrow) {
      setRightOverlayOpen((open) => !open);
      return;
    }
    persist({ ...overrides, right: !resolved.right });
  };

  const closeRightOverlay = () => setRightOverlayOpen(false);

  return {
    width,
    narrow,
    leftCollapsed: resolved.left,
    rightCollapsed: resolved.right,
    rightOverlayOpen,
    toggleLeft,
    toggleRight,
    closeRightOverlay,
  };
}

export interface FillHeight<Element extends HTMLElement> {
  ref: RefObject<Element | null>;
  /** 归一化后的可用高度；未测量到容器时为 undefined。 */
  height: number | undefined;
}

/**
 * 让设计器随视口与上方提示条自适应高度：
 * 高度 = 视口高度 − 容器顶部 − 底部留白，替代写死的 `calc(100vh - 260px)`，
 * 发布校验 Alert 展开时容器变矮而不是把整页撑出滚动条。
 */
export function useFillHeight<
  Element extends HTMLElement,
>(): FillHeight<Element> {
  const ref = useRef<Element>(null);
  const [height, setHeight] = useState<number>();

  const measure = () => {
    const element = ref.current;
    if (!element) {
      return;
    }
    const top = element.getBoundingClientRect().top;
    const next = Math.max(
      MIN_FILL_HEIGHT,
      window.innerHeight - top - VIEWPORT_BOTTOM_GAP,
    );
    setHeight((previous) =>
      previous !== undefined && Math.abs(previous - next) < 1 ? previous : next,
    );
  };

  useLayoutEffect(() => {
    measure();
  });

  useEffect(() => {
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  });

  return { ref, height };
}
