import {
  ProForm,
  ProFormCascader,
  ProFormDatePicker,
  ProFormDependency,
  ProFormDigit,
  ProFormSelect,
  ProFormText,
} from '@ant-design/pro-components';
import { Col, Modal, Row } from 'antd';
import dayjs from 'dayjs';
import React, { useEffect, useMemo } from 'react';
import { useStyles } from '@/styles/section.style';
import {
  BOILER_SPEC_TYPE_OPTIONS,
  BURST_DISC_TYPE_OPTIONS,
  COMPRESSOR_SEALING_FORM_OPTIONS,
  COMPRESSOR_TYPE_OPTIONS,
  CONTAINER_TYPE_OPTIONS,
  CYCLE_UNIT_OPTIONS,
  CYCLE_UNIT_SHORT_OPTIONS,
  DEPARTMENT_OPTIONS,
  DEVICE_CATEGORY_OPTIONS,
  DEVICE_TYPE_OPTIONS,
  HAZARDOUS_CHEMICAL_OPTIONS,
  HEAT_EXCHANGE_RUNNING_WAY_OPTIONS,
  HEAT_EXCHANGE_TYPE_OPTIONS,
  LIQUID_LEVEL_UNIT_OPTIONS,
  MOTOR_VEHICLE_TYPE_OPTIONS,
  OLD_EQUIPMENT_TYPE_OPTIONS,
  OPERATION_MODE_OPTIONS,
  PRESSURE_RATING_OPTIONS,
  PRODUCTION_CELL_OPTIONS,
  PUMP_SEALING_FORM_OPTIONS,
  PUMP_TYPE_OPTIONS,
  REACTOR_TYPE_OPTIONS,
  RUNNING_STATE_OPTIONS,
  SAFETY_VALVE_TYPE_OPTIONS,
  TOWER_PRESSURE_TYPE_OPTIONS,
  TOWER_TYPE_OPTIONS,
  YES_NO_OPTIONS,
} from '../constants';
import { mockEquipment, mockPersonnel, type EquipmentRecord, type SafetyDeviceRecord } from '../data';

export interface EquipmentCreateModalProps {
  open: boolean;
  editingRecord?: EquipmentRecord | SafetyDeviceRecord;
  readonly?: boolean;
  onCancel: () => void;
  onSubmit?: (values: EquipmentRecord | SafetyDeviceRecord) => void;
}

const isSafetyDevice = (
  record: EquipmentRecord | SafetyDeviceRecord,
): record is SafetyDeviceRecord => 'belDeviceId' in record;

const withCurrentOption = (
  options: ReadonlyArray<{ label: string; value: string }>,
  currentValue?: string,
) => {
  if (!currentValue || options.some((item) => item.value === currentValue)) {
    return [...options];
  }
  return [{ label: currentValue, value: currentValue }, ...options];
};

const toFormDate = (value?: string) => {
  if (!value) return undefined;
  const normalized = value.length === 8 ? `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}` : value;
  const parsed = dayjs(normalized);
  return parsed.isValid() ? parsed : undefined;
};

