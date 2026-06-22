import type { DutyLogRecord, HandoverLogRecord, LeaveRecord, PersonnelOption, WatchLogRecord } from './types';

export const personnelOptions: PersonnelOption[] = [
  {
    value: 'person-001',
    label: '张三',
    workerType: '0',
    arkWorkerName: '安全总监',
    leaderphone: '13800000000',
  },
  {
    value: 'person-002',
    label: '李四',
    workerType: '1',
    arkWorkerName: '值班员',
    leaderphone: '13800000002',
  },
  {
    value: 'person-003',
    label: '王五',
    workerType: '1',
    arkWorkerName: '巡检员',
    leaderphone: '13800000003',
  },
  {
    value: 'person-004',
    label: '赵六',
    workerType: '0',
    arkWorkerName: '生产经理',
    leaderphone: '13800000004',
  },
  {
    value: 'person-005',
    label: '钱七',
    workerType: '1',
    arkWorkerName: '安全员',
    leaderphone: '13800000005',
  },
  {
    value: 'person-006',
    label: '孙八',
    workerType: '0',
    arkWorkerName: '副厂长',
    leaderphone: '13800000006',
  },
];

export const initialWatchLogs: WatchLogRecord[] = [
  {
    id: 'watch-001',
    parkWorkerId: 'person-001',
    parkWorkerName: '张三',
    workerType: '0',
    arkWorkerName: '安全总监',
    leaderphone: '13800000000',
    parkWorkerWorkTime: '20260504080000',
    parkWorkerLeaveTime: '20260504180000',
    watchRecords: '白班巡检正常，重点区域无异常，消防设施完好。',
    abnormalIssues: '',
    abnormalIssuesResult: '0',
    updatedAt: '2026-05-04 18:10:00',
  },
  {
    id: 'watch-002',
    parkWorkerId: 'person-002',
    parkWorkerName: '李四',
    workerType: '1',
    arkWorkerName: '值班员',
    leaderphone: '13800000002',
    parkWorkerWorkTime: '20260504180000',
    parkWorkerLeaveTime: '20260505080000',
    watchRecords: '夜班巡检完成，设备运行平稳，罐区温度正常。',
    abnormalIssues: '罐区照明故障待维修，已联系维修班组。',
    abnormalIssuesResult: '2',
    updatedAt: '2026-05-05 08:05:00',
  },
  {
    id: 'watch-003',
    parkWorkerId: 'person-003',
    parkWorkerName: '王五',
    workerType: '1',
    arkWorkerName: '巡检员',
    leaderphone: '13800000003',
    parkWorkerWorkTime: '20260601080000',
    parkWorkerLeaveTime: '20260601180000',
    watchRecords: '按计划进行日常安全巡查。',
    abnormalIssues: '',
    abnormalIssuesResult: '0',
    updatedAt: '2026-06-01 08:00:00',
  },
  {
    id: 'watch-004',
    parkWorkerId: 'person-004',
    parkWorkerName: '赵六',
    workerType: '0',
    arkWorkerName: '生产经理',
    leaderphone: '13800000004',
    parkWorkerWorkTime: '20260506180000',
    parkWorkerLeaveTime: '20260507080000',
    watchRecords: '晚班值班，生产线正常运行。',
    abnormalIssues: '2号生产线传送带异响，已停机检查。',
    abnormalIssuesResult: '1',
    updatedAt: '2026-05-07 07:50:00',
  },
  {
    id: 'watch-005',
    parkWorkerId: 'person-005',
    parkWorkerName: '钱七',
    workerType: '1',
    arkWorkerName: '安全员',
    leaderphone: '13800000005',
    parkWorkerWorkTime: '20260701080000',
    parkWorkerLeaveTime: '20260701180000',
    watchRecords: '按值班计划到岗进行安全巡检。',
    abnormalIssues: '',
    abnormalIssuesResult: '0',
    updatedAt: '2026-07-01 08:00:00',
  },
  {
    id: 'watch-006',
    parkWorkerId: 'person-006',
    parkWorkerName: '孙八',
    workerType: '0',
    arkWorkerName: '副厂长',
    leaderphone: '13800000006',
    parkWorkerWorkTime: '20260701180000',
    parkWorkerLeaveTime: '20260702080000',
    watchRecords: '夜间带班巡查，全厂安全状况良好。',
    abnormalIssues: '',
    abnormalIssuesResult: '0',
    updatedAt: '2026-07-02 07:30:00',
  },
];

