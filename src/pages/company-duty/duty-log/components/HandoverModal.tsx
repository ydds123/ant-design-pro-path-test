import { MinusCircleOutlined, PlusOutlined } from '@ant-design/icons';
import {
  ProForm,
  ProFormDateTimePicker,
  ProFormSelect,
  ProFormTextArea,
} from '@ant-design/pro-components';
import { Button, Card, Col, Form, Modal, Row } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import React, { useMemo } from 'react';
import { personnelOptions } from '../../shared/data';
import { abnormalIssuesResultMap, roleTypeOptions } from '../../shared/enums';
import { validateHandoverDetails } from '../../shared/utils';
import type { HandoverLogRecord, WatchLogRecord } from '../../shared/types';

interface HandoverFormValues {
  handoverTime: Dayjs;
  watchRecords: string;
  onCallMessage: string;
  abnormalIssues: string;
  abnormalIssuesResult: string;
  details: Array<{ personnelId: string; roleType: '1' | '2' }>;
}

interface HandoverModalProps {
  open: boolean;
  sourceRecord: WatchLogRecord | null;
  onCancel: () => void;
  onSubmit: (record: HandoverLogRecord) => void;
}

const HandoverModal: React.FC<HandoverModalProps> = ({
  open,
  sourceRecord,
  onCancel,
  onSubmit,
}) => {
  const [form] = ProForm.useForm();
  const personnelMap = useMemo(
    () => Object.fromEntries(personnelOptions.map((item) => [item.value, item.label])),
    [],
  );

  if (!sourceRecord) return null;

  return (
    <Modal
      open={open}
      title="发起交班"
      onCancel={onCancel}
      footer={null}
      width={860}
      destroyOnHidden
    >
      <ProForm<HandoverFormValues>
        form={form}
        layout="vertical"
        initialValues={{
          handoverTime: dayjs(),
          watchRecords: sourceRecord.watchRecords,
          abnormalIssues: sourceRecord.abnormalIssues,
          abnormalIssuesResult: sourceRecord.abnormalIssuesResult,
          onCallMessage: '',
          details: [
            { personnelId: sourceRecord.parkWorkerId, roleType: '1' as const },
            { personnelId: '', roleType: '2' as const },
          ],
        }}
        submitter={{
          searchConfig: { submitText: '提交' },
          onReset: onCancel,
          resetButtonProps: { children: '取消' },
        }}
        onFinish={async (values) => {
          const details = values.details.map((item, index) => ({
            id: `detail-${Date.now()}-${index}`,
            handoverId: '',
            personnelId: item.personnelId,
            personnelName: personnelMap[item.personnelId] ?? item.personnelId,
            roleType: item.roleType,
          }));
          const error = validateHandoverDetails(details);
          if (error) return false;

          const id = `handover-${Date.now()}`;
          const record: HandoverLogRecord = {
            id,
            handoverTime: dayjs(values.handoverTime).format('YYYYMMDDHHmmss'),
            watchRecords: values.watchRecords,
            onCallMessage: values.onCallMessage,
            abnormalIssues: values.abnormalIssues,
            abnormalIssuesResult: values.abnormalIssuesResult as HandoverLogRecord['abnormalIssuesResult'],
            sourceWatchLogId: sourceRecord.id,
            details: details.map((item) => ({ ...item, handoverId: id })),
            createdAt: dayjs().format('YYYY-MM-DD HH:mm:ss'),
          };
          onSubmit(record);
          onCancel();
          return true;
        }}
      >
        <Row gutter={16}>
          <Col span={12}>
            <ProFormTextArea
              label="值班内容"
              name="watchRecords"
              readonly
              rules={[{ required: true }]}
            />
            <ProFormTextArea label="异常问题概述" name="abnormalIssues" readonly />
            <ProFormSelect
              label="异常问题处置情况"
              name="abnormalIssuesResult"
              readonly
              options={Object.entries(abnormalIssuesResultMap).map(([value, label]) => ({
                label,
                value,
              }))}
            />
            <ProFormDateTimePicker
              label="交班时间"
              name="handoverTime"
              rules={[{ required: true, message: '请选择交班时间' }]}
              fieldProps={{ style: { width: '100%' } }}
            />
            <ProFormTextArea
              label="交班留言"
              name="onCallMessage"
              rules={[{ required: true, message: '请输入交班留言' }]}
            />
          </Col>
          <Col span={12}>
            <Form.List name="details">
              {(fields, { add, remove }) => (
                <Card
                  size="small"
                  title="交班人员明细"
                  extra={
                    <Button
                      icon={<PlusOutlined />}
                      type="dashed"
                      size="small"
                      onClick={() => add({ roleType: '1' })}
                    >
                      增加
                    </Button>
                  }
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {fields.length === 0 ? (
                      <div style={{ color: '#999', fontSize: 13 }}>
                        请至少新增 1 名交班人和 1 名接班人
                      </div>
                    ) : null}
                    {fields.map((field, index) => (
                      <Card
                        key={field.key}
                        size="small"
                        title={`明细 ${index + 1}`}
                        extra={
                          <Button
                            danger
                            icon={<MinusCircleOutlined />}
                            type="link"
                            size="small"
                            onClick={() => remove(field.name)}
                          >
                            删除
                          </Button>
                        }
                      >
                        <ProFormSelect
                          label="人员"
                          name={[field.name, 'personnelId']}
                          rules={[{ required: true, message: '请选择人员' }]}
                          fieldProps={{
                            allowClear: false,
                            options: personnelOptions.map((item) => ({
                              label: item.label,
                              value: item.value,
                            })),
                            showSearch: true,
                          }}
                        />
                        <ProFormSelect
                          label="角色类型"
                          name={[field.name, 'roleType']}
                          rules={[{ required: true, message: '请选择角色类型' }]}
                          options={roleTypeOptions}
                        />
                      </Card>
                    ))}
                  </div>
                </Card>
              )}
            </Form.List>
          </Col>
        </Row>
      </ProForm>
    </Modal>
  );
};

export default HandoverModal;
