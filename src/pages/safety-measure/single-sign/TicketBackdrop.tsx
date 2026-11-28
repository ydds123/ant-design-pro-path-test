import { Card, Descriptions, Table } from 'antd';
import { signerSummary } from '../measure-edit/fieldRows';
import type { Ticket } from '../ticket';

export default function TicketBackdrop({ ticket }: { ticket: Ticket }) {
  return (
    <div inert aria-hidden="true">
      <Card title="作业票办理">
        <Descriptions
          size="small"
          items={[
            { key: 'ticket', label: '票号', children: 'DEMO-HOT-02' },
            { key: 'type', label: '票种', children: '动火作业' },
            { key: 'grade', label: '作业级别', children: '二级' },
          ]}
        />
      </Card>
      <Card title="安全措施" style={{ marginTop: 16 }}>
        <Table
          rowKey="id"
          pagination={false}
          dataSource={ticket.measures}
          columns={[
            { title: '分组', dataIndex: 'group' },
            { title: '措施内容', dataIndex: 'text' },
            { title: '适用性', dataIndex: 'applicability' },
            {
              title: '签字项',
              render: (_, row) => signerSummary(row),
            },
          ]}
        />
      </Card>
    </div>
  );
}
