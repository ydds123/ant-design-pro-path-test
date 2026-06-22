import { FormModal } from '@/components';
import { ProForm, ProFormDigit, ProFormTextArea } from '@ant-design/pro-components';
import { Button, Col, Form, Modal, Row, Upload } from 'antd';
import { UploadOutlined } from '@ant-design/icons';
import type { PlanEvacuation } from '../data.d';

interface Props {
  open: boolean;
  editData: PlanEvacuation | null;
  planId: string;
  readonly?: boolean;
  onClose: () => void;
  onSave: (data: PlanEvacuation) => void;
}

let _id = 0;
function nextId() { return `ev${String(++_id).padStart(3, '0')}`; }

const EvacuationModal: React.FC<Props> = ({ open, editData, planId, readonly, onClose, onSave }) => {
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
    <FormModal<PlanEvacuation>
      title={readonly ? '查看疏散路线' : editData ? '编辑疏散路线' : '添加疏散路线'}
      open={open}
      readonly={readonly}
      editData={editData}
      form={form}
      onClose={onClose}
      onFinish={async (values) => {
          onSave({
            id: editData?.id || nextId(),
            emergencyPlanId: planId,
            evacuationRouteMap: toFileNames(values.evacuationRouteMap),
            longitude: Number(values.longitude),
            latitude: Number(values.latitude),
            routeScope: values.routeScope,
          });
          onClose();
          return true;
        }}
    >
      <Row gutter={16}>
        <Col span={24}>
          <Form.Item
            name="evacuationRouteMap"
            label="疏散路线图"
            rules={[{ required: true, message: '请上传疏散路线图' }]}
            valuePropName="fileList"
            getValueFromEvent={(e) => e?.fileList}
            getValueProps={fileValueProps}
          >
            <Upload beforeUpload={() => false} maxCount={1} accept="image/*" disabled={readonly}
              onPreview={(file) => { Modal.info({ title: '预览', content: file.name }); }}
            >
              <Button icon={<UploadOutlined />}>上传图片</Button>
            </Upload>
          </Form.Item>
        </Col>
        <Col span={12}>
          <ProFormDigit name="longitude" label="经度" rules={[{ required: true }]} fieldProps={{ precision: 6 }} />
        </Col>
        <Col span={12}>
          <ProFormDigit name="latitude" label="纬度" rules={[{ required: true }]} fieldProps={{ precision: 6 }} />
        </Col>
        <Col span={24}>
          <ProFormTextArea name="routeScope" label="路线范围" rules={[{ required: true }]} />
        </Col>
      </Row>
    </FormModal>
  );
};

export default EvacuationModal;
