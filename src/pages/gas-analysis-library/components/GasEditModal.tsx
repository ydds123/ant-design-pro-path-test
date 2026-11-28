import type { FormRule } from 'antd';
import {
  Button,
  Checkbox,
  Col,
  Divider,
  Flex,
  Form,
  Input,
  InputNumber,
  Modal,
  Row,
  Select,
  Space,
  Tooltip,
  Typography,
} from 'antd';
import React, { useEffect, useState } from 'react';
import { useStyles } from '@/styles/section.style';
import {
  DEFAULT_DETECTION_UNITS,
  SELECTABLE_GAS_TYPE_OPTIONS,
  TOXIC_LIMIT_META,
  TOXIC_SOURCE_OPTIONS,
  UNIT_OPTIONS,
} from '../constants';
import type {
  BoundRange,
  CombustibleConfig,
  DetectionUnitConfig,
  GasAnalysisItem,
  GasType,
  OxygenConfig,
} from '../data.d';
import {
  CAS_NO_PATTERN,
  createEmptyGas,
  formatOxygenExpression,
  formatRangeExpression,
  normalizeGasForSave,
  validateCombustible,
  validateOxygen,
  validateToxic,
  withConfigDefaults,
} from '../helpers';

const { Text } = Typography;

export interface GasEditModalProps {
  open: boolean;
  /** 传入记录为编辑，传 null / undefined 为新增 */
  gas?: GasAnalysisItem | null;
  /** 检测单位配置：可燃 / 有毒 / 氧气各一个，全库共用，弹窗内只读展示 */
  units?: DetectionUnitConfig;
  /** 只读查看：与「企业设备管理」的详情弹窗一致，复用同一个弹窗 */
  readonly?: boolean;
  saving?: boolean;
  onCancel: () => void;
  onSubmit: (gas: GasAnalysisItem) => Promise<void> | void;
}

/** 分组标题：沿用「企业设备管理」等页面统一的分区样式 */
const FormSection: React.FC<{
  title: string;
  children: React.ReactNode;
}> = ({ title, children }) => {
  const { styles } = useStyles();

  return (
    <div style={{ marginBottom: 8 }}>
      <div className={styles.section}>{title}</div>
      {children}
    </div>
  );
};

/** 区间边界控件：数值 + 「是否包含」，两者是一个整体，不拆成两个字段 */
const BoundField: React.FC<{
  /** 由 Form.Item 注入，用于把 label 关联到具体的输入框 */
  id?: string;
  value?: BoundRange;
  onChange?: (value: BoundRange) => void;
  unit?: string;
  placeholder?: string;
}> = ({ id, value, onChange, unit, placeholder }) => {
  const current: BoundRange = value ?? { inclusive: true };

  return (
    <Flex align="center" gap={8} wrap>
      {/*
        单位用 InputNumber 的 suffix：既保证宽度撑满，也不会像 Space.Compact 那样
        挡在 Form.Item 与输入框之间（那会让回填的 value 传不进去）。
      */}
      <InputNumber
        id={id}
        value={current.value}
        placeholder={placeholder}
        min={0}
        max={100}
        precision={2}
        style={{ flex: '1 1 160px' }}
        suffix={unit ? <Text type="secondary">{unit}</Text> : undefined}
        onChange={(next) =>
          onChange?.({ ...current, value: next ?? undefined })
        }
      />
      <Checkbox
        checked={current.inclusive}
        onChange={(event) =>
          onChange?.({ ...current, inclusive: event.target.checked })
        }
      >
        <Tooltip title="勾选表示等于边界值也判定为合格（≥ / ≤）；不勾选表示必须严格大于 / 小于（> / <）">
          <span>是否包含</span>
        </Tooltip>
      </Checkbox>
    </Flex>
  );
};

/** 判定区间预览：只读回显，用填充样式与可编辑字段区分 */
const RangePreview: React.FC<{ id: string; text: string }> = ({ id, text }) => (
  <Form.Item label="判定区间预览" htmlFor={id}>
    <Input id={id} readOnly variant="filled" value={text} />
  </Form.Item>
);

/**
 * 单位展示：来自列表页「检测单位配置」，全库共用，
 * 因此这里只读回显（与「判定取数来源」一致），不再让每条气体各选一遍。
 */
const UnitDisplay: React.FC<{ id: string; label?: string; unit: string }> = ({
  id,
  label = '单位',
  unit,
}) => (
  <Form.Item
    label={label}
    htmlFor={id}
    tooltip="检测单位在列表页「检测单位配置」中统一维护，此处只读"
  >
    <Select id={id} options={UNIT_OPTIONS} value={unit} disabled />
  </Form.Item>
);

