import { ArrowLeftOutlined } from '@ant-design/icons';
import { Button, Tooltip } from 'antd';
import type { ReactNode } from 'react';
import { ICON_BUTTON_STYLE } from './touchTargets';

export interface AppOverlayProps {
  title: string;
  onBack: () => void;
  children: ReactNode;
  /** 内容区附加 class，供 APP 内的触控尺寸样式限定作用域 */
  contentClassName?: string;
}

/**
 * 手机外框内的整页浮层（P06 审批、审批记录）：
 * 固定在手机屏幕内，顶部返回栏 44px 触控热区，内容区独立滚动。
 */
export default function AppOverlay({
  title,
  onBack,
  children,
  contentClassName,
}: AppOverlayProps) {
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        background: '#f6f8fa',
        zIndex: 20,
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
          background: '#fff',
          borderBottom: '1px solid #f0f0f0',
        }}
      >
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
            paddingRight: ICON_BUTTON_STYLE.width,
          }}
        >
          {title}
        </div>
      </div>
      <div
        className={contentClassName}
        style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 12 }}
      >
        {children}
      </div>
    </div>
  );
}
