import { FormModal } from '@/components';
import { ProForm, ProFormSelect } from '@ant-design/pro-components';
import { Col, Row, message } from 'antd';
import type { RescueMember } from '../data.d';
import { personnelList, personnelTypeByGroup, personnelTypeMap } from '../constants';

interface Props {
  open: boolean;
  groupId: string;
  groupType: string;
  editData: RescueMember | null;
  existingMemberIds: string[];
  planId: string;
  onClose: () => void;
  onSave: (data: RescueMember) => void;
}

let _id = 0;
function nextId() { return `rm${String(++_id).padStart(3, '0')}`; }

const AddMemberModal: React.FC<Props> = ({ open, groupId, groupType, editData, existingMemberIds, planId, onClose, onSave }) => {
  const [form] = ProForm.useForm();
  const allowedTypes = personnelTypeByGroup[groupType] || [];
  const typeOptions = allowedTypes.map((t) => ({ value: t, label: personnelTypeMap[t] || t }));

  return (
    <FormModal<RescueMember>
      title={editData ? '编辑成员角色' : '添加成员'}
      open={open}
      editData={editData}
      form={form}
      width={480}
      onClose={onClose}
      onFinish={async (values) => {
          const person = personnelList.find((p) => p.id === values.personnelId);
          if (!person) { message.error('未找到该人员'); return false; }
          onSave({
            id: editData?.id || nextId(),
            emergencyPlanId: planId,
            groupId,
            personnelType: values.personnelType,
            personnelId: person.id,
            personnelName: person.name,
            phone: person.phone,
          });
          onClose();
          return true;
        }}
      submitText="确定"
    >
      <Row gutter={16}>
        <Col span={12}>
          <ProFormSelect name="personnelType" label="人员类型" rules={[{ required: true }]} options={typeOptions} placeholder="选择角色" />
        </Col>
        <Col span={12}>
          <ProFormSelect
            name="personnelId"
            label="人员选择"
            rules={[{ required: true }]}
            placeholder="搜索人员姓名"
            showSearch
            options={personnelList.map((p) => ({ value: p.id, label: `${p.name} — ${p.department}` }))}
          />
        </Col>
      </Row>
    </FormModal>
  );
};

export default AddMemberModal;
