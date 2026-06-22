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
import { Button, Cascader, Col, Input, Modal, Row, Select, Space, Table, Tabs } from 'antd';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useStyles } from '@/styles/section.style';
import type { TeamBase, TeamPersonnel, TeamPPE, TeamEquipment } from '../data.d';
import {
  unitTypeOptions,
  businessAreaOptions,
  materialTypeOptions,
  equipmentTypeOptions,
  equipmentTypeLabelMap,
  genId,
  getUnitSelectProps,
  initialPersonnel,
  initialPPE,
  initialEquipments,
} from '../constants';

interface Props {
  isAdmin: boolean;
  teams: TeamBase[];
  onTeamsChange: React.Dispatch<React.SetStateAction<TeamBase[]>>;
}

const BaseTable: React.FC<Props> = ({ isAdmin, teams, onTeamsChange }) => {
  const actionRef = useRef<ActionType | null>(null);
  const [personnelData, setPersonnelData] = useState<TeamPersonnel[]>(initialPersonnel);
  const [ppeData, setPPEData] = useState<TeamPPE[]>(initialPPE);
  const [equipmentData, setEquipmentData] = useState<TeamEquipment[]>(initialEquipments);
  const [modalOpen, setModalOpen] = useState(false);
  const [editData, setEditData] = useState<TeamBase | null>(null);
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

  const filteredTeams = useMemo(() => {
    const { unitName, unitType, businessArea } = filters;
    return teams.filter((item) => {
      if (unitName && !item.unitName.includes(unitName)) return false;
      if (unitType && item.unitType !== unitType) return false;
      if (businessArea && item.businessArea !== businessArea) return false;
      return true;
    });
  }, [teams, filters]);

  const handleDelete = (row: TeamBase) => {
    Modal.confirm({
      title: '确认删除',
      content: `确定删除队伍「${row.unitName}」？`,
      okText: '确认删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: () => {
        onTeamsChange((prev) => prev.filter((d) => d.id !== row.id));
        setPersonnelData((prev) => prev.filter((d) => d.unitId !== row.unitId));
        setPPEData((prev) => prev.filter((d) => d.unitId !== row.unitId));
        setEquipmentData((prev) => prev.filter((d) => d.unitId !== row.unitId));
      },
    });
  };

  const openEdit = (row: TeamBase) => {
    setEditData(row);
    setModalOpen(true);
  };

  const openCreate = () => {
    setEditData(null);
    setModalOpen(true);
  };

  const handleSave = (values: TeamBase) => {
    onTeamsChange((prev) => {
      const idx = prev.findIndex((d) => d.id === values.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = values;
        return next;
      }
      return [...prev, values];
    });
    setModalOpen(false);
  };

  const columns: ProColumns<TeamBase>[] = [
    { title: '队伍名称', dataIndex: 'unitName', width: 180 },
    { title: '队伍类型', dataIndex: 'unitType', width: 100, render: (_, r) => unitTypeOptions.find((o) => o.value === r.unitType)?.label || '-' },
    { title: '业务领域', dataIndex: 'businessArea', width: 120, render: (_, r) => businessAreaOptions.find((o) => o.value === r.businessArea)?.label || '-' },
    { title: '总人数', dataIndex: 'total', width: 80 },
    { title: '所属机构', dataIndex: 'affiliation', width: 150, ellipsis: true },
    { title: '负责人', dataIndex: 'directorName', width: 100 },
    {
      title: '操作',
      width: isAdmin ? 80 : 200,
      fixed: 'right',
      render: (_, r) => (
        <>
          <a onClick={() => openEdit(r)}>查看</a>
          {!isAdmin && (
            <>
              <a style={{ marginLeft: 12 }} onClick={() => openEdit(r)}>编辑</a>
              <a style={{ marginLeft: 12, color: '#ff4d4f' }} onClick={() => handleDelete(r)}>删除</a>
            </>
          )}
        </>
      ),
    },
  ];

  const teamPersonnel = editData ? personnelData.filter((p) => p.unitId === editData.unitId) : [];
  const teamPPE = editData ? ppeData.filter((p) => p.unitId === editData.unitId) : [];
  const teamEquipment = editData ? equipmentData.filter((e) => e.unitId === editData.unitId) : [];

  return (
    <>
      <FilterBar>
        <Row gutter={[12, 8]}>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>队伍名称</div>
            <Input placeholder="请输入" allowClear value={filterValues.unitName ?? ''} onChange={(e) => handleFilterChange('unitName', e.target.value || undefined)} />
          </Col>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>队伍类型</div>
            <Select placeholder="请选择" allowClear style={{ width: '100%' }} value={filterValues.unitType} onChange={(v) => handleFilterChange('unitType', v)} options={unitTypeOptions} />
          </Col>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>业务领域</div>
            <Select placeholder="请选择" allowClear style={{ width: '100%' }} value={filterValues.businessArea} onChange={(v) => handleFilterChange('businessArea', v)} options={businessAreaOptions} />
          </Col>
          <Col span={6} style={{ display: 'flex', alignItems: 'flex-end', paddingTop: 22 }}>
            <Space>
              <Button type="primary" onClick={handleQuery}>查询</Button>
              <Button onClick={handleReset}>重置</Button>
            </Space>
          </Col>
        </Row>
      </FilterBar>

      <ProTable<TeamBase>
        headerTitle="队伍基础信息"
        actionRef={actionRef}
        rowKey="id"
        search={false}
        dataSource={filteredTeams}
        columns={columns}
        toolBarRender={() => (isAdmin ? [] : [<Button key="add" type="primary" onClick={openCreate}>新增队伍</Button>])}
        pagination={{ pageSize: 10, showSizeChanger: true }}
        locale={{ emptyText: '暂无数据' }}
      />

      <BaseFormModal
        open={modalOpen}
        editData={editData}
        personnelData={teamPersonnel}
        ppeData={teamPPE}
        equipmentData={teamEquipment}
        allTeams={teams}
        allPersonnel={personnelData}
        isAdmin={isAdmin}
        onClose={() => setModalOpen(false)}
        onSave={handleSave}
        onPersonnelChange={setPersonnelData}
        onPPEChange={setPPEData}
        onEquipmentChange={setEquipmentData}
      />
    </>
  );
};

