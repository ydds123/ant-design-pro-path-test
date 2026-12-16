import { Button, Modal, Switch, theme } from 'antd';
import { useEffect, useState } from 'react';
import type { ApprovalNode } from '../../engine/types';
import { workflowCssVars } from '../../shared/workflow/tokens';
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
  const { token } = theme.useToken();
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
      width={560}
      destroyOnHidden
      onCancel={onCancel}
      styles={{
        body: {
          maxHeight: '60vh',
          overflowX: 'hidden',
          overflowY: 'auto',
        },
      }}
      footer={
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button onClick={onCancel}>取消</Button>
          <Button type="primary" onClick={() => onSave(draft)}>
            确定
          </Button>
        </div>
      }
    >
      <div className="lc-wf-operations-modal" style={workflowCssVars(token)}>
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
