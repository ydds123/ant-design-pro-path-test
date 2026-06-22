import { FilterBar, FormModal } from '@/components';
import type { ProColumns } from '@ant-design/pro-components';
import { ProForm, ProFormDatePicker, ProFormSelect, ProFormText, ProFormTextArea, ProTable } from '@ant-design/pro-components';
import { Button, Col, Input, message, Modal, Row, Select, Space } from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { SupplyCompleteness } from '../data.d';
import { completenessMap, completenessOptions, fmtDate, genId } from '../constants';

interface Props {
  dataList: SupplyCompleteness[];
  setDataList: React.Dispatch<React.SetStateAction<SupplyCompleteness[]>>;
  baseOptions: { value: string; label: string }[];
  isAdmin: boolean;
}

const CompletenessTable: React.FC<Props> = ({ dataList, setDataList, baseOptions, isAdmin }) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editRecord, setEditRecord] = useState<SupplyCompleteness | null>(null);
  const [editReadonly, setEditReadonly] = useState(false);
  const [compForm] = ProForm.useForm<SupplyCompleteness>();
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
    const { materialName, evaluator, evaluationResults } = filters;
    return dataList.filter((item) => {
      if (materialName && !item.materialName.includes(materialName)) return false;
      if (evaluator && !item.evaluator.includes(evaluator)) return false;
      if (evaluationResults && item.evaluationResults !== evaluationResults) return false;
      return true;
    });
  }, [dataList, filters]);

  useEffect(() => { if (!modalOpen) return; compForm.resetFields(); }, [modalOpen]);
  useEffect(() => { if (editRecord) compForm.setFieldsValue(editRecord); }, [editRecord, compForm]);

  const openCreate = () => { setEditRecord(null); setEditReadonly(false); setModalOpen(true); };
  const openView = (record: SupplyCompleteness) => { setEditRecord(record); setEditReadonly(true); setModalOpen(true); };
  const openEdit = (record: SupplyCompleteness) => { setEditRecord(record); setEditReadonly(false); setModalOpen(true); };

  const handleDelete = (record: SupplyCompleteness) => {
    Modal.confirm({
      title: '确认删除', content: `删除物资「${record.materialName}」的完备性评估记录？`,
      okText: '确认删除', okType: 'danger', cancelText: '取消',
      onOk: () => setDataList((prev) => prev.filter((item) => item.id !== record.id)),
    });
  };

  const columns: ProColumns<SupplyCompleteness>[] = [
    { title: '物资名称', dataIndex: 'materialName', width: 160, ellipsis: true },
    { title: '评估日期', dataIndex: 'evaluationDate', width: 110 },
    { title: '评估人', dataIndex: 'evaluator', width: 100 },
    { title: '评估结果', dataIndex: 'evaluationResults', width: 80, render: (_, r) => completenessMap[r.evaluationResults] || '-' },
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
          <Col span={5}><div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>物资名称</div><Input placeholder="请输入" allowClear value={filterValues.materialName ?? ''} onChange={(e) => handleFilterChange('materialName', e.target.value || undefined)} /></Col>
          <Col span={5}><div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>评估人</div><Input placeholder="请输入" allowClear value={filterValues.evaluator ?? ''} onChange={(e) => handleFilterChange('evaluator', e.target.value || undefined)} /></Col>
          <Col span={5}><div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>评估结果</div><Select placeholder="请选择" allowClear style={{ width: '100%' }} value={filterValues.evaluationResults} onChange={(v) => handleFilterChange('evaluationResults', v)} options={completenessOptions} /></Col>
          <Col span={5} style={{ display: 'flex', alignItems: 'flex-end', paddingTop: 22 }}><Space><Button type="primary" onClick={handleQuery}>查询</Button><Button onClick={handleReset}>重置</Button></Space></Col>
        </Row>
      </FilterBar>

      <ProTable<SupplyCompleteness>
        headerTitle="完备性评估记录" rowKey="id" search={false}
        dataSource={filteredData} columns={columns}
        toolBarRender={() => isAdmin ? [] : [<Button key="add" type="primary" onClick={openCreate}>新增记录</Button>]}
        pagination={{ pageSize: 10, showSizeChanger: true }} locale={{ emptyText: '暂无数据' }}
      />

      <FormModal<SupplyCompleteness>
        title={editReadonly ? '查看完备性评估' : editRecord ? '编辑完备性评估' : '新增完备性评估'}
        open={modalOpen}
        readonly={editReadonly}
        editData={editRecord}
        form={compForm}
        onClose={() => { setModalOpen(false); setEditRecord(null); }}
        onFinish={async (values) => {
            const record: SupplyCompleteness = {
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
        <ProFormText name="evaluator" label="评估人" rules={[{ required: true, message: '请输入评估人' }]} fieldProps={{ maxLength: 50 }} />
        <ProFormTextArea name="evaluationComments" label="评估意见" fieldProps={{ maxLength: 500, rows: 3 }} colProps={{ span: 24 }} />
        <ProFormTextArea name="suggestion" label="改进建议" fieldProps={{ maxLength: 500, rows: 3 }} colProps={{ span: 24 }} />
        <ProFormSelect name="evaluationResults" label="评估结果" rules={[{ required: true, message: '请选择评估结果' }]} options={completenessOptions} />
      </FormModal>
    </>
  );
};

export default CompletenessTable;
