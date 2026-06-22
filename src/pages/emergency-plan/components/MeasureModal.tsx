import { FormModal } from '@/components';
import { ProForm, ProFormTextArea } from '@ant-design/pro-components';
import { Col, Row } from 'antd';
import type { PlanMeasure } from '../data.d';
import dayjs from 'dayjs';

interface Props {
  open: boolean;
  editData: PlanMeasure | null;
  planId: string;
  onClose: () => void;
  onSave: (data: PlanMeasure) => void;
}

let _id = 0;
function nextId() { return `pm${String(++_id).padStart(3, '0')}`; }

const MeasureModal: React.FC<Props> = ({ open, editData, planId, onClose, onSave }) => {
  const [form] = ProForm.useForm();

  return (
    <FormModal<PlanMeasure>
      title={editData ? '编辑处置措施' : '添加处置措施'}
      open={open}
      editData={editData}
      form={form}
      onClose={onClose}
      onFinish={async (values) => {
          onSave({
            id: editData?.id || nextId(),
            emergencyPlanId: planId,
            disposalMeasures: values.disposalMeasures,
            updatedAt: dayjs().format('YYYY-MM-DD HH:mm:ss'),
          });
          onClose();
          return true;
        }}
    >
      <Row gutter={16}>
        <Col span={24}>
          <ProFormTextArea name="disposalMeasures" label="处置措施" rules={[{ required: true }]} fieldProps={{ rows: 4 }} />
        </Col>
      </Row>
    </FormModal>
  );
};

export default MeasureModal;