/* ── BaseFormModal (main modal with sub-tabs) ── */

const BaseFormModal: React.FC<{
  open: boolean;
  editData: TeamBase | null;
  personnelData: TeamPersonnel[];
  ppeData: TeamPPE[];
  equipmentData: TeamEquipment[];
  allTeams: TeamBase[];
  allPersonnel: TeamPersonnel[];
  isAdmin: boolean;
  onClose: () => void;
  onSave: (data: TeamBase) => void;
  onPersonnelChange: React.Dispatch<React.SetStateAction<TeamPersonnel[]>>;
  onPPEChange: React.Dispatch<React.SetStateAction<TeamPPE[]>>;
  onEquipmentChange: React.Dispatch<React.SetStateAction<TeamEquipment[]>>;
}> = ({ open, editData, personnelData, ppeData, equipmentData, allTeams, allPersonnel, isAdmin, onClose, onSave, onPersonnelChange, onPPEChange, onEquipmentChange }) => {
  const { styles } = useStyles();
  const [form] = ProForm.useForm<TeamBase>();
  const [subTab, setSubTab] = useState('base');
  const [personnelModalOpen, setPersonnelModalOpen] = useState(false);
  const [personnelEdit, setPersonnelEdit] = useState<TeamPersonnel | null>(null);
  const [ppeModalOpen, setPPEModalOpen] = useState(false);
  const [ppeEdit, setPPEEdit] = useState<TeamPPE | null>(null);
  const [equipModalOpen, setEquipModalOpen] = useState(false);
  const [equipEdit, setEquipEdit] = useState<TeamEquipment | null>(null);
  const isEdit = !!editData;

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    setSubTab('base');
  }, [open]);

  useEffect(() => {
    if (editData) form.setFieldsValue(editData);
  }, [editData, form]);

  const handleSave = () => {
    const values = form.getFieldsValue();
    onSave({
      ...values,
      id: editData?.id || genId(),
      directorName: allPersonnel.find((p) => p.personnelId === values.directorId)?.personnelName || '',
    });
  };

  const handlePersonnelDelete = (row: TeamPersonnel) => {
    Modal.confirm({
      title: '确认删除',
      content: `确定删除人员「${row.personnelName}」？`,
      okText: '确认删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: () => onPersonnelChange((prev) => prev.filter((d) => d.id !== row.id)),
    });
  };

  const handlePPEDelete = (row: TeamPPE) => {
    Modal.confirm({
      title: '确认删除',
      content: `确定删除装备「${row.materialName}」？`,
      okText: '确认删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: () => onPPEChange((prev) => prev.filter((d) => d.id !== row.id)),
    });
  };

  const handleEquipDelete = (row: TeamEquipment) => {
    Modal.confirm({
      title: '确认删除',
      content: `确定删除救援装备记录？`,
      okText: '确认删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: () => onEquipmentChange((prev) => prev.filter((d) => d.id !== row.id)),
    });
  };

  const personnelColumns = [
    { title: '姓名', dataIndex: 'personnelName', width: 100 },
    { title: '年龄', dataIndex: 'age', width: 60 },
    { title: '职责', dataIndex: 'duty', ellipsis: true },
    {
      title: '操作',
      width: isAdmin ? 60 : 160,
      render: (_: unknown, r: TeamPersonnel) => (
        <Space>
          <a onClick={() => { setPersonnelEdit(r); setPersonnelModalOpen(true); }}>查看</a>
          {!isAdmin && (
            <>
              <a onClick={() => { setPersonnelEdit(r); setPersonnelModalOpen(true); }}>编辑</a>
              <a style={{ color: '#ff4d4f' }} onClick={() => handlePersonnelDelete(r)}>删除</a>
            </>
          )}
        </Space>
      ),
    },
  ];

  const ppeColumns = [
    { title: '装备名称', dataIndex: 'materialName', width: 150 },
    { title: '装备类型', dataIndex: 'materialType', width: 120, render: (v: string) => materialTypeOptions.find((o) => o.value === v)?.label || '-' },
    { title: '用途', dataIndex: 'materialUse', ellipsis: true },
    { title: '数量', dataIndex: 'numbers', width: 80 },
    {
      title: '操作',
      width: isAdmin ? 60 : 160,
      render: (_: unknown, r: TeamPPE) => (
        <Space>
          <a onClick={() => { setPPEEdit(r); setPPEModalOpen(true); }}>查看</a>
          {!isAdmin && (
            <>
              <a onClick={() => { setPPEEdit(r); setPPEModalOpen(true); }}>编辑</a>
              <a style={{ color: '#ff4d4f' }} onClick={() => handlePPEDelete(r)}>删除</a>
            </>
          )}
        </Space>
      ),
    },
  ];

  const equipColumns = [
    { title: '装备类型', dataIndex: 'equipmentType', width: 150, render: (_: unknown, r: TeamEquipment) => equipmentTypeLabelMap[r.equipmentType] || r.equipmentType },
    { title: '数量', dataIndex: 'numbers', width: 80 },
    {
      title: '操作',
      width: isAdmin ? 60 : 160,
      render: (_: unknown, r: TeamEquipment) => (
        <Space>
          <a onClick={() => { setEquipEdit(r); setEquipModalOpen(true); }}>查看</a>
          {!isAdmin && (
            <>
              <a onClick={() => { setEquipEdit(r); setEquipModalOpen(true); }}>编辑</a>
              <a style={{ color: '#ff4d4f' }} onClick={() => handleEquipDelete(r)}>删除</a>
            </>
          )}
        </Space>
      ),
    },
  ];

  return (
    <Modal title={isEdit ? '编辑队伍基础信息' : '新增队伍基础信息'} open={open} onCancel={onClose} width="95vw" centered
      style={{ maxWidth: 1400 }}
      styles={{ body: { maxHeight: 'calc(100vh - 180px)', overflowY: 'auto', overflowX: 'hidden', paddingTop: 0 } }}
      destroyOnClose
      footer={
        <Space>
          <Button onClick={onClose}>关闭</Button>
          <Button type="primary" onClick={handleSave}>保存并关闭</Button>
        </Space>}>
      <Tabs
        activeKey={subTab}
        onChange={setSubTab}
        tabBarStyle={{ position: 'sticky', top: 0, zIndex: 10, background: '#fff', marginBottom: 0 }}
        items={[
          {
            key: 'base',
            label: '基础信息',
            children: (
              <div style={{ paddingTop: 12, minHeight: 'calc(100vh - 290px)' }}>
                <ProForm<TeamBase>
                  form={form}
                  layout="vertical"
                  disabled={isAdmin}
                  initialValues={editData || { unitType: undefined, businessArea: undefined }}
                  submitter={false}
                >
                  <div className={styles.section}>基本信息</div>
                  <Row gutter={16}>
                    <Col span={12}>
                      <ProFormText name="unitId" label="队伍编号" rules={[{ required: true, message: '请输入队伍编号' }, { max: 36 }]} />
                    </Col>
                    <Col span={12}>
                      <ProFormText name="unitName" label="队伍名称" rules={[{ required: true, message: '请输入队伍名称' }, { max: 100 }]} />
                    </Col>
                    <Col span={12}>
                      <ProFormSelect name="unitType" label="队伍类型" rules={[{ required: true, message: '请选择队伍类型' }]} options={unitTypeOptions} placeholder="请选择队伍类型" />
                    </Col>
                    <Col span={12}>
                      <ProFormSelect name="businessArea" label="业务领域" rules={[{ required: true, message: '请选择业务领域' }]} options={businessAreaOptions} placeholder="请选择业务领域" />
                    </Col>
                    <Col span={12}>
                      <ProFormText name="affiliation" label="所属机构" rules={[{ required: true, message: '请输入所属机构' }, { max: 50 }]} />
                    </Col>
                    <Col span={12}>
                      <ProFormDigit name="total" label="总人数" rules={[{ required: true, message: '请输入总人数' }]} min={0} />
                    </Col>
                  </Row>

                  <div className={styles.section}>位置与负责人</div>
                  <Row gutter={16}>
                    <Col span={24}>
                      <ProFormTextArea name="address" label="地址" rules={[{ required: true, message: '请输入地址' }]} />
                    </Col>
                    <Col span={8}>
                      <ProFormSelect name="directorId" label="负责人" rules={[{ required: true, message: '请选择负责人' }]} showSearch placeholder="请搜索选择负责人" options={allPersonnel.map((p) => ({ value: p.personnelId, label: p.personnelName }))} />
                    </Col>
                    <Col span={8}>
                      <ProFormDigit name="longitude" label="经度" rules={[{ required: true, message: '请输入经度' }]} />
                    </Col>
                    <Col span={8}>
                      <ProFormDigit name="latitude" label="纬度" rules={[{ required: true, message: '请输入纬度' }]} />
                    </Col>
                  </Row>
                </ProForm>
              </div>
            ),
          },
          {
            key: 'personnel',
            label: '队伍人员',
            children: (
              <div style={{ paddingTop: 12, minHeight: 'calc(100vh - 290px)' }}>
                {!isAdmin && (
                  <Button type="primary" size="small" style={{ marginBottom: 12 }} onClick={() => { setPersonnelEdit(null); setPersonnelModalOpen(true); }}>新增人员</Button>
                )}
                <Table<TeamPersonnel>
                  rowKey="id"
                  dataSource={personnelData}
                  columns={personnelColumns}
                  pagination={false}
                  size="small"
                  scroll={{ y: 450 }}
                  locale={{ emptyText: '暂无人员数据' }}
                />
              </div>
            ),
          },
          {
            key: 'ppe',
            label: '个体防护装备',
            children: (
              <div style={{ paddingTop: 12, minHeight: 'calc(100vh - 290px)' }}>
                {!isAdmin && (
                  <Button type="primary" size="small" style={{ marginBottom: 12 }} onClick={() => { setPPEEdit(null); setPPEModalOpen(true); }}>新增装备</Button>
                )}
                <Table<TeamPPE>
                  rowKey="id"
                  dataSource={ppeData}
                  columns={ppeColumns}
                  pagination={false}
                  size="small"
                  scroll={{ y: 450 }}
                  locale={{ emptyText: '暂无装备数据' }}
                />
              </div>
            ),
          },
          {
            key: 'equipment',
            label: '救援装备',
            children: (
              <div style={{ paddingTop: 12, minHeight: 'calc(100vh - 290px)' }}>
                {!isAdmin && (
                  <Button type="primary" size="small" style={{ marginBottom: 12 }} onClick={() => { setEquipEdit(null); setEquipModalOpen(true); }}>新增救援装备</Button>
                )}
                <Table<TeamEquipment>
                  rowKey="id"
                  dataSource={equipmentData}
                  columns={equipColumns}
                  pagination={false}
                  size="small"
                  scroll={{ y: 450 }}
                  locale={{ emptyText: '暂无救援装备数据' }}
                />
              </div>
            ),
          },
        ]}
      />

      <PersonnelFormModal
        open={personnelModalOpen}
        editData={personnelEdit}
        currentUnitId={editData?.unitId}
        allTeams={allTeams}
        allPersonnel={allPersonnel}
        onClose={() => setPersonnelModalOpen(false)}
        onSave={(values) => {
          onPersonnelChange((prev) => {
            const idx = prev.findIndex((d) => d.id === values.id);
            if (idx >= 0) { const next = [...prev]; next[idx] = values; return next; }
            return [...prev, values];
          });
          setPersonnelModalOpen(false);
        }}
      />

      <PPEFormModal
        open={ppeModalOpen}
        editData={ppeEdit}
        currentUnitId={editData?.unitId}
        allTeams={allTeams}
        onClose={() => setPPEModalOpen(false)}
        onSave={(values) => {
          onPPEChange((prev) => {
            const idx = prev.findIndex((d) => d.id === values.id);
            if (idx >= 0) { const next = [...prev]; next[idx] = values; return next; }
            return [...prev, values];
          });
          setPPEModalOpen(false);
        }}
      />

      <EquipmentFormModal
        open={equipModalOpen}
        editData={equipEdit}
        currentUnitId={editData?.unitId}
        allTeams={allTeams}
        onClose={() => setEquipModalOpen(false)}
        onSave={(values) => {
          onEquipmentChange((prev) => {
            const idx = prev.findIndex((d) => d.id === values.id);
            if (idx >= 0) { const next = [...prev]; next[idx] = values; return next; }
            return [...prev, values];
          });
          setEquipModalOpen(false);
        }}
      />
    </Modal>
  );
};

