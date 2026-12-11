import { CameraOutlined, UploadOutlined } from '@ant-design/icons';
import { Button, Image, Modal, message, Space, Upload } from 'antd';
import React, { type CSSProperties, useRef, useState } from 'react';
import { ATTACHMENT_MAX_BYTES } from '../../engine/constants';
import { isAttachmentArray } from '../../engine/rules/formValues';
import type {
  AttachmentField as AttachmentFieldConfig,
  AttachmentValue,
} from '../../engine/types';
import { DASH } from '../format';
import type { FieldEditProps, FieldViewProps } from './registry';

/**
 * 本次会话内选择的文件内容（attachmentId → object URL）。
 * 不进状态、不持久化：刷新或他人上传的附件只保留文件信息（PRD 3.3、5.1）。
 */
const SESSION_FILE_URLS = new Map<string, string>();

const MISSING_CONTENT_HINT = '演示环境未保存文件内容，仅保留文件信息';

/** 只读预览：图片用 antd Image 的预览，PDF 用弹窗内 iframe（参考现有系统 FileOffice）。 */
const IMAGE_EXTS = ['PNG', 'JPG', 'JPEG', 'GIF', 'WEBP', 'BMP', 'SVG'];
const UNSUPPORTED_PREVIEW_HINT = '该格式不支持在线预览，请下载后查看';

/** APP 端强制拍照时只接受图片（PRD 4.2「新增」）。 */
const PHOTO_ONLY_HINT = '仅支持拍照上传图片';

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

/**
 * 由本地文件生成附件值。每次选择都生成新 id，同名文件因此可以并存（PRD 3.3）。
 */
export function createAttachmentValue(file: {
  name: string;
  size: number;
}): AttachmentValue {
  return {
    id: createAttachmentId(),
    fileName: file.name,
    ext: extOf(file.name),
    size: file.size,
  };
}

function rememberFileContent(id: string, file: File): void {
  const current = SESSION_FILE_URLS.get(id);
  if (current) {
    URL.revokeObjectURL(current);
  }
  SESSION_FILE_URLS.set(id, URL.createObjectURL(file));
}

