import type { FC } from 'react';
import { Button, Modal, Table, Input, Tag, message } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import type { EventRule } from '../data.d';

interface TemplateConfigModalProps {
  open: boolean;
  data: EventRule[];
  previewMode?: boolean;
  entryTitle?: string;
  onFinish: (data: EventRule[]) => void;
  onCancel: () => void;
}

const TemplateConfigModal: FC<TemplateConfigModalProps> = ({ open, data, previewMode = false, entryTitle, onFinish, onCancel }) => {
  const [editData, setEditData] = useState<EventRule[]>([]);

  const handleOpen = useCallback(() => {
    setEditData(data.map((item) => ({ ...item })));
  }, [data]);

  useEffect(() => {
    if (open) handleOpen();
  }, [open, handleOpen]);

  const handleTemplateChange = useCallback((id: number, value: string) => {
    setEditData((prev) => prev.map((item) => (item.id === id ? { ...item, alarmTemplate: value } : item)));
  }, []);

  const handleOk = useCallback(() => {
    onFinish(editData);
    message.success('消息模板已更新');
  }, [editData, onFinish]);

  const columns = [
    { title: '事件名称', dataIndex: 'eventTypeName', width: 120 },
    { title: '海康码', dataIndex: 'brandEventCode', width: 90 },
    {
      title: '消息模板',
      dataIndex: 'alarmTemplate',
      render: (_: string, record: EventRule) => (
        <Input.TextArea
          value={record.alarmTemplate}
          onChange={(e) => handleTemplateChange(record.id, e.target.value)}
          rows={2}
          placeholder="{摄像头}（{品牌厂商}）检测到{事件类型}，请立即处理"
          style={{ minWidth: 280 }}
        />
      ),
    },
  ];

  const bodyContent = (
    <>
      <div style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>点击变量插入：</span>
        {['{事件类型}', '{摄像头}', '{品牌厂商}', '{优先级}', '{时间}'].map((v) => (
          <Tag key={v} color="blue" style={{ cursor: 'pointer' }}
            onClick={() => setEditData((prev) => prev.map((item) => ({ ...item, alarmTemplate: (item.alarmTemplate || '') + v })))}>
            {v}
          </Tag>
        ))}
      </div>
      <Table columns={columns} dataSource={editData} rowKey="id" pagination={false} scroll={{ y: 400 }} size="small" locale={{ emptyText: '暂无事件类型' }} />
    </>
  );

  if (previewMode) {
    if (!open) return null;
    return (
      <div style={{ marginTop: 16 }} data-prd-container="modal-form">
        <h1 style={{ margin: '0 0 12px', fontSize: 20, fontWeight: 600, color: 'rgba(0,0,0,0.88)' }}>{entryTitle}</h1>
        <div style={{ background: '#fff', borderRadius: 6, border: '1px solid #f0f0f0', boxShadow: '0 6px 16px rgba(0,0,0,0.08)', padding: '0 20px 20px' }}>
          <div style={{ paddingTop: 16, paddingBottom: 8 }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600, color: 'rgba(0,0,0,0.88)' }}>消息内容配置</h2>
          </div>
          {bodyContent}
          <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 16, gap: 8 }}>
            <Button onClick={onCancel}>取消</Button>
            <Button type="primary" onClick={handleOk}>确定</Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <Modal title="消息内容配置" open={open} onOk={handleOk} onCancel={onCancel} afterOpenChange={(v) => { if (v) handleOpen(); }} width={700} destroyOnHidden>
      {bodyContent}
    </Modal>
  );
};

export default TemplateConfigModal;
