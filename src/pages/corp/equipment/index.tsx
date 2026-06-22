import type { ActionType, ProColumns } from '@ant-design/pro-components';
import { PageContainer } from '@ant-design/pro-components';
import { CommonTable } from '@/components';
import { Badge, Button, Col, Input, Popconfirm, Row, Select, Space } from 'antd';

import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  DEPARTMENT_OPTIONS,
  DEVICE_TYPE_LABEL_MAP,
  DEVICE_TYPE_OPTIONS,
  RUNNING_STATE_MAP,
  RUNNING_STATE_OPTIONS,
  SAFETY_DEVICE_TYPE_OPTIONS,
  UNIFIED_CATEGORY_OPTIONS,
} from '../constants';
import {
  mockUnifiedDevices,
  mockMaintenanceRecords,
  mockSpecialInspectionRecords,
  mockSafetyInspections,
  mockPersonnel,
  type UnifiedDeviceRecord,
  type EquipmentRecord,
  type SafetyDeviceRecord,
  type MaintenanceRecord,
  type SpecialInspectionRecord,
  type SafetyInspectionRecord,
} from '../data';
import {
  getMaintenanceRecordsByEquipId,
  getSpecialInspectionRecordsByEquipId,
  getSafetyInspectionRecordsByDeviceId,
} from '../helpers';
import DeviceCreateModal from '../components/EquipmentCreateModal';
import MaintenanceRecordModal from '../components/MaintenanceRecordModal';
import ViewRecordModal from '../components/ViewRecordModal';
import ViewInspectionModal from '../components/ViewInspectionModal';

type RecordType = 'maintenance' | 'inspection';

