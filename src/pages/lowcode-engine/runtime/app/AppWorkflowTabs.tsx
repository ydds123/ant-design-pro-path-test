import { theme } from 'antd';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type {
  WorkflowDocPage,
  WorkflowDocTab,
} from '../../engine/serviceContract';
import WorkflowTabs from '../../shared/workflowList/WorkflowTabs';

export interface AppWorkflowTabsProps {
  activeKey: WorkflowDocTab;
  tabCounts: Partial<WorkflowDocPage['tabCounts']>;
  onChange: (tab: WorkflowDocTab) => void;
}

interface EdgeState {
  left: boolean;
  right: boolean;
}

const FADE_WIDTH = 24;
const TAB_BAR_HEIGHT = 44;

function navWrapOf(root: HTMLElement | null): HTMLElement | null {
  const wrap = root?.querySelector('.ant-tabs-nav-wrap');
  return wrap instanceof HTMLElement ? wrap : null;
}

/**
 * APP 页签包装（UX9）：保留 WorkflowTabs 的展示与切换，额外负责：
 * - 计数变大（如 999+）导致页签横向溢出时，在左右边缘显示渐隐提示；
 * - 初次进入与切换页签时把当前页签自动滚到可见区域。
 */
export default function AppWorkflowTabs({
  activeKey,
  tabCounts,
  onChange,
}: AppWorkflowTabsProps) {
  const { token } = theme.useToken();
  const rootRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState<EdgeState>({
    left: false,
    right: false,
  });
  const countsKey = `${tabCounts.draft ?? 0}:${tabCounts.started ?? 0}:${
    tabCounts.todo ?? 0
  }:${tabCounts.done ?? 0}:${tabCounts.all ?? 0}`;

  const updateEdges = () => {
    const wrap = navWrapOf(rootRef.current);
    if (!wrap) {
      return;
    }
    const maxScroll = wrap.scrollWidth - wrap.clientWidth;
    const left = wrap.scrollLeft > 1;
    const right = maxScroll > 1 && wrap.scrollLeft < maxScroll - 1;
    setEdges((previous) =>
      previous.left === left && previous.right === right
        ? previous
        : { left, right },
    );
  };

  const scrollActiveIntoView = () => {
    const root = rootRef.current;
    const wrap = navWrapOf(root);
    const active = root?.querySelector('.ant-tabs-tab-active');
    if (!wrap || !(active instanceof HTMLElement)) {
      return;
    }
    if (wrap.scrollWidth <= wrap.clientWidth) {
      wrap.scrollLeft = 0;
      return;
    }
    const maxScroll = wrap.scrollWidth - wrap.clientWidth;
    const target =
      active.offsetLeft - (wrap.clientWidth - active.offsetWidth) / 2;
    wrap.scrollLeft = Math.max(0, Math.min(target, maxScroll));
  };

  useLayoutEffect(() => {
    scrollActiveIntoView();
    updateEdges();
  }, [activeKey, countsKey]);

  useEffect(() => {
    const wrap = navWrapOf(rootRef.current);
    if (!wrap) {
      return;
    }
    const handleScroll = () => updateEdges();
    wrap.addEventListener('scroll', handleScroll, { passive: true });
    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            updateEdges();
          })
        : null;
    observer?.observe(wrap);
    const navList = rootRef.current?.querySelector('.ant-tabs-nav-list');
    if (navList instanceof HTMLElement) {
      observer?.observe(navList);
    }
    return () => {
      wrap.removeEventListener('scroll', handleScroll);
      observer?.disconnect();
    };
  }, []);

  return (
    <div
      ref={rootRef}
      className="lc-app-tabs-shell"
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 3,
        background: token.colorBgContainer,
      }}
    >
      <WorkflowTabs
        activeKey={activeKey}
        tabCounts={tabCounts}
        onChange={onChange}
        variant="app"
      />
      {edges.left ? (
        <div
          aria-hidden="true"
          className="lc-app-tabs-fade-left"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: FADE_WIDTH,
            height: TAB_BAR_HEIGHT,
            pointerEvents: 'none',
            zIndex: 4,
            background: `linear-gradient(to right, ${token.colorBgContainer}, transparent)`,
          }}
        />
      ) : null}
      {edges.right ? (
        <div
          aria-hidden="true"
          className="lc-app-tabs-fade-right"
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            width: FADE_WIDTH,
            height: TAB_BAR_HEIGHT,
            pointerEvents: 'none',
            zIndex: 4,
            background: `linear-gradient(to left, ${token.colorBgContainer}, transparent)`,
          }}
        />
      ) : null}
    </div>
  );
}
