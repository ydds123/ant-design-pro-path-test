import { InfoCircleOutlined } from '@ant-design/icons';
import { Tooltip } from 'antd';
import type { ReactNode } from 'react';

export interface InfoTipProps {
  /** 提示说明内容 */
  title: ReactNode;
  /** 关联项名称，用于读屏标签 */
  label?: string;
  fontSize?: number;
}

/** 提示性文案统一收进 info 图标悬停/聚焦展示，不直接在页面铺开。 */
export default function InfoTip({ title, label, fontSize = 13 }: InfoTipProps) {
  return (
    <Tooltip title={title}>
      <button
        type="button"
        aria-label={label ? `${label}说明` : '查看说明'}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
        }}
        onMouseDown={(event) => event.stopPropagation()}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 0,
          marginInlineStart: 4,
          border: 'none',
          background: 'transparent',
          color: 'rgba(0,0,0,0.45)',
          fontSize,
          lineHeight: 1,
          cursor: 'help',
          verticalAlign: 'middle',
        }}
      >
        <InfoCircleOutlined aria-hidden />
      </button>
    </Tooltip>
  );
}
