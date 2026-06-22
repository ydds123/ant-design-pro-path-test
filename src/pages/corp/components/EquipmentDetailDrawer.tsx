import { Descriptions, Drawer, Tabs } from 'antd';
import React from 'react';
import {
  CYCLE_UNIT_MAP,
  OLD_EQUIPMENT_TYPE_OPTIONS,
  RUNNING_STATE_MAP,
} from '../constants';
import { getPersonName, type EquipmentRecord } from '../data';

export interface EquipmentDetailDrawerProps {
  open: boolean;
  record?: EquipmentRecord;
  onClose: () => void;
}

const yesNoLabel = (value?: string) => {
  if (value === '1') {
    return '是';
  }
  if (value === '0') {
    return '否';
  }
  return '-';
};

const oldEquipmentTypeLabelMap = Object.fromEntries(
  OLD_EQUIPMENT_TYPE_OPTIONS.map((item) => [item.value, item.label]),
);

const EquipmentDetailDrawer: React.FC<EquipmentDetailDrawerProps> = ({
  open,
  record,
  onClose,
}) => {
  const detailContent = (
    <Descriptions bordered column={2} size="small">
      <Descriptions.Item label="设备名称">{record?.equipName || '-'}</Descriptions.Item>
      <Descriptions.Item label="设备编码">{record?.equipCode || '-'}</Descriptions.Item>
      <Descriptions.Item label="位号">{record?.tagNum || '-'}</Descriptions.Item>
      <Descriptions.Item label="设备类别">{record?.deviceCategory || '-'}</Descriptions.Item>
      <Descriptions.Item label="设备类型">{record?.deviceType || '-'}</Descriptions.Item>
      <Descriptions.Item label="运行状态">
        {record?.runningState ? RUNNING_STATE_MAP[record.runningState]?.label ?? '-' : '-'}
      </Descriptions.Item>
      <Descriptions.Item label="规格型号">{record?.model || '-'}</Descriptions.Item>
      <Descriptions.Item label="生产厂家">{record?.produceFactory || '-'}</Descriptions.Item>
      <Descriptions.Item label="设备设施用途">{record?.deviceUsage || '-'}</Descriptions.Item>
      <Descriptions.Item label="出厂日期">{record?.factoryDate || '-'}</Descriptions.Item>
      <Descriptions.Item label="出厂编号">{record?.factoryNum || '-'}</Descriptions.Item>
      <Descriptions.Item label="投用日期">{record?.useDate || '-'}</Descriptions.Item>
      <Descriptions.Item label="使用年限（年）">{record?.useLife ?? '-'}</Descriptions.Item>
      <Descriptions.Item label="所在区域位置id">{record?.regionId || '-'}</Descriptions.Item>
      <Descriptions.Item label="经度">{record?.longitude ?? '-'}</Descriptions.Item>
      <Descriptions.Item label="纬度">{record?.latitude ?? '-'}</Descriptions.Item>
      <Descriptions.Item label="负责部门">{record?.responsibleDepartment || '-'}</Descriptions.Item>
      <Descriptions.Item label="负责人">
        {record?.personChargeId ? getPersonName(record.personChargeId) ?? record.personChargeId : '-'}
      </Descriptions.Item>
      <Descriptions.Item label="是否老旧设备">{yesNoLabel(record?.isOldEquipment)}</Descriptions.Item>
      <Descriptions.Item label="老旧设备类型">
        {record?.oldEquipmentType ? oldEquipmentTypeLabelMap[record.oldEquipmentType] ?? '-' : '-'}
      </Descriptions.Item>
      <Descriptions.Item label="是否特种设备">{yesNoLabel(record?.isSpecial)}</Descriptions.Item>
      <Descriptions.Item label="注册登记日期">{record?.registraDate || '-'}</Descriptions.Item>
      <Descriptions.Item label="注册登记证号">{record?.registraCode || '-'}</Descriptions.Item>
      <Descriptions.Item label="检验周期">
        {record?.cycle ? `${record.cycle}${record.cycleUnit ? CYCLE_UNIT_MAP[record.cycleUnit] ?? '' : ''}` : '-'}
      </Descriptions.Item>
      <Descriptions.Item label="最近检验日期">{record?.lastInspectionDate || '-'}</Descriptions.Item>
      <Descriptions.Item label="特种设备管理员">
        {record?.speciaLmanagId ? getPersonName(record.speciaLmanagId) ?? record.speciaLmanagId : '-'}
      </Descriptions.Item>
      <Descriptions.Item label="是否涉及危化品">{yesNoLabel(record?.isHazardousChemicals)}</Descriptions.Item>
      <Descriptions.Item label="涉及危化品">
        {Array.isArray(record?.hazardousChemicals)
          ? record.hazardousChemicals.join('、') || '-'
          : '-'}
      </Descriptions.Item>
      <Descriptions.Item label="涉及非危化品信息" span={2}>
        {record?.hazardousNonchemicals || '-'}
      </Descriptions.Item>
    </Descriptions>
  );

  return (
    <Drawer
      open={open}
      title="设备详情"
      width={980}
      onClose={onClose}
      destroyOnClose
    >
      <Tabs
        items={[
          {
            key: 'detail',
            label: '设备信息',
            children: detailContent,
          },
        ]}
      />
    </Drawer>
  );
};

export default EquipmentDetailDrawer;
