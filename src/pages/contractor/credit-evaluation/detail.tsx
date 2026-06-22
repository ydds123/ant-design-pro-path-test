import { PageContainer } from '@ant-design/pro-components';
import { Button, Descriptions, Table, Tag } from 'antd';
import { useParams } from '@umijs/max';
import { history } from '@umijs/max';
import { mockEvaluationItems, mockEvaluations } from '../data';

const basisTypeLabel: Record<number, string> = { 1: '安全表现', 2: '安全业绩' };

export default function CreditEvaluationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const evaluation = mockEvaluations.find((e) => e.id === id);
  const items = mockEvaluationItems.filter((i) => i.evaluationId === id);

  if (!evaluation) {
    return <PageContainer header={{ title: '评价详情' }}><div>记录不存在</div></PageContainer>;
  }

  const totalControl = items.reduce((s, i) => s + i.controlScore, 0);
  const totalDeduct = items.reduce((s, i) => s + i.deductScore, 0);

  const columns = [
    { title: '评价项目/内容', dataIndex: 'basisContent' },
    { title: '控制分值', dataIndex: 'controlScore', width: 100 },
    {
      title: '扣分分值',
      dataIndex: 'deductScore',
      width: 100,
      render: (v: number) => v > 0 ? <span style={{ color: '#ff4d4f' }}>{v}</span> : <span style={{ color: '#bbb' }}>0</span>,
    },
    {
      title: '扣分事项',
      dataIndex: 'deductReason',
      render: (v: string) => v || <span style={{ color: '#bbb' }}>-</span>,
    },
  ];

  return (
    <PageContainer
      header={{
        title: '诚信评价详情',
        extra: [
          <Button key="back" onClick={() => history.push('/contractor/credit-evaluation')}>返回列表</Button>,
        ],
      }}
    >
      <Descriptions bordered column={3} style={{ marginBottom: 24 }}>
        <Descriptions.Item label="单位名称">{evaluation.contractorName}</Descriptions.Item>
        <Descriptions.Item label="评价日期">{evaluation.evaluationDate}</Descriptions.Item>
        <Descriptions.Item label="依据类型">{basisTypeLabel[evaluation.basisType]}</Descriptions.Item>
        <Descriptions.Item label="本次得分">
          <span style={{
            fontSize: 20,
            fontWeight: 700,
            color: evaluation.totalScore >= 80 ? '#52c41a' : evaluation.totalScore >= 60 ? '#faad14' : '#ff4d4f',
          }}>
            {evaluation.totalScore} 分
          </span>
        </Descriptions.Item>
        <Descriptions.Item label="黑名单状态">
          {evaluation.inBlacklist ? <Tag color="red">已列入黑名单</Tag> : <Tag color="default">正常</Tag>}
        </Descriptions.Item>
        {evaluation.inBlacklist && (
          <Descriptions.Item label="黑名单原因" span={2}>{evaluation.blacklistReason}</Descriptions.Item>
        )}
      </Descriptions>

      <Table
        rowKey="id"
        dataSource={items}
        columns={columns}
        pagination={false}
        size="middle"
        summary={() => (
          <Table.Summary.Row style={{ background: '#fafafa', fontWeight: 600 }}>
            <Table.Summary.Cell index={0}>合计</Table.Summary.Cell>
            <Table.Summary.Cell index={1}>{totalControl}</Table.Summary.Cell>
            <Table.Summary.Cell index={2}><span style={{ color: '#ff4d4f' }}>{totalDeduct}</span></Table.Summary.Cell>
            <Table.Summary.Cell index={3}>最终得分：{evaluation.totalScore} 分</Table.Summary.Cell>
          </Table.Summary.Row>
        )}
      />
    </PageContainer>
  );
}
