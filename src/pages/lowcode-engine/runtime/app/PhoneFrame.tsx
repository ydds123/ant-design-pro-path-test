import {
  ArrowLeftOutlined,
  SignalFilled,
  WifiOutlined,
} from '@ant-design/icons';
import { Button, Tooltip, theme } from 'antd';
import type {
  CSSProperties,
  ReactNode,
  PointerEvent as ReactPointerEvent,
  TouchEvent,
  UIEvent,
} from 'react';
import { useRef, useState } from 'react';
import './app.css';
import { ICON_BUTTON_STYLE } from './touchTargets';

/**
 * 手机外框内屏幕层的 id：APP 内的抽屉等浮层挂到这里，
 * 避免渲染到 body 后脱离外框（R2-D A-02）。
 */
export const APP_PHONE_SCREEN_ID = 'lowcode-app-phone-screen';

/** 下拉阻尼：手指/鼠标移动距离乘以该系数后作为可见下拉距离。 */
const PULL_DAMPING = 0.5;
/** 触发刷新所需的下拉拖动距离（原始指针位移）；阻尼后为 32px。 */
export const PULL_TRIGGER_DISTANCE = 64;
/** 可见下拉距离达到该值即触发刷新（按阻尼系数换算）。 */
export const PULL_THRESHOLD = PULL_TRIGGER_DISTANCE * PULL_DAMPING;
const PULL_MAX_DISTANCE = 72;

export interface PhoneFrameProps {
  /** 标题栏中间显示的当前页标题 */
  title: string;
  /** 左侧返回；不传时左侧留空 */
  onBack?: () => void;
  /** 右侧操作位（筛选、批量、编辑等） */
  extra?: ReactNode;
  /** 固定在内容区下方的底栏 */
  footer?: ReactNode;
  /** 覆盖整个手机屏幕的整页层（新增/编辑、批量、明细） */
  overlay?: ReactNode;
  /** 内容区滚动事件，供「滚动到底加载下一批」使用 */
  onContentScroll?: (event: UIEvent<HTMLDivElement>) => void;
  /** 下拉刷新（Q05 任务列表）：触屏/鼠标在内容区顶部向下拉时触发 */
  pullRefresh?: {
    refreshing: boolean;
    onRefresh: () => void;
  };
  children: ReactNode;
}

/**
 * 手机外框（PRD 4.2、3.3「桌面预览与扫码预览」）：
 * 约 390×844 的圆角外框，顶部标题栏（左返回、中标题、右操作位），内容区独立滚动；
 * 外框外用当前页面所在容器的模糊渐变背景模拟手机端。
 */
/** 把 antd token 以 CSS 变量挂到手机屏幕层，供 app.css 统一引用（不写死色值）。 */
function withCssVars(
  base: CSSProperties,
  vars: Record<`--${string}`, string>,
): CSSProperties {
  return { ...base, ...vars };
}

