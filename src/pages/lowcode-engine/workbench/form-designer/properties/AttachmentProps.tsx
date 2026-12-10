import { Checkbox, InputNumber, Switch } from 'antd';
import {
  ATTACHMENT_EXTS,
  ATTACHMENT_MAX_BYTES,
} from '../../../engine/constants';
import { validateFieldForSave } from '../../../engine/rules/fieldProps';
import type { AttachmentField } from '../../../engine/types';
import { HINT_STYLE, PropItem, type UpdateField } from './CommonProps';

export interface AttachmentPropsProps {
  field: AttachmentField;
  onUpdateField: UpdateField;
}

/** 附件上传的高级属性（PRD 3.3）。 */
export default function AttachmentProps({
  field,
  onUpdateField,
}: AttachmentPropsProps) {
  const messages = validateFieldForSave(field);
  const update = (mutator: (target: AttachmentField) => void) =>
    onUpdateField(field.id, (target) => {
      if (target.type === 'attachment') {
        mutator(target);
      }
    });
  const maxSizeMb = Math.round(ATTACHMENT_MAX_BYTES / (1024 * 1024));

  return (
    <>
      <PropItem label="上传数量上限" required error={messages.maxCount}>
        <InputNumber
          precision={0}
          style={{ width: '100%' }}
          value={field.maxCount}
          onChange={(value) => {
            update((target) => {
              target.maxCount = typeof value === 'number' ? value : 0;
            });
          }}
        />
      </PropItem>

      <PropItem label="支持类型" required error={messages.accept}>
        <Checkbox.Group
          value={field.accept}
          style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 12px' }}
          options={ATTACHMENT_EXTS.map((ext) => ({
            label: ext,
            value: ext,
          }))}
          onChange={(values) => {
            const next = values as string[];
            update((target) => {
              target.accept = next;
            });
          }}
        />
      </PropItem>

      <div style={{ ...HINT_STYLE, marginTop: 0 }}>
        单件不超过 {maxSizeMb} MB
      </div>

      <PropItem label="强制拍照" hint="开启后，APP 新增图片只提供现场拍照入口">
        <Switch
          checked={field.forcePhoto}
          onChange={(checked) => {
            update((target) => {
              target.forcePhoto = checked;
            });
          }}
        />
      </PropItem>
    </>
  );
}
