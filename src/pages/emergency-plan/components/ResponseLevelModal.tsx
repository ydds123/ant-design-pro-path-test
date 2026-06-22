import { FormModal } from '@/components';
import { ProForm, ProFormSelect, ProFormTextArea } from '@ant-design/pro-components';
import { Col, Row, message } from 'antd';
import type { ResponseLevel } from '../data.d';
import { responseLevelOptions } from '../constants';

interface Props {
  open: boolean;
  editData: ResponseLevel | null;
  existingLevels: ResponseLevel[];
  planId: string;
  onClose: () => void;
  onSave: (data: ResponseLevel) => void;
}

let _id = 0;
function nextId() { return `rl${String(++_id).padStart(3, '0')}`; }

const ResponseLevelModal: React.FC<Props> = ({ open, editData, existingLevels, planId, onClose, onSave }) => {
  const [form] = ProForm.useForm();
  const usedLevels: string[] = existingLevels.filter((l) => l.id !== editData?.id).map((l) => l.responseLevel);
  const availableOptions = responseLevelOptions.filter((o) => !usedLevels.includes(o.value));

  return (
    <FormModal<ResponseLevel>
      title={editData ? '编辑响应级别' : '添加响应级别'}
      open={open}
      editData={editData}
      form={form}
      onClose={onClose}
      onFinish={async (values) => {
          if (!editData && usedLevels.includes(values.responseLevel)) {
            message.error('该响应级别已存在');
            return false;
          }
          onSave({
            id: editData?.id || nextId(),
            emergencyPlanId: planId,
            responseLevel: values.responseLevel,
            responseStandard: values.responseStandard || '',
            responseProgram: values.responseProgram || '',
          });
          onClose();
          return true;
        }}
      submitText="确定"
    >
      <Row gutter={16}>
        <Col span={12}>
          <ProFormSelect name="responseLevel" label="响应级别" rules={[{ required: true }]} options={availableOptions} placeholder="选择响应级别" />
        </Col>
        <Col span={24}>
          <ProFormTextArea name="responseStandard" label="响应标准" placeholder="输入该级别的响应启动标准" fieldProps={{ rows: 3, maxLength: 500 }} />
        </Col>
        <Col span={24}>
          <ProFormTextArea name="responseProgram" label="响应程序" placeholder="输入该级别的响应程序" fieldProps={{ rows: 3, maxLength: 500 }} />
        </Col>
      </Row>
    </FormModal>
  );
};

export default ResponseLevelModal;
