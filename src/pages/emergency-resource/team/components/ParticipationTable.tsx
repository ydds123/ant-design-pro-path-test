import { FilterBar, FormModal } from '@/components';
import type { ActionType, ProColumns } from '@ant-design/pro-components';
import {
  ProForm,
  ProFormDatePicker,
  ProFormSelect,
  ProFormText,
  ProTable,
} from '@ant-design/pro-components';
import { Button, Col, Modal, Row, Select, Space } from 'antd';
import dayjs from 'dayjs';
import { useCallback, useMemo, useRef, useState } from 'react';
import type { TeamParticipation, TeamBase } from '../data.d';
import { genId, getUnitSelectProps, initialParticipations } from '../constants';

interface Props {
  isAdmin: boolean;
  teams: TeamBase[];
}

const ParticipationTable: React.FC<Props> = ({ isAdmin, teams }) => {
  const actionRef = useRef<ActionType | null>(null);
  const [data, setData] = useState<TeamParticipation[]>(initialParticipations);
  const [modalOpen, setModalOpen] = useState(false);
  const [editData, setEditData] = useState<TeamParticipation | null>(null);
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
    const { unitId } = filters;
    return data.filter((item) => {
      if (unitId && item.unitId !== unitId) return false;
      return true;
    });
  }, [data, filters]);

  const teamOptions = useMemo(() => teams.map((t) => ({ value: t.unitId, label: t.unitName })), [teams]);

  const handleDelete = (row: TeamParticipation) => {
    Modal.confirm({
      title: '确认删除',
      content: `确定删除该救援记录？`,
      okText: '确认删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: () => setData((prev) => prev.filter((d) => d.id !== row.id)),
    });
  };

  const openEdit = (row: TeamParticipation) => { setEditData(row); setModalOpen(true); };
  const openCreate = () => { setEditData(null); setModalOpen(true); };

  const handleSave = (values: TeamParticipation) => {
    setData((prev) => {
      const idx = prev.findIndex((d) => d.id === values.id);
      if (idx >= 0) { const next = [...prev]; next[idx] = values; return next; }
      return [...prev, values];
    });
    setModalOpen(false);
  };

  const columns: ProColumns<TeamParticipation>[] = [
    { title: '所属队伍', dataIndex: 'unitName', width: 150 },
    { title: '事故名称', dataIndex: 'accidentName', width: 200, ellipsis: true },
    { title: '日期', dataIndex: 'accidentDate', width: 110 },
    { title: '地点', dataIndex: 'location', width: 180, ellipsis: true },
    { title: '直接经济损失', dataIndex: 'directEconomicLoss', width: 120 },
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

  return (
    <>
      <FilterBar>
        <Row gutter={[12, 8]}>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>所属队伍</div>
            <Select placeholder="请选择" allowClear style={{ width: '100%' }} value={filterValues.unitId} onChange={(v) => handleFilterChange('unitId', v)} options={teamOptions} />
          </Col>
          <Col span={6} style={{ display: 'flex', alignItems: 'flex-end', paddingTop: 22 }}>
            <Space>
              <Button type="primary" onClick={handleQuery}>查询</Button>
              <Button onClick={handleReset}>重置</Button>
            </Space>
          </Col>
        </Row>
      </FilterBar>

      <ProTable<TeamParticipation>
        headerTitle="参与救援记录"
        actionRef={actionRef}
        rowKey="id"
        search={false}
        dataSource={filteredData}
        columns={columns}
        toolBarRender={() => (isAdmin ? [] : [<Button key="add" type="primary" onClick={openCreate}>新增救援记录</Button>])}
        pagination={{ pageSize: 10, showSizeChanger: true }}
        locale={{ emptyText: '暂无数据' }}
      />

      <ParticipationFormModal
        open={modalOpen}
        editData={editData}
        teams={teams}
        onClose={() => setModalOpen(false)}
        onSave={handleSave}
      />
    </>
  );
};

const ParticipationFormModal: React.FC<{
  open: boolean;
  editData: TeamParticipation | null;
  teams: TeamBase[];
  onClose: () => void;
  onSave: (data: TeamParticipation) => void;
}> = ({ open, editData, teams, onClose, onSave }) => {
  const [form] = ProForm.useForm<TeamParticipation>();

  return (
    <FormModal<TeamParticipation>
      title={editData ? '编辑救援记录' : '新增救援记录'}
      open={open}
      editData={editData}
      initialValues={editData ? { ...editData, accidentDate: editData.accidentDate ? dayjs(editData.accidentDate) : undefined } : { unitId: undefined, accidentDate: undefined }}
      form={form}
      onClose={onClose}
      onFinish={async (values) => {
          onSave({
            ...values,
            id: editData?.id || genId(),
            unitName: teams.find((t) => t.unitId === values.unitId)?.unitName || '',
            accidentDate: dayjs(values.accidentDate).format('YYYY-MM-DD'),
          });
          return true;
        }}
    >
      <Row gutter={16}>
        <Col span={12}>
          <ProFormSelect {...getUnitSelectProps(teams)} />
        </Col>
        <Col span={12}>
          <ProFormDatePicker name="accidentDate" label="日期" rules={[{ required: true, message: '请选择日期' }]} />
        </Col>
        <Col span={12}>
          <ProFormText name="accidentName" label="事故名称" rules={[{ required: true, message: '请输入事故名称' }, { max: 300 }]} />
        </Col>
        <Col span={12}>
          <ProFormText name="location" label="地点" rules={[{ required: true, message: '请输入地点' }, { max: 500 }]} />
        </Col>
        <Col span={12}>
          <ProFormText name="directEconomicLoss" label="直接经济损失" rules={[{ required: true, message: '请输入直接经济损失' }, { max: 50 }]} />
        </Col>
      </Row>
    </FormModal>
  );
};

export default ParticipationTable;