/** Linked leave records */
export const initialLeaves: LeaveRecord[] = [
  {
    id: 'leave-001',
    parkWorkerId: 'person-003',
    parkWorkerName: '王五',
    workerType: '1',
    arkWorkerName: '巡检员',
    leaderphone: '13800000003',
    parkWorkerWorkTime: '20260601090000',
    parkWorkerLeaveTime: '20260601120000',
    note: '家中有事，请假半天。',
    createdAt: '2026-05-31 09:00:00',
  },
];

/** Linked handover records */
export const initialHandovers: HandoverLogRecord[] = [
  {
    id: 'handover-001',
    handoverTime: '20260505080000',
    watchRecords: '夜班巡检完成，设备运行平稳，罐区温度正常。',
    onCallMessage: '罐区照明故障已联系维修班组，早班继续跟踪维修进度。',
    abnormalIssues: '罐区照明故障待维修，已联系维修班组。',
    abnormalIssuesResult: '2',
    sourceWatchLogId: 'watch-002',
    details: [
      { id: 'detail-001', handoverId: 'handover-001', personnelId: 'person-002', personnelName: '李四', roleType: '1' },
      { id: 'detail-002', handoverId: 'handover-001', personnelId: 'person-003', personnelName: '王五', roleType: '2' },
    ],
    createdAt: '2026-05-05 08:10:00',
  },
  {
    id: 'handover-002',
    handoverTime: '20260505180000',
    watchRecords: '白班值班正常，已巡查重点区域。',
    onCallMessage: '消防通道杂物已清理，夜班继续关注。',
    abnormalIssues: '消防通道堆放杂物。',
    abnormalIssuesResult: '0',
    sourceWatchLogId: 'watch-001',
    details: [
      { id: 'detail-003', handoverId: 'handover-002', personnelId: 'person-001', personnelName: '张三', roleType: '1' },
      { id: 'detail-004', handoverId: 'handover-002', personnelId: 'person-004', personnelName: '赵六', roleType: '2' },
    ],
    createdAt: '2026-05-05 18:05:00',
  },
];

export const buildInitialDutyLogs = (): DutyLogRecord[] => {
  const leaveMap = new Map(initialLeaves.map((l) => [l.parkWorkerId, l]));
  const handoverMap = new Map(initialHandovers.map((h) => [h.sourceWatchLogId, h]));

  return initialWatchLogs.map((w) => {
    const leaveRecord = leaveMap.get(w.parkWorkerId);
    const handoverRecord = handoverMap.get(w.id);

    let status: DutyLogRecord['status'] = 'pending';
    if (leaveRecord) {
      status = 'leave';
    } else if (handoverRecord) {
      status = 'handover';
    } else {
      const now = new Date();
      // Parse YYYYMMDDHHmmss
      const startStr = w.parkWorkerWorkTime;
      const endStr = w.parkWorkerLeaveTime;
      const start = new Date(
        Number(startStr.slice(0, 4)),
        Number(startStr.slice(4, 6)) - 1,
        Number(startStr.slice(6, 8)),
        Number(startStr.slice(8, 10)),
        Number(startStr.slice(10, 12)),
        Number(startStr.slice(12, 14)),
      );
      const end = new Date(
        Number(endStr.slice(0, 4)),
        Number(endStr.slice(4, 6)) - 1,
        Number(endStr.slice(6, 8)),
        Number(endStr.slice(8, 10)),
        Number(endStr.slice(10, 12)),
        Number(endStr.slice(12, 14)),
      );
      if (now >= start && now <= end) {
        status = 'active';
      }
    }

    return { ...w, status, leaveRecord, handoverRecord };
  });
};
