import {
  ArrowLeftOutlined,
  SignalFilled,
  WifiOutlined,
} from '@ant-design/icons';
import { Button, Tooltip } from 'antd';
import type { ReactNode, UIEvent } from 'react';
import './app.css';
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
        background: '#f2f2f4',
      }}
    >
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
          background: '#f6f8fa',
          border: '8px solid #111827',
          borderRadius: 32,
          boxShadow: '0 20px 48px rgba(15, 23, 42, 0.22)',
        }}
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
            background: '#6363e4',
            color: '#fff',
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
                border: '1px solid #fff',
                borderRadius: 2,
                position: 'relative',
              }}
            >
              <span
                style={{
                  position: 'absolute',
                  inset: 1,
                  right: 5,
                  background: '#fff',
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
            background: '#6363e4',
            zIndex: 2,
          }}
        >
          {onBack ? (
            <Tooltip title="返回">
              <Button
                type="text"
                size="small"
                icon={<ArrowLeftOutlined style={{ color: '#fff' }} />}
                aria-label="返回"
                style={{ ...ICON_BUTTON_STYLE, color: '#fff' }}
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
              color: '#fff',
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
              color: '#fff',
            }}
          >
            {extra ?? null}
          </div>
        </div>
        <div
          className="lc-app-screen"
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            background: '#f6f8fa',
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
