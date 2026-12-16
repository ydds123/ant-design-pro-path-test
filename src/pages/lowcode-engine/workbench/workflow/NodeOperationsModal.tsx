import { Modal, Switch } from 'antd';
import { useEffect, useState } from 'react';
import type { ApprovalNode } from '../../engine/types';
import { NODE_OPERATION_ITEMS } from './ops';

export interface NodeOperationsModalProps {
  open: boolean;
  nodeName: string;
  operations: ApprovalNode['operations'];
  onCancel: () => void;
  onSave: (operations: ApprovalNode['operations']) => void;
}

/** 审批节点「节点操作配置」弹窗：退回 / 终止 / 转办三个开关，各带一句说明。 */
export default function NodeOperationsModal({
  open,
  nodeName,
  operations,
  onCancel,
  onSave,
}: NodeOperationsModalProps) {
  const [draft, setDraft] = useState<ApprovalNode['operations']>(operations);

  useEffect(() => {
    if (open) {
      setDraft(operations);
    }
  }, [open, operations]);

  return (
    <Modal
      open={open}
      title={`节点操作配置${nodeName ? ` · ${nodeName}` : ''}`}
      width={520}
      destroyOnHidden
      onCancel={onCancel}
      footer={
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="lc-wf-modal-btn" onClick={onCancel}>
            取消
          </button>
          <button
            type="button"
            className="lc-wf-modal-btn lc-wf-modal-btn-primary"
            onClick={() => onSave(draft)}
          >
            确定
          </button>
        </div>
      }
    >
      <div className="lc-wf-operations-modal">
        {NODE_OPERATION_ITEMS.map((item) => (
          <div className="lc-wf-operation-row" key={item.key}>
            <div>
              <div className="lc-wf-operation-label">{item.label}</div>
              <div className="lc-wf-hint">{item.hint}</div>
            </div>
            <Switch
              aria-label={item.label}
              checked={draft[item.key]}
              onChange={(checked) =>
                setDraft((previous) => ({ ...previous, [item.key]: checked }))
              }
            />
          </div>
        ))}
      </div>
    </Modal>
  );
}
