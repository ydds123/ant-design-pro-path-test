import type { CustomTableField, RichTextField } from '../../../engine/types';
import { HINT_STYLE } from './CommonProps';

export interface NotePropsProps {
  field: RichTextField | CustomTableField;
}

/** 富文本与自定义表格的高级属性说明（PRD 3.3）。 */
export default function NoteProps({ field }: NotePropsProps) {
  if (field.type === 'richText') {
    return (
      <div style={HINT_STYLE}>支持文字和图片。填写说明可写在提示内容中</div>
    );
  }
  return <div style={HINT_STYLE}>表头与预置内容配置开发中</div>;
}