const renderTypeFields = (deviceType?: string, currentValues?: Record<string, any>) => {
  if (!deviceType) return null;

  switch (deviceType) {
    case '反应器':
      return (
        <Row gutter={16}>
          <Col span={12}><ProFormSelect name="reactorType" label="反应器类型" options={withCurrentOption(REACTOR_TYPE_OPTIONS, currentValues?.reactorType)} rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormSelect name="operationMode" label="操作方式" options={withCurrentOption(OPERATION_MODE_OPTIONS, currentValues?.operationMode)} rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormText name="deviceMaterial" label="设备材质" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="pressureDesign" label="设计压力(MPa)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="pressureMax" label="最高工作压力(MPa)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="tempratureMin" label="设计温度低限(℃)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="tempratureMax" label="设计温度高限(℃)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="operationTemperature" label="操作温度(℃)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="volume" label="容积(m³)" rules={[{ required: true }]} /></Col>
        </Row>
      );
    case '换热器':
      return (
        <Row gutter={16}>
          <Col span={12}><ProFormSelect name="heatExchangeType" label="换热器型式" options={withCurrentOption(HEAT_EXCHANGE_TYPE_OPTIONS, currentValues?.heatExchangeType)} rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormSelect name="heatExchangeRunningWay" label="运行方式" options={withCurrentOption(HEAT_EXCHANGE_RUNNING_WAY_OPTIONS, currentValues?.heatExchangeRunningWay)} rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormText name="deviceMaterial" label="设备材质" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="pressureDesign" label="设计压力(MPa)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="pressureMax" label="最高工作压力(MPa)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="tempratureMin" label="设计温度低限(℃)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="tempratureMax" label="设计温度高限(℃)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="operationTemperature" label="操作温度(℃)" rules={[{ required: true }]} /></Col>
        </Row>
      );
    case '塔类':
      return (
        <Row gutter={16}>
          <Col span={12}><ProFormSelect name="towerType" label="塔型" options={withCurrentOption(TOWER_TYPE_OPTIONS, currentValues?.towerType)} rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormSelect name="productionCell" label="生产单元" options={withCurrentOption(PRODUCTION_CELL_OPTIONS, currentValues?.productionCell)} rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormSelect name="towerPressureType" label="压力类型" options={withCurrentOption(TOWER_PRESSURE_TYPE_OPTIONS, currentValues?.towerPressureType)} rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="liquidLevel" label="液位" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormSelect name="liquidLevelUnit" label="液位单位" options={withCurrentOption(LIQUID_LEVEL_UNIT_OPTIONS, currentValues?.liquidLevelUnit)} rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormText name="deviceMaterial" label="设备材质" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="pressureDesign" label="设计压力(MPa)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="pressureMax" label="最高工作压力(MPa)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="tempratureMin" label="设计温度低限(℃)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="tempratureMax" label="设计温度高限(℃)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="operationTemperature" label="操作温度(℃)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="volume" label="容积(m³)" rules={[{ required: true }]} /></Col>
        </Row>
      );
    case '高危机泵':
      return (
        <Row gutter={16}>
          <Col span={12}><ProFormSelect name="pumpType" label="泵型" options={withCurrentOption(PUMP_TYPE_OPTIONS, currentValues?.pumpType)} rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormSelect name="sealingForm" label="密封形式" options={withCurrentOption(PUMP_SEALING_FORM_OPTIONS, currentValues?.sealingForm)} rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormText name="partMaterial" label="过流部件材质" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormText name="conveyedMedium" label="输送介质" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="flowRate" label="流量(m³/h)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="head" label="扬程(m)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="power" label="功率(kW)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="speed" label="转速(rpm)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="temperature" label="温度(℃)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="ratedCurrent" label="额定电流(A)" rules={[{ required: true }]} /></Col>
        </Row>
      );
    case '压缩机':
      return (
        <Row gutter={16}>
          <Col span={12}><ProFormSelect name="compressorType" label="压缩机型式" options={withCurrentOption(COMPRESSOR_TYPE_OPTIONS, currentValues?.compressorType)} rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormSelect name="sealingForm" label="密封形式" options={withCurrentOption(COMPRESSOR_SEALING_FORM_OPTIONS, currentValues?.sealingForm)} rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormText name="compressedMedium" label="压缩介质" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormText name="material" label="材质" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="volumetriFlowRate" label="容积流量(m³/h)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="suctionPressure" label="吸入压力(MPa)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="exhaustPressure" label="排出压力(MPa)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="suctionTemperature" label="吸气温度(℃)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="exhaustTemperature" label="排气温度(℃)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="displacement" label="排气量(m³/min)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormText name="compressionLevel" label="压缩级数" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="power" label="功率(kW)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="speed" label="转速(rpm)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="ratedCurrent" label="额定电流(A)" rules={[{ required: true }]} /></Col>
        </Row>
      );
    case '锅炉':
      return (
        <Row gutter={16}>
          <Col span={12}><ProFormSelect name="specType" label="锅炉类别" options={withCurrentOption(BOILER_SPEC_TYPE_OPTIONS, currentValues?.specType)} rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="designWorkPressure" label="设计工作压力(MPa)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="licensingPressure" label="许可使用压力(MPa)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormText name="fuelType" label="燃料种类" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormText name="heatinMethod" label="加热方式" /></Col>
          <Col span={12}><ProFormText name="smokeDustMethods" label="消烟除尘方式" /></Col>
          <Col span={12}><ProFormText name="deaerationMethod" label="除氧方式" /></Col>
        </Row>
      );
    case '起重机械':
      return (
        <Row gutter={16}>
          <Col span={12}><ProFormText name="usageCertificateNumber" label="使用证号" /></Col>
          <Col span={12}><ProFormDigit name="ratedLiftingCapacity" label="额定起重量(t)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="ratedLiftingTorque" label="额定起重力矩(N·m)" /></Col>
          <Col span={12}><ProFormDigit name="liftHeight" label="起升高度(m)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="liftSpeed" label="起升速度(m/min)" rules={[{ required: true }]} /></Col>
        </Row>
      );
    case '电梯':
      return (
        <Row gutter={16}>
          <Col span={12}><ProFormText name="registrationCode" label="注册代码" /></Col>
          <Col span={12}><ProFormDigit name="ratedLoad" label="额定载重量(kg)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="ratedSpeed" label="额定速度(m/s)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="numberFloor" label="层站数" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormText name="controlMode" label="控制方式" /></Col>
          <Col span={12}><ProFormText name="maintenanceUnit" label="维护保养单位" /></Col>
        </Row>
      );
    case '场内机动车辆':
      return (
        <Row gutter={16}>
          <Col span={12}><ProFormSelect name="motorVehicleType" label="车辆类型" options={withCurrentOption(MOTOR_VEHICLE_TYPE_OPTIONS, currentValues?.motorVehicleType)} rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormText name="vehiclePlateNumber" label="车牌号" /></Col>
          <Col span={12}><ProFormDigit name="ratedLoad" label="额定载重量(t)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="topSpeed" label="最高时速(km/h)" /></Col>
          <Col span={12}><ProFormText name="chassisNumber" label="车架号" /></Col>
          <Col span={12}><ProFormText name="engineNumber" label="发动机号" /></Col>
        </Row>
      );
    case '压力容器':
      return (
        <Row gutter={16}>
          <Col span={12}><ProFormSelect name="containerType" label="容器类别" options={withCurrentOption(CONTAINER_TYPE_OPTIONS, currentValues?.containerType)} /></Col>
          <Col span={12}><ProFormText name="deviceMaterial" label="设备材质" /></Col>
          <Col span={12}><ProFormDigit name="designWorkPressure" label="设计工作压力(MPa)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="workingPressure" label="工作压力(MPa)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="designWorkTemperature" label="设计工作温度(℃)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="operationTemperature" label="操作温度(℃)" rules={[{ required: true }]} /></Col>
          <Col span={12}>
            <ProFormSelect name="isHazardousChemicals" label="是否涉及危化品" options={[...YES_NO_OPTIONS]} rules={[{ required: true }]} />
          </Col>
          <ProFormDependency name={['isHazardousChemicals']}>
            {({ isHazardousChemicals }) =>
              isHazardousChemicals === '1' ? (
                <Col span={12}>
                  <ProFormSelect name="hazardousChemicals" label="涉及危化品" options={[...HAZARDOUS_CHEMICAL_OPTIONS]} fieldProps={{ mode: 'multiple' }} rules={[{ required: true }]} />
                </Col>
              ) : (
                <Col span={12}>
                  <ProFormText name="hazardousNonchemicals" label="涉及非危化品信息" />
                </Col>
              )
            }
          </ProFormDependency>
        </Row>
      );
    case '安全阀':
      return (
        <Row gutter={16}>
          <Col span={12}><ProFormSelect name="safetyValveType" label="阀门类型" options={[...SAFETY_VALVE_TYPE_OPTIONS]} rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormSelect name="pressureRating" label="压力等级" options={[...PRESSURE_RATING_OPTIONS]} rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="setPressure" label="整定压力(MPa)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="dischargePressure" label="排放压力(MPa)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="reseatingPressure" label="回座压力(MPa)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="workingPressure" label="工作压力(MPa)" /></Col>
          <Col span={12}><ProFormDigit name="operatingTemperature" label="使用温度(℃)" /></Col>
          <Col span={12}><ProFormText name="openingHeight" label="开启高度" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormText name="workingMedium" label="介质" rules={[{ required: true }]} /></Col>
        </Row>
      );
    case '爆破片':
      return (
        <Row gutter={16}>
          <Col span={12}><ProFormSelect name="burstDiscType" label="爆破片类型" options={[...BURST_DISC_TYPE_OPTIONS]} rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="burstPressure" label="爆破压力(MPa)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="burstTemperature" label="爆破温度(℃)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="operatingTemperature" label="操作温度(℃)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="operatingPressure" label="操作压力(MPa)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="maximumOperatingPressure" label="最大操作压力(MPa)" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormDigit name="designDischargeCapacity" label="设计泄放量" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormText name="backPressure" label="背压" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormText name="burstMedium" label="介质" /></Col>
          <Col span={12}><ProFormDigit name="diameter" label="公称直径(mm)" /></Col>
          <Col span={12}><ProFormText name="material" label="材质" /></Col>
        </Row>
      );
    case '安全仪表联锁':
      return (
        <Row gutter={16}>
          <Col span={12}><ProFormText name="sisFunction" label="联锁功能" /></Col>
          <Col span={12}><ProFormText name="sisLevel" label="SIL等级" /></Col>
          <Col span={12}><ProFormText name="triggerCondition" label="触发条件" /></Col>
          <Col span={12}><ProFormText name="actionOutput" label="动作输出" /></Col>
        </Row>
      );
    default:
      return null;
  }
};

