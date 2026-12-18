import { Tooltip } from 'antd';
import type { FieldValue } from '../../engine/types';
import { DASH, formatAttachmentNames } from '../format';

const ELLIPSIS_STYLE = {
  display: 'block',
  maxWidth: '100%',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
} as const;

/**
 * 列表单元格：超长内容显示省略号，悬停用 Tooltip 显示全文（用户 12-18 图 16）。
 * 附件列显示文件名，多个用逗号分隔；FX16 的 ImageThumbs 合并后在此接入缩略图。
 */
export function EllipsisCell({ text }: { text: string }) {
  const content = text.length > 0 ? text : DASH;
  if (content === DASH) {
    return <>{DASH}</>;
  }
  return (
    <Tooltip title={content}>
      <span className="lc-cell-ellipsis" style={ELLIPSIS_STYLE}>
        {content}
      </span>
    </Tooltip>
  );
}

export function AttachmentCell({ value }: { value: FieldValue | undefined }) {
  const text = formatAttachmentNames(value);
  if (text === DASH) {
    return <>{DASH}</>;
  }
  return (
    <Tooltip title={text}>
      <span className="lc-cell-ellipsis" style={ELLIPSIS_STYLE}>
        {text}
      </span>
    </Tooltip>
  );
}
