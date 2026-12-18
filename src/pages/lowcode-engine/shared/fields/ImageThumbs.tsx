import { Image, theme } from 'antd';
import type { AttachmentValue } from '../../engine/types';
import { attachmentImageSrc } from './attachmentContent';

export interface ImageThumbsProps {
  items: readonly AttachmentValue[];
  /** 最多直接显示几张缩略图，其余折叠为「+N」；不传默认 3 张，传 null 显示全部。 */
  maxVisible?: number | null;
  /** 单张缩略图边长（px），默认 32。 */
  size?: number;
}

/**
 * 附件图片缩略图：点击用 antd Image 预览，可在多张之间切换。
 * 表单只读态、记录详情与列表单元格（UX6）共用。
 */
export default function ImageThumbs({
  items,
  maxVisible = 3,
  size = 32,
}: ImageThumbsProps) {
  const { token } = theme.useToken();
  if (items.length === 0) {
    return null;
  }
  const visible =
    maxVisible === null ? items : items.slice(0, Math.max(0, maxVisible));
  const hiddenCount = items.length - visible.length;
  const previewItems = items.map((item) => ({
    src: attachmentImageSrc(item),
    alt: item.fileName,
  }));
  return (
    <Image.PreviewGroup items={previewItems}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 8,
        }}
      >
        {visible.map((item) => (
          <Image
            key={item.id}
            src={attachmentImageSrc(item)}
            alt={item.fileName}
            title={item.fileName}
            width={size}
            height={size}
            style={{
              objectFit: 'cover',
              borderRadius: 4,
              border: `1px solid ${token.colorBorderSecondary}`,
            }}
          />
        ))}
        {hiddenCount > 0 ? (
          <span
            title={`还有 ${hiddenCount} 张图片`}
            style={{
              fontSize: 12,
              color: token.colorTextSecondary,
              lineHeight: `${size}px`,
            }}
          >
            +{hiddenCount}
          </span>
        ) : null}
      </div>
    </Image.PreviewGroup>
  );
}