/* ── Sub-modals ── */

const PersonnelFormModal: React.FC<{
  open: boolean;
  editData: TeamPersonnel | null;
  onClose: () => void;
  onSave: (data: TeamPersonnel) => void;
  currentUnitId?: string;
  allTeams: TeamBase[];
  allPersonnel: TeamPersonnel[];
}> = ({ open, editData, onClose, onSave, currentUnitId, allTeams, allPersonnel }) => {
  const [form] = ProForm.useForm<TeamPersonnel>();

  return (
    <Modal title={editData ? '编辑人员' : '新增人员'} open={open} onCancel={onClose} width={640} footer={null} destroyOnClose centered>
      <ProForm<TeamPersonnel>
        form={form}
        layout="vertical"
        initialValues={editData || { unitId: currentUnitId, personnelId: undefined }}
        submitter={{ searchConfig: { submitText: '保存' }, resetButtonProps: { children: '取消' }, onReset: onClose }}
        onFinish={async (values) => {
          onSave({
            ...values,
            id: editData?.id || genId(),
            unitName: allTeams.find((t) => t.unitId === values.unitId)?.unitName || '',
            personnelName: allPersonnel.find((p) => p.personnelId === values.personnelId)?.personnelName || '',
          });
          return true;
        }}
      >
        <Row gutter={16}>
          <Col span={12}>
            <ProFormSelect {...getUnitSelectProps(allTeams)} hidden={!!currentUnitId} />
          </Col>
          <Col span={12}>
            <ProFormSelect name="personnelId" label="人员" rules={[{ required: true, message: '请选择人员' }]} showSearch placeholder="请搜索选择人员" options={allPersonnel.map((p) => ({ value: p.personnelId, label: p.personnelName }))} />
          </Col>
          <Col span={12}>
            <ProFormDigit name="age" label="年龄" rules={[{ required: true, message: '请输入年龄' }]} min={0} max={200} />
          </Col>
          <Col span={24}>
            <ProFormTextArea name="duty" label="职责" rules={[{ required: true, message: '请输入职责内容' }, { max: 500 }]} />
          </Col>
        </Row>
      </ProForm>
    </Modal>
  );
};

