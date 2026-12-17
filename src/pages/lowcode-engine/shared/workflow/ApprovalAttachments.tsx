import { DeleteOutlined, UploadOutlined } from '@ant-design/icons';
import { App, Button, Tooltip, theme, Upload } from 'antd';
import type { AttachmentValue } from '../../engine/types';
import { createAttachmentValue } from '../fields/AttachmentField';
import {
  APPROVAL_ATTACHMENT_EXTS,
  APPROVAL_ATTACHMENT_MAX,
  checkApprovalAttachment,
  formatBytes,
} from './approvalAttachmentRules';

export interface ApprovalAttachmentsProps {
  value: AttachmentValue[];
  onChange: (next: AttachmentValue[]) => void;
  disabled?: boolean;
}

const ACCEPT = APPROVAL_ATTACHMENT_EXTS.map((ext) => `.${ext}`).join(',');

/**
 * 审批附件选择：只允许 doc/docx/xls/xlsx/ppt/txt/pdf/zip，最多 10 个，单个 20 MB。
 * 本地模拟保存文件信息（AttachmentValue），不真正上传。
 */
export default function ApprovalAttachments({
  value,
  onChange,
  disabled = false,
}: ApprovalAttachmentsProps) {
  const { message } = App.useApp();
  const { token } = theme.useToken();
  return (
    <div>
      <Upload
        multiple
        accept={ACCEPT}
        disabled={disabled}
        fileList={[]}
        showUploadList={false}
        beforeUpload={(file) => {
          const check = checkApprovalAttachment(
            { name: file.name, size: file.size },
            value.length,
          );
          if (!check.ok) {
            message.error(check.message);
            return false;
          }
          const item = createAttachmentValue({
            name: file.name,
            size: file.size,
          });
          onChange([...value, item]);
          return false;
        }}
      >
        <Button icon={<UploadOutlined />} disabled={disabled}>
          上传文件
        </Button>
      </Upload>
      {value.length > 0 ? (
        <div style={{ marginTop: 8 }}>
          {value.map((item) => (
            <div
              key={item.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '4px 0',
              }}
            >
              <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                {item.fileName}
              </span>
              <span
                style={{
                  color: token.colorTextTertiary,
                  fontSize: 12,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {formatBytes(item.size)}
              </span>
              <span style={{ flex: 1 }} />
              <Tooltip title="移除附件">
                <Button
                  type="text"
                  size="small"
                  danger
                  disabled={disabled}
                  icon={<DeleteOutlined />}
                  aria-label={`移除附件 ${item.fileName}`}
                  onClick={() =>
                    onChange(value.filter((entry) => entry.id !== item.id))
                  }
                />
              </Tooltip>
            </div>
          ))}
        </div>
      ) : null}
      <div
        style={{
          color: token.colorTextTertiary,
          fontSize: 13,
          marginTop: 4,
        }}
      >
        {`支持 ${APPROVAL_ATTACHMENT_EXTS.join('、')}，单个不超过 20 MB，最多 ${APPROVAL_ATTACHMENT_MAX} 个`}
      </div>
    </div>
  );
}
