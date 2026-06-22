import { FilterBar, FormModal } from '@/components';
import type { ActionType, ProColumns } from '@ant-design/pro-components';
import {
  ProForm,
  ProFormDatePicker,
  ProFormSelect,
  ProFormTextArea,
  ProTable,
} from '@ant-design/pro-components';
import { Button, Col, Input, message, Modal, Row, Select, Space } from 'antd';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ExpertTask } from '../data.d';
import {
  mockExperts,
  expertOptions,
  executionResultOptions,
  executionResultMap,
  genId,
  initialTasks,
} from '../constants';

interface Props {
  isAdmin: boolean;
}

const TaskTable: React.FC<Props> = ({ isAdmin }) => {
  const actionRef = useRef<ActionType | null>(null);
  const [data, setData] = useState<ExpertTask[]>(initialTasks);
  const [modalOpen, setModalOpen] = useState(false);
  const [editRecord, setEditRecord] = useState<ExpertTask | null>(null);
  const [readonly, setReadonly] = useState(false);
  const [taskForm] = ProForm.useForm<ExpertTask>();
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
    const { expertName, executionResult } = filters;
    return data.filter((item) => {
      if (expertName && !item.expertName.some((n) => n.includes(expertName))) return false;
      if (executionResult && item.executionResult !== executionResult) return false;
      return true;
    });
  }, [data, filters]);

  useEffect(() => {
    if (!modalOpen) return;
    taskForm.resetFields();
  }, [modalOpen]);

  useEffect(() => {
    if (editRecord) taskForm.setFieldsValue(editRecord);
  }, [editRecord, taskForm]);

  const openCreate = () => {
    setEditRecord(null);
    setReadonly(false);
    setModalOpen(true);
  };

  const openEdit = (record: ExpertTask, ro: boolean) => {
    setEditRecord(record);
    setReadonly(ro);
    setModalOpen(true);
  };

  const handleDelete = (record: ExpertTask) => {
    Modal.confirm({
      title: '确认删除',
      content: `确定要删除专家「${record.expertName.join(', ')}」的任务执行记录吗？`,
      okText: '确认删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: () => {
        setData((prev) => prev.filter((item) => item.id !== record.id));
      },
    });
  };

  const columns: ProColumns<ExpertTask>[] = [
    { title: '专家姓名', dataIndex: 'expertName', width: 100, render: (_, r) => r.expertName.join(', ') },
    { title: '执行日期', dataIndex: 'execDate', width: 110 },
    { title: '执行结果', dataIndex: 'executionResult', width: 80, render: (_, r) => executionResultMap[r.executionResult] || '-' },
    { title: '执行内容', dataIndex: 'content', width: 250, ellipsis: true },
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
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>执行结果</div>
            <Select placeholder="请选择" allowClear style={{ width: '100%' }} value={filterValues.executionResult} onChange={(v) => handleFilterChange('executionResult', v)} options={executionResultOptions} />
          </Col>
          <Col span={6} style={{ display: 'flex', alignItems: 'flex-end', paddingTop: 22 }}>
            <Space>
              <Button type="primary" onClick={handleQuery}>查询</Button>
              <Button onClick={handleReset}>重置</Button>
            </Space>
          </Col>
        </Row>
      </FilterBar>

      <ProTable<ExpertTask>
        headerTitle="任务执行记录"
        actionRef={actionRef}
        rowKey="id"
        search={false}
        dataSource={filteredData}
        columns={columns}
        toolBarRender={() => isAdmin ? [] : [<Button key="add" type="primary" onClick={openCreate}>新增</Button>]}
        pagination={{ pageSize: 10, showSizeChanger: true }}
        locale={{ emptyText: '暂无数据' }}
      />

      <FormModal<ExpertTask>
        title={readonly ? '查看任务记录' : editRecord ? '编辑任务记录' : '新增任务记录'}
        open={modalOpen}
        readonly={readonly}
        editData={editRecord}
        form={taskForm}
        onClose={() => { setModalOpen(false); setEditRecord(null); setReadonly(false); }}
        onFinish={async (values) => {
            const names = values.expertId.map(
              (id: string) => mockExperts.find((e) => e.expertId === id)?.expertName ?? id,
            );
            const saved: ExpertTask = {
              id: editRecord?.id ?? genId(),
              expertId: values.expertId,
              expertName: names,
              execDate: values.execDate,
              content: values.content,
              executionResult: values.executionResult,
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
          <Col span={12}>
            <ProFormSelect name="executionResult" label="执行结果" placeholder="请选择执行结果" options={executionResultOptions} rules={[{ required: true, message: '请选择执行结果' }]} />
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

export default TaskTable;
