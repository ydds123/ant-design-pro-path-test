import { CommonModalForm } from '@/components';
import { Descriptions, Divider, Image, Tag } from 'antd';
import type { FC } from 'react';
import type { AlarmRecord } from '../data.d';
import { confirmStatusMap, handleStatusMap, cancelStatusMap } from '../constants';

interface AlarmDetailModalProps {
  open: boolean;
  record: AlarmRecord | null;
  onClose: () => void;
}

const statusColor = (status: string, type: 'confirm' | 'handle' | 'cancel'): string => {
  if (type === 'confirm') return status === '1' ? 'orange' : 'green';
  if (type === 'handle') return status === '1' ? 'blue' : status === '2' ? 'green' : 'default';
  return status === '1' ? 'blue' : 'green';
};

const AlarmDetailModal: FC<AlarmDetailModalProps> = ({ open, record, onClose }) => {
  if (!record) return null;
  return (
    <CommonModalForm open={open} title="报警详情" readonly width={1000} onCancel={onClose}>
      <Descriptions column={2} bordered size="small" labelStyle={{ width: 120 }}>
        <Descriptions.Item label="报警类型">{record.category}</Descriptions.Item>
        <Descriptions.Item label="报警对象">{record.alarmTargetObj}</Descriptions.Item>
        <Descriptions.Item label="报警时间">{record.alarmTime}</Descriptions.Item>
        <Descriptions.Item label="报警优先级">
          <Tag color={record.alarmPriorityColor}>{record.alarmPriorityDesc}</Tag>
        </Descriptions.Item>
        <Descriptions.Item label="责任部门">{record.responseDeptName}</Descriptions.Item>
        <Descriptions.Item label="报警内容" span={2}>{record.alarmContent}</Descriptions.Item>
      </Descriptions>

      {record.attachments && record.attachments.length > 0 && (
        <>
          <Divider />
          <Descriptions column={1} bordered size="small" labelStyle={{ width: 120 }}>
            <Descriptions.Item label="抓拍图片">
              <Image.PreviewGroup>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                  {record.attachments.map((url, i) => (
                    <Image key={i} src={url} width={200} style={{ borderRadius: 4 }} fallback="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=" />
                  ))}
                </div>
              </Image.PreviewGroup>
            </Descriptions.Item>
          </Descriptions>
        </>
      )}

      <Divider />
      <Descriptions column={2} bordered size="small" labelStyle={{ width: 120 }}>
        <Descriptions.Item label="确认状态">
          <Tag color={statusColor(record.confirmStatus, 'confirm')}>{confirmStatusMap[record.confirmStatus]}</Tag>
        </Descriptions.Item>
        <Descriptions.Item label="确认人员">{record.confirmerName || '-'}</Descriptions.Item>
        <Descriptions.Item label="确认时间" span={2}>{record.confirmTime || '-'}</Descriptions.Item>
      </Descriptions>

      <Divider />
      <Descriptions column={2} bordered size="small" labelStyle={{ width: 120 }}>
        <Descriptions.Item label="处理状态">
          <Tag color={statusColor(record.handleStatus, 'handle')}>{handleStatusMap[record.handleStatus]}</Tag>
        </Descriptions.Item>
        <Descriptions.Item label="处理人员">{record.handlerName || '-'}</Descriptions.Item>
        <Descriptions.Item label="处理时间">{record.handleTime || '-'}</Descriptions.Item>
        <Descriptions.Item label="处理时长">{record.handleTimeLong || '-'}</Descriptions.Item>
        <Descriptions.Item label="处理说明" span={2}>{record.handleDesc || '-'}</Descriptions.Item>
      </Descriptions>

      <Divider />
      <Descriptions column={2} bordered size="small" labelStyle={{ width: 120 }}>
        <Descriptions.Item label="消警状态">
          <Tag color={statusColor(record.cancelStatus, 'cancel')}>{cancelStatusMap[record.cancelStatus]}</Tag>
        </Descriptions.Item>
        <Descriptions.Item label="自动消警时间">{record.cancelTime || '-'}</Descriptions.Item>
      </Descriptions>
    </CommonModalForm>
  );
};

export default AlarmDetailModal;
