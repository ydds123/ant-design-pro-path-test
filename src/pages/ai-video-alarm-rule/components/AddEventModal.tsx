import type { FC } from 'react';
import { Button, Modal, message } from 'antd';
import { ProForm, ProFormText, ProFormSwitch } from '@ant-design/pro-components';
import type { EventRule } from '../data.d';

interface AddEventModalProps {
  open: boolean;
  previewMode?: boolean;
  entryTitle?: string;
  onFinish: (values: EventRule) => void;
  onCancel: () => void;
}

const AddEventModal: FC<AddEventModalProps> = ({ open, previewMode = false, entryTitle, onFinish, onCancel }) => {
  const [formInstance] = ProForm.useForm<EventRule>();

  const handleFinish = async (values: Partial<EventRule>) => {
    const newRule: EventRule = {
      id: Date.now(),
      eventTypeCode: values.eventTypeCode ?? '',
      eventTypeName: values.eventTypeName ?? '',
      brandEventCode: values.brandEventCode ?? '',
      brand: '海康',
      isSubscribed: values.isSubscribed ?? true,
      consequenceSeverity: '中',
      responseTimeLimit: '5–15分钟',
      priority: null,
      handlestaff: { isResponsibleDept: '0', userIds: [], postIds: [], roleIds: [], deptIds: [] },
      noticeRules: [],
      alarmTemplate: '{摄像头}（{品牌厂商}）检测到{事件类型}，请立即处理',
      isPreset: false,
    };
    onFinish(newRule);
    message.success('事件类型已添加');
    return true;
  };

  const formContent = (
    <ProForm<EventRule>
      form={formInstance}
      onFinish={handleFinish}
      layout="vertical"
      submitter={false}
    >
      <ProFormText
        name="eventTypeCode"
        label="事件编码"
        placeholder="大写字母+下划线"
        rules={[
          { required: true, message: '请输入事件编码' },
          { pattern: /^[A-Z][A-Z_]*$/, message: '大写字母+下划线格式' },
        ]}
      />
      <ProFormText
        name="eventTypeName"
        label="事件名称"
        placeholder="如：区域入侵"
        rules={[{ required: true, message: '请输入事件名称' }]}
        fieldProps={{ maxLength: 20, showCount: true }}
      />
      <ProFormText
        name="brandEventCode"
        label="海康事件码"
        placeholder="如：131588"
        rules={[
          { required: true, message: '请输入海康事件码' },
          { pattern: /^\d+$/, message: '纯数字' },
        ]}
      />
      <ProFormSwitch name="isSubscribed" label="订阅" initialValue={true} />
    </ProForm>
  );

  if (previewMode) {
    if (!open) return null;
    return (
      <div style={{ marginTop: 16 }} data-prd-container="modal-form">
        <h1 style={{ margin: '0 0 12px', fontSize: 20, fontWeight: 600, color: 'rgba(0,0,0,0.88)' }}>
          {entryTitle}
        </h1>
        <div style={{ background: '#fff', borderRadius: 6, border: '1px solid #f0f0f0', boxShadow: '0 6px 16px rgba(0,0,0,0.08)', padding: '0 20px 20px' }}>
          <div style={{ paddingTop: 16, paddingBottom: 8 }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600, color: 'rgba(0,0,0,0.88)' }}>添加事件类型</h2>
          </div>
          {formContent}
          <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 16, gap: 8 }}>
            <Button onClick={onCancel}>取消</Button>
            <Button type="primary" onClick={() => formInstance.submit()}>确定</Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <Modal title="添加事件类型" open={open} onOk={() => formInstance.submit()} onCancel={onCancel} destroyOnHidden width={480}>
      {formContent}
    </Modal>
  );
};

export default AddEventModal;
