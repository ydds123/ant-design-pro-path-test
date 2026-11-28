import { Button, Flex, Form, Modal, Select, Space, Typography } from 'antd';
import React, { useEffect } from 'react';
import { DETECTION_UNIT_FIELDS, UNIT_OPTIONS } from '../constants';
import type { DetectionUnitConfig } from '../data.d';
import { normalizeDetectionUnits } from '../detectionUnits';

const { Text } = Typography;

export interface DetectionUnitModalProps {
  open: boolean;
  units: DetectionUnitConfig;
  onCancel: () => void;
  onSubmit: (units: DetectionUnitConfig) => void;
}

/**
 * 检测单位配置：一个小弹窗里放三个下拉（可燃 / 有毒 / 氧气）。
 *
 * 单位不按气体维护——同一个类型的气体在判定与取数时用的是同一个单位，
 * 所以独立成一个全库配置项，入口挂在列表页工具栏「导入 / 导出」右侧。
 */
const DetectionUnitModal: React.FC<DetectionUnitModalProps> = ({
  open,
  units,
  onCancel,
  onSubmit,
}) => {
  const [form] = Form.useForm<DetectionUnitConfig>();

  useEffect(() => {
    if (!open) {
      return;
    }
    form.setFieldsValue(normalizeDetectionUnits(units));
  }, [open, units, form]);

  const handleFinish = (values: DetectionUnitConfig) => {
    onSubmit(normalizeDetectionUnits(values));
  };

  return (
    <Modal
      open={open}
      width={420}
      destroyOnHidden
      mask={{ closable: false }}
      title="检测单位配置"
      onCancel={onCancel}
      footer={
        <Flex justify="flex-end">
          <Space>
            <Button onClick={onCancel}>取消</Button>
            <Button type="primary" onClick={() => form.submit()}>
              保存
            </Button>
          </Space>
        </Flex>
      }
    >
      <Text type="secondary">
        全库共用：修改后立即应用到所有气体的判定区间与导入导出。
      </Text>
      <Form
        form={form}
        layout="vertical"
        style={{ marginTop: 16 }}
        onFinish={handleFinish}
      >
        {DETECTION_UNIT_FIELDS.map((field) => (
          <Form.Item
            key={field.key}
            label={field.label}
            name={field.key}
            tooltip={field.tooltip}
            rules={[{ required: true, message: `请选择${field.label}` }]}
          >
            <Select options={UNIT_OPTIONS} />
          </Form.Item>
        ))}
      </Form>
    </Modal>
  );
};

export default DetectionUnitModal;