const PPEFormModal: React.FC<{
  open: boolean;
  editData: TeamPPE | null;
  onClose: () => void;
  onSave: (data: TeamPPE) => void;
  currentUnitId?: string;
  allTeams: TeamBase[];
}> = ({ open, editData, onClose, onSave, currentUnitId, allTeams }) => {
  const [form] = ProForm.useForm<TeamPPE>();

  return (
    <Modal title={editData ? '编辑个体防护装备' : '新增个体防护装备'} open={open} onCancel={onClose} width={640} footer={null} destroyOnClose centered>
      <ProForm<TeamPPE>
        form={form}
        layout="vertical"
        initialValues={editData || { unitId: currentUnitId, materialType: undefined }}
        submitter={{ searchConfig: { submitText: '保存' }, resetButtonProps: { children: '取消' }, onReset: onClose }}
        onFinish={async (values) => {
          onSave({
            ...values,
            id: editData?.id || genId(),
            unitName: allTeams.find((t) => t.unitId === values.unitId)?.unitName || '',
          });
          return true;
        }}
      >
        <Row gutter={16}>
          <Col span={12}>
            <ProFormSelect {...getUnitSelectProps(allTeams)} hidden={!!currentUnitId} />
          </Col>
          <Col span={12}>
            <ProFormText name="materialName" label="装备名称" rules={[{ required: true, message: '请输入装备名称' }, { max: 100 }]} />
          </Col>
          <Col span={12}>
            <ProFormSelect name="materialType" label="装备类型" rules={[{ required: true, message: '请选择装备类型' }]} options={materialTypeOptions} placeholder="请选择装备类型" />
          </Col>
          <Col span={12}>
            <ProFormText name="materialUse" label="用途" rules={[{ required: true, message: '请输入用途' }, { max: 100 }]} />
          </Col>
          <Col span={12}>
            <ProFormDigit name="numbers" label="数量" rules={[{ required: true, message: '请输入数量' }]} min={0} />
          </Col>
        </Row>
      </ProForm>
    </Modal>
  );
};

