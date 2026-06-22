import { FilterBar, FormModal } from '@/components';
import type { ProColumns } from '@ant-design/pro-components';
import { ProForm, ProFormDatePicker, ProFormSelect, ProFormTextArea, ProTable } from '@ant-design/pro-components';
import { Button, Col, Input, message, Modal, Row, Select, Space } from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { SupplyAvailability } from '../data.d';
import { availabilityMap, availabilityOptions, fmtDate, genId } from '../constants';

interface Props {
  dataList: SupplyAvailability[];
  setDataList: React.Dispatch<React.SetStateAction<SupplyAvailability[]>>;
  baseOptions: { value: string; label: string }[];
  isAdmin: boolean;
}

const AvailabilityTable: React.FC<Props> = ({ dataList, setDataList, baseOptions, isAdmin }) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editRecord, setEditRecord] = useState<SupplyAvailability | null>(null);
  const [editReadonly, setEditReadonly] = useState(false);
  const [availForm] = ProForm.useForm<SupplyAvailability>();
  const [filterValues, setFilterValues] = useState<Record<string, any>>({});
  const [filters, setFilters] = useState<Record<string, any>>({});

  const handleFilterChange = useCallback((key: string, value: any) => {
    setFilterValues((prev) => ({ ...prev, [key]: value }));
  }, []);

  const handleQuery = useCallback(() => {
    const clean: Record<string, any> = {};
    Object.entries(filterValues).forEach(([k, v]) => { if (v !== undefined && v !== '') clean[k] = v; });
    setFilters(clean);
  }, [filterValues]);

  const handleReset = useCallback(() => { setFilterValues({}); setFilters({}); }, []);

  const filteredData = useMemo(() => {
    const { materialName, materialAvailability } = filters;
    return dataList.filter((item) => {
      if (materialName && !item.materialName.includes(materialName)) return false;
      if (materialAvailability && item.materialAvailability !== materialAvailability) return false;
      return true;
    });
  }, [dataList, filters]);

  useEffect(() => { if (!modalOpen) return; availForm.resetFields(); }, [modalOpen]);
  useEffect(() => { if (editRecord) availForm.setFieldsValue(editRecord); }, [editRecord, availForm]);

  const openCreate = () => { setEditRecord(null); setEditReadonly(false); setModalOpen(true); };
  const openView = (record: SupplyAvailability) => { setEditRecord(record); setEditReadonly(true); setModalOpen(true); };
  const openEdit = (record: SupplyAvailability) => { setEditRecord(record); setEditReadonly(false); setModalOpen(true); };

  const handleDelete = (record: SupplyAvailability) => {
    Modal.confirm({
      title: '确认删除', content: `删除物资「${record.materialName}」的可用性评估记录？`,
      okText: '确认删除', okType: 'danger', cancelText: '取消',
      onOk: () => setDataList((prev) => prev.filter((item) => item.id !== record.id)),
    });
  };

  const columns: ProColumns<SupplyAvailability>[] = [
    { title: '物资名称', dataIndex: 'materialName', width: 160, ellipsis: true },
    { title: '评估日期', dataIndex: 'evaluationDate', width: 110 },
    { title: '可用性', dataIndex: 'materialAvailability', width: 100, render: (_, r) => availabilityMap[r.materialAvailability] || '-' },
    { title: '评估意见', dataIndex: 'evaluationComments', width: 200, ellipsis: true },
    {
      title: '操作', width: isAdmin ? 80 : 200, fixed: 'right',
      render: (_, r) => (
        <Space size="small">
          <a onClick={() => openView(r)}>查看</a>
          {!isAdmin && (<><a onClick={() => openEdit(r)}>编辑</a><a style={{ color: '#ff4d4f' }} onClick={() => handleDelete(r)}>删除</a></>)}
        </Space>
      ),
    },
  ];

  return (
    <>
      <FilterBar>
        <Row gutter={[12, 8]}>
          <Col span={6}><div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>物资名称</div><Input placeholder="请输入" allowClear value={filterValues.materialName ?? ''} onChange={(e) => handleFilterChange('materialName', e.target.value || undefined)} /></Col>
          <Col span={6}><div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>可用性</div><Select placeholder="请选择" allowClear style={{ width: '100%' }} value={filterValues.materialAvailability} onChange={(v) => handleFilterChange('materialAvailability', v)} options={availabilityOptions} /></Col>
          <Col span={6} style={{ display: 'flex', alignItems: 'flex-end', paddingTop: 22 }}><Space><Button type="primary" onClick={handleQuery}>查询</Button><Button onClick={handleReset}>重置</Button></Space></Col>
        </Row>
      </FilterBar>

      <ProTable<SupplyAvailability>
        headerTitle="可用性评估记录" rowKey="id" search={false}
        dataSource={filteredData} columns={columns}
        toolBarRender={() => isAdmin ? [] : [<Button key="add" type="primary" onClick={openCreate}>新增记录</Button>]}
        pagination={{ pageSize: 10, showSizeChanger: true }} locale={{ emptyText: '暂无数据' }}
      />

      <FormModal<SupplyAvailability>
        title={editReadonly ? '查看可用性评估' : editRecord ? '编辑可用性评估' : '新增可用性评估'}
        open={modalOpen}
        readonly={editReadonly}
        editData={editRecord}
        form={availForm}
        onClose={() => { setModalOpen(false); setEditRecord(null); }}
        onFinish={async (values) => {
            const record: SupplyAvailability = {
              ...(editRecord || { id: genId() }), ...values,
              evaluationDate: fmtDate(values.evaluationDate),
            };
            if (editRecord) setDataList((prev) => prev.map((item) => (item.id === record.id ? record : item)));
            else setDataList((prev) => [...prev, record]);
            message.success('保存成功'); setModalOpen(false); return true;
          }}
      >
        <ProFormSelect name="materialId" label="关联物资" rules={[{ required: true, message: '请选择关联物资' }]} options={baseOptions} showSearch placeholder="请搜索选择物资" />
        <ProFormDatePicker name="evaluationDate" label="评估日期" rules={[{ required: true, message: '请选择评估日期' }]} />
        <ProFormTextArea name="evaluationComments" label="评估意见" fieldProps={{ maxLength: 300, rows: 3 }} colProps={{ span: 24 }} />
        <ProFormSelect name="materialAvailability" label="可用性" rules={[{ required: true, message: '请选择可用性' }]} options={availabilityOptions} />
      </FormModal>
    </>
  );
};

export default AvailabilityTable;
