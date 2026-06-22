import { FilterBar } from '@/components';
import type { ActionType, ProColumns } from '@ant-design/pro-components';
import {
  ProForm,
  ProFormDatePicker,
  ProFormDigit,
  ProFormSelect,
  ProFormText,
  ProFormTextArea,
  ProTable,
} from '@ant-design/pro-components';
import { Button, Col, Input, message, Modal, Row, Select, Space } from 'antd';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useStyles } from '@/styles/section.style';
import type { ExpertBase } from '../data.d';
import {
  genderOptions,
  educationOptions,
  titleOptions,
  isPassOptions,
  businessDomainOptions,
  expertiseOptions,
  genderMap,
  titleMap,
  isPassMap,
  businessDomainMap,
  genId,
  initialBases,
} from '../constants';

interface Props {
  isAdmin: boolean;
}

const BaseTable: React.FC<Props> = ({ isAdmin }) => {
  const { styles } = useStyles();
  const actionRef = useRef<ActionType | null>(null);
  const [data, setData] = useState<ExpertBase[]>(initialBases);
  const [modalOpen, setModalOpen] = useState(false);
  const [editRecord, setEditRecord] = useState<ExpertBase | null>(null);
  const [readonly, setReadonly] = useState(false);
  const [baseForm] = ProForm.useForm<ExpertBase>();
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
    const { expertName, businessDomain, affiliation } = filters;
    return data.filter((item) => {
      if (expertName && !item.expertName.includes(expertName)) return false;
      if (businessDomain && item.businessDomain !== businessDomain) return false;
      if (affiliation && !item.affiliation.includes(affiliation)) return false;
      return true;
    });
  }, [data, filters]);

  useEffect(() => {
    if (!modalOpen) return;
    baseForm.resetFields();
  }, [modalOpen]);

  useEffect(() => {
    if (editRecord) baseForm.setFieldsValue(editRecord);
  }, [editRecord, baseForm]);

  const openCreate = () => {
    setEditRecord(null);
    setReadonly(false);
    setModalOpen(true);
  };

  const openEdit = (record: ExpertBase, ro: boolean) => {
    setEditRecord(record);
    setReadonly(ro);
    setModalOpen(true);
  };

  const handleDelete = (record: ExpertBase) => {
    Modal.confirm({
      title: '确认删除',
      content: `确定要删除专家「${record.expertName}」的基础信息吗？`,
      okText: '确认删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: () => {
        setData((prev) => prev.filter((item) => item.id !== record.id));
      },
    });
  };

  const columns: ProColumns<ExpertBase>[] = [
    { title: '姓名', dataIndex: 'expertName', width: 100 },
    { title: '性别', dataIndex: 'gender', width: 60, render: (_, r) => genderMap[r.gender] || '-' },
    { title: '职称', dataIndex: 'title', width: 100, render: (_, r) => titleMap[r.title] || '-' },
    { title: '专业', dataIndex: 'major', width: 120 },
    { title: '联系电话', dataIndex: 'telephone', width: 120 },
    { title: '业务领域', dataIndex: 'businessDomain', width: 120, render: (_, r) => businessDomainMap[r.businessDomain] || '-' },
    { title: '是否持证', dataIndex: 'isPass', width: 80, render: (_, r) => isPassMap[r.isPass] || '-' },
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

  return (
    <>
      <FilterBar>
        <Row gutter={[12, 8]}>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>姓名</div>
            <Input placeholder="请输入" allowClear value={filterValues.expertName ?? ''} onChange={(e) => handleFilterChange('expertName', e.target.value || undefined)} />
          </Col>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>专业领域</div>
            <Select placeholder="请选择" allowClear style={{ width: '100%' }} value={filterValues.businessDomain} onChange={(v) => handleFilterChange('businessDomain', v)} options={businessDomainOptions} />
          </Col>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>所属单位</div>
            <Input placeholder="请输入" allowClear value={filterValues.affiliation ?? ''} onChange={(e) => handleFilterChange('affiliation', e.target.value || undefined)} />
          </Col>
          <Col span={6} style={{ display: 'flex', alignItems: 'flex-end', paddingTop: 22 }}>
            <Space>
              <Button type="primary" onClick={handleQuery}>查询</Button>
              <Button onClick={handleReset}>重置</Button>
            </Space>
          </Col>
        </Row>
      </FilterBar>

      <ProTable<ExpertBase>
        headerTitle="专家基础信息"
        actionRef={actionRef}
        rowKey="id"
        search={false}
        dataSource={filteredData}
        columns={columns}
        toolBarRender={() => isAdmin ? [] : [<Button key="add" type="primary" onClick={openCreate}>新增</Button>]}
        pagination={{ pageSize: 10, showSizeChanger: true }}
        locale={{ emptyText: '暂无数据' }}
      />

      <Modal
        title={readonly ? '查看专家' : editRecord ? '编辑专家' : '新增专家'}
        open={modalOpen}
        onCancel={() => { setModalOpen(false); setEditRecord(null); setReadonly(false); }}
        width={640}
        footer={null}
        destroyOnClose
        centered
        styles={{ body: { maxHeight: 'calc(100vh - 180px)', overflowY: 'auto', overflowX: 'hidden' } }}
      >
        <ProForm<ExpertBase>
          form={baseForm}
          layout="vertical"
          disabled={readonly}
          initialValues={editRecord ?? {}}
          scrollToFirstError
          submitter={
            readonly
              ? false
              : { searchConfig: { submitText: '保存' }, resetButtonProps: { children: '取消' } }
          }
          onFinish={async (values) => {
            const saved: ExpertBase = {
              ...values,
              id: editRecord?.id ?? genId(),
              dateOfBirth: values.dateOfBirth,
              longitude: Number(values.longitude),
              latitude: Number(values.latitude),
            };
            setData((prev) => {
              const idx = prev.findIndex((item) => item.id === saved.id);
              if (idx >= 0) { const next = [...prev]; next[idx] = saved; return next; }
              return [...prev, saved];
            });
            message.success('保存成功');
            setModalOpen(false);
            return true;
          }}
        >
          <div className={styles.section}>基本身份</div>
          <Row gutter={16}>
            <Col span={12}>
              <ProFormText name="expertId" label="专家编号" placeholder="请输入专家编号" rules={[{ required: true, message: '请输入专家编号' }]} fieldProps={{ maxLength: 36 }} />
            </Col>
            <Col span={12}>
              <ProFormText name="expertName" label="专家姓名" placeholder="请输入专家姓名" rules={[{ required: true, message: '请输入专家姓名' }]} fieldProps={{ maxLength: 50 }} />
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <ProFormSelect name="gender" label="性别" placeholder="请选择性别" options={genderOptions} rules={[{ required: true, message: '请选择性别' }]} />
            </Col>
            <Col span={12}>
              <ProFormDatePicker name="dateOfBirth" label="出生日期" rules={[{ required: true, message: '请选择出生日期' }]} />
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <ProFormSelect name="education" label="学历" placeholder="请选择学历" options={educationOptions} rules={[{ required: true, message: '请选择学历' }]} />
            </Col>
            <Col span={12}>
              <ProFormText name="major" label="专业" placeholder="请输入专业" rules={[{ required: true, message: '请输入专业' }]} fieldProps={{ maxLength: 50 }} />
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <ProFormSelect name="title" label="职称" placeholder="请选择职称" options={titleOptions} rules={[{ required: true, message: '请选择职称' }]} />
            </Col>
          </Row>

          <div className={styles.section}>联系与聘用</div>
          <Row gutter={16}>
            <Col span={12}>
              <ProFormText name="affiliation" label="所属单位" placeholder="请输入所属单位" fieldProps={{ maxLength: 36 }} />
            </Col>
            <Col span={12}>
              <ProFormText name="telephone" label="联系电话" placeholder="11位手机号" rules={[{ required: true, message: '请输入联系电话' }, { pattern: /^1\d{10}$/, message: '请输入正确的11位手机号' }]} fieldProps={{ maxLength: 11 }} />
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <ProFormText name="email" label="邮箱" placeholder="请输入邮箱" rules={[{ required: true, message: '请输入邮箱' }]} fieldProps={{ maxLength: 36 }} />
            </Col>
            <Col span={12}>
              <ProFormSelect name="isPass" label="是否持证" placeholder="请选择" options={isPassOptions} />
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <ProFormSelect name="businessDomain" label="业务领域" placeholder="请选择业务领域" options={businessDomainOptions} rules={[{ required: true, message: '请选择业务领域' }]} tooltip="专家主要从事的应急救援业务方向" />
            </Col>
            <Col span={12}>
              <ProFormSelect name="expertise" label="专业特长" placeholder="请选择专业特长" options={expertiseOptions} tooltip="专家擅长的专业技术领域" />
            </Col>
          </Row>

          <div className={styles.section}>地址位置</div>
          <Row gutter={16}>
            <Col span={24}>
              <ProFormText name="address" label="地址" placeholder="请输入地址" rules={[{ required: true, message: '请输入地址' }]} fieldProps={{ maxLength: 200 }} />
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <ProFormDigit name="longitude" label="经度" placeholder="请输入经度" rules={[{ required: true, message: '请输入经度' }]} fieldProps={{ precision: 6, style: { width: '100%' } }} />
            </Col>
            <Col span={12}>
              <ProFormDigit name="latitude" label="纬度" placeholder="请输入纬度" rules={[{ required: true, message: '请输入纬度' }]} fieldProps={{ precision: 6, style: { width: '100%' } }} />
            </Col>
          </Row>
        </ProForm>
      </Modal>
    </>
  );
};

export default BaseTable;
