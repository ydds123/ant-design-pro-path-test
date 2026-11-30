import {
  Alert,
  Button,
  Card,
  Descriptions,
  Empty,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import { Fragment, useState } from 'react';
import { blankValues, contentParts } from '../measureContent';
import { Frame, go, useScene } from '../shared';
import { itemName } from '../single-sign/data';
import {
  demoTicket,
  displayFields,
  readTicket,
  type Ticket,
  type TicketMeasure,
  ticketNumber,
  timeLabel,
  unit,
  validSignature,
} from '../ticket';
import { legacyRows, states } from './data';

function Value({ row }: { row: TicketMeasure }) {
  const values = blankValues(row);
  return (
    <>
      {contentParts(row.text).map((part, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: position identifies the blank in this read-only ticket snapshot.
        <Fragment key={i}>
          {i > 0 && (
            <>
              （
              <strong>
                <u>{values[i - 1]}</u>
              </strong>
              ）
            </>
          )}
          {part}
        </Fragment>
      ))}
      {row.ticketType && (
        <div>
          <Typography.Text type="secondary">
            {[row.ticketType, row.level].filter(Boolean).join(' · ')}
          </Typography.Text>
        </div>
      )}
    </>
  );
}
export default function Detail() {
  const [scene, setScene] = useScene(states);
  const ticket: Ticket =
    scene === '本票详情'
      ? readTicket()
      : demoTicket(scene === '未签留白' ? 'empty' : 'complete');
  const legacy = scene === '历史票',
    task = scene === '任务票汇总';
  const failed = scene === '读取失败' || scene === '模型无法识别',
    allowed = scene !== '无查看权限';
  const [scope, setScope] = useState('');
  const openAudit = (id = '') => {
    go('audit', { from: 'detail', id, source: scene });
  };
  return (
    <Frame
      page="P12"
      states={states}
      scene={scene}
      onScene={(s) => {
        setScope('');
        setScene(s);
      }}
    >
      {!allowed ? (
        <Empty description="暂无数据" />
      ) : failed ? (
        <Alert
          type="error"
          showIcon
          title={
            scene === '模型无法识别'
              ? '无法识别本票使用的措施模型，请重新读取。'
              : '读取失败，请重新读取。'
          }
          action={
            <Button onClick={() => setScene('本票详情')}>重新读取</Button>
          }
        />
      ) : (
        <Card
          title={task ? '任务票 · 子票汇总' : '作业票详情'}
          extra={
            <Tag>
              {legacy
                ? '历史票'
                : scene === '换版前在办票'
                  ? '建票时配置'
                  : '只读'}
            </Tag>
          }
        >
          <Descriptions
            items={[
              {
                key: 'id',
                label: task ? '子票' : '票号',
                children: ticketNumber,
              },
              {
                key: 'type',
                label: '票种',
                children: [ticket.ticketType, ticket.level]
                  .filter(Boolean)
                  .join(' · '),
              },
              { key: 'unit', label: '作业单位', children: unit },
            ]}
          />
          <Card
            type="inner"
            title="安全措施"
            extra={
              <Space>
                {!legacy && (
                  <Button onClick={() => openAudit()}>变更记录</Button>
                )}
                <Button
                  onClick={() => go('print', { from: 'detail', source: scene })}
                >
                  打印预览
                </Button>
              </Space>
            }
          >
            {legacy ? (
              <Table
                size="middle"
                rowKey="id"
                pagination={false}
                dataSource={legacyRows}
                columns={[
                  { title: '分组', dataIndex: 'group' },
                  { title: '措施内容', dataIndex: 'text' },
                  { title: '是否涉及', dataIndex: 'applicability' },
                  { title: '确认人', dataIndex: 'confirmed' },
                  { title: '人员签字', dataIndex: 'custom' },
                ]}
              />
            ) : (
              <Table
                rowKey="id"
                pagination={false}
                dataSource={ticket.measures}
                columns={[
                  { title: '分组', dataIndex: 'group', width: 112 },
                  { title: '措施内容', render: (_, m) => <Value row={m} /> },
                  { title: '是否涉及', dataIndex: 'applicability', width: 100 },
                  {
                    title: '签字与字段',
                    render: (_, m) => (
                      <Space orientation="vertical">
                        {displayFields(m).map(({ kind, index: i }) => {
                          const key = m.id + kind + String(i);
                          if (kind === 'value')
                            return (
                              <Typography.Text key={key}>
                                {m.fields?.[i]?.value}
                              </Typography.Text>
                            );
                          const hit = validSignature(ticket, m.id, i);
                          return (
                            <div key={key}>
                              <Typography.Text strong>
                                {itemName(m, i)}
                              </Typography.Text>
                              　
                              {hit && (
                                <>
                                  {hit.name}　{hit.roles.join('/')}　{hit.unit}
                                  　{timeLabel(hit.time)}
                                </>
                              )}
                            </div>
                          );
                        })}
                      </Space>
                    ),
                  },
                  {
                    title: '操作',
                    width: 105,
                    render: (_, m) => (
                      <Button type="link" onClick={() => openAudit(m.id)}>
                        变更记录
                      </Button>
                    ),
                  },
                ]}
              />
            )}
          </Card>
          {task && (
            <Button
              type="link"
              onClick={() => setScope(scope ? '' : ticketNumber)}
            >
              {scope ? '收起子票' : '查看子票'}
            </Button>
          )}
          {scope && (
            <p>
              {scope}　{unit}
            </p>
          )}
        </Card>
      )}
    </Frame>
  );
}
