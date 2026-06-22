import { PageContainer } from '@ant-design/pro-components';
import type { ProColumns } from '@ant-design/pro-components';
import { CommonTable } from '@/components';
import { Button, Col, Popconfirm, Row, Select, Space, Tag } from 'antd';
import { useCallback, useMemo, useState } from 'react';
import { history } from '@umijs/max';
import { mockContractors, mockEvaluations, type CreditEvaluation } from '../data';

const basisTypeLabel: Record<number, string> = { 1: '安全表现', 2: '安全业绩' };

export default function CreditEvaluationListPage() {
  const [filterValues, setFilterValues] = useState<Record<string, any>>({});
  const [filters, setFilters] = useState<Record<string, any>>({});
  const [contractors] = useState(mockContractors);
  const [evaluationItems, setEvaluationItems] = useState<CreditEvaluation[]>(mockEvaluations);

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

  const dataSource = useMemo(
    () => filters.contractorId
      ? evaluationItems.filter((e) => e.contractorId === filters.contractorId)
      : evaluationItems,
    [evaluationItems, filters.contractorId],
  );

  const handleDelete = (id: string) => {
    setEvaluationItems((prev) => prev.filter((item) => item.id !== id));
  };

  const columns: ProColumns<CreditEvaluation>[] = [
    { title: '承包商单位', dataIndex: 'contractorName', width: 160 },
    { title: '评价日期', dataIndex: 'evaluationDate', width: 120 },
    {
      title: '依据类型',
      dataIndex: 'basisType',
      width: 120,
      render: (_, r) => <Tag>{basisTypeLabel[r.basisType]}</Tag>,
    },
    {
      title: '评价得分',
      dataIndex: 'totalScore',
      width: 100,
      render: (_, r) => (
        <span style={{ color: r.totalScore >= 80 ? '#52c41a' : r.totalScore >= 60 ? '#faad14' : '#ff4d4f', fontWeight: 600 }}>
          {r.totalScore}
        </span>
      ),
    },
    {
      title: '黑名单状态',
      dataIndex: 'inBlacklist',
      width: 110,
      render: (_, r) =>
        r.inBlacklist ? <Tag color="red">已列入</Tag> : <Tag color="default">正常</Tag>,
    },
    {
      title: '黑名单原因',
      dataIndex: 'blacklistReason',
      ellipsis: true,
      render: (_, r) => r.blacklistReason || '-',
    },
    {
      title: '操作',
      width: 160,
      render: (_, r) => (
        <>
          <Button type="link" size="small" onClick={() => history.push(`/contractor/credit-evaluation/${r.id}`)}>
            查看详情
          </Button>
          <Popconfirm title="确认删除？" onConfirm={() => handleDelete(r.id)}>
            <Button type="link" danger size="small">删除</Button>
          </Popconfirm>
        </>
      ),
    },
  ];

  return (
    <PageContainer header={{ title: '诚信评价记录' }}>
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
              value={filterValues.contractorId}
              onChange={(v) => handleFilterChange('contractorId', v)}
              options={contractors.map((c) => ({ label: c.name, value: c.id }))}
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

      <CommonTable<CreditEvaluation>
        rowKey="id"
        dataSource={dataSource}
        columns={columns}
        search={false}
        options={false}
        pagination={{ pageSize: 10 }}
        scroll={{ x: 900 }}
        locale={{ emptyText: '暂无评价记录，请发起新评价' }}
        toolBarRender={() => [
          <Button
            key="create"
            type="primary"
            onClick={() => history.push(`/contractor/credit-evaluation/create?contractorId=${filters.contractorId || mockContractors[0].id}`)}
          >
            发起评价
          </Button>,
        ]}
      />
    </PageContainer>
  );
}
