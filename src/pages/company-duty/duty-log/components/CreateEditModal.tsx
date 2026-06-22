import {
  ProForm,
  ProFormDateTimePicker,
  ProFormSelect,
  ProFormTextArea,
} from '@ant-design/pro-components';
import { Col, Modal, Row } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import React, { useEffect, useMemo } from 'react';
import AbnormalIssueFields from '../../shared/abnormal-issue-fields';
import { personnelOptions } from '../../shared/data';
import { workerTypeOptions } from '../../shared/enums';
import { toRawDateTime } from '../../shared/formatters';
import { validateTimeRange } from '../../shared/utils';
import type { WatchLogRecord } from '../../shared/types';

interface CreateEditFormValues {
  parkWorkerId: string;
  workerType: '0' | '1';
  parkWorkerWorkTime: Dayjs;
  parkWorkerLeaveTime: Dayjs;
  watchRecords: string;
  abnormalIssues: string;
  abnormalIssuesResult: '0' | '1' | '2';
}

interface CreateEditModalProps {
  open: boolean;
  editingRecord?: WatchLogRecord;
  readonly?: boolean;
  onCancel: () => void;
  onSubmit: (record: WatchLogRecord) => void;
}

const CreateEditModal: React.FC<CreateEditModalProps> = ({
  open,
  editingRecord,
  readonly = false,
  onCancel,
  onSubmit,
}) => {
  const [form] = ProForm.useForm();
  const isEdit = !!editingRecord;
  const personnelMap = useMemo(
    () => Object.fromEntries(personnelOptions.map((item) => [item.value, item])),
    [],
  );

  useEffect(() => {
    if (!open) return;
    if (editingRecord) {
      form.setFieldsValue({
        parkWorkerId: editingRecord.parkWorkerId,
        workerType: editingRecord.workerType,
        parkWorkerWorkTime: dayjs(editingRecord.parkWorkerWorkTime, 'YYYYMMDDHHmmss'),
        parkWorkerLeaveTime: dayjs(editingRecord.parkWorkerLeaveTime, 'YYYYMMDDHHmmss'),
        watchRecords: editingRecord.watchRecords,
        abnormalIssues: editingRecord.abnormalIssues,
        abnormalIssuesResult: editingRecord.abnormalIssuesResult,
      });
    } else {
      form.resetFields();
    }
  }, [open, editingRecord, form]);

  const isActive = !!editingRecord && (() => {
    const now = dayjs();
    const start = dayjs(editingRecord.parkWorkerWorkTime, 'YYYYMMDDHHmmss');
    const end = dayjs(editingRecord.parkWorkerLeaveTime, 'YYYYMMDDHHmmss');
    return now.isAfter(start) && now.isBefore(end);
  })();

  return (
    <Modal
      open={open}
      title={readonly ? '值班记录详情' : isEdit ? '编辑值班记录' : '新增值班记录'}
      onCancel={onCancel}
      footer={null}
      width={720}
      destroyOnHidden
    >
      <ProForm<CreateEditFormValues>
        form={form}
        layout="vertical"
        disabled={readonly}
        submitter={
          readonly
            ? false
            : {
                searchConfig: { submitText: '保存' },
                onReset: onCancel,
                resetButtonProps: { children: '取消' },
              }
        }
        onFinish={async (values) => {
          const timeError = validateTimeRange(
            values.parkWorkerWorkTime,
            values.parkWorkerLeaveTime,
          );
          if (timeError) return false;

          const person = personnelMap[values.parkWorkerId];
          const record: WatchLogRecord = {
            id: editingRecord?.id ?? `watch-${Date.now()}`,
            parkWorkerId: values.parkWorkerId,
            parkWorkerName: person?.label ?? '',
            workerType: values.workerType,
            arkWorkerName: person?.arkWorkerName,
            leaderphone: person?.leaderphone,
            parkWorkerWorkTime: toRawDateTime(values.parkWorkerWorkTime),
            parkWorkerLeaveTime: toRawDateTime(values.parkWorkerLeaveTime),
            watchRecords: values.watchRecords,
            abnormalIssues: values.abnormalIssues,
            abnormalIssuesResult: values.abnormalIssuesResult,
            updatedAt: dayjs().format('YYYY-MM-DD HH:mm:ss'),
          };
          onSubmit(record);
          onCancel();
          return true;
        }}
      >
        <Row gutter={16}>
          <Col span={12}>
            <ProFormSelect
              label="值班人员"
              name="parkWorkerId"
              rules={[{ required: true, message: '请选择值班人员' }]}
              fieldProps={{
                allowClear: false,
                options: personnelOptions.map((item) => ({ label: item.label, value: item.value })),
                showSearch: true,
                onChange: (value) => {
                  const person = personnelMap[value as string];
                  if (!person) return;
                  form.setFieldsValue({
                    workerType: person.workerType,
                  });
                },
              }}
            />
          </Col>
          <Col span={12}>
            <ProFormSelect
              label="人员类型"
              name="workerType"
              rules={[{ required: true, message: '请选择人员类型' }]}
              options={workerTypeOptions}
              fieldProps={{ disabled: true }}
            />
          </Col>
          <Col span={12}>
            <ProFormDateTimePicker
              label="上岗时间"
              name="parkWorkerWorkTime"
              rules={[{ required: true, message: '请选择上岗时间' }]}
              fieldProps={{ style: { width: '100%' } }}
            />
          </Col>
          <Col span={12}>
            <ProFormDateTimePicker
              label="离岗时间"
              name="parkWorkerLeaveTime"
              rules={[{ required: true, message: '请选择离岗时间' }]}
              fieldProps={{ style: { width: '100%' } }}
            />
          </Col>
          <Col span={24}>
            <ProFormTextArea
              label="值班记录"
              name="watchRecords"
              rules={[{ required: true, message: '请输入值班记录' }]}
            />
          </Col>
          <Col span={24}>
            <AbnormalIssueFields required={isActive} />
          </Col>
        </Row>
      </ProForm>
    </Modal>
  );
};

export default CreateEditModal;
