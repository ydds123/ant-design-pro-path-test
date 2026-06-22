import { FormModal } from '@/components';
import { ProForm, ProFormDigit, ProFormText, ProFormTextArea } from '@ant-design/pro-components';
import { Col, Row } from 'antd';
import type { PlanStructure } from '../data.d';
import dayjs from 'dayjs';

interface Props {
  open: boolean;
  editData: PlanStructure | null;
  planId: string;
  onClose: () => void;
  onSave: (data: PlanStructure) => void;
}

let _id = 0;
function nextId() { return `s${String(++_id).padStart(3, '0')}`; }

const StructureModal: React.FC<Props> = ({ open, editData, planId, onClose, onSave }) => {
  const [form] = ProForm.useForm();

  return (
    <FormModal<PlanStructure>
      title={editData ? '编辑预案结构' : '添加预案结构'}
      open={open}
      editData={editData}
      initialValues={{ sortOrder: 1 }}
      form={form}
      onClose={onClose}
      onFinish={async (values) => {
          onSave({
            id: editData?.id || nextId(),
            emergencyPlanId: planId,
            directoryName: values.directoryName,
            content: values.content,
            sortOrder: Number(values.sortOrder) || 1,
            updatedAt: dayjs().format('YYYY-MM-DD HH:mm:ss'),
          });
          onClose();
          return true;
        }}
    >
      <Row gutter={16}>
        <Col span={12}>
          <ProFormText name="directoryName" label="目录名称" rules={[{ required: true }]} />
        </Col>
        <Col span={12}>
          <ProFormDigit name="sortOrder" label="排序" rules={[{ required: true }]} />
        </Col>
        <Col span={24}>
          <ProFormTextArea name="content" label="内容" rules={[{ required: true }]} />
        </Col>
      </Row>
    </FormModal>
  );
};

export default StructureModal;
