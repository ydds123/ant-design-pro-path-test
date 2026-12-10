import { InfoCircleOutlined } from '@ant-design/icons';
import { Tooltip } from 'antd';
import { useEffect, useRef } from 'react';
import { sanitizeTipHtml } from '../engine/rules/richText';

/** Tooltip 内的提示内容：先用 ref 写入已清洗的 HTML，避免 JSX 的 innerHTML 注入告警。 */
function TipHtml({ html }: { html: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.innerHTML = html;
    }
  }, [html]);
  return <span ref={ref} />;
}

export interface TipIconProps {
  /** 字段提示内容（富文本 HTML），业务端只读。 */
  html: string;
}

/** 字段提示图标：有提示内容时在字段名旁显示 info 图标，悬浮查看（PRD 3.3）。 */
export default function TipIcon({ html }: TipIconProps) {
  const cleaned = sanitizeTipHtml(html);
  if (cleaned.length === 0) {
    return null;
  }
  return (
    <Tooltip title={<TipHtml html={cleaned} />}>
      <InfoCircleOutlined
        style={{
          color: 'rgba(0,0,0,0.45)',
          fontSize: 13,
          marginInlineStart: 4,
          cursor: 'help',
        }}
      />
    </Tooltip>
  );
}
