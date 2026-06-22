import { PageContainer } from '@ant-design/pro-components';
import { Table, Tag, Tooltip } from 'antd';
import { useMemo } from 'react';
import { useNavigate } from '@umijs/max';
import type { ColumnsType } from 'antd/es/table';
import type { AlarmRecord, StatsRow } from './data.d';
import { mockAlarmRecords } from './mock';
import { priorityList } from './constants';

const statusMap: Record<string, { confirmStatus: string; handleStatus: string; cancelStatus: string }> = {
  pendingConfirm: { confirmStatus: '1', handleStatus: '1', cancelStatus: '1' },
  confirmedNotHandled: { confirmStatus: '2', handleStatus: '1', cancelStatus: '1' },
  handledNotCanceled: { confirmStatus: '2', handleStatus: '2', cancelStatus: '1' },
  ignoredNotCanceled: { confirmStatus: '2', handleStatus: '3', cancelStatus: '1' },
};

function buildStats(data: AlarmRecord[]): StatsRow[] {
  const map = new Map<string, StatsRow>();
  data.forEach((item) => {
    const key = `${item.businessTemplate}||${item.alarmType}`;
    if (!map.has(key)) {
      map.set(key, {
        businessTemplate: item.businessTemplate,
        alarmType: item.alarmType,
        priorities: priorityList.map((p) => ({
          priorityId: p.alarmPriority,
          priorityName: p.alarmPriorityDesc,
          color: p.colorCode,
          pendingConfirm: 0,
          confirmedNotHandled: 0,
          handledNotCanceled: 0,
          ignoredNotCanceled: 0,
        })),
      });
    }
    const row = map.get(key)!;
    const pc = row.priorities.find((pp) => pp.priorityId === item.alarmPriority);
    if (!pc) return;
    if (item.confirmStatus === '1') {
      pc.pendingConfirm += 1;
    } else if (item.confirmStatus === '2' && item.handleStatus === '1') {
      pc.confirmedNotHandled += 1;
    } else if (item.handleStatus === '2' && item.cancelStatus === '1') {
      pc.handledNotCanceled += 1;
    } else if (item.handleStatus === '3' && item.cancelStatus === '1') {
      pc.ignoredNotCanceled += 1;
    }
  });
  return Array.from(map.values());
}

export default function AlarmCenterStats() {
  const navigate = useNavigate();
  const statsRows = useMemo(() => buildStats(mockAlarmRecords), []);

  const priorityColumns: ColumnsType<StatsRow> = priorityList.flatMap((p) => [
    {
      title: () => (
        <span style={{ color: p.colorCode, fontWeight: 600 }}>{p.alarmPriorityDesc}</span>
      ),
      children: [
        {
          title: '待确认',
          dataIndex: ['priorities', p.alarmPriority, 'pendingConfirm'] as any,
          width: 80,
          render: (_: any, row: StatsRow) => {
            const val = row.priorities.find((pp) => pp.priorityId === p.alarmPriority)?.pendingConfirm ?? 0;
            if (val === 0) return <span style={{ color: '#ccc' }}>0</span>;
            return (
              <a
                onClick={() => {
                  const s = statusMap.pendingConfirm;
                  navigate(`/alarm-center?alarmPriority=${p.alarmPriority}&alarmType=${row.alarmType}&businessTemplate=${row.businessTemplate}&confirmStatus=${s.confirmStatus}&handleStatus=${s.handleStatus}&cancelStatus=${s.cancelStatus}&tab=ALL_ALARMS`);
                }}
              >
                {val}
              </a>
            );
          },
        },
        {
          title: '已确认未处理',
          width: 100,
          render: (_: any, row: StatsRow) => {
            const val = row.priorities.find((pp) => pp.priorityId === p.alarmPriority)?.confirmedNotHandled ?? 0;
            if (val === 0) return <span style={{ color: '#ccc' }}>0</span>;
            const s = statusMap.confirmedNotHandled;
            return (
              <a
                onClick={() => navigate(`/alarm-center?alarmPriority=${p.alarmPriority}&alarmType=${row.alarmType}&businessTemplate=${row.businessTemplate}&confirmStatus=${s.confirmStatus}&handleStatus=${s.handleStatus}&cancelStatus=${s.cancelStatus}&tab=ALL_ALARMS`)}
              >
                {val}
              </a>
            );
          },
        },
        {
          title: '已处理未消警',
          width: 100,
          render: (_: any, row: StatsRow) => {
            const val = row.priorities.find((pp) => pp.priorityId === p.alarmPriority)?.handledNotCanceled ?? 0;
            if (val === 0) return <span style={{ color: '#ccc' }}>0</span>;
            const s = statusMap.handledNotCanceled;
            return (
              <a
                onClick={() => navigate(`/alarm-center?alarmPriority=${p.alarmPriority}&alarmType=${row.alarmType}&businessTemplate=${row.businessTemplate}&confirmStatus=${s.confirmStatus}&handleStatus=${s.handleStatus}&cancelStatus=${s.cancelStatus}&tab=ALL_ALARMS`)}
              >
                {val}
              </a>
            );
          },
        },
        {
          title: '已忽略未消警',
          width: 100,
          render: (_: any, row: StatsRow) => {
            const val = row.priorities.find((pp) => pp.priorityId === p.alarmPriority)?.ignoredNotCanceled ?? 0;
            if (val === 0) return <span style={{ color: '#ccc' }}>0</span>;
            const s = statusMap.ignoredNotCanceled;
            return (
              <a
                onClick={() => navigate(`/alarm-center?alarmPriority=${p.alarmPriority}&alarmType=${row.alarmType}&businessTemplate=${row.businessTemplate}&confirmStatus=${s.confirmStatus}&handleStatus=${s.handleStatus}&cancelStatus=${s.cancelStatus}&tab=ALL_ALARMS`)}
              >
                {val}
              </a>
            );
          },
        },
      ],
    },
  ]);

  const columns: ColumnsType<StatsRow> = [
    { title: '业务模块', dataIndex: 'businessTemplate', width: 120 },
    { title: '报警类型', dataIndex: 'alarmType', width: 160 },
    ...priorityColumns,
  ];

  return (
    <PageContainer>
      <div style={{ background: '#fff', borderRadius: 6, padding: 16 }}>
        <Table
        columns={columns}
        dataSource={statsRows}
        rowKey={(r) => `${r.businessTemplate}-${r.alarmType}`}
        pagination={false}
        bordered
        scroll={{ x: 1100, y: 440 }}
        locale={{ emptyText: '暂无统计数据' }}
      />
      </div>
    </PageContainer>
  );
}
