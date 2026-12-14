import {
  ExportOutlined,
  InfoCircleOutlined,
  MobileOutlined,
} from '@ant-design/icons';
import { Button, Popover, QRCode, Tooltip } from 'antd';
import { useState } from 'react';
import type { ID } from '../../../engine/types';

export interface MobilePreviewCardProps {
  /** 台账还没有首次保存（无 ledgerId）时按钮禁用 */
  ledgerId: ID | null;
  /** 当前有未保存修改时在卡片里提示 */
  dirty: boolean;
}

/**
 * 工作台「移动端预览」（PRD 3.3「桌面预览与扫码预览」）：
 * 生成 APP 内扫码试填的二维码，演示环境另提供「在 APP 模拟器中打开」。
 */
export default function MobilePreviewCard({
  ledgerId,
  dirty,
}: MobilePreviewCardProps) {
  const [open, setOpen] = useState(false);

  if (!ledgerId) {
    return (
      <Tooltip title="请先保存草稿">
        <Button size="small" icon={<MobileOutlined />} disabled>
          移动端预览
        </Button>
      </Tooltip>
    );
  }

  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  const url = `${origin}/lowcode-engine/app/preview/${ledgerId}`;

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      trigger="click"
      placement="bottomLeft"
      title="移动端预览"
      content={
        <div style={{ width: 220 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              padding: '4px 0 8px',
            }}
          >
            <QRCode value={url} size={132} bordered={false} />
          </div>
          <div
            style={{
              fontSize: 12,
              color: 'rgba(0,0,0,0.65)',
              lineHeight: '18px',
              textAlign: 'center',
            }}
          >
            请使用钥安全 APP 扫码预览
          </div>
          <Button
            type="link"
            size="small"
            block
            href={url}
            target="_blank"
            rel="noreferrer"
            icon={<ExportOutlined />}
            style={{ marginTop: 4, paddingInline: 0 }}
          >
            在 APP 模拟器中打开
          </Button>
          {dirty ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 4,
                marginTop: 4,
                color: 'rgba(0,0,0,0.45)',
                fontSize: 12,
                lineHeight: '18px',
              }}
            >
              <InfoCircleOutlined style={{ marginTop: 3 }} />
              <span>预览使用已保存的草稿，未保存的修改不会出现</span>
            </div>
          ) : null}
        </div>
      }
    >
      <Button size="small" icon={<MobileOutlined />}>
        移动端预览
      </Button>
    </Popover>
  );
}
