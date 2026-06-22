import { FilterBar } from '@/components';
import type { ActionType, ProColumns } from '@ant-design/pro-components';
import {
  ProForm,
  ProFormDigit,
  ProFormSelect,
  ProFormText,
  ProFormTextArea,
  ProTable,
} from '@ant-design/pro-components';
import { Button, Cascader, Col, Input, message, Modal, Row, Select, Space, Table, Tabs } from 'antd';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useStyles } from '@/styles/section.style';
import type { CenterInfo, CenterVehicle, CenterFireEquip } from '../data.d';
import {
  unitTypeOptions,
  vehicleTypeOptions,
  fireEquipTypeOptions,
  vehicleTypeLabelMap,
  fireEquipTypeLabelMap,
  makeId,
  mockCenterInfoData,
  mockVehicleData,
  mockFireEquipData,
} from '../constants';

interface Props {
  isAdmin: boolean;
}

const CenterInfoTable: React.FC<Props> = ({ isAdmin }) => {
  const { styles } = useStyles();
  const actionRef = useRef<ActionType>(null);
  const [data, setData] = useState<CenterInfo[]>(mockCenterInfoData);
  const [vehicleData, setVehicleData] = useState<CenterVehicle[]>(mockVehicleData);
  const [fireEquipData, setFireEquipData] = useState<CenterFireEquip[]>(mockFireEquipData);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<CenterInfo | null>(null);
  const [readonly, setReadonly] = useState(false);
  const [activeTab, setActiveTab] = useState('base');
  const [vehicleModalOpen, setVehicleModalOpen] = useState(false);
  const [vehicleEdit, setVehicleEdit] = useState<CenterVehicle | null>(null);
  const [vehicleReadonly, setVehicleReadonly] = useState(false);
  const [fireEquipModalOpen, setFireEquipModalOpen] = useState(false);
  const [fireEquipEdit, setFireEquipEdit] = useState<CenterFireEquip | null>(null);
  const [fireEquipReadonly, setFireEquipReadonly] = useState(false);
  const [form] = ProForm.useForm();
  const [vehicleForm] = ProForm.useForm();
  const [fireEquipForm] = ProForm.useForm();
  const [filterValues, setFilterValues] = useState<Record<string, any>>({});
  const [filters, setFilters] = useState<Record<string, any>>({});

  const handleFilterChange = useCallback((key: string, value: any) => {
    setFilterValues((prev) => ({ ...prev, [key]: value }));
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

  const filteredData = useMemo(() => {
    const { unitName, unitType } = filters;
    return data.filter((item) => {
      if (unitName && !item.unitName.includes(unitName)) return false;
      if (unitType && item.unitType !== unitType) return false;
      return true;
    });
  }, [data, filters]);

  const openCreate = () => {
    setEditingRecord(null);
    setReadonly(false);
    setModalOpen(true);
  };

  const openEdit = (record: CenterInfo, ro = false) => {
    setEditingRecord(record);
    setReadonly(ro);
    setModalOpen(true);
  };

  useEffect(() => {
    if (!modalOpen) return;
    form.resetFields();
    setActiveTab('base');
  }, [modalOpen]);

  useEffect(() => {
    if (editingRecord) form.setFieldsValue(editingRecord);
  }, [editingRecord, form]);

  const handleSave = () => {
    const values = form.getFieldsValue();
    const saved: CenterInfo = {
      ...values,
      id: editingRecord?.id ?? makeId(),
      numberOfFirefighters: values.numberOfFirefighters !== undefined && values.numberOfFirefighters !== null
        ? Number(values.numberOfFirefighters)
        : undefined,
      longitude: Number(values.longitude),
      latitude: Number(values.latitude),
    } as CenterInfo;
    setData((prev) => {
      const idx = prev.findIndex((item) => item.id === saved.id);
      if (idx >= 0) { const next = [...prev]; next[idx] = saved; return next; }
      return [...prev, saved];
    });
    message.success('保存成功');
    setModalOpen(false);
  };

  const handleDelete = (record: CenterInfo) => {
    Modal.confirm({
      title: '确认删除',
      content: `确定删除应急中心「${record.unitName}」？`,
      okText: '确认删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: () => {
        setData((prev) => prev.filter((item) => item.id !== record.id));
        setVehicleData((prev) => prev.filter((item) => item.centerId !== record.id));
        setFireEquipData((prev) => prev.filter((item) => item.centerId !== record.id));
      },
    });
  };

  const columns: ProColumns<CenterInfo>[] = [
    { title: '单位名称', dataIndex: 'unitName', width: 180 },
    { title: '单位简称', dataIndex: 'unitAbbreviation', width: 120 },
    { title: '单位类型', dataIndex: 'unitType', width: 100 },
    { title: '负责人', dataIndex: 'director', width: 100 },
    { title: '联系电话', dataIndex: 'telephone', width: 120 },
    { title: '值班电话', dataIndex: 'dutyPhone', width: 120 },
    {
      title: '操作',
      width: isAdmin ? 80 : 200,
      fixed: 'right',
      render: (_, r) => (
        <Space size="small">
          <a onClick={() => openEdit(r, true)}>查看</a>
          {!isAdmin && (
            <>
              <a onClick={() => openEdit(r, false)}>编辑</a>
              <a style={{ color: '#ff4d4f' }} onClick={() => handleDelete(r)}>删除</a>
            </>
          )}
        </Space>
      ),
    },
  ];

  const centerId = editingRecord?.id;
  const filteredVehicles = centerId ? vehicleData.filter((v) => v.centerId === centerId) : [];
  const filteredFireEquip = centerId ? fireEquipData.filter((e) => e.centerId === centerId) : [];

  const centerSelectOptions = data.map((c) => ({ label: c.unitName, value: c.id }));

  const vehicleColumns = [
    { title: '车辆类型', dataIndex: 'vehicleType', width: 120, render: (_: unknown, r: CenterVehicle) => vehicleTypeLabelMap[r.vehicleType] || r.vehicleType },
    { title: '数量', dataIndex: 'numberOfVehicles', width: 80 },
    { title: '经度', dataIndex: 'longitude', width: 100 },
    { title: '纬度', dataIndex: 'latitude', width: 100 },
    {
      title: '操作',
      width: isAdmin ? 60 : 160,
      render: (_: unknown, r: CenterVehicle) => (
        <Space size="small">
          <a onClick={() => { setVehicleEdit(r); setVehicleReadonly(true); setVehicleModalOpen(true); }}>查看</a>
          {!isAdmin && (
            <>
              <a onClick={() => { setVehicleEdit(r); setVehicleReadonly(false); setVehicleModalOpen(true); }}>编辑</a>
              <a style={{ color: '#ff4d4f' }} onClick={() => {
                Modal.confirm({
                  title: '确认删除',
                  content: '确定删除该消防车辆记录？',
                  okText: '确认删除',
                  okType: 'danger',
                  cancelText: '取消',
                  onOk: () => setVehicleData((prev) => prev.filter((item) => item.id !== r.id)),
                });
              }}>删除</a>
            </>
          )}
        </Space>
      ),
    },
  ];

  const fireEquipColumns = [
    { title: '装备类型', dataIndex: 'equipmentType', width: 150, render: (_: unknown, r: CenterFireEquip) => fireEquipTypeLabelMap[r.equipmentType] || r.equipmentType },
    { title: '数量', dataIndex: 'numbers', width: 100 },
    { title: '经度', dataIndex: 'longitude', width: 100 },
    { title: '纬度', dataIndex: 'latitude', width: 100 },
    {
      title: '操作',
      width: isAdmin ? 60 : 160,
      render: (_: unknown, r: CenterFireEquip) => (
        <Space size="small">
          <a onClick={() => { setFireEquipEdit(r); setFireEquipReadonly(true); setFireEquipModalOpen(true); }}>查看</a>
          {!isAdmin && (
            <>
              <a onClick={() => { setFireEquipEdit(r); setFireEquipReadonly(false); setFireEquipModalOpen(true); }}>编辑</a>
              <a style={{ color: '#ff4d4f' }} onClick={() => {
                Modal.confirm({
                  title: '确认删除',
                  content: '确定删除该消防装备记录？',
                  okText: '确认删除',
                  okType: 'danger',
                  cancelText: '取消',
                  onOk: () => setFireEquipData((prev) => prev.filter((item) => item.id !== r.id)),
                });
              }}>删除</a>
            </>
          )}
        </Space>
      ),
    },
  ];

  return (
    <>
      <FilterBar>
        <Row gutter={[12, 8]}>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>单位名称</div>
            <Input placeholder="请输入" allowClear value={filterValues.unitName ?? ''} onChange={(e) => handleFilterChange('unitName', e.target.value || undefined)} />
          </Col>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>单位类型</div>
            <Select placeholder="请选择" allowClear style={{ width: '100%' }} value={filterValues.unitType} onChange={(v) => handleFilterChange('unitType', v)} options={unitTypeOptions} />
          </Col>
          <Col span={6} style={{ display: 'flex', alignItems: 'flex-end', paddingTop: 22 }}>
            <Space>
              <Button type="primary" onClick={handleQuery}>查询</Button>
              <Button onClick={handleReset}>重置</Button>
            </Space>
          </Col>
        </Row>
      </FilterBar>

      <ProTable<CenterInfo>
        headerTitle="企业应急中心列表"
        actionRef={actionRef}
        rowKey="id"
        search={false}
        dataSource={filteredData}
        columns={columns}
        toolBarRender={() => isAdmin ? [] : [<Button key="add" type="primary" onClick={openCreate}>新增应急中心</Button>]}
        pagination={{ pageSize: 10, showSizeChanger: true }}
        locale={{ emptyText: '暂无数据' }}
      />

      {/* Main modal with sub-tabs */}
      <Modal
        title={readonly ? '查看应急中心' : editingRecord ? '编辑应急中心' : '新增应急中心'}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        width="95vw"
        centered
        style={{ maxWidth: 1400 }}
        styles={{ body: { maxHeight: 'calc(100vh - 180px)', overflowY: 'auto', overflowX: 'hidden', paddingTop: 0 } }}
        destroyOnClose
        footer={
          <Space>
            <Button onClick={() => setModalOpen(false)}>关闭</Button>
            {!readonly && <Button type="primary" onClick={handleSave}>保存并关闭</Button>}
          </Space>
        }
      >
        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          tabBarStyle={{ position: 'sticky', top: 0, zIndex: 10, background: '#fff', marginBottom: 0 }}
          items={[
            {
              key: 'base',
              label: '基础信息',
              children: (
                <div style={{ paddingTop: 12, minHeight: 'calc(100vh - 290px)' }}>
                  <ProForm<Record<string, any>>
                    form={form}
                    layout="vertical"
                    initialValues={editingRecord ?? {}}
                    disabled={readonly}
                    submitter={false}
                  >
                    <div className={styles.section}>单位信息</div>
                    <Row gutter={16}>
                      <Col span={12}>
                        <ProFormText name="unitName" label="单位名称" rules={[{ required: true, message: '请输入单位名称' }]} fieldProps={{ maxLength: 50 }} />
                      </Col>
                      <Col span={12}>
                        <ProFormText name="unitAbbreviation" label="单位简称" rules={[{ required: true, message: '请输入单位简称' }]} fieldProps={{ maxLength: 50 }} />
                      </Col>
                    </Row>
                    <Row gutter={16}>
                      <Col span={12}>
                        <ProFormText name="unitNumber" label="编号" rules={[{ required: true, message: '请输入编号' }]} fieldProps={{ maxLength: 36 }} />
                      </Col>
                      <Col span={12}>
                        <ProFormSelect name="unitType" label="单位类型" rules={[{ required: true, message: '请选择单位类型' }]} options={unitTypeOptions} placeholder="请选择单位类型" />
                      </Col>
                    </Row>

                    <div className={styles.section}>联系信息</div>
                    <Row gutter={16}>
                      <Col span={12}>
                        <ProFormText name="director" label="负责人" rules={[{ required: true, message: '请输入负责人' }]} fieldProps={{ maxLength: 50 }} />
                      </Col>
                      <Col span={12}>
                        <ProFormText name="telephone" label="联系电话" rules={[{ required: true, message: '请输入联系电话' }]} fieldProps={{ maxLength: 11 }} placeholder="11位" />
                      </Col>
                    </Row>
                    <Row gutter={16}>
                      <Col span={12}>
                        <ProFormText name="email" label="邮箱" rules={[{ type: 'email', message: '请输入正确的邮箱格式' }]} fieldProps={{ maxLength: 50 }} />
                      </Col>
                      <Col span={12}>
                        <ProFormText name="dutyPhone" label="值班电话" rules={[{ required: true, message: '请输入值班电话' }]} fieldProps={{ maxLength: 20 }} />
                      </Col>
                    </Row>
                    <Row gutter={16}>
                      <Col span={12}>
                        <ProFormText name="emergencyCall" label="紧急呼叫" fieldProps={{ maxLength: 20 }} />
                      </Col>
                      <Col span={12}>
                        <ProFormText name="radioNumber" label="电台呼号" rules={[{ required: true, message: '请输入电台呼号' }]} fieldProps={{ maxLength: 50 }} />
                      </Col>
                    </Row>

                    <div className={styles.section}>位置与配置</div>
                    <Row gutter={16}>
                      <Col span={12}>
                        <ProFormText name="areaCode" label="行政区划编码" fieldProps={{ maxLength: 6 }} placeholder="6位行政区划编码" />
                      </Col>
                      <Col span={12}>
                        <ProFormText name="address" label="地址" fieldProps={{ maxLength: 50 }} />
                      </Col>
                    </Row>
                    <Row gutter={16}>
                      <Col span={12}>
                        <ProFormDigit name="numberOfFirefighters" label="消防员人数" />
                      </Col>
                      <Col span={12}>
                        <ProFormText name="unitOverview" label="单位概况" fieldProps={{ maxLength: 50 }} />
                      </Col>
                    </Row>
                    <Row gutter={16}>
                      <Col span={12}>
                        <ProFormText name="termsOfService" label="服务协议" placeholder="服务协议文件路径" fieldProps={{ maxLength: 50 }} />
                      </Col>
                      <Col span={12}>
                        <ProFormDigit name="longitude" label="经度" rules={[{ required: true, message: '请输入经度' }]} />
                      </Col>
                    </Row>
                    <Row gutter={16}>
                      <Col span={12}>
                        <ProFormDigit name="latitude" label="纬度" rules={[{ required: true, message: '请输入纬度' }]} />
                      </Col>
                    </Row>
                    <Row gutter={16}>
                      <Col span={24}>
                        <ProFormTextArea name="regionalScope" label="管辖区域" rules={[{ required: true, message: '请输入管辖区域' }]} placeholder="GeoJSON格式" />
                      </Col>
                    </Row>
                  </ProForm>
                </div>
              ),
            },
            {
              key: 'vehicle',
              label: '消防车辆',
              children: (
                <div style={{ paddingTop: 12, minHeight: 'calc(100vh - 290px)' }}>
                  {!readonly && (
                    <Button type="primary" size="small" style={{ marginBottom: 12 }} onClick={() => { setVehicleEdit(null); setVehicleReadonly(false); setVehicleModalOpen(true); }}>新增车辆</Button>
                  )}
                  <Table<CenterVehicle>
                    rowKey="id"
                    dataSource={filteredVehicles}
                    columns={vehicleColumns}
                    pagination={false}
                    size="small"
                    scroll={{ y: 450 }}
                    locale={{ emptyText: '暂无车辆数据' }}
                  />
                </div>
              ),
            },
            {
              key: 'fire-equip',
              label: '消防装备',
              children: (
                <div style={{ paddingTop: 12, minHeight: 'calc(100vh - 290px)' }}>
                  {!readonly && (
                    <Button type="primary" size="small" style={{ marginBottom: 12 }} onClick={() => { setFireEquipEdit(null); setFireEquipReadonly(false); setFireEquipModalOpen(true); }}>新增装备</Button>
                  )}
                  <Table<CenterFireEquip>
                    rowKey="id"
                    dataSource={filteredFireEquip}
                    columns={fireEquipColumns}
                    pagination={false}
                    size="small"
                    scroll={{ y: 450 }}
                    locale={{ emptyText: '暂无装备数据' }}
                  />
                </div>
              ),
            },
          ]}
        />
      </Modal>

      {/* Vehicle sub-modal */}
      <Modal
        title={vehicleReadonly ? '查看消防车辆' : vehicleEdit ? '编辑消防车辆' : '新增消防车辆'}
        open={vehicleModalOpen}
        onCancel={() => setVehicleModalOpen(false)}
        width={640}
        footer={null}
        destroyOnClose
        centered
      >
        <ProForm<Record<string, any>>
          form={vehicleForm}
          layout="vertical"
          disabled={vehicleReadonly}
          initialValues={vehicleEdit ? { ...vehicleEdit, vehicleType: vehicleEdit.vehicleType ? [vehicleEdit.vehicleType] : undefined } : {}}
          submitter={vehicleReadonly ? false : { searchConfig: { submitText: '保存' }, resetButtonProps: { children: '取消' }, onReset: () => setVehicleModalOpen(false) }}
          onFinish={async (values) => {
            const center = data.find((c) => c.id === values.centerId);
            const vehicleType = Array.isArray(values.vehicleType) ? values.vehicleType[0] : values.vehicleType;
            const saved: CenterVehicle = {
              ...values,
              id: vehicleEdit?.id ?? makeId(),
              centerName: center?.unitName ?? '',
              vehicleType,
              numberOfVehicles: Number(values.numberOfVehicles),
              longitude: Number(values.longitude),
              latitude: Number(values.latitude),
            } as CenterVehicle;
            setVehicleData((prev) => {
              const idx = prev.findIndex((item) => item.id === saved.id);
              if (idx >= 0) { const next = [...prev]; next[idx] = saved; return next; }
              return [...prev, saved];
            });
            message.success('保存成功');
            setVehicleModalOpen(false);
            return true;
          }}
        >
          <Row gutter={16}>
            <Col span={12}>
              <ProFormSelect name="centerId" label="所属中心" rules={[{ required: true, message: '请选择所属中心' }]} options={centerSelectOptions} placeholder="请选择所属中心" />
            </Col>
            <Col span={12}>
              <ProForm.Item name="vehicleType" label="车辆类型" tooltip="请选择车辆类型后再选择具体型号" rules={[{ required: true, message: '请选择车辆类型' }]}>
                <Cascader options={vehicleTypeOptions} placeholder="请选择车辆类型" />
              </ProForm.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <ProFormDigit name="numberOfVehicles" label="数量" rules={[{ required: true, message: '请输入数量' }]} />
            </Col>
            <Col span={12}>
              <ProFormDigit name="longitude" label="经度" rules={[{ required: true, message: '请输入经度' }]} />
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <ProFormDigit name="latitude" label="纬度" rules={[{ required: true, message: '请输入纬度' }]} />
            </Col>
          </Row>
        </ProForm>
      </Modal>

      {/* Fire Equipment sub-modal */}
      <Modal
        title={fireEquipReadonly ? '查看消防装备' : fireEquipEdit ? '编辑消防装备' : '新增消防装备'}
        open={fireEquipModalOpen}
        onCancel={() => setFireEquipModalOpen(false)}
        width={640}
        footer={null}
        destroyOnClose
        centered
      >
        <ProForm<Record<string, any>>
          form={fireEquipForm}
          layout="vertical"
          disabled={fireEquipReadonly}
          initialValues={fireEquipEdit ? { ...fireEquipEdit, equipmentType: fireEquipEdit.equipmentType ? [fireEquipEdit.equipmentType] : undefined } : {}}
          submitter={fireEquipReadonly ? false : { searchConfig: { submitText: '保存' }, resetButtonProps: { children: '取消' }, onReset: () => setFireEquipModalOpen(false) }}
          onFinish={async (values) => {
            const center = data.find((c) => c.id === values.centerId);
            const equipmentType = Array.isArray(values.equipmentType) ? values.equipmentType[0] : values.equipmentType;
            const saved: CenterFireEquip = {
              ...values,
              id: fireEquipEdit?.id ?? makeId(),
              centerName: center?.unitName ?? '',
              equipmentType,
              longitude: Number(values.longitude),
              latitude: Number(values.latitude),
            } as CenterFireEquip;
            setFireEquipData((prev) => {
              const idx = prev.findIndex((item) => item.id === saved.id);
              if (idx >= 0) { const next = [...prev]; next[idx] = saved; return next; }
              return [...prev, saved];
            });
            message.success('保存成功');
            setFireEquipModalOpen(false);
            return true;
          }}
        >
          <Row gutter={16}>
            <Col span={12}>
              <ProFormSelect name="centerId" label="所属中心" rules={[{ required: true, message: '请选择所属中心' }]} options={centerSelectOptions} placeholder="请选择所属中心" />
            </Col>
            <Col span={12}>
              <ProForm.Item name="equipmentType" label="装备类型" tooltip="请选择装备类型后再选择具体型号" rules={[{ required: true, message: '请选择装备类型' }]}>
                <Cascader options={fireEquipTypeOptions} placeholder="请选择装备类型" />
              </ProForm.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <ProFormText name="numbers" label="数量" rules={[{ required: true, message: '请输入数量' }]} fieldProps={{ maxLength: 50 }} />
            </Col>
            <Col span={12}>
              <ProFormDigit name="longitude" label="经度" rules={[{ required: true, message: '请输入经度' }]} />
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <ProFormDigit name="latitude" label="纬度" rules={[{ required: true, message: '请输入纬度' }]} />
            </Col>
          </Row>
        </ProForm>
      </Modal>
    </>
  );
};

export default CenterInfoTable;
