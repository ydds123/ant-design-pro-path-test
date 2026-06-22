import { FilterBar, FormModal } from '@/components';
import type { ProColumns } from '@ant-design/pro-components';
import { ProForm, ProFormDatePicker, ProFormSelect, ProFormText, ProTable } from '@ant-design/pro-components';
import { Button, Col, Input, message, Modal, Row, Select, Space } from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { SupplyInspection } from '../data.d';
import { fmtDate, genId, mockPersonnel, personnelOptions } from '../constants';

interface Props {
  dataList: SupplyInspection[];
  setDataList: React.Dispatch<React.SetStateAction<SupplyInspection[]>>;
  baseOptions: { value: string; label: string }[];
  isAdmin: boolean;
}

const InspectionTable: React.FC<Props> = ({ dataList, setDataList, baseOptions, isAdmin }) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editRecord, setEditRecord] = useState<SupplyInspection | null>(null);
  const [editReadonly, setEditReadonly] = useState(false);
  const [inspForm] = ProForm.useForm<SupplyInspection>();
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
    const { materialName, managerName } = filters;
    return dataList.filter((item) => {
      if (materialName && !item.materialName.includes(materialName)) return false;
      if (managerName && !item.managerName.includes(managerName)) return false;
      return true;
    });
  }, [dataList, filters]);

  useEffect(() => { if (!modalOpen) return; inspForm.resetFields(); }, [modalOpen]);
  useEffect(() => { if (editRecord) inspForm.setFieldsValue(editRecord); }, [editRecord, inspForm]);

  const openCreate = () => { setEditRecord(null); setEditReadonly(false); setModalOpen(true); };
  const openView = (record: SupplyInspection) => { setEditRecord(record); setEditReadonly(true); setModalOpen(true); };
  const openEdit = (record: SupplyInspection) => { setEditRecord(record); setEditReadonly(false); setModalOpen(true); };

  const handleDelete = (record: SupplyInspection) => {
    Modal.confirm({
      title: '确认删除', content: `删除物资「${record.materialName}」的检验检定记录？`,
      okText: '确认删除', okType: 'danger', cancelText: '取消',
      onOk: () => setDataList((prev) => prev.filter((item) => item.id !== record.id)),
    });
  };

  const columns: ProColumns<SupplyInspection>[] = [
    { title: '物资名称', dataIndex: 'materialName', width: 160, ellipsis: true },
    { title: '检定负责人', dataIndex: 'managerName', width: 100 },
    { title: '检定日期', dataIndex: 'verificationDate', width: 110 },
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
          <Col span={6}><div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>检定负责人</div><Input placeholder="请输入" allowClear value={filterValues.managerName ?? ''} onChange={(e) => handleFilterChange('managerName', e.target.value || undefined)} /></Col>
          <Col span={6} style={{ display: 'flex', alignItems: 'flex-end', paddingTop: 22 }}><Space><Button type="primary" onClick={handleQuery}>查询</Button><Button onClick={handleReset}>重置</Button></Space></Col>
        </Row>
      </FilterBar>

      <ProTable<SupplyInspection>
        headerTitle="检验检定记录" rowKey="id" search={false}
        dataSource={filteredData} columns={columns}
        toolBarRender={() => isAdmin ? [] : [<Button key="add" type="primary" onClick={openCreate}>新增记录</Button>]}
        pagination={{ pageSize: 10, showSizeChanger: true }} locale={{ emptyText: '暂无数据' }}
      />

      <FormModal<SupplyInspection>
        title={editReadonly ? '查看检验记录' : editRecord ? '编辑检验记录' : '新增检验记录'}
        open={modalOpen}
        readonly={editReadonly}
        editData={editRecord}
        form={inspForm}
        onClose={() => { setModalOpen(false); setEditRecord(null); }}
        onFinish={async (values) => {
            const selectedPerson = mockPersonnel.find((p) => p.id === values.manageUserId);
            const record: SupplyInspection = {
              ...(editRecord || { id: genId() }), ...values,
              managerName: selectedPerson?.personName || '',
              verificationDate: fmtDate(values.verificationDate),
            };
            if (editRecord) setDataList((prev) => prev.map((item) => (item.id === record.id ? record : item)));
            else setDataList((prev) => [...prev, record]);
            message.success('保存成功'); setModalOpen(false); return true;
          }}
      >
        <ProFormSelect name="materialId" label="关联物资" rules={[{ required: true, message: '请选择关联物资' }]} options={baseOptions} showSearch placeholder="请搜索选择物资" />
        <ProFormSelect name="manageUserId" label="检定负责人" rules={[{ required: true, message: '请选择检定负责人' }]} options={personnelOptions} showSearch placeholder="请选择检定负责人" />
        <ProFormDatePicker name="verificationDate" label="检定日期" rules={[{ required: true, message: '请选择检定日期' }]} />
        <ProFormText name="files" label="附件路径" placeholder="附件路径" fieldProps={{ maxLength: 200 }} />
      </FormModal>
    </>
  );
};

export default InspectionTable;
