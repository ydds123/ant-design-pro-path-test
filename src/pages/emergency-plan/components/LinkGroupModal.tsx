import { FormModal } from '@/components';
import { ProForm, ProFormDependency, ProFormSelect, ProFormText } from '@ant-design/pro-components';
import { Col, Row } from 'antd';
import type { RescueGroup } from '../data.d';
import { enterpriseRescueGroups, groupTypeMap } from '../constants';

interface Props {
  open: boolean;
  levelId: string;
  editData: RescueGroup | null;
  existingGroupIds: string[];
  planId: string;
  onClose: () => void;
  onSave: (data: RescueGroup) => void;
}

let _id = 0;
function nextId() { return `rg${String(++_id).padStart(3, '0')}`; }

const LinkGroupModal: React.FC<Props> = ({ open, levelId, editData, existingGroupIds, planId, onClose, onSave }) => {
  const [form] = ProForm.useForm();
  const availableGroups = enterpriseRescueGroups.filter((g) => {
    if (editData && g.id === editData.baseGroupId) return true;
    return !existingGroupIds.includes(g.id);
  });

  return (
    <FormModal<RescueGroup>
      title={editData ? '编辑关联小组' : '关联应急小组'}
      open={open}
      editData={editData}
      form={form}
      width={480}
      onClose={onClose}
      onFinish={async (values) => {
          const base = enterpriseRescueGroups.find((g) => g.id === values.baseGroupId);
          if (!base) return false;
          onSave({
            id: editData?.id || nextId(),
            emergencyPlanId: planId,
            responseLevelId: levelId,
            baseGroupId: base.id,
            groupType: base.groupType,
            groupName: base.groupName,
            responsibility: base.responsibility,
          });
          onClose();
          return true;
        }}
      submitText="确定"
    >
      <Row gutter={16}>
        <Col span={24}>
          <ProFormSelect
            name="baseGroupId"
            label="小组选择"
            rules={[{ required: true }]}
            placeholder="搜索并选择应急小组"
            showSearch
            options={availableGroups.map((g) => ({
              value: g.id,
              label: `${g.groupName}（${groupTypeMap[g.groupType]}）`,
            }))}
            fieldProps={{
              onChange: (value) => {
                const group = enterpriseRescueGroups.find((g) => g.id === value);
                if (group) form.setFieldValue('responsibility', group.responsibility);
              },
            }}
          />
        </Col>
        <ProFormDependency name={['baseGroupId']}>
          {({ baseGroupId }) => {
            const group = enterpriseRescueGroups.find((g) => g.id === baseGroupId);
            return group ? (
              <Col span={24}>
                <ProFormText name="responsibility" label="职责" disabled />
              </Col>
            ) : null;
          }}
        </ProFormDependency>
      </Row>
    </FormModal>
  );
};

export default LinkGroupModal;