function forgetFileContent(id: string): void {
  const current = SESSION_FILE_URLS.get(id);
  if (current) {
    URL.revokeObjectURL(current);
    SESSION_FILE_URLS.delete(id);
  }
}

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${bytes} B`;
}

type AttachmentProblem = 'format' | 'size';

/** 不符合当前配置的附件：格式不在支持清单或超过单件大小（PRD 4.1 录入异常）。 */
function attachmentProblem(
  field: AttachmentFieldConfig,
  item: AttachmentValue,
): AttachmentProblem | null {
  const accepted = field.accept.map((ext) => ext.toUpperCase());
  if (!accepted.includes(item.ext.toUpperCase())) {
    return 'format';
  }
  if (item.size > ATTACHMENT_MAX_BYTES) {
    return 'size';
  }
  return null;
}

function problemMessage(problem: AttachmentProblem): string {
  return problem === 'format'
    ? '不支持该文件格式，请选择支持的文件'
    : '文件超过单件大小限制，请重新选择';
}

function openFileContent(id: string): void {
  const url = SESSION_FILE_URLS.get(id);
  if (!url) {
    message.info(MISSING_CONTENT_HINT);
    return;
  }
  // 演示环境没有真实文件存储，本会话内的文件用 object URL 直接打开（PRD 3.3）。
  window.open(url, '_blank', 'noopener,noreferrer');
}

function downloadFileContent(id: string, fileName: string): void {
  const url = SESSION_FILE_URLS.get(id);
  if (!url) {
    message.info(MISSING_CONTENT_HINT);
    return;
  }
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/**
 * 附件上传：本地模拟，beforeUpload 返回 false 不真正上传（PRD 3.3、附录 D）。
 * 支持移除、重选替换、同名并存；不合格文件照常列出并标红，由用户处理。
 */
export default function AttachmentField({
  field,
  value,
  onChange,
  disabled,
  terminal = 'web',
}: FieldEditProps) {
  const items =
    field.type === 'attachment' && isAttachmentArray(value) ? value : [];
  const latest = useRef(items);
  latest.current = items;
  if (field.type !== 'attachment') {
    return null;
  }
  const config: AttachmentFieldConfig = field;
  // APP 端开启「强制拍照」：只接受图片并直接调起相机（PRD 4.2「新增」）。
  const forcePhoto = terminal === 'app' && config.forcePhoto;
  // APP 端触控目标不小于 44×44（R2-D A-03）；Web 端保持 antd 默认外观。
  const touchStyle: CSSProperties | undefined =
    terminal === 'app' ? { height: 44, minWidth: 44 } : undefined;
  const accept = forcePhoto
    ? 'image/*'
    : config.accept.map((ext) => `.${ext.toLowerCase()}`).join(',');
  const emit = (next: AttachmentValue[]) => {
    latest.current = next;
    onChange(next);
  };
  const addFile = (file: File) => {
    const item = createAttachmentValue(file);
    rememberFileContent(item.id, file);
    emit([...latest.current, item]);
  };
  const pickFile = (file: File) => {
    if (forcePhoto && !file.type.startsWith('image/')) {
      message.error(PHOTO_ONLY_HINT);
      return;
    }
    addFile(file);
  };
  const removeItem = (id: string) => {
    forgetFileContent(id);
    emit(latest.current.filter((item) => item.id !== id));
  };
  const replaceItem = (id: string, file: File) => {
    if (forcePhoto && !file.type.startsWith('image/')) {
      message.error(PHOTO_ONLY_HINT);
      return;
    }
    const index = latest.current.findIndex((item) => item.id === id);
    if (index < 0) {
      return;
    }
    forgetFileContent(id);
    const replacement = createAttachmentValue(file);
    rememberFileContent(replacement.id, file);
    const next = latest.current.slice();
    next[index] = replacement;
    emit(next);
  };
  const overLimit = items.length > config.maxCount;

  return (
    <div>
      <Upload
        multiple={!forcePhoto}
        accept={accept.length > 0 ? accept : undefined}
        capture={forcePhoto ? 'environment' : undefined}
        disabled={disabled}
        fileList={[]}
        showUploadList={false}
        beforeUpload={(file) => {
          pickFile(file);
          return false;
        }}
      >
        <Button
          icon={forcePhoto ? <CameraOutlined /> : <UploadOutlined />}
          disabled={disabled}
          style={touchStyle}
        >
          {forcePhoto ? '拍照' : '上传文件'}
        </Button>
      </Upload>
      {items.length > 0 ? (
        <div style={{ marginTop: 8 }}>
          {items.map((item) => {
            const problem = attachmentProblem(config, item);
            const hasContent = SESSION_FILE_URLS.has(item.id);
            return (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '2px 0',
                }}
              >
                {hasContent ? (
                  <Button
                    type="link"
                    size="small"
                    style={{ padding: 0, height: 'auto' }}
                    onClick={() => openFileContent(item.id)}
                  >
                    {item.fileName}
                  </Button>
                ) : (
                  <span>{item.fileName}</span>
                )}
                <span style={{ color: 'rgba(0,0,0,0.45)', fontSize: 12 }}>
                  {formatSize(item.size)}
                </span>
                {problem ? (
                  <span style={{ color: '#ff4d4f', fontSize: 12 }}>
                    {problemMessage(problem)}
                  </span>
                ) : null}
                <span style={{ flex: 1 }} />
                {disabled ? null : (
                  <Space size={4}>
                    <Upload
                      accept={accept.length > 0 ? accept : undefined}
                      capture={forcePhoto ? 'environment' : undefined}
                      showUploadList={false}
                      beforeUpload={(file) => {
                        replaceItem(item.id, file);
                        return false;
                      }}
                    >
                      <Button type="link" size="small">
                        {forcePhoto ? '重拍' : '重选'}
                      </Button>
                    </Upload>
                    <Button
                      type="link"
                      size="small"
                      danger
                      onClick={() => removeItem(item.id)}
                    >
                      移除
                    </Button>
                  </Space>
                )}
              </div>
            );
          })}
        </div>
      ) : null}
      {overLimit ? (
        <div style={{ color: '#ff4d4f', fontSize: 12, marginTop: 4 }}>
          最多可上传 {config.maxCount} 个文件，请减少后再提交
        </div>
      ) : null}
      <div style={{ color: 'rgba(0,0,0,0.45)', fontSize: 12, marginTop: 4 }}>
        {forcePhoto
          ? `仅可拍照，单个不超过 20 MB，最多 ${config.maxCount} 个`
          : `支持 ${config.accept.join('、')}，单个不超过 20 MB，最多 ${config.maxCount} 个`}
      </div>
    </div>
  );
}

export function AttachmentFieldView({ field, value }: FieldViewProps) {
  const [imagePreview, setImagePreview] = useState<{
    fileName: string;
    url: string;
  } | null>(null);
  const [pdfPreview, setPdfPreview] = useState<{
    fileName: string;
    url: string;
  } | null>(null);

  if (field.type !== 'attachment') {
    return null;
  }
  const items = isAttachmentArray(value) ? value : [];
  if (items.length === 0) {
    return <span>{DASH}</span>;
  }
  const preview = (item: AttachmentValue) => {
    const url = SESSION_FILE_URLS.get(item.id);
    if (!url) {
      message.info(MISSING_CONTENT_HINT);
      return;
    }
    const ext = item.ext.toUpperCase();
    if (IMAGE_EXTS.includes(ext)) {
      setImagePreview({ fileName: item.fileName, url });
      return;
    }
    if (ext === 'PDF') {
      setPdfPreview({ fileName: item.fileName, url });
      return;
    }
    message.info(UNSUPPORTED_PREVIEW_HINT);
  };
  return (
    <div>
      {items.map((item) => (
        <div
          key={item.id}
          style={{ display: 'flex', alignItems: 'center', gap: 8 }}
        >
          <span>{item.fileName}</span>
          <Button
            type="link"
            size="small"
            style={{ padding: 0, height: 'auto' }}
            onClick={() => preview(item)}
          >
            预览
          </Button>
          <Button
            type="link"
            size="small"
            style={{ padding: 0, height: 'auto' }}
            onClick={() => downloadFileContent(item.id, item.fileName)}
          >
            下载
          </Button>
        </div>
      ))}
      {imagePreview ? (
        <Image
          src={imagePreview.url}
          alt={imagePreview.fileName}
          style={{ display: 'none' }}
          preview={{
            open: true,
            onOpenChange: (next: boolean) => {
              if (!next) {
                setImagePreview(null);
              }
            },
          }}
        />
      ) : null}
      <Modal
        open={Boolean(pdfPreview)}
        title={pdfPreview?.fileName}
        footer={null}
        width={800}
        destroyOnHidden
        onCancel={() => setPdfPreview(null)}
      >
        {pdfPreview ? (
          <iframe
            title={pdfPreview.fileName}
            src={pdfPreview.url}
            style={{ width: '100%', height: '70vh', border: 0 }}
          />
        ) : null}
      </Modal>
    </div>
  );
}
