import { UploadOutlined } from '@ant-design/icons';
import { Button, Upload, type UploadFile } from 'antd';
import { useRef } from 'react';
import { isAttachmentArray } from '../../engine/rules/formValues';
import type { AttachmentValue } from '../../engine/types';
import { DASH } from '../format';
import type { FieldEditProps, FieldViewProps } from './registry';

function randomHex4(): string {
  return Math.floor(Math.random() * 0x10000)
    .toString(16)
    .padStart(4, '0');
}

function createAttachmentId(): string {
  return `att-${Date.now()}-${randomHex4()}`;
}

function extOf(fileName: string): string {
  const index = fileName.lastIndexOf('.');
  return index >= 0 ? fileName.slice(index + 1).toUpperCase() : '';
}

function toAttachment(file: { name: string; size: number }): AttachmentValue {
  return {
    id: createAttachmentId(),
    fileName: file.name,
    ext: extOf(file.name),
    size: file.size,
  };
}

function toUploadFiles(items: AttachmentValue[]): UploadFile[] {
  return items.map((item) => ({
    uid: item.id,
    name: item.fileName,
    status: 'done' as const,
  }));
}

/** 附件上传：本地模拟，beforeUpload 返回 false 不真正上传（PRD 3.3、附录 D）。 */
export default function AttachmentField({
  field,
  value,
  onChange,
  disabled,
}: FieldEditProps) {
  const items =
    field.type === 'attachment' && isAttachmentArray(value) ? value : [];
  const latest = useRef(items);
  latest.current = items;
  if (field.type !== 'attachment') {
    return null;
  }
  const emit = (next: AttachmentValue[]) => {
    latest.current = next;
    onChange(next);
  };
  return (
    <div>
      <Upload
        multiple
        accept={field.accept.map((ext) => `.${ext.toLowerCase()}`).join(',')}
        disabled={disabled}
        fileList={toUploadFiles(items)}
        showUploadList={{ showPreviewIcon: false, showDownloadIcon: false }}
        beforeUpload={(file) => {
          emit([...latest.current, toAttachment(file)]);
          return false;
        }}
        onRemove={(file) => {
          emit(latest.current.filter((item) => item.id !== file.uid));
        }}
      >
        <Button icon={<UploadOutlined />} disabled={disabled}>
          上传文件
        </Button>
      </Upload>
      <div style={{ color: 'rgba(0,0,0,0.45)', fontSize: 12, marginTop: 4 }}>
        支持 {field.accept.join('、')}，单个不超过 20 MB，最多 {field.maxCount}{' '}
        个
      </div>
    </div>
  );
}

export function AttachmentFieldView({ field, value }: FieldViewProps) {
  if (field.type !== 'attachment') {
    return null;
  }
  const items = isAttachmentArray(value) ? value : [];
  if (items.length === 0) {
    return <span>{DASH}</span>;
  }
  return (
    <div>
      {items.map((item) => (
        <div key={item.id}>{item.fileName}</div>
      ))}
    </div>
  );
}
