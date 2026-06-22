import { FilterBar, FormModal } from '@/components';
import type { ActionType, ProColumns } from '@ant-design/pro-components';
import {
  ProForm,
  ProFormDatePicker,
  ProFormSelect,
  ProFormTextArea,
  ProTable,
} from '@ant-design/pro-components';
import { Button, Col, Input, message, Modal, Row, Space } from 'antd';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ExpertParticipation } from '../data.d';
import {
  mockExperts,
  expertOptions,
  genId,
  initialParticipations,
} from '../constants';

interface Props {
  isAdmin: boolean;
}

const ParticipationTable: React.FC<Props> = ({ isAdmin }) => {
  const actionRef = useRef<ActionType | null>(null);
  const [data, setData] = useState<ExpertParticipation[]>(initialParticipations);
  const [modalOpen, setModalOpen] = useState(false);
  const [editRecord, setEditRecord] = useState<ExpertParticipation | null>(null);
  const [readonly, setReadonly] = useState(false);
  const [participationForm] = ProForm.useForm<ExpertParticipation>();

  useEffect(() => {
    if (!modalOpen) return;
    participationForm.resetFields();
  }, [modalOpen]);

  useEffect(() => {
    if (editRecord) participationForm.setFieldsValue(editRecord);
  }, [editRecord, participationForm]);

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
    const { expertName, content } = filters;
    return data.filter((item) => {
      if (expertName && !item.expertName.some((n) => n.includes(expertName))) return false;
      if (content && !item.content.includes(content)) return false;
      return true;
    });
  }, [data, filters]);

  const openCreate = () => {
    setEditRecord(null);
    setReadonly(false);
    setModalOpen(true);
  };

  const openEdit = (record: ExpertParticipation, ro: boolean) => {
    setEditRecord(record);
    setReadonly(ro);
    setModalOpen(true);
  };

  const handleDelete = (record: ExpertParticipation) => {
    Modal.confirm({
      title: '确认删除',
      content: `确定要删除专家「${record.expertName}」的参与救援调查记录吗？`,
      okText: '确认删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: () => {
        setData((prev) => prev.filter((item) => item.id !== record.id));
      },
    });
  };

  const columns: ProColumns<ExpertParticipation>[] = [
    { title: '专家姓名', dataIndex: 'expertName', width: 100, render: (_, r) => r.expertName.join(', ') },
    { title: '执行日期', dataIndex: 'execDate', width: 110 },
    { title: '执行内容', dataIndex: 'content', width: 300, ellipsis: true },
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
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>专家姓名</div>
            <Input placeholder="请输入" allowClear value={filterValues.expertName ?? ''} onChange={(e) => handleFilterChange('expertName', e.target.value || undefined)} />
          </Col>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>执行内容</div>
            <Input placeholder="请输入" allowClear value={filterValues.content ?? ''} onChange={(e) => handleFilterChange('content', e.target.value || undefined)} />
          </Col>
          <Col span={6} style={{ display: 'flex', alignItems: 'flex-end', paddingTop: 22 }}>
            <Space>
              <Button type="primary" onClick={handleQuery}>查询</Button>
              <Button onClick={handleReset}>重置</Button>
            </Space>
          </Col>
        </Row>
      </FilterBar>

      <ProTable<ExpertParticipation>
        headerTitle="参与救援调查记录"
        actionRef={actionRef}
        rowKey="id"
        search={false}
        dataSource={filteredData}
        columns={columns}
        toolBarRender={() => isAdmin ? [] : [<Button key="add" type="primary" onClick={openCreate}>新增</Button>]}
        pagination={{ pageSize: 10, showSizeChanger: true }}
        locale={{ emptyText: '暂无数据' }}
      />

      <FormModal<ExpertParticipation>
        title={readonly ? '查看参与记录' : editRecord ? '编辑参与记录' : '新增参与记录'}
        open={modalOpen}
        readonly={readonly}
        editData={editRecord}
        form={participationForm}
        onClose={() => { setModalOpen(false); setEditRecord(null); setReadonly(false); }}
        onFinish={async (values) => {
            const names = values.expertId.map(
              (id: string) => mockExperts.find((e) => e.expertId === id)?.expertName ?? id,
            );
            const saved: ExpertParticipation = {
              id: editRecord?.id ?? genId(),
              expertId: values.expertId,
              expertName: names,
              execDate: values.execDate,
              content: values.content,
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
        <Row gutter={16}>
          <Col span={12}>
            <ProFormSelect name="expertId" label="专家" placeholder="请选择专家" options={expertOptions} mode="multiple" rules={[{ required: true, message: '请选择专家' }]} />
          </Col>
          <Col span={12}>
            <ProFormDatePicker name="execDate" label="执行日期" rules={[{ required: true, message: '请选择执行日期' }]} />
          </Col>
        </Row>
        <Row gutter={16}>
          <Col span={24}>
            <ProFormTextArea name="content" label="执行内容" placeholder="请输入执行内容" rules={[{ required: true, message: '请输入执行内容' }]} />
          </Col>
        </Row>
      </FormModal>
    </>
  );
};

export default ParticipationTable;
