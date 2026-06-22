import { PageContainer } from '@ant-design/pro-components';
import { Button, DatePicker, Input, InputNumber, Modal, Radio, Space, Switch, Table, message } from 'antd';
import { useMemo, useState } from 'react';
import { history, useLocation } from '@umijs/max';
import dayjs from 'dayjs';
import {
  mockBehavBasis, mockContractors, mockEvaluations, mockEvaluationItems, mockPerfBasis,
  type BasisType, type CreditEvaluationItem,
} from '../data';

interface ScoreRow {
  basisItemId: string;
  content: string;
  controlScore: number;
  deductScore: number;
  deductReason: string;
}

export default function CreditEvaluationCreatePage() {
  const location = useLocation();
  const contractorId = new URLSearchParams(location.search).get('contractorId');
  const contractor =
    mockContractors.find((item) => item.id === contractorId) ?? mockContractors[0];
  const [basisType, setBasisType] = useState<BasisType>(1);
  const [evaluationDate, setEvaluationDate] = useState(dayjs());
  const [rows, setRows] = useState<ScoreRow[]>([]);
  const [inBlacklist, setInBlacklist] = useState(false);
  const [blacklistReason, setBlacklistReason] = useState('');
  const [messageApi, ctx] = message.useMessage();

  const basisList = useMemo(() => {
    const source = basisType === 1
      ? mockBehavBasis.filter((i) => i.contractorCode === contractor.code)
      : mockPerfBasis.filter((i) => i.contractorCode === contractor.code);
    return source.map((i) => ({
      basisItemId: i.id,
      content: basisType === 1 ? (i as any).content : (i as any).project,
      controlScore: i.controlScore,
      deductScore: 0,
      deductReason: '',
    }));
  }, [basisType]);

  const activeRows = rows.length > 0 ? rows : basisList;

  const totalControl = activeRows.reduce((s, r) => s + r.controlScore, 0);
  const totalDeduct = activeRows.reduce((s, r) => s + r.deductScore, 0);
  const finalScore = totalControl - totalDeduct;

  const handleBasisTypeChange = (val: BasisType) => {
    if (activeRows.some((r) => r.deductScore > 0)) {
      Modal.confirm({
        title: '切换依据类型将清空已填写的扣分数据，确认切换？',
        onOk: () => { setBasisType(val); setRows([]); },
      });
    } else {
      setBasisType(val);
      setRows([]);
    }
  };

  const updateRow = (basisItemId: string, field: 'deductScore' | 'deductReason', value: number | string) => {
    const base = activeRows.map((r) => ({ ...r }));
    const idx = base.findIndex((r) => r.basisItemId === basisItemId);
    if (idx >= 0) (base[idx] as any)[field] = value;
    setRows(base);
  };

  const handleSubmit = () => {
    const invalid = activeRows.find((r) => r.deductScore > r.controlScore);
    if (invalid) { messageApi.error(`"${invalid.content}" 扣分分值不能超过控制分值`); return; }
    const missingReason = activeRows.find((r) => r.deductScore > 0 && !r.deductReason);
    if (missingReason) { messageApi.error(`"${missingReason.content}" 有扣分时扣分事项不能为空`); return; }
    if (inBlacklist && !blacklistReason) { messageApi.error('列入黑名单时原因不能为空'); return; }

    Modal.confirm({
      title: `确认提交评价？本次得分 ${finalScore} 分，提交后不可修改。`,
      onOk: () => {
        const newId = `e${Date.now()}`;
        mockEvaluations.push({
          id: newId,
          contractorId: contractor.id,
          contractorName: contractor.name,
          contractorCode: contractor.code,
          evaluationDate: evaluationDate.format('YYYY-MM-DD'),
          basisType,
          totalScore: finalScore,
          inBlacklist,
          blacklistReason: inBlacklist ? blacklistReason : undefined,
        });
        activeRows.forEach((r, idx) => {
          mockEvaluationItems.push({
            id: `ei_${Date.now()}_${idx}`,
            evaluationId: newId,
            basisItemId: r.basisItemId,
            basisContent: r.content,
            controlScore: r.controlScore,
            deductScore: r.deductScore,
            deductReason: r.deductReason,
          } as CreditEvaluationItem);
        });
        messageApi.success('评价提交成功');
        setTimeout(() => history.push('/contractor/credit-evaluation'), 800);
      },
    });
  };

  const columns = [
    { title: '评价项目/内容', dataIndex: 'content' },
    { title: '控制分值', dataIndex: 'controlScore', width: 100 },
    {
      title: '扣分分值',
      dataIndex: 'deductScore',
      width: 120,
      render: (_: number, r: ScoreRow) => (
        <InputNumber
          min={0} max={r.controlScore} value={r.deductScore}
          onChange={(v) => updateRow(r.basisItemId, 'deductScore', v ?? 0)}
          style={{ width: '100%' }}
          status={r.deductScore > r.controlScore ? 'error' : undefined}
        />
      ),
    },
    {
      title: '扣分事项',
      dataIndex: 'deductReason',
      render: (_: string, r: ScoreRow) => (
        <Input
          value={r.deductReason}
          onChange={(e) => updateRow(r.basisItemId, 'deductReason', e.target.value)}
          placeholder={r.deductScore > 0 ? '必填' : '无扣分可不填'}
          status={r.deductScore > 0 && !r.deductReason ? 'error' : undefined}
        />
      ),
    },
  ];

  return (
    <PageContainer header={{ title: '发起诚信评价' }}>
      {ctx}
      <Space direction="vertical" style={{ width: '100%' }} size={24}>
        <Space size={32}>
          <span>单位：<strong>{contractor.name}</strong></span>
          <span>
            评价日期：
            <DatePicker format="YYYY-MM-DD" value={evaluationDate} onChange={(d) => d && setEvaluationDate(d)} />
          </span>
          <span>
            依据类型：
            <Radio.Group
              value={basisType}
              onChange={(e) => handleBasisTypeChange(e.target.value)}
              style={{ marginLeft: 8 }}
            >
              <Radio value={1}>安全表现评价依据</Radio>
              <Radio value={2}>安全业绩评价依据</Radio>
            </Radio.Group>
          </span>
        </Space>

        <Table rowKey="basisItemId" dataSource={activeRows} columns={columns} pagination={false} size="middle" />

        <div style={{ background: '#fafafa', padding: '16px 24px', borderRadius: 6, display: 'flex', gap: 48 }}>
          <span>总控制分值：<strong>{totalControl}</strong> 分</span>
          <span>总扣分：<strong style={{ color: totalDeduct > 0 ? '#ff4d4f' : undefined }}>{totalDeduct}</strong> 分</span>
          <span>本次得分：<strong style={{ fontSize: 18, color: finalScore >= 80 ? '#52c41a' : finalScore >= 60 ? '#faad14' : '#ff4d4f' }}>{finalScore}</strong> 分</span>
        </div>

        <Space direction="vertical">
          <Space>
            <span>是否列入黑名单：</span>
            <Switch checked={inBlacklist} onChange={setInBlacklist} />
          </Space>
          {inBlacklist && (
            <Input.TextArea
              value={blacklistReason}
              onChange={(e) => setBlacklistReason(e.target.value)}
              placeholder="请填写列入黑名单原因（必填）"
              rows={3}
              style={{ width: 480 }}
              status={!blacklistReason ? 'error' : undefined}
            />
          )}
        </Space>

        <Space>
          <Button onClick={() => history.push('/contractor/credit-evaluation')}>取消</Button>
          <Button type="primary" onClick={handleSubmit}>提交评价</Button>
        </Space>
      </Space>
    </PageContainer>
  );
}
