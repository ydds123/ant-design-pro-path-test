import { Button, Modal } from 'antd';
import React, { useState } from 'react';

export interface ConflictModalProps {
  open: boolean;
  /** 冲突原因（来自 ServiceError.message） */
  message: string;
  /** 继续编辑：关闭弹窗、保留本地未保存内容 */
  onContinue(): void;
  /** 载入最新草稿：二次确认后再执行 */
  onLoadLatest(): Promise<void> | void;
}

/**
 * 保存 / 发布冲突确认框（PRD 2.3、2.5）。
 *
 * - Esc、点击遮罩都不关闭（`keyboard={false}`、`mask.closable={false}`）；
 * - 「继续编辑」为默认按钮（自动聚焦），「载入最新草稿」是独立的危险按钮，
 *   点击后还要在第二个弹窗里确认，避免一次误按就丢掉本地输入。
 */
export default function ConflictModal({
  open,
  message,
  onContinue,
  onLoadLatest,
}: ConflictModalProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const close = () => {
    setConfirmOpen(false);
    setLoading(false);
    onContinue();
  };

  const handleLoad = async () => {
    setLoading(true);
    try {
      await onLoadLatest();
      setConfirmOpen(false);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Modal
        open={open}
        title="草稿已更新"
        closable={false}
        keyboard={false}
        mask={{ closable: false }}
        afterClose={() => setConfirmOpen(false)}
        onCancel={close}
        footer={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Button
              danger
              style={{ marginRight: 'auto' }}
              onClick={() => setConfirmOpen(true)}
            >
              载入最新草稿
            </Button>
            <Button type="primary" autoFocus onClick={close}>
              继续编辑
            </Button>
          </div>
        }
      >
        <p style={{ marginTop: 0 }}>{message}</p>
        <p style={{ marginBottom: 0, color: '#8c8c8c' }}>
          继续编辑会保留本地未保存的修改，再次保存时仍会提示冲突。
        </p>
      </Modal>

      <Modal
        open={open && confirmOpen}
        title="载入最新草稿"
        keyboard={false}
        mask={{ closable: false }}
        okText="载入"
        cancelText="取消"
        okButtonProps={{ danger: true, loading }}
        cancelButtonProps={{ disabled: loading }}
        onOk={() => {
          void handleLoad();
        }}
        onCancel={() => setConfirmOpen(false)}
      >
        载入后将丢弃本地未保存的修改，是否继续？
      </Modal>
    </>
  );
}
