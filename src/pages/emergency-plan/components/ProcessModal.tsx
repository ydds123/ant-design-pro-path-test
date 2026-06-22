import { FormModal } from '@/components';
import { ProForm, ProFormText, ProFormTextArea } from '@ant-design/pro-components';
import { UploadOutlined } from '@ant-design/icons';
import { Button, Col, Form, Modal, Row, Upload } from 'antd';
import type { PlanProcess } from '../data.d';
import dayjs from 'dayjs';

interface Props {
  open: boolean;
  editData: PlanProcess | null;
  planId: string;
  onClose: () => void;
  onSave: (data: PlanProcess) => void;
}

let _id = 0;
function nextId() { return `pr${String(++_id).padStart(3, '0')}`; }

const ProcessModal: React.FC<Props> = ({ open, editData, planId, onClose, onSave }) => {
  const [form] = ProForm.useForm();

  const toFileNames = (v: unknown): string | undefined => {
    if (!v || !Array.isArray(v) || v.length === 0) return undefined;
    return v.map((f: any) => f.name).join(', ');
  };

  const fileValueProps = (value: unknown) => {
    if (!value) return { fileList: [] };
    if (Array.isArray(value)) return { fileList: value };
    return { fileList: [{ uid: '-1', name: String(value), status: 'done' }] };
  };

  return (
    <FormModal<PlanProcess>
      title={editData ? '编辑预案流程' : '添加预案流程'}
      open={open}
      editData={editData}
      form={form}
      onClose={onClose}
      onFinish={async (values) => {
          onSave({
            id: editData?.id || nextId(),
            emergencyPlanId: planId,
            processName: values.processName,
            content: values.content,
            attachment: toFileNames(values.attachment),
            updatedAt: dayjs().format('YYYY-MM-DD HH:mm:ss'),
          });
          onClose();
          return true;
        }}
    >
      <Row gutter={16}>
        <Col span={12}>
          <ProFormText name="processName" label="流程名称" rules={[{ required: true }]} />
        </Col>
        <Col span={12}>
          <Form.Item
            name="attachment"
            label="附件"
            valuePropName="fileList"
            getValueFromEvent={(e) => e?.fileList}
            getValueProps={fileValueProps}
          >
            <Upload beforeUpload={() => false} maxCount={1}
              onPreview={(file) => { Modal.info({ title: '预览', content: file.name }); }}
            >
              <Button icon={<UploadOutlined />}>上传附件</Button>
            </Upload>
          </Form.Item>
        </Col>
        <Col span={24}>
          <ProFormTextArea name="content" label="内容" rules={[{ required: true }]} />
        </Col>
      </Row>
    </FormModal>
  );
};

export default ProcessModal;
