import { ArrowLeftOutlined } from '@ant-design/icons';
import { Button, Tooltip } from 'antd';
import type { ReactNode, UIEvent } from 'react';
import { ICON_BUTTON_STYLE } from './touchTargets';

/**
 * 手机外框内屏幕层的 id：APP 内的抽屉等浮层挂到这里，
 * 避免渲染到 body 后脱离外框（R2-D A-02）。
 */
export const APP_PHONE_SCREEN_ID = 'lowcode-app-phone-screen';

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
  children: ReactNode;
}

/**
 * 手机外框（PRD 4.2、3.3「桌面预览与扫码预览」）：
 * 约 390×844 的圆角外框，顶部标题栏（左返回、中标题、右操作位），内容区独立滚动；
 * 外框外用当前页面所在容器的模糊渐变背景模拟手机端。
 */
export default function PhoneFrame({
  title,
  onBack,
  extra,
  footer,
  overlay,
  onContentScroll,
  children,
}: PhoneFrameProps) {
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
        background:
          'linear-gradient(140deg, #dbeafe 0%, #ede9fe 45%, #fce7f3 100%)',
      }}
    >
      <div
        aria-hidden
        style={{
          position: 'absolute',
          inset: -40,
          background:
            'radial-gradient(circle at 22% 28%, rgba(22,119,255,0.28), transparent 46%), radial-gradient(circle at 78% 68%, rgba(114,46,209,0.22), transparent 50%), radial-gradient(circle at 52% 92%, rgba(236,72,153,0.18), transparent 46%)',
          filter: 'blur(18px)',
        }}
      />
      <div
        id={APP_PHONE_SCREEN_ID}
        style={{
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          width: 390,
          maxWidth: '100%',
          height: 'min(844px, calc(100vh - 220px))',
          minHeight: 560,
          overflow: 'hidden',
          background: '#fff',
          border: '8px solid #111827',
          borderRadius: 36,
          boxShadow: '0 24px 64px rgba(15, 23, 42, 0.28)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            height: 52,
            flex: '0 0 52px',
            paddingInline: 8,
            borderBottom: '1px solid #f0f0f0',
            background: '#fff',
            zIndex: 2,
          }}
        >
          {onBack ? (
            <Tooltip title="返回">
              <Button
                type="text"
                size="small"
                icon={<ArrowLeftOutlined />}
                aria-label="返回"
                style={ICON_BUTTON_STYLE}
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
              fontSize: 16,
              fontWeight: 600,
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
            }}
          >
            {extra ?? null}
          </div>
        </div>
        <div
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            background: '#f5f5f5',
          }}
          onScroll={onContentScroll}
        >
          {children}
        </div>
        {footer ?? null}
        {overlay ?? null}
      </div>
    </div>
  );
}
