import { FilterBar } from '@/components';
import type { ProColumns } from '@ant-design/pro-components';
import {
  ProForm,
  ProFormDatePicker,
  ProFormDependency,
  ProFormDigit,
  ProFormSelect,
  ProFormText,
  ProFormTextArea,
  ProTable,
} from '@ant-design/pro-components';
import { Button, Col, Input, message, Modal, Row, Select, Space } from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useStyles } from '@/styles/section.style';
import type { SupplyBase } from '../data.d';
import {
  emergencyFunctionOptions,
  fmtDate,
  genId,
  isOptions,
  materialcentralizedMap,
  materialcentralizedOptions,
  materialStatusMap,
  materialStatusOptions,
  mockPersonnel,
  personnelOptions,
} from '../constants';

interface Props {
  dataList: SupplyBase[];
  setDataList: React.Dispatch<React.SetStateAction<SupplyBase[]>>;
  isAdmin: boolean;
}

const BaseTable: React.FC<Props> = ({ dataList, setDataList, isAdmin }) => {
  const { styles } = useStyles();
  const [modalOpen, setModalOpen] = useState(false);
  const [editRecord, setEditRecord] = useState<SupplyBase | null>(null);
  const [editReadonly, setEditReadonly] = useState(false);
  const [baseForm] = ProForm.useForm<SupplyBase>();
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
    const { materialName, materialType, materialcentralized, materialStatus } = filters;
    return dataList.filter((item) => {
      if (materialName && !item.materialName.includes(materialName)) return false;
      if (materialType && !item.materialType.includes(materialType)) return false;
      if (materialcentralized && item.materialcentralized !== materialcentralized) return false;
      if (materialStatus && item.materialStatus !== materialStatus) return false;
      return true;
    });
  }, [dataList, filters]);

  useEffect(() => { if (!modalOpen) return; baseForm.resetFields(); }, [modalOpen]);
  useEffect(() => { if (editRecord) baseForm.setFieldsValue(editRecord); }, [editRecord, baseForm]);

  const openCreate = () => { setEditRecord(null); setEditReadonly(false); setModalOpen(true); };
  const openView = (record: SupplyBase) => { setEditRecord(record); setEditReadonly(true); setModalOpen(true); };
  const openEdit = (record: SupplyBase) => { setEditRecord(record); setEditReadonly(false); setModalOpen(true); };

  const handleDelete = (record: SupplyBase) => {
    Modal.confirm({
      title: '确认删除',
      content: `删除物资「${record.materialName}」？`,
      okText: '确认删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: () => setDataList((prev) => prev.filter((item) => item.id !== record.id)),
    });
  };

  const columns: ProColumns<SupplyBase>[] = [
    { title: '物资名称', dataIndex: 'materialName', width: 180, ellipsis: true },
    { title: '物资分类', dataIndex: 'materialType', width: 120 },
    { title: '物资型号', dataIndex: 'materialModel', width: 120 },
    { title: '数量', dataIndex: 'number', width: 80 },
    { title: '物资归口', dataIndex: 'materialcentralized', width: 80, render: (_, r) => materialcentralizedMap[r.materialcentralized] || '-' },
    { title: '物资状态', dataIndex: 'materialStatus', width: 80, render: (_, r) => materialStatusMap[r.materialStatus] || '-' },
    { title: '存放位置', dataIndex: 'address', width: 180, ellipsis: true },
    { title: '配备日期', dataIndex: 'equipmentDate', width: 110 },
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
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>物资名称</div>
            <Input placeholder="请输入" allowClear value={filterValues.materialName ?? ''} onChange={(e) => handleFilterChange('materialName', e.target.value || undefined)} />
          </Col>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>物资分类</div>
            <Input placeholder="请输入" allowClear value={filterValues.materialType ?? ''} onChange={(e) => handleFilterChange('materialType', e.target.value || undefined)} />
          </Col>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>物资归口</div>
            <Select placeholder="请选择" allowClear style={{ width: '100%' }} value={filterValues.materialcentralized} onChange={(v) => handleFilterChange('materialcentralized', v)} options={materialcentralizedOptions} />
          </Col>
          <Col span={6} style={{ display: 'flex', alignItems: 'flex-end', paddingTop: 22 }}>
            <Space><Button type="primary" onClick={handleQuery}>查询</Button><Button onClick={handleReset}>重置</Button></Space>
          </Col>
        </Row>
        <Row gutter={[12, 8]} style={{ marginTop: 8 }}>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>物资状态</div>
            <Select placeholder="请选择" allowClear style={{ width: '100%' }} value={filterValues.materialStatus} onChange={(v) => handleFilterChange('materialStatus', v)} options={materialStatusOptions} />
          </Col>
        </Row>
      </FilterBar>

      <ProTable<SupplyBase>
        headerTitle="物资基础信息"
        rowKey="id"
        search={false}
        dataSource={filteredData}
        columns={columns}
        toolBarRender={() => isAdmin ? [] : [<Button key="add" type="primary" onClick={openCreate}>新增物资</Button>]}
        pagination={{ pageSize: 10, showSizeChanger: true }}
        locale={{ emptyText: '暂无数据' }}
      />

      <Modal
        title={editReadonly ? '查看物资' : editRecord ? '编辑物资' : '新增物资'}
        open={modalOpen}
        onCancel={() => { setModalOpen(false); setEditRecord(null); }}
        width={640} footer={null} destroyOnClose centered
        styles={{ body: { maxHeight: 'calc(100vh - 180px)', overflowY: 'auto', overflowX: 'hidden' } }}
      >
        <ProForm<SupplyBase>
          form={baseForm} layout="vertical" disabled={editReadonly}
          initialValues={editRecord || {}} scrollToFirstError
          submitter={editReadonly
            ? false
            : { searchConfig: { submitText: '保存' }, resetButtonProps: { children: '取消' }, onReset: () => setModalOpen(false) }}
          onFinish={async (values) => {
            const selectedPerson = mockPersonnel.find((p) => p.id === values.directorId);
            const record: SupplyBase = {
              ...(editRecord || { id: genId() }), ...values,
              directorName: selectedPerson?.personName || '',
              emergencyFunction: values.emergencyFunction || '',
              validityDate: fmtDate(values.validityDate),
              equipmentDate: fmtDate(values.equipmentDate),
              lastVerificationDate: fmtDate(values.lastVerificationDate),
            };
            if (editRecord) setDataList((prev) => prev.map((item) => (item.id === record.id ? record : item)));
            else setDataList((prev) => [...prev, record]);
            message.success('保存成功'); setModalOpen(false); return true;
          }}
        >
          <div className={styles.section}>基本标识</div>
          <Row gutter={16}>
            <Col span={12}><ProFormText name="materialId" label="物资编号" rules={[{ required: true, message: '请输入物资编号' }]} fieldProps={{ maxLength: 36 }} /></Col>
            <Col span={12}><ProFormText name="materialName" label="物资名称" rules={[{ required: true, message: '请输入物资名称' }]} fieldProps={{ maxLength: 50 }} /></Col>
            <Col span={12}><ProFormText name="materialModel" label="物资型号" rules={[{ required: true, message: '请输入物资型号' }]} fieldProps={{ maxLength: 50 }} /></Col>
            <Col span={12}><ProFormText name="materialType" label="物资分类" rules={[{ required: true, message: '请输入物资分类' }]} fieldProps={{ maxLength: 50 }} /></Col>
          </Row>
          <div className={styles.section}>用途与存放</div>
          <Row gutter={16}>
            <Col span={12}><ProFormText name="materialUse" label="物资用途" rules={[{ required: true, message: '请输入物资用途' }]} fieldProps={{ maxLength: 100 }} /></Col>
            <Col span={24}><ProFormTextArea name="storageTransportRequirement" label="储存运输要求" rules={[{ required: true, message: '请输入储存运输要求' }]} fieldProps={{ maxLength: 200, rows: 2 }} /></Col>
            <Col span={12}><ProFormText name="affiliation" label="所属单位" rules={[{ required: true, message: '请输入所属单位' }]} fieldProps={{ maxLength: 50 }} /></Col>
            <Col span={12}><ProFormText name="address" label="存放位置" rules={[{ required: true, message: '请输入存放位置' }]} fieldProps={{ maxLength: 100 }} /></Col>
            <Col span={12}><ProFormDigit name="longitude" label="经度" rules={[{ required: true, message: '请输入经度' }]} fieldProps={{ precision: 6 }} /></Col>
            <Col span={12}><ProFormDigit name="latitude" label="纬度" rules={[{ required: true, message: '请输入纬度' }]} fieldProps={{ precision: 6 }} /></Col>
            <Col span={12}><ProFormDigit name="number" label="数量" rules={[{ required: true, message: '请输入数量' }]} fieldProps={{ precision: 0 }} /></Col>
            <Col span={12}><ProFormSelect name="directorId" label="负责人" rules={[{ required: true, message: '请选择负责人' }]} options={personnelOptions} showSearch /></Col>
            <Col span={12}><ProFormDatePicker name="equipmentDate" label="配备日期" rules={[{ required: true, message: '请选择配备日期' }]} /></Col>
          </Row>
          <div className={styles.section}>归口与功能</div>
          <Row gutter={16}>
            <Col span={12}><ProFormSelect name="materialcentralized" label="物资归口" tooltip="安全类物资与环保类物资的归口管理部门不同" rules={[{ required: true, message: '请选择物资归口' }]} options={materialcentralizedOptions} /></Col>
            <ProFormDependency name={['materialcentralized']}>
              {({ materialcentralized }) => materialcentralized === '2' ? (
                <Col span={12}><ProFormSelect name="emergencyFunction" label="应急功能" rules={[{ required: true, message: '请选择应急功能' }]} options={emergencyFunctionOptions} /></Col>
              ) : null}
            </ProFormDependency>
          </Row>
          <div className={styles.section}>有效期与检定</div>
          <Row gutter={16}>
            <Col span={12}><ProFormSelect name="isValidity" label="是否有有效期" rules={[{ required: true, message: '请选择是否有有效期' }]} options={isOptions} /></Col>
            <Col span={12}><ProFormSelect name="materialStatus" label="物资状态" rules={[{ required: true, message: '请选择物资状态' }]} options={materialStatusOptions} /></Col>
            <ProFormDependency name={['isValidity']}>
              {({ isValidity }) => isValidity === '1' ? <Col span={12}><ProFormDatePicker name="validityDate" label="有效期至" rules={[{ required: true, message: '请选择有效期' }]} /></Col> : null}
            </ProFormDependency>
          </Row>
          <Row gutter={16}>
            <Col span={12}><ProFormSelect name="isCheck" label="是否需要检定" rules={[{ required: true, message: '请选择是否需要检定' }]} options={isOptions} /></Col>
            <ProFormDependency name={['isCheck']}>
              {({ isCheck }) => isCheck === '1' ? (<>
                <Col span={12}><ProFormDatePicker name="lastVerificationDate" label="最近检定日期" rules={[{ required: true, message: '请选择最近检定日期' }]} /></Col>
                <Col span={12}><ProFormDigit name="checkPeriod" label="检定周期" tooltip="单位为月" rules={[{ required: true, message: '请输入检定周期' }]} fieldProps={{ precision: 0, addonAfter: '月' }} /></Col>
              </>) : null}
            </ProFormDependency>
          </Row>
        </ProForm>
      </Modal>
    </>
  );
};

export default BaseTable;