const EquipmentFormModal: React.FC<{
  open: boolean;
  editData: TeamEquipment | null;
  onClose: () => void;
  onSave: (data: TeamEquipment) => void;
  currentUnitId?: string;
  allTeams: TeamBase[];
}> = ({ open, editData, onClose, onSave, currentUnitId, allTeams }) => {
  const [form] = ProForm.useForm<TeamEquipment>();

  return (
    <Modal title={editData ? '编辑救援装备' : '新增救援装备'} open={open} onCancel={onClose} width={640} footer={null} destroyOnClose centered>
      <ProForm<TeamEquipment>
        form={form}
        layout="vertical"
        initialValues={editData || { unitId: currentUnitId, equipmentType: undefined }}
        submitter={{ searchConfig: { submitText: '保存' }, resetButtonProps: { children: '取消' }, onReset: onClose }}
        onFinish={async (values) => {
          onSave({
            ...values,
            id: editData?.id || genId(),
            unitName: allTeams.find((t) => t.unitId === values.unitId)?.unitName || '',
            equipmentType: Array.isArray(values.equipmentType) ? (values.equipmentType as string[]).join('/') : String(values.equipmentType),
          });
          return true;
        }}
      >
        <Row gutter={16}>
          <Col span={12}>
            <ProFormSelect {...getUnitSelectProps(allTeams)} hidden={!!currentUnitId} />
          </Col>
          <Col span={12}>
            <ProForm.Item name="equipmentType" label="装备类型" rules={[{ required: true, message: '请选择装备类型' }]}>
              <Cascader options={equipmentTypeOptions} placeholder="请选择装备类型" />
            </ProForm.Item>
          </Col>
          <Col span={12}>
            <ProFormDigit name="numbers" label="数量" rules={[{ required: true, message: '请输入数量' }]} min={0} />
          </Col>
        </Row>
      </ProForm>
    </Modal>
  );
};

export default BaseTable;