const EquipmentCreateModal: React.FC<EquipmentCreateModalProps> = ({
  open,
  editingRecord,
  readonly = false,
  onCancel,
  onSubmit,
}) => {
  const { styles } = useStyles();
  const [form] = ProForm.useForm();
  const isEdit = !!editingRecord;

  const equipmentOptions = useMemo(
    () =>
      mockEquipment.map((item) => ({
        label: `${item.equipName}（${item.equipCode}）`,
        value: item.id,
      })),
    [],
  );

  const personnelOptions = useMemo(
    () =>
      mockPersonnel.map((item) => ({
        label: `${item.name}（${item.department}）`,
        value: item.id,
      })),
    [],
  );

  const deviceTypeOptions = useMemo(
    () =>
      DEVICE_CATEGORY_OPTIONS.map((category) => ({
        label: category.label,
        value: category.value,
        children: (DEVICE_TYPE_OPTIONS[category.value] ?? []).map((item) => ({
          label: item.label,
          value: item.value,
        })),
      })),
    [],
  );

  useEffect(() => {
    if (!open) {
      return;
    }

    if (editingRecord) {
      const sd = isSafetyDevice(editingRecord);
      form.setFieldsValue({
        ...editingRecord,
        devicePath: sd
          ? ['安全设备设施', editingRecord.equipType]
          : [editingRecord.deviceCategory, editingRecord.deviceType],
        factoryDate: toFormDate(editingRecord.factoryDate),
        useDate: toFormDate(editingRecord.useDate),
        registraDate: toFormDate(editingRecord.registraDate),
        lastInspectionDate: toFormDate(editingRecord.lastInspectionDate),
      });
      return;
    }

    form.resetFields();
  }, [open, editingRecord, form]);

  return (
    <Modal
      open={open}
      title={
        readonly
          ? '设备详情'
          : isEdit
            ? isSafetyDevice(editingRecord!)
              ? '编辑安全设备设施'
              : '编辑设备'
            : '新增设备'
      }
      onCancel={onCancel}
      footer={null}
      width={720}
      destroyOnHidden
    >
      <ProForm
        form={form}
        layout="vertical"
        disabled={readonly}
        submitter={readonly ? false : {
          searchConfig: { submitText: '保存' },
          onReset: onCancel,
          resetButtonProps: { children: '取消' },
        }}
        onFinish={async (values) => {
          if (!onSubmit) {
            return true;
          }

          const { devicePath, companyCode: _cc, ...restValues } = values as Record<string, any> & {
            devicePath?: [string, string];
          };
          const [deviceCategory, deviceType] = devicePath ?? [];

          if (deviceCategory === '安全设备设施') {
            const safetyRecord: SafetyDeviceRecord = {
              ...(editingRecord && isSafetyDevice(editingRecord) ? editingRecord : {}),
              companyCode: 'shangyu',
              ...restValues,
              factoryDate: values.factoryDate?.format?.('YYYY-MM-DD'),
              useDate: values.useDate?.format?.('YYYY-MM-DD'),
              lastInspectionDate: values.lastInspectionDate?.format?.('YYYY-MM-DD'),
              equipType: deviceType as SafetyDeviceRecord['equipType'],
              id: editingRecord?.id ?? `safety-${Date.now()}`,
            } as SafetyDeviceRecord;
            onSubmit(safetyRecord);
          } else {
            onSubmit({
              ...editingRecord,
              companyCode: 'shangyu',
              ...restValues,
              factoryDate: values.factoryDate?.format?.('YYYY-MM-DD'),
              useDate: values.useDate?.format?.('YYYY-MM-DD'),
              registraDate: values.registraDate?.format?.('YYYY-MM-DD'),
              lastInspectionDate: values.lastInspectionDate?.format?.('YYYY-MM-DD'),
              deviceCategory,
              deviceType,
            } as EquipmentRecord);
          }
          return true;
        }}
      >
        <div className={styles.section}>设备类型</div>
        <Row gutter={16}>
          <Col span={12}>
            <ProFormCascader
              name="devicePath"
              label="设备类别/类型"
              rules={[{ required: true }]}
              fieldProps={{
                options: deviceTypeOptions,
                showSearch: {
                  filter: (inputValue, path) =>
                    path.some((option) =>
                      String(option.label).toLowerCase().includes(inputValue.toLowerCase()),
                    ),
                },
                changeOnSelect: false,
                disabled: readonly || isEdit,
                placeholder: '请选择设备类别/类型',
              }}
            />
          </Col>
        </Row>

        <div className={styles.section}>基本信息</div>
        <Row gutter={16}>
          <Col span={12}><ProFormText name="equipName" label="设备名称" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormText name="equipCode" label="设备编码" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormText name="tagNum" label="位号" rules={[{ required: true }]} /></Col>
          <Col span={12}><ProFormText name="model" label="规格型号" /></Col>
          <Col span={12}>
            <ProFormSelect
              name="runningState"
              label="运行状态"
              options={[...RUNNING_STATE_OPTIONS]}
              rules={[{ required: true }]}
            />
          </Col>
          <Col span={12}><ProFormText name="produceFactory" label="生产厂家" /></Col>
          <Col span={12}><ProFormText name="deviceUsage" label="设备设施用途" /></Col>
          <Col span={12}><ProFormDatePicker name="factoryDate" label="出厂日期" fieldProps={{ format: 'YYYY-MM-DD', style: { width: '100%' } }} /></Col>
          <Col span={12}><ProFormText name="factoryNum" label="出厂编号" /></Col>
          <Col span={12}><ProFormDatePicker name="useDate" label="投用日期" rules={[{ required: true }]} fieldProps={{ format: 'YYYY-MM-DD', style: { width: '100%' } }} /></Col>
          <Col span={12}><ProFormDigit name="useLife" label="使用年限（年）" rules={[{ required: true }]} /></Col>
          <ProFormDependency name={['devicePath']}>
            {({ devicePath }) => {
              const cat = devicePath?.[0] as string | undefined;
              return cat !== '安全设备设施' ? (
                <>
                  <Col span={12}><ProFormText name="regionId" label="所在区域位置id" rules={[{ required: true }]} /></Col>
                  <Col span={12}><ProFormDigit name="longitude" label="经度" min={-180} max={180} fieldProps={{ precision: 6 }} rules={[{ required: true }]} /></Col>
                  <Col span={12}><ProFormDigit name="latitude" label="纬度" min={-90} max={90} fieldProps={{ precision: 6 }} rules={[{ required: true }]} /></Col>
                </>
              ) : null;
            }}
          </ProFormDependency>
          <Col span={12}>
            <ProFormSelect
              name="responsibleDepartment"
              label="负责部门"
              options={[...DEPARTMENT_OPTIONS]}
              showSearch
            />
          </Col>
          <Col span={12}>
            <ProFormSelect
              name="personChargeId"
              label="负责人"
              options={personnelOptions}
              rules={[{ required: true }]}
              showSearch
            />
          </Col>
          <ProFormDependency name={['devicePath']}>
            {({ devicePath }) => {
              const cat = devicePath?.[0] as string | undefined;
              return cat === '安全设备设施' ? (
                <>
                  <Col span={12}>
                    <ProFormSelect
                      name="belDeviceId"
                      label="挂靠设备"
                      options={equipmentOptions}
                      rules={[{ required: true }]}
                      showSearch
                    />
                  </Col>
                  <Col span={12}><ProFormDigit name="cycle" label="检验周期" rules={[{ required: true }]} /></Col>
                  <Col span={12}>
                    <ProFormSelect
                      name="cycleUnit"
                      label="周期单位"
                      options={[...CYCLE_UNIT_SHORT_OPTIONS]}
                      rules={[{ required: true }]}
                    />
                  </Col>
                  <Col span={12}>
                    <ProFormDatePicker
                      name="lastInspectionDate"
                      label="最近检验日期"
                      rules={[{ required: true }]}
                      fieldProps={{ format: 'YYYY-MM-DD', style: { width: '100%' } }}
                    />
                  </Col>
                </>
              ) : null;
            }}
          </ProFormDependency>
        </Row>

        <ProFormDependency name={['devicePath']}>
          {({ devicePath }) => {
            const deviceCategory = devicePath?.[0] as EquipmentRecord['deviceCategory'] | undefined;
            return deviceCategory === '关键设备' ? (
              <>
                <div className={styles.section}>类别属性</div>
                <Row gutter={16}>
                  <Col span={12}>
                    <ProFormSelect
                      name="isOldEquipment"
                      label="是否老旧设备"
                      options={[...YES_NO_OPTIONS]}
                      rules={[{ required: true }]}
                    />
                  </Col>
                  <ProFormDependency name={['isOldEquipment']}>
                    {({ isOldEquipment }) =>
                      isOldEquipment === '1' ? (
                        <Col span={12}>
                          <ProFormSelect
                            name="oldEquipmentType"
                            label="老旧设备类型"
                            options={[...OLD_EQUIPMENT_TYPE_OPTIONS]}
                            rules={[{ required: true }]}
                          />
                        </Col>
                      ) : null
                    }
                  </ProFormDependency>
                  <Col span={12}>
                    <ProFormSelect
                      name="isSpecial"
                      label="是否特种设备"
                      options={[...YES_NO_OPTIONS]}
                      rules={[{ required: true }]}
                    />
                  </Col>
                  <ProFormDependency name={['isSpecial']}>
                    {({ isSpecial }) =>
                      isSpecial === '1' ? (
                        <>
                          <Col span={12}><ProFormDatePicker name="registraDate" label="注册登记日期" rules={[{ required: true }]} fieldProps={{ format: 'YYYY-MM-DD', style: { width: '100%' } }} /></Col>
                          <Col span={12}><ProFormText name="registraCode" label="注册登记证号" rules={[{ required: true }]} /></Col>
                          <Col span={12}><ProFormText name="cycle" label="检验周期" rules={[{ required: true }]} /></Col>
                          <Col span={12}>
                            <ProFormSelect
                              name="cycleUnit"
                              label="周期单位"
                              options={[...CYCLE_UNIT_OPTIONS]}
                              rules={[{ required: true }]}
                            />
                          </Col>
                          <Col span={12}><ProFormDatePicker name="lastInspectionDate" label="最近检验日期" rules={[{ required: true }]} fieldProps={{ format: 'YYYY-MM-DD', style: { width: '100%' } }} /></Col>
                          <Col span={12}>
                            <ProFormSelect
                              name="speciaLmanagId"
                              label="特种设备管理员"
                              options={personnelOptions}
                              showSearch
                              rules={[{ required: true }]}
                            />
                          </Col>
                        </>
                      ) : null
                    }
                  </ProFormDependency>
                  <Col span={12}>
                    <ProFormSelect
                      name="isHazardousChemicals"
                      label="是否涉及危化品"
                      options={[...YES_NO_OPTIONS]}
                      rules={[{ required: true }]}
                    />
                  </Col>
                  <ProFormDependency name={['isHazardousChemicals']}>
                    {({ isHazardousChemicals }) =>
                      isHazardousChemicals === '1' ? (
                        <Col span={12}>
                          <ProFormSelect
                            name="hazardousChemicals"
                            label="涉及危化品"
                            options={[...HAZARDOUS_CHEMICAL_OPTIONS]}
                            fieldProps={{ mode: 'multiple' }}
                            rules={[{ required: true }]}
                          />
                        </Col>
                      ) : (
                        <Col span={12}>
                          <ProFormText name="hazardousNonchemicals" label="涉及非危化品信息" />
                        </Col>
                      )
                    }
                  </ProFormDependency>
                </Row>
              </>
            ) : null;
          }}
        </ProFormDependency>

        <ProFormDependency name={['devicePath']}>
          {({ devicePath }) => {
            const deviceType = devicePath?.[1] as string | undefined;
            return deviceType ? (
              <>
                <div className={styles.section}>特有参数</div>
                {renderTypeFields(deviceType, editingRecord)}
              </>
            ) : null;
          }}
        </ProFormDependency>
      </ProForm>
    </Modal>
  );
};

export default EquipmentCreateModal;
