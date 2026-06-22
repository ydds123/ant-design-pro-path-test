import {
  ProForm,
  ProFormDateTimePicker,
  ProFormTextArea,
} from '@ant-design/pro-components';
import { Col, Modal, Row } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import React from 'react';
import { validateTimeRange } from '../../shared/utils';
import type { LeaveRecord, WatchLogRecord } from '../../shared/types';

interface LeaveFormValues {
  parkWorkerWorkTime: Dayjs;
  parkWorkerLeaveTime: Dayjs;
  note: string;
}

interface LeaveModalProps {
  open: boolean;
  sourceRecord: WatchLogRecord | null;
  onCancel: () => void;
  onSubmit: (record: LeaveRecord) => void;
}

const LeaveModal: React.FC<LeaveModalProps> = ({
  open,
  sourceRecord,
  onCancel,
  onSubmit,
}) => {
  const [form] = ProForm.useForm();

  if (!sourceRecord) return null;

  return (
    <Modal
      open={open}
      title="登记请假"
      onCancel={onCancel}
      footer={null}
      width={560}
      destroyOnHidden
    >
      <ProForm<LeaveFormValues>
        form={form}
        layout="vertical"
        submitter={{
          searchConfig: { submitText: '保存' },
          onReset: onCancel,
          resetButtonProps: { children: '取消' },
        }}
        onFinish={async (values) => {
          const timeError = validateTimeRange(
            values.parkWorkerWorkTime,
            values.parkWorkerLeaveTime,
          );
          if (timeError) return false;

          const record: LeaveRecord = {
            id: `leave-${Date.now()}`,
            parkWorkerId: sourceRecord.parkWorkerId,
            parkWorkerName: sourceRecord.parkWorkerName,
            workerType: sourceRecord.workerType,
            arkWorkerName: sourceRecord.arkWorkerName,
            leaderphone: sourceRecord.leaderphone,
            parkWorkerWorkTime: dayjs(values.parkWorkerWorkTime).format('YYYYMMDDHHmmss'),
            parkWorkerLeaveTime: dayjs(values.parkWorkerLeaveTime).format('YYYYMMDDHHmmss'),
            note: values.note,
            createdAt: dayjs().format('YYYY-MM-DD HH:mm:ss'),
          };
          onSubmit(record);
          onCancel();
          return true;
        }}
      >
        <Row gutter={16}>
          <Col span={24}>
            <ProFormDateTimePicker
              label="请假开始时间"
              name="parkWorkerWorkTime"
              rules={[{ required: true, message: '请选择请假开始时间' }]}
              fieldProps={{ style: { width: '100%' } }}
            />
            <ProFormDateTimePicker
              label="请假结束时间"
              name="parkWorkerLeaveTime"
              rules={[{ required: true, message: '请选择请假结束时间' }]}
              fieldProps={{ style: { width: '100%' } }}
            />
            <ProFormTextArea
              label="备注"
              name="note"
              rules={[
                { required: true, message: '请输入备注' },
                { max: 500, message: '备注不超过500字符' },
              ]}
            />
          </Col>
        </Row>
      </ProForm>
    </Modal>
  );
};

export default LeaveModal;
