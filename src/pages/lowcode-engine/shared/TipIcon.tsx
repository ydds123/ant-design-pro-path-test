import { InfoCircleOutlined } from '@ant-design/icons';
import { Tooltip } from 'antd';
import { useEffect, useRef } from 'react';
import { sanitizeRichTextValue } from '../engine/rules/richText';

/** 提示气泡最大宽度（R1-A 第 4 条，自拟值）。 */
const TIP_BUBBLE_MAX_WIDTH = 360;

/** Tooltip 内的提示内容：先用 ref 写入已清洗的 HTML（含本地图片）。 */
function TipHtml({ html }: { html: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const container = ref.current;
    if (!container) {
      return;
    }
    container.innerHTML = html;
    // 图片按气泡宽度缩放（max-width: 100%）。
    for (const image of Array.from(container.querySelectorAll('img'))) {
      image.style.maxWidth = '100%';
      image.style.height = 'auto';
    }
  }, [html]);
  return (
    <span
      ref={ref}
      style={{
        display: 'block',
        maxWidth: TIP_BUBBLE_MAX_WIDTH,
        maxHeight: 240,
        overflow: 'auto',
      }}
    />
  );
}

export interface TipIconProps {
  /** 字段提示内容（富文本 HTML，可含图片），业务端只读。 */
  html: string;
}

/** 字段提示图标：有提示内容时在字段名旁显示 info 图标，悬浮查看（PRD 3.3）。 */
export default function TipIcon({ html }: TipIconProps) {
  const cleaned = sanitizeRichTextValue(html);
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
