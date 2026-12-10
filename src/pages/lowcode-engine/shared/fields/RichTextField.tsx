import { useEffect, useRef } from 'react';
import { sanitizeTipHtml } from '../../engine/rules/richText';
import RichTextEditor from '../RichTextEditor';
import type { FieldEditProps, FieldViewProps } from './registry';

/** 富文本：录入复用 shared/RichTextEditor，展示用 ref 写入清洗后的 HTML。 */
export default function RichTextField({
  field,
  value,
  onChange,
}: FieldEditProps) {
  if (field.type !== 'richText') {
    return null;
  }
  return (
    <RichTextEditor
      value={typeof value === 'string' ? value : ''}
      onChange={onChange}
      placeholder={`请输入${field.name}`}
    />
  );
}

export function RichTextFieldView({ field, value }: FieldViewProps) {
  const ref = useRef<HTMLDivElement>(null);
  const html =
    field.type === 'richText' && typeof value === 'string'
      ? sanitizeTipHtml(value)
      : '';
  useEffect(() => {
    if (ref.current) {
      ref.current.innerHTML = html;
    }
  }, [html]);
  if (field.type !== 'richText') {
    return null;
  }
  return <div ref={ref} />;
}