const EquipmentListPage: React.FC = () => {
  const actionRef = useRef<ActionType | null>(null);
  const [allDevices, setAllDevices] = useState<UnifiedDeviceRecord[]>(mockUnifiedDevices);
  const [maintenanceRecords, setMaintenanceRecords] =
    useState<MaintenanceRecord[]>(mockMaintenanceRecords);
  const [specialInspectionRecords, setSpecialInspectionRecords] =
    useState<SpecialInspectionRecord[]>(mockSpecialInspectionRecords);
  const [safetyInspections, setSafetyInspections] =
    useState<SafetyInspectionRecord[]>(mockSafetyInspections);
  const [filters, setFilters] = useState<Record<string, any>>({});
  const [filterValues, setFilterValues] = useState<Record<string, any>>({});

  const handleFilterChange = useCallback((key: string, value: any) => {
    setFilterValues((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'deviceCategory') delete next.deviceType;
      return next;
    });
  }, []);

  const handleQuery = useCallback(() => {
    const clean: Record<string, any> = {};
    Object.entries(filterValues).forEach(([k, v]) => {
      if (v !== undefined && v !== '') clean[k] = v;
    });
    setFilters(clean);
  }, [filterValues]);

  const handleReset = useCallback(() => {
    setFilterValues({});
    setFilters({});
  }, []);

  // Unified create/edit modal
  const [deviceModalOpen, setDeviceModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<
    EquipmentRecord | SafetyDeviceRecord | undefined
  >();

  // Record modals
  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [recordDefaultType, setRecordDefaultType] = useState<'maintenance' | 'inspection' | 'safety'>('maintenance');

  // View record modals
  const [viewRecordOpen, setViewRecordOpen] = useState(false);
  const [viewRecords, setViewRecords] = useState<
    Array<MaintenanceRecord | SpecialInspectionRecord>
  >([]);
  const [viewRecordType, setViewRecordType] = useState<RecordType>('maintenance');
  const [viewInspectionOpen, setViewInspectionOpen] = useState(false);
  const [viewInspectionRecords, setViewInspectionRecords] = useState<SafetyInspectionRecord[]>([]);

  // Detail modal
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailRecord, setDetailRecord] = useState<UnifiedDeviceRecord | undefined>();

  const personnelNameMap = useMemo(
    () => Object.fromEntries(mockPersonnel.map((item) => [item.id, item.name])),
    [],
  );

  const typeOptions = useMemo(() => {
    const cat = filterValues.deviceCategory;
    if (!cat) {
      return [
        ...Object.entries(DEVICE_TYPE_LABEL_MAP).map(([value, label]) => ({ label, value })),
        ...SAFETY_DEVICE_TYPE_OPTIONS.map((item) => ({ label: item.label, value: item.value })),
      ];
    }
    return (DEVICE_TYPE_OPTIONS[cat] ?? []).map((item) => ({
      label: item.label,
      value: item.value,
    }));
  }, [filterValues.deviceCategory]);

  const filteredData = useMemo(() => {
    const { deviceCategory, deviceType, equipName, equipCode, runningState, responsibleDepartment } =
      filters;
    return allDevices.filter((item) => {
      if (item.recordType === 'equipment') {
        if (deviceCategory === '安全设备设施') return false;
        if (deviceCategory && item.deviceCategory !== deviceCategory) return false;
        if (deviceType && item.deviceType !== deviceType) return false;
      } else {
        if (deviceCategory && deviceCategory !== '安全设备设施') return false;
        if (deviceType && item.equipType !== deviceType) return false;
      }
      if (equipName && !item.equipName.includes(equipName)) return false;
      if (equipCode && !item.equipCode.includes(equipCode)) return false;
      if (runningState && item.runningState !== runningState) return false;
      if (
        responsibleDepartment &&
        item.responsibleDepartment !== responsibleDepartment
      )
        return false;
      return true;
    });
  }, [allDevices, filters]);

  const handleDelete = (id: string, recordType: string) => {
    setAllDevices((prev) =>
      prev.filter((item) => !(item.recordType === recordType && item.id === id)),
    );
  };

  const wrapEquipment = (r: EquipmentRecord): UnifiedDeviceRecord =>
    ({ ...r, recordType: 'equipment' }) as unknown as UnifiedDeviceRecord;

  const wrapSafetyDevice = (r: SafetyDeviceRecord): UnifiedDeviceRecord =>
    ({ ...r, recordType: 'safety-device' }) as unknown as UnifiedDeviceRecord;

  const isSafetyDevice = (r: EquipmentRecord | SafetyDeviceRecord): r is SafetyDeviceRecord =>
    'belDeviceId' in r;

  const handleDeviceSubmit = (record: EquipmentRecord | SafetyDeviceRecord) => {
    if (isSafetyDevice(record)) {
      if (editingRecord) {
        setAllDevices((prev) =>
          prev.map((item) =>
            item.recordType === 'safety-device' && item.id === editingRecord.id
              ? wrapSafetyDevice(record)
              : item,
          ),
        );
      } else {
        setAllDevices((prev) => [wrapSafetyDevice(record), ...prev]);
      }
    } else {
      if (editingRecord) {
        setAllDevices((prev) =>
          prev.map((item) =>
            item.recordType === 'equipment' && item.id === editingRecord.id
              ? wrapEquipment(record)
              : item,
          ),
        );
      } else {
        const nextRecord: EquipmentRecord = {
          ...record,
          id: record.id ?? `equipment-${Date.now()}`,
          companyCode: record.companyCode ?? 'shangyu',
          regionId: record.regionId ?? '330682',
          equipName: record.equipName ?? '新建设备',
          equipCode: record.equipCode ?? `EQ-${Date.now()}`,
          tagNum: record.tagNum ?? record.equipCode ?? `TAG-${Date.now()}`,
          runningState: record.runningState ?? '2',
          useDate: record.useDate ?? new Date().toISOString().slice(0, 10),
          useLife: record.useLife ?? 10,
          personChargeId: record.personChargeId ?? 'p-person-001',
          longitude: record.longitude ?? 120.86,
          latitude: record.latitude ?? 30.03,
          deviceCategory: record.deviceCategory ?? '关键设备',
          deviceType: record.deviceType ?? '反应器',
          isOldEquipment: record.isOldEquipment ?? '0',
          isSpecial: record.isSpecial ?? '0',
          isHazardousChemicals: record.isHazardousChemicals ?? '0',
        };
        setAllDevices((prev) => [wrapEquipment(nextRecord), ...prev]);
      }
    }
    setDeviceModalOpen(false);
    setEditingRecord(undefined);
  };

  const columns: ProColumns<UnifiedDeviceRecord>[] = [
    {
      title: '设备名称',
      dataIndex: 'equipName',
      width: 180,
      render: (_, record) => (
        <a
          onClick={() => {
            setDetailRecord(record);
            setDetailOpen(true);
          }}
        >
          {record.equipName}
        </a>
      ),
    },
    {
      title: '设备编码',
      dataIndex: 'equipCode',
      width: 120,
    },
    {
      title: '挂靠设备',
      dataIndex: 'belDeviceName',
      width: 180,
      search: false,
      render: (_, record) =>
        record.recordType === 'safety-device' ? (record.belDeviceName ?? '-') : '-',
    },
    {
      title: '设备类别',
      dataIndex: 'deviceCategory',
      width: 100,
      render: (_, record) =>
        record.recordType === 'equipment' ? record.deviceCategory : '安全设备设施',
    },
    {
      title: '设备类型',
      dataIndex: 'deviceType',
      width: 120,
      render: (_, record) => {
        if (record.recordType === 'safety-device') return record.equipType;
        return DEVICE_TYPE_LABEL_MAP[record.deviceType] ?? record.deviceType;
      },
    },
    {
      title: '位号',
      dataIndex: 'tagNum',
      width: 120,
      search: false,
    },
    {
      title: '运行状态',
      dataIndex: 'runningState',
      width: 100,
      render: (_, record) => {
        const status = RUNNING_STATE_MAP[record.runningState];
        return status ? <Badge status={status.status} text={status.label} /> : '-';
      },
    },
    {
      title: '负责人',
      dataIndex: 'personChargeId',
      width: 100,
      search: false,
      render: (_, record) => {
        if (record.recordType === 'safety-device') return record.personName ?? '-';
        return personnelNameMap[record.personChargeId] ?? record.personChargeId;
      },
    },
    {
      title: '投用日期',
      dataIndex: 'useDate',
      width: 120,
      search: false,
    },
    {
      title: '操作',
      key: 'option',
      valueType: 'option',
      width: 240,
      fixed: 'right',
      render: (_, record) => {
        const isEquipment = record.recordType === 'equipment';
        const isKeyEquipment =
          isEquipment && (record as EquipmentRecord).deviceCategory === '关键设备';

        return [
          <a
            key="edit"
            onClick={() => {
              setEditingRecord(
                isEquipment
                  ? (record as EquipmentRecord)
                  : (record as SafetyDeviceRecord),
              );
              setDeviceModalOpen(true);
            }}
          >
            编辑
          </a>,
          isEquipment ? (
            <a
              key="record"
              onClick={() => {
                const rtype = isKeyEquipment ? 'maintenance' : 'inspection';
                setViewRecordType(rtype as RecordType);
                setViewRecords(
                  isKeyEquipment
                    ? getMaintenanceRecordsByEquipId(maintenanceRecords, record.id)
                    : getSpecialInspectionRecordsByEquipId(
                        specialInspectionRecords,
                        record.id,
                      ),
                );
                setViewRecordOpen(true);
              }}
            >
              {isKeyEquipment ? '检维修记录' : '定检记录'}
            </a>
          ) : (
            <a
              key="inspection"
              onClick={() => {
                setViewInspectionRecords(
                  getSafetyInspectionRecordsByDeviceId(safetyInspections, record.id),
                );
                setViewInspectionOpen(true);
              }}
            >
              检验记录
            </a>
          ),
          <a
            key="detail"
            onClick={() => {
              setDetailRecord(record);
              setDetailOpen(true);
            }}
          >
            详情
          </a>,
          <Popconfirm
            key="delete"
            title="确认删除？"
            onConfirm={() => handleDelete(record.id, record.recordType)}
          >
            <Button type="link" danger size="small">
              删除
            </Button>
          </Popconfirm>,
        ];
      },
    },
  ];

  return (
    <PageContainer>
      <div
        style={{
          marginBottom: 16,
          padding: 16,
          background: '#fff',
          borderRadius: 6,
        }}
      >
        <Row gutter={[12, 8]}>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>设备名称</div>
            <Input
              placeholder="请输入"
              allowClear
              value={filterValues.equipName ?? ''}
              onChange={(e) => handleFilterChange('equipName', e.target.value || undefined)}
            />
          </Col>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>设备编码</div>
            <Input
              placeholder="请输入"
              allowClear
              value={filterValues.equipCode ?? ''}
              onChange={(e) => handleFilterChange('equipCode', e.target.value || undefined)}
            />
          </Col>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>设备类别</div>
            <Select
              placeholder="请选择"
              allowClear
              style={{ width: '100%' }}
              value={filterValues.deviceCategory}
              onChange={(v) => handleFilterChange('deviceCategory', v)}
              options={[...UNIFIED_CATEGORY_OPTIONS.slice(1)]}
            />
          </Col>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>设备类型</div>
            <Select
              placeholder="请选择"
              allowClear
              style={{ width: '100%' }}
              value={filterValues.deviceType}
              onChange={(v) => handleFilterChange('deviceType', v)}
              options={typeOptions.map((o) => ({ label: o.label, value: o.value }))}
            />
          </Col>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>运行状态</div>
            <Select
              placeholder="请选择"
              allowClear
              style={{ width: '100%' }}
              value={filterValues.runningState}
              onChange={(v) => handleFilterChange('runningState', v)}
              options={[...RUNNING_STATE_OPTIONS]}
            />
          </Col>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>负责部门</div>
            <Select
              placeholder="请选择"
              allowClear
              style={{ width: '100%' }}
              value={filterValues.responsibleDepartment}
              onChange={(v) => handleFilterChange('responsibleDepartment', v)}
              options={[...DEPARTMENT_OPTIONS]}
              showSearch
            />
          </Col>
          <Col
            span={6}
            style={{ display: 'flex', alignItems: 'flex-end', paddingTop: 22 }}
          >
            <Space>
              <Button type="primary" onClick={handleQuery}>
                查询
              </Button>
              <Button onClick={handleReset}>
                重置
              </Button>
            </Space>
          </Col>
        </Row>
      </div>

      <CommonTable<UnifiedDeviceRecord>
        headerTitle={
          <Space>
            <Button
              type="primary"
              onClick={() => {
                setEditingRecord(undefined);
                setDeviceModalOpen(true);
              }}
            >
              新增设备
            </Button>
            <Button onClick={() => { setRecordDefaultType('maintenance'); setRecordModalOpen(true); }}>
              新增检维修记录
            </Button>
          </Space>
        }
        onActionRef={(ref) => {
          actionRef.current = ref.current ?? null;
        }}
        rowKey="id"
        search={false}
        dataSource={filteredData}
        columns={columns}
        pagination={{ pageSize: 10, showSizeChanger: false }}
        scroll={{ x: 1400 }}
      />

      {/* Unified device create / edit */}
      <DeviceCreateModal
        open={deviceModalOpen}
        editingRecord={editingRecord}
        onCancel={() => {
          setDeviceModalOpen(false);
          setEditingRecord(undefined);
        }}
        onSubmit={handleDeviceSubmit}
      />

      {/* Maintenance / special inspection / safety inspection record create */}
      <MaintenanceRecordModal
        open={recordModalOpen}
        defaultRecordType={recordDefaultType}
        equipmentRecords={
          allDevices.filter((d) => d.recordType === 'equipment') as EquipmentRecord[]
        }
        safetyDeviceRecords={
          allDevices.filter((d) => d.recordType === 'safety-device') as SafetyDeviceRecord[]
        }
        onCancel={() => setRecordModalOpen(false)}
        onSubmit={(records) => {
          const safetyItems = records.filter(
            (r): r is SafetyInspectionRecord => 'linkedDevices' in r,
          );
          if (safetyItems.length) {
            setSafetyInspections((prev) => [...safetyItems, ...prev]);
            setAllDevices((prev) =>
              prev.map((item) => {
                const linked = safetyItems.find((sr) =>
                  sr.linkedDevices?.some((d) => d.equipId === item.id),
                );
                return linked && item.recordType === 'safety-device'
                  ? { ...item, lastInspectionDate: linked.inspectionDate }
                  : item;
              }),
            );
          }

          const mtItems = records.filter(
            (r): r is MaintenanceRecord =>
              'inspectMaintenanceTime' in r,
          );
          const siItems = records.filter(
            (r): r is SpecialInspectionRecord =>
              'inspectionDate' in r && !('linkedDevices' in r),
          );
          if (mtItems.length) setMaintenanceRecords((prev) => [...mtItems, ...prev]);
          if (siItems.length) setSpecialInspectionRecords((prev) => [...siItems, ...prev]);
          setRecordModalOpen(false);
        }}
      />

      {/* Equipment record view */}
      <ViewRecordModal
        open={viewRecordOpen}
        records={viewRecords}
        recordType={viewRecordType}
        onCancel={() => {
          setViewRecordOpen(false);
          setViewRecords([]);
        }}
      />

      {/* Safety inspection record view */}
      <ViewInspectionModal
        open={viewInspectionOpen}
        records={viewInspectionRecords}
        onCancel={() => {
          setViewInspectionOpen(false);
          setViewInspectionRecords([]);
        }}
      />

      {/* Detail modal */}
      <DeviceCreateModal
        open={detailOpen}
        editingRecord={detailRecord as EquipmentRecord | SafetyDeviceRecord | undefined}
        readonly
        onCancel={() => {
          setDetailOpen(false);
          setDetailRecord(undefined);
        }}
      />
    </PageContainer>
  );
};

export default EquipmentListPage;
