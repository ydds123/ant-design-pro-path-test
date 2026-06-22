import { FilterBar, FormModal } from '@/components';
import type { ActionType, ProColumns } from '@ant-design/pro-components';
import {
  ProForm,
  ProFormDatePicker,
  ProFormSelect,
  ProFormTextArea,
  ProTable,
} from '@ant-design/pro-components';
import { Button, Col, Modal, Row, Select, Space } from 'antd';
import dayjs from 'dayjs';
import { useCallback, useMemo, useRef, useState } from 'react';
import type { TeamTraining, TeamBase } from '../data.d';
import { genId, getUnitSelectProps, initialTrainings } from '../constants';

interface Props {
  isAdmin: boolean;
  teams: TeamBase[];
}

const TrainingTable: React.FC<Props> = ({ isAdmin, teams }) => {
  const actionRef = useRef<ActionType | null>(null);
  const [data, setData] = useState<TeamTraining[]>(initialTrainings);
  const [modalOpen, setModalOpen] = useState(false);
  const [editData, setEditData] = useState<TeamTraining | null>(null);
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

  const handleDelete = (row: TeamTraining) => {
    Modal.confirm({
      title: '确认删除',
      content: `确定删除该训练记录？`,
      okText: '确认删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: () => setData((prev) => prev.filter((d) => d.id !== row.id)),
    });
  };

  const openEdit = (row: TeamTraining) => { setEditData(row); setModalOpen(true); };
  const openCreate = () => { setEditData(null); setModalOpen(true); };

  const handleSave = (values: TeamTraining) => {
    setData((prev) => {
      const idx = prev.findIndex((d) => d.id === values.id);
      if (idx >= 0) { const next = [...prev]; next[idx] = values; return next; }
      return [...prev, values];
    });
    setModalOpen(false);
  };

  const columns: ProColumns<TeamTraining>[] = [
    { title: '所属队伍', dataIndex: 'unitName', width: 150 },
    { title: '训练日期', dataIndex: 'trainingDate', width: 110 },
    { title: '训练内容', dataIndex: 'trainingContent', width: 300, ellipsis: true },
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

      <ProTable<TeamTraining>
        headerTitle="训练记录"
        actionRef={actionRef}
        rowKey="id"
        search={false}
        dataSource={filteredData}
        columns={columns}
        toolBarRender={() => (isAdmin ? [] : [<Button key="add" type="primary" onClick={openCreate}>新增训练记录</Button>])}
        pagination={{ pageSize: 10, showSizeChanger: true }}
        locale={{ emptyText: '暂无数据' }}
      />

      <TrainingFormModal
        open={modalOpen}
        editData={editData}
        teams={teams}
        onClose={() => setModalOpen(false)}
        onSave={handleSave}
      />
    </>
  );
};

const TrainingFormModal: React.FC<{
  open: boolean;
  editData: TeamTraining | null;
  teams: TeamBase[];
  onClose: () => void;
  onSave: (data: TeamTraining) => void;
}> = ({ open, editData, teams, onClose, onSave }) => {
  const [form] = ProForm.useForm<TeamTraining>();

  return (
    <FormModal<TeamTraining>
      title={editData ? '编辑训练记录' : '新增训练记录'}
      open={open}
      editData={editData}
      initialValues={editData ? { ...editData, trainingDate: editData.trainingDate ? dayjs(editData.trainingDate) : undefined } : { unitId: undefined, trainingDate: undefined }}
      form={form}
      onClose={onClose}
      onFinish={async (values) => {
          onSave({
            ...values,
            id: editData?.id || genId(),
            unitName: teams.find((t) => t.unitId === values.unitId)?.unitName || '',
            trainingDate: dayjs(values.trainingDate).format('YYYY-MM-DD'),
          });
          return true;
        }}
    >
      <Row gutter={16}>
        <Col span={12}>
          <ProFormSelect {...getUnitSelectProps(teams)} />
        </Col>
        <Col span={12}>
          <ProFormDatePicker name="trainingDate" label="训练日期" rules={[{ required: true, message: '请选择训练日期' }]} />
        </Col>
        <Col span={24}>
          <ProFormTextArea name="trainingContent" label="训练内容" rules={[{ required: true, message: '请输入训练内容' }]} />
        </Col>
      </Row>
    </FormModal>
  );
};

export default TrainingTable;