export default function PhoneFrame({
  title,
  onBack,
  extra,
  footer,
  overlay,
  onContentScroll,
  pullRefresh,
  children,
}: PhoneFrameProps) {
  const { token } = theme.useToken();
  const screenRef = useRef<HTMLDivElement>(null);
  const startYRef = useRef<number | null>(null);
  const distanceRef = useRef(0);
  const pointerIdRef = useRef<number | null>(null);
  const [pullDistance, setPullDistance] = useState(0);

  const cancelPull = () => {
    startYRef.current = null;
    distanceRef.current = 0;
    pointerIdRef.current = null;
    setPullDistance(0);
  };

  const beginPull = (clientY: number | null) => {
    if (!pullRefresh || clientY === null) {
      return;
    }
    const screen = screenRef.current;
    if (screen && screen.scrollTop <= 0) {
      startYRef.current = clientY;
    } else {
      startYRef.current = null;
    }
  };

  const updatePull = (clientY: number | null) => {
    if (!pullRefresh || startYRef.current === null || clientY === null) {
      return;
    }
    const screen = screenRef.current;
    if (screen && screen.scrollTop > 0) {
      cancelPull();
      return;
    }
    const delta = clientY - startYRef.current;
    const next =
      delta > 0 ? Math.min(PULL_MAX_DISTANCE, delta * PULL_DAMPING) : 0;
    distanceRef.current = next;
    setPullDistance(next);
  };

  const finishPull = () => {
    if (!pullRefresh) {
      return;
    }
    const shouldRefresh =
      startYRef.current !== null &&
      distanceRef.current >= PULL_THRESHOLD &&
      !pullRefresh.refreshing;
    cancelPull();
    if (shouldRefresh) {
      pullRefresh.onRefresh();
    }
  };

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    if (!pullRefresh) {
      return;
    }
    beginPull(event.touches[0]?.clientY ?? null);
  };

  const handleTouchMove = (event: TouchEvent<HTMLDivElement>) => {
    updatePull(event.touches[0]?.clientY ?? null);
  };

  const handleTouchEnd = () => {
    finishPull();
  };

  // 模拟器里用鼠标/指针也能下拉刷新（真实触屏仍优先走 TouchEvent）。
  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pullRefresh || event.pointerType === 'touch') {
      return;
    }
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }
    pointerIdRef.current = event.pointerId ?? 0;
    beginPull(event.clientY);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pullRefresh || event.pointerType === 'touch') {
      return;
    }
    if (pointerIdRef.current !== (event.pointerId ?? 0)) {
      return;
    }
    updatePull(event.clientY);
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pullRefresh || event.pointerType === 'touch') {
      return;
    }
    if (pointerIdRef.current !== (event.pointerId ?? 0)) {
      return;
    }
    finishPull();
  };

  const pullText = pullRefresh?.refreshing
    ? '正在刷新…'
    : pullDistance >= PULL_THRESHOLD
      ? '松开刷新'
      : '下拉刷新';
  const pullHeight = pullRefresh?.refreshing ? 44 : pullDistance;

  return (
    <div
      style={{
        position: 'relative',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'flex-start',
        minHeight: 620,
        padding: '12px 0 24px',
        overflow: 'hidden',
        borderRadius: 16,
        background: token.colorBgLayout,
      }}
    >
      <div
        id={APP_PHONE_SCREEN_ID}
        style={withCssVars(
          {
            position: 'relative',
            display: 'flex',
            flexDirection: 'column',
            width: 390,
            maxWidth: '100%',
            height: 'min(844px, calc(100vh - 220px))',
            minHeight: 560,
            overflow: 'hidden',
            background: token.colorBgLayout,
            border: `8px solid ${token.colorText}`,
            borderRadius: 32,
            boxShadow: token.boxShadowSecondary,
          },
          {
            '--lc-primary': token.colorPrimary,
            '--lc-primary-hover': token.colorPrimaryHover,
            '--lc-primary-active': token.colorPrimaryActive,
            '--lc-primary-bg': token.colorPrimaryBg,
            '--lc-primary-border': token.colorPrimaryBorder,
            '--lc-text': token.colorText,
            '--lc-text-secondary': token.colorTextSecondary,
            '--lc-text-tertiary': token.colorTextTertiary,
            '--lc-text-placeholder': token.colorTextPlaceholder,
            '--lc-text-light-solid': token.colorTextLightSolid,
            '--lc-bg-container': token.colorBgContainer,
            '--lc-bg-layout': token.colorBgLayout,
            '--lc-fill-tertiary': token.colorFillTertiary,
            '--lc-border-secondary': token.colorBorderSecondary,
            '--lc-control-outline': token.controlOutline,
          },
        )}
      >
        <div
          aria-hidden="true"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            height: 24,
            flex: '0 0 24px',
            paddingInline: 16,
            background: token.colorPrimary,
            color: token.colorTextLightSolid,
            fontSize: 11,
            fontWeight: 500,
          }}
        >
          <span>9:41</span>
          <span
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <SignalFilled style={{ fontSize: 11 }} />
            <WifiOutlined style={{ fontSize: 12 }} />
            <span
              style={{
                width: 18,
                height: 9,
                border: `1px solid ${token.colorTextLightSolid}`,
                borderRadius: 2,
                position: 'relative',
              }}
            >
              <span
                style={{
                  position: 'absolute',
                  inset: 1,
                  right: 5,
                  background: token.colorTextLightSolid,
                  borderRadius: 1,
                }}
              />
            </span>
          </span>
        </div>
        <div
          className="lc-app-bar"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            height: 48,
            flex: '0 0 48px',
            paddingInline: 4,
            background: token.colorPrimary,
            zIndex: 2,
          }}
        >
          {onBack ? (
            <Tooltip title="返回">
              <Button
                type="text"
                size="small"
                icon={
                  <ArrowLeftOutlined
                    style={{ color: token.colorTextLightSolid }}
                  />
                }
                aria-label="返回"
                style={{
                  ...ICON_BUTTON_STYLE,
                  color: token.colorTextLightSolid,
                }}
                onClick={onBack}
              />
            </Tooltip>
          ) : (
            <span
              style={{
                display: 'inline-block',
                width: ICON_BUTTON_STYLE.width,
              }}
            />
          )}
          <div
            style={{
              flex: 1,
              minWidth: 0,
              textAlign: 'center',
              fontSize: 17,
              fontWeight: 500,
              color: token.colorTextLightSolid,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {title}
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: 4,
              minWidth: ICON_BUTTON_STYLE.width,
              color: token.colorTextLightSolid,
            }}
          >
            {extra ?? null}
          </div>
        </div>
        <div
          ref={screenRef}
          className="lc-app-screen"
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            overscrollBehavior: 'contain',
            background: token.colorBgLayout,
          }}
          onScroll={onContentScroll}
          onTouchStart={pullRefresh ? handleTouchStart : undefined}
          onTouchMove={pullRefresh ? handleTouchMove : undefined}
          onTouchEnd={pullRefresh ? handleTouchEnd : undefined}
          onTouchCancel={pullRefresh ? handleTouchEnd : undefined}
          onPointerDown={pullRefresh ? handlePointerDown : undefined}
          onPointerMove={pullRefresh ? handlePointerMove : undefined}
          onPointerUp={pullRefresh ? handlePointerUp : undefined}
          onPointerCancel={pullRefresh ? handlePointerUp : undefined}
        >
          {pullRefresh ? (
            <div
              aria-live="polite"
              style={{
                height: pullHeight,
                overflow: 'hidden',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: token.colorTextTertiary,
                fontSize: 12,
                transition: startYRef.current === null ? 'height 0.2s' : 'none',
              }}
            >
              {pullHeight > 0 ? pullText : null}
            </div>
          ) : null}
          {children}
        </div>
        {footer ?? null}
        {overlay ?? null}
      </div>
    </div>
  );
}