const ruleFromIssue = (resolve: () => string | null): FormRule => ({
  validator: () => {
    const issue = resolve();
    return issue ? Promise.reject(new Error(issue)) : Promise.resolve();
  },
});

// 可选入口（当前三项全开，见 constants 的 HIDDEN_GAS_TYPES）
const typeOptions = SELECTABLE_GAS_TYPE_OPTIONS.map((option) => ({
  value: option.value,
  label: option.label,
}));

const GasEditModal: React.FC<GasEditModalProps> = ({
  open,
  gas,
  units = DEFAULT_DETECTION_UNITS,
  readonly = false,
  saving = false,
  onCancel,
  onSubmit,
}) => {
  const [form] = Form.useForm<GasAnalysisItem>();
  const [dirty, setDirty] = useState(false);
  // 用 useModal 而不是静态 Modal.confirm：静态方法拿不到 ConfigProvider 上下文
  const [modal, modalContextHolder] = Modal.useModal();

  const types = (Form.useWatch('types', form) ?? []) as GasType[];

  const combustibleUnit = units.combustible;
  const oxygenUnit = units.oxygen;
  const toxicUnit = units.toxic;
  const combustibleConfig = Form.useWatch('combustible', form) as
    | CombustibleConfig
    | undefined;
  const oxygenConfig = Form.useWatch('oxygen', form) as
    | OxygenConfig
    | undefined;

  useEffect(() => {
    if (!open) {
      return;
    }
    const { types: savedTypes, ...rest } = withConfigDefaults(gas);
    // 先清掉上一条记录的残留：新记录里没有的字段（例如没配 MAC）不该留着旧值
    form.resetFields();
    form.setFieldsValue({
      ...rest,
      types: savedTypes,
    });
    setDirty(false);
  }, [open, gas, form]);

  const handleValuesChange = (_changed: Partial<GasAnalysisItem>) => {
    setDirty(true);
  };

  const handleCancel = () => {
    if (readonly || !dirty) {
      onCancel();
      return;
    }
    modal.confirm({
      title: '放弃未保存的更改？',
      content: '关闭后本次编辑的内容不会保存。',
      okText: '放弃更改',
      okButtonProps: { danger: true },
      cancelText: '继续编辑',
      onOk: onCancel,
    });
  };

  const handleFinish = async (values: GasAnalysisItem) => {
    // id 属于记录本身而不是表单字段，不能被未注册字段过滤掉
    await onSubmit(normalizeGasForSave({ ...values, id: gas?.id ?? '' }));
  };

  // 判定区间预览：4≤数值≤75 / 4≤数值 / 数值≤75，两侧选填
  const combustiblePreview = formatRangeExpression(
    combustibleConfig?.lel,
    combustibleConfig?.uel,
    combustibleUnit,
  );
  const oxygenPreview = formatOxygenExpression(oxygenConfig, oxygenUnit);

  return (
    <Modal
      open={open}
      width={960}
      mask={{ closable: false }}
      destroyOnHidden
      onCancel={handleCancel}
      styles={{
        body: {
          maxHeight: 'calc(100vh - 280px)',
          overflowY: 'auto',
          // 保留左右内边距，避免 Row 的负 margin 撑出横向滚动条
          padding: '0 24px 20px',
        },
      }}
      title={
        readonly ? '查看气体分析库' : gas ? '编辑气体分析库' : '新增气体分析库'
      }
      footer={
        <Flex justify="flex-end">
          <Space>
            {readonly ? (
              <Button type="primary" onClick={handleCancel}>
                关闭
              </Button>
            ) : (
              <>
                <Button onClick={handleCancel}>取消</Button>
                <Button
                  type="primary"
                  loading={saving}
                  onClick={() => form.submit()}
                >
                  {gas ? '保存' : '创建'}
                </Button>
              </>
            )}
          </Space>
        </Flex>
      }
    >
      {modalContextHolder}
      <Form
        form={form}
        layout="vertical"
        initialValues={createEmptyGas()}
        disabled={readonly || saving}
        onValuesChange={handleValuesChange}
        onFinish={handleFinish}
        scrollToFirstError={{ behavior: 'smooth', block: 'center' }}
      >
        <FormSection title="基础信息">
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                label="气体名称"
                name="name"
                rules={[
                  {
                    required: true,
                    whitespace: true,
                    message: '请填写气体名称',
                  },
                  { max: 30, message: '气体名称不超过 30 个字' },
                ]}
              >
                <Input
                  placeholder="如 硫化氢"
                  maxLength={30}
                  showCount
                  allowClear
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                label="CAS 号"
                name="casNo"
                required
                rules={[
                  {
                    required: true,
                    whitespace: true,
                    message: '请填写 CAS 号',
                  },
                  {
                    validator: (_rule, value?: string) =>
                      CAS_NO_PATTERN.test(value?.trim() ?? '')
                        ? Promise.resolve()
                        : Promise.reject(new Error('CAS 号格式形如 7783-06-4')),
                  },
                ]}
              >
                <Input placeholder="如 7783-06-4" allowClear />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item
            label="气体类型"
            name="types"
            rules={[{ required: true, message: '请至少选择一种气体类型' }]}
          >
            <Checkbox.Group options={typeOptions} />
          </Form.Item>
        </FormSection>

        {types.includes('combustible') ? (
          <FormSection title="可燃判断">
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item
                  label="爆炸下限 LEL"
                  name={['combustible', 'lel']}
                  tooltip="可燃气体在空气中能够引起爆炸的最低浓度"
                >
                  <BoundField unit={combustibleUnit} placeholder="如 4" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  label="爆炸上限 UEL"
                  name={['combustible', 'uel']}
                  tooltip="可燃气体在空气中能够引起爆炸的最高浓度"
                  rules={[
                    ruleFromIssue(() =>
                      validateCombustible(form.getFieldValue('combustible')),
                    ),
                  ]}
                >
                  <BoundField unit={combustibleUnit} placeholder="如 75" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <UnitDisplay
                  id="gas-analysis-combustible-unit"
                  unit={combustibleUnit}
                />
              </Col>
              <Col span={12}>
                <RangePreview
                  id="gas-analysis-preview-combustible"
                  text={combustiblePreview}
                />
              </Col>
            </Row>
          </FormSection>
        ) : null}

        {types.includes('toxic') ? (
          <FormSection title="有毒判断">
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item
                  label="判定取数来源"
                  name={['toxic', 'source']}
                  tooltip="固定取气体检测仪显示值，不支持修改"
                >
                  <Select options={TOXIC_SOURCE_OPTIONS} disabled />
                </Form.Item>
              </Col>
              <Col span={12}>
                <UnitDisplay
                  id="gas-analysis-toxic-unit"
                  label="检测单位"
                  unit={toxicUnit}
                />
              </Col>
            </Row>
            <Divider titlePlacement="start" plain>
              职业接触限值
            </Divider>
            <Row gutter={16}>
              {TOXIC_LIMIT_META.map((meta, index) => (
                <Col span={8} key={meta.key}>
                  <Form.Item
                    label={meta.fieldLabel}
                    name={['toxic', 'limits', meta.key]}
                    tooltip={`${meta.fullName}：${meta.tooltip}`}
                    rules={
                      index === TOXIC_LIMIT_META.length - 1
                        ? [
                            ruleFromIssue(() =>
                              validateToxic(form.getFieldValue('toxic')),
                            ),
                          ]
                        : []
                    }
                  >
                    <InputNumber
                      min={0}
                      precision={2}
                      style={{ width: '100%' }}
                      suffix={<Text type="secondary">{toxicUnit}</Text>}
                      placeholder="未启用可留空"
                    />
                  </Form.Item>
                </Col>
              ))}
            </Row>
          </FormSection>
        ) : null}

        {types.includes('oxygen') ? (
          <FormSection title="氧气判断">
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item
                  label="最小氧含量"
                  name={['oxygen', 'min']}
                  tooltip="低于该值判定为缺氧环境"
                >
                  <BoundField unit={oxygenUnit} placeholder="如 19.5" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  label="最大氧含量"
                  name={['oxygen', 'max']}
                  tooltip="高于该值即为富氧环境"
                  rules={[
                    ruleFromIssue(() =>
                      validateOxygen(form.getFieldValue('oxygen')),
                    ),
                  ]}
                >
                  <BoundField unit={oxygenUnit} placeholder="如 21" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  label="富氧环境下最大氧含量"
                  name={['oxygen', 'enrichedMax']}
                  tooltip="选填；实测值超过「最大氧含量」时按这个上限判定（条文：富氧环境下不应大于 23.5%）"
                >
                  <BoundField unit={oxygenUnit} placeholder="如 23.5" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <UnitDisplay id="gas-analysis-oxygen-unit" unit={oxygenUnit} />
              </Col>
              <Col span={12}>
                <RangePreview
                  id="gas-analysis-preview-oxygen"
                  text={oxygenPreview}
                />
              </Col>
            </Row>
          </FormSection>
        ) : null}
      </Form>
    </Modal>
  );
};

export default GasEditModal;
