import { Alert, Button, Card, Empty, Select, Space, Table, Tag } from 'antd';
import { useState } from 'react';
import { Frame, go, useScene } from '../shared';
import { itemName } from '../single-sign/data';
import {
  addMeasure,
  changeMeasure,
  demoTicket,
  implementer,
  maker,
  readTicket,
  stampSignatures,
  type Ticket,
  ticketNumber,
  timeLabel,
} from '../ticket';
import { states } from './data';

function scenario(scene: string, src: string | null): Ticket {
  if (scene === '本票记录')
    return !src
      ? demoTicket('complete')
      : src === '本票详情'
        ? readTicket()
        : demoTicket(src === '未签留白' ? 'empty' : 'complete');
  if (scene === '无记录') return demoTicket('empty');
  if (scene === '新增与修改') {
    const t = demoTicket('empty');
    const m = { ...t.measures[0], id: 'N', text: '核对作业区隔离标识' };
    return changeMeasure(addMeasure(t, m), { ...m, applicability: '涉及' });
  }
  if (scene === '作废与重签') {
    let t = demoTicket('voided');
    const measure = t.measures.find((row) => row.id === 'B');
    if (!measure) return t;
    t = changeMeasure(t, { ...measure, applicability: '涉及' });
    t = stampSignatures(t, [{ id: 'B', item: 0 }], maker);
    return stampSignatures(t, [{ id: 'B', item: 1 }], implementer);
  }
  return demoTicket('partial');
}
export default function Audit() {
  const [scene, setScene] = useScene(states);
  const params = new URLSearchParams(location.search);
  const [id, setId] = useState(params.get('id') || '');
  const [item, setItem] = useState<number>();
  const [op, setOp] = useState<string>();
  const t = scenario(scene, params.get('source'));
  const current = t.measures.find((m) => m.id === id);
  const filtered = t.audit
    .filter(
      (e) =>
        (!id || e.measureId === id) &&
        (item === undefined || item === e.item) &&
        (!op || op === e.operation),
    )
    .sort((a, b) => b.time.localeCompare(a.time));
  return (
    <Frame
      page="P13"
      scene={scene}
      states={states}
      onScene={(s) => {
        setId('');
        setItem(undefined);
        setOp(undefined);
        setScene(s);
      }}
    >
      {scene === '无查看权限' ? (
        <Empty description="暂无数据" />
      ) : scene === '读取失败' ? (
        <Alert
          type="error"
          showIcon
          title="读取失败，请重新读取。"
          action={
            <Button onClick={() => setScene('本票记录')}>重新读取</Button>
          }
        />
      ) : (
        <Card
          title="变更记录"
          extra={
            <Button
              onClick={() =>
                go('ticket-detail', {
                  state: params.get('source') || '本票详情',
                })
              }
            >
              返回详情
            </Button>
          }
        >
          <Space wrap style={{ marginBottom: 16 }}>
            <Tag>{ticketNumber}</Tag>
            <Select
              aria-label="本票措施"
              placeholder="全部措施"
              allowClear
              style={{ width: 210 }}
              value={id || undefined}
              options={t.measures.map((m) => ({ value: m.id, label: m.text }))}
              onChange={(v) => {
                setId(v || '');
                setItem(undefined);
              }}
            />
            <Select
              aria-label="签字项"
              placeholder="全部签字项"
              allowClear
              style={{ width: 145 }}
              disabled={!current}
              value={item}
              options={current?.signers.map((_, i) => ({
                value: i,
                label: itemName(current, i),
              }))}
              onChange={setItem}
            />
            <Select
              aria-label="操作"
              placeholder="全部操作"
              allowClear
              style={{ width: 150 }}
              value={op}
              options={[...new Set(t.audit.map((e) => e.operation))].map(
                (v) => ({ value: v, label: v }),
              )}
              onChange={setOp}
            />
          </Space>
          <Table
            rowKey="id"
            size="middle"
            dataSource={filtered}
            pagination={false}
            locale={{ emptyText: '暂无变更记录。' }}
            columns={[
              { title: '发生时间', render: (_, e) => timeLabel(e.time) },
              { title: '措施内容', dataIndex: 'text' },
              {
                title: '签字项',
                render: (_, e) => {
                  const measure = t.measures.find((m) => m.id === e.measureId);
                  return measure?.signers[e.item]
                    ? itemName(measure, e.item)
                    : null;
                },
              },
              {
                title: '操作',
                render: (_, e) => (
                  <>
                    {e.action}　
                    <Button
                      type="link"
                      size="small"
                      onClick={() => setOp(e.operation)}
                    >
                      {e.operation}
                    </Button>
                  </>
                ),
              },
              { title: '操作人', dataIndex: 'name' },
              {
                title: '状态',
                render: (_, e) => (
                  <Tag color={e.valid ? 'green' : 'default'}>
                    {e.valid ? '有效' : '作废'}
                  </Tag>
                ),
              },
              { title: '变更内容或原因', dataIndex: 'reason' },
            ]}
          />
        </Card>
      )}
    </Frame>
  );
}
