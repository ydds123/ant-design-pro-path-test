import { useEffect, useRef } from 'react';
import { sanitizeRichTextValue } from '../../engine/rules/richText';
import RichTextEditor from '../RichTextEditor';
import type { FieldEditProps, FieldViewProps } from './registry';

/**
 * 富文本字段：录入允许插入图片（PRD 3.3「支持文字和图片」）；
 * 展示用 ref 写入清洗后的 HTML（含图片，不用 dangerouslySetInnerHTML）。
 */
export default function RichTextField({
  field,
  value,
  onChange,
}: FieldEditProps) {
  if (field.type !== 'richText') {
    return null;
  }
  const html = typeof value === 'string' ? sanitizeRichTextValue(value) : '';
  return (
    <RichTextEditor
      allowImage
      value={html}
      onChange={onChange}
      placeholder={`请输入${field.name}`}
    />
  );
}

export function RichTextFieldView({ field, value }: FieldViewProps) {
  const ref = useRef<HTMLDivElement>(null);
  const html =
    field.type === 'richText' && typeof value === 'string'
      ? sanitizeRichTextValue(value)
      : '';
  useEffect(() => {
    const container = ref.current;
    if (!container) {
      return;
    }
    container.innerHTML = html;
    for (const image of Array.from(container.querySelectorAll('img'))) {
      image.style.maxWidth = '100%';
      image.style.height = 'auto';
    }
  }, [html]);
  if (field.type !== 'richText') {
    return null;
  }
  return <div ref={ref} />;
}
