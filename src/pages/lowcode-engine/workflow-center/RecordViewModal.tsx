import { Alert, Button, Modal, Spin } from 'antd';
import { WORKFLOW_STATUS_DICT_ID } from '../engine/constants';
import type { DisplayCtx } from '../engine/rules/fieldDisplay';
import { ledgerService } from '../engine/service';
import { useDemoState } from '../engine/store';
import type { Dept, ID, OptionSource, User } from '../engine/types';
import FormRenderer from '../shared/FormRenderer';
import { useServiceRequest } from '../shared/useServiceRequest';

export interface RecordViewModalProps {
  ledgerId: ID;
  recordId: ID;
  optionSources: OptionSource[];
  users: User[];
  depts: Dept[];
  onCancel: () => void;
}

/**
 * 流程审批集中页「查看」只读弹窗（契约 v2.1 getWorkflowRecordView）：
 * 数据取记录与最近一次实例启动版本的表单（从未提交则用当前正式版），
 * 参与人即使没有台账查看权限也能只读打开。
 */
export default function RecordViewModal({
  ledgerId,
  recordId,
  optionSources,
  users,
  depts,
  onCancel,
}: RecordViewModalProps) {
  const currentUserId = useDemoState((state) => state.demo.currentUserId);
  const request = useServiceRequest(
    () => ledgerService.getWorkflowRecordView(ledgerId, recordId, 'web'),
    [ledgerId, recordId, currentUserId],
  );
  const data = request.data;
  const displayCtx: DisplayCtx = {
    users,
    depts,
    currentVersion: data?.record.sys.version ?? 0,
    optionSources,
    statusSourceId: WORKFLOW_STATUS_DICT_ID,
  };

  return (
    <Modal
      open
      title={data ? `${data.ledgerName}详情` : '记录详情'}
      width={800}
      onCancel={onCancel}
      mask={{ closable: false }}
      footer={
        <Button type="primary" onClick={onCancel}>
          关闭
        </Button>
      }
      destroyOnHidden
    >
      {request.error ? (
        <Alert
          type="error"
          showIcon
          title="记录加载失败，请重新加载"
          description={request.error.message}
          action={
            <Button size="small" onClick={request.reload}>
              重新加载
            </Button>
          }
        />
      ) : !data ? (
        <div style={{ padding: 32, textAlign: 'center' }}>
          <Spin />
          <div style={{ marginTop: 8, color: 'rgba(0,0,0,0.45)' }}>
            正在加载记录…
          </div>
        </div>
      ) : (
        <FormRenderer
          form={data.form}
          mode="view"
          values={data.record.values}
          record={data.record}
          optionSources={optionSources}
          ctx={displayCtx}
        />
      )}
    </Modal>
  );
}
