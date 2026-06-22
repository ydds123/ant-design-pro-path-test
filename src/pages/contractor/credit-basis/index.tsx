import { PageContainer } from '@ant-design/pro-components';
import { CommonTable } from '@/components';
import { Button, Col, Input, InputNumber, Popconfirm, Row, Select, Space, Tabs, message } from 'antd';
import { useCallback, useMemo, useState } from 'react';
import {
  mockBehavBasis,
  mockContractors,
  mockPerfBasis,
  type BehavBasisItem,
  type PerfBasisItem,
} from '../data';

export default function CreditBasisPage() {
  const [filterValues, setFilterValues] = useState<Record<string, any>>({});
  const [filters, setFilters] = useState<Record<string, any>>({});
  const [contractors] = useState(mockContractors);
  const [behavItems, setBehavItems] = useState<BehavBasisItem[]>(mockBehavBasis);
  const [perfItems, setPerfItems] = useState<PerfBasisItem[]>(mockPerfBasis);
  const [messageApi, ctx] = message.useMessage();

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

  const filteredBehav = useMemo(
    () => filters.contractorCode
      ? behavItems.filter((i) => i.contractorCode === filters.contractorCode)
      : behavItems,
    [behavItems, filters.contractorCode],
  );
  const filteredPerf = useMemo(
    () => filters.contractorCode
      ? perfItems.filter((i) => i.contractorCode === filters.contractorCode)
      : perfItems,
    [perfItems, filters.contractorCode],
  );

  const addBehav = () => {
    const last = filteredBehav[filteredBehav.length - 1];
    if (last && (!last.content || last.controlScore <= 0)) {
      messageApi.warning('请先完成当前空行的填写');
      return;
    }
    setBehavItems([...behavItems, { id: `bb_${Date.now()}`, contractorCode: filters.contractorCode || mockContractors[0].code, content: '', controlScore: 0 }]);
  };

  const updateBehav = (id: string, field: keyof BehavBasisItem, value: string | number) => {
    setBehavItems(behavItems.map((i) => (i.id === id ? { ...i, [field]: value } : i)));
  };

  const deleteBehav = (id: string) => {
    setBehavItems(behavItems.filter((i) => i.id !== id));
  };

  const addPerf = () => {
    const last = filteredPerf[filteredPerf.length - 1];
    if (last && (!last.project || last.controlScore <= 0)) {
      messageApi.warning('请先完成当前空行的填写');
      return;
    }
    setPerfItems([...perfItems, { id: `pb_${Date.now()}`, contractorCode: filters.contractorCode || mockContractors[0].code, project: '', controlScore: 0, standard: '' }]);
  };

  const updatePerf = (id: string, field: keyof PerfBasisItem, value: string | number) => {
    setPerfItems(perfItems.map((i) => (i.id === id ? { ...i, [field]: value } : i)));
  };

  const deletePerf = (id: string) => {
    setPerfItems(perfItems.filter((i) => i.id !== id));
  };

  const handleSave = () => {
    const hasEmptyBehav = filteredBehav.some((i) => !i.content || i.controlScore <= 0);
    const hasEmptyPerf = filteredPerf.some((i) => !i.project || i.controlScore <= 0);
    if (hasEmptyBehav || hasEmptyPerf) {
      messageApi.error('评价内容/项目不能为空，控制分值必须大于0');
      return;
    }
    messageApi.success('保存成功');
  };

  const behavColumns = [
    {
      title: '承包商单位',
      dataIndex: 'contractorCode',
      width: 140,
      render: (_: string, record: BehavBasisItem) => {
        const c = contractors.find((item) => item.code === record.contractorCode);
        return c?.name || record.contractorCode;
      },
    },
    {
      title: '评价内容',
      dataIndex: 'content',
      width: 300,
      render: (_: string, record: BehavBasisItem) => (
        <Input
          value={record.content}
          onChange={(e) => updateBehav(record.id, 'content', e.target.value)}
          placeholder="请输入评价内容"
        />
      ),
    },
    {
      title: '控制分值',
      dataIndex: 'controlScore',
      width: 140,
      render: (_: number, record: BehavBasisItem) => (
        <InputNumber
          min={1}
          value={record.controlScore}
          onChange={(v) => updateBehav(record.id, 'controlScore', v ?? 0)}
          style={{ width: '100%' }}
        />
      ),
    },
    {
      title: '操作',
      width: 80,
      render: (_: unknown, record: BehavBasisItem) => (
        <Popconfirm title="确认删除？" onConfirm={() => deleteBehav(record.id)}>
          <Button type="link" danger size="small">删除</Button>
        </Popconfirm>
      ),
    },
  ];

  const perfColumns = [
    {
      title: '承包商单位',
      dataIndex: 'contractorCode',
      width: 140,
      render: (_: string, record: PerfBasisItem) => {
        const c = contractors.find((item) => item.code === record.contractorCode);
        return c?.name || record.contractorCode;
      },
    },
    {
      title: '评价项目',
      dataIndex: 'project',
      width: 200,
      render: (_: string, record: PerfBasisItem) => (
        <Input
          value={record.project}
          onChange={(e) => updatePerf(record.id, 'project', e.target.value)}
          placeholder="请输入评价项目"
        />
      ),
    },
    {
      title: '控制分值',
      dataIndex: 'controlScore',
      width: 140,
      render: (_: number, record: PerfBasisItem) => (
        <InputNumber
          min={1}
          value={record.controlScore}
          onChange={(v) => updatePerf(record.id, 'controlScore', v ?? 0)}
          style={{ width: '100%' }}
        />
      ),
    },
    {
      title: '评价标准',
      dataIndex: 'standard',
      width: 300,
      render: (_: string, record: PerfBasisItem) => (
        <Input
          value={record.standard}
          onChange={(e) => updatePerf(record.id, 'standard', e.target.value)}
          placeholder="请输入评价标准"
        />
      ),
    },
    {
      title: '操作',
      width: 80,
      render: (_: unknown, record: PerfBasisItem) => (
        <Popconfirm title="确认删除？" onConfirm={() => deletePerf(record.id)}>
          <Button type="link" danger size="small">删除</Button>
        </Popconfirm>
      ),
    },
  ];

  return (
    <PageContainer header={{ title: '诚信评价依据配置' }}>
      {ctx}
      {/* ── 筛选栏 ── */}
      <div style={{ marginBottom: 16, padding: 16, background: '#fff', borderRadius: 6 }}>
        <Row gutter={[12, 8]}>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>第三方单位</div>
            <Select
              placeholder="全部"
              allowClear
              showSearch
              optionFilterProp="label"
              style={{ width: '100%' }}
              value={filterValues.contractorCode}
              onChange={(v) => handleFilterChange('contractorCode', v)}
              options={contractors.map((c) => ({ label: c.name, value: c.code }))}
            />
          </Col>
          <Col span={6} style={{ display: 'flex', alignItems: 'flex-end', paddingTop: 22 }}>
            <Space>
              <Button type="primary" onClick={handleQuery}>查询</Button>
              <Button onClick={handleReset}>重置</Button>
            </Space>
          </Col>
        </Row>
      </div>

      <Tabs
        items={[
          {
            key: '1',
            label: '安全表现评价依据',
            children: (
              <Space direction="vertical" style={{ width: '100%' }}>
                <CommonTable
                  rowKey="id"
                  dataSource={filteredBehav}
                  columns={behavColumns}
                  search={false}
                  options={false}
                  pagination={{ pageSize: 10 }}
                  scroll={{ x: 700 }}
                  locale={{ emptyText: '暂无安全表现评价依据，点击下方按钮新增' }}
                />
                <Button onClick={addBehav}>+ 新增一行</Button>
              </Space>
            ),
          },
          {
            key: '2',
            label: '安全业绩评价依据',
            children: (
              <Space direction="vertical" style={{ width: '100%' }}>
                <CommonTable
                  rowKey="id"
                  dataSource={filteredPerf}
                  columns={perfColumns}
                  search={false}
                  options={false}
                  pagination={{ pageSize: 10 }}
                  scroll={{ x: 900 }}
                  locale={{ emptyText: '暂无安全业绩评价依据，点击下方按钮新增' }}
                />
                <Button onClick={addPerf}>+ 新增一行</Button>
              </Space>
            ),
          },
        ]}
      />
      <div style={{ marginTop: 24, textAlign: 'right' }}>
        <Button type="primary" onClick={handleSave}>保存</Button>
      </div>
    </PageContainer>
  );
}
