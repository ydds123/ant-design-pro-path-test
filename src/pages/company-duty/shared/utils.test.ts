import dayjs from 'dayjs';
import {
  computeDutyStatus,
  findLeaveConflict,
  validateHandoverDetails,
  validateTimeRange,
} from './utils';
import type { LeaveRecord, WatchLogRecord } from './types';

describe('company duty shared utils', () => {
  it('validates time range chronology', () => {
    expect(
      validateTimeRange(dayjs('2026-05-04 08:00:00'), dayjs('2026-05-04 18:00:00')),
    ).toBeUndefined();
    expect(
      validateTimeRange(dayjs('2026-05-04 18:00:00'), dayjs('2026-05-04 08:00:00')),
    ).toBe('开始时间不能晚于结束时间');
  });

  it('computes duty status: pending when before shift', () => {
    const futureDate = dayjs().add(1, 'day').format('YYYYMMDDHHmmss');
    const record: WatchLogRecord = {
      id: 'w1',
      parkWorkerId: 'p1',
      parkWorkerName: 'Test',
      workerType: '1',
      parkWorkerWorkTime: futureDate,
      parkWorkerLeaveTime: dayjs().add(1, 'day').add(8, 'hour').format('YYYYMMDDHHmmss'),
      watchRecords: '',
      abnormalIssues: '',
      abnormalIssuesResult: '0',
      updatedAt: '',
    };
    expect(computeDutyStatus(record)).toBe('pending');
  });

  it('computes duty status: active when in shift', () => {
    const pastStart = dayjs().subtract(1, 'hour').format('YYYYMMDDHHmmss');
    const futureEnd = dayjs().add(7, 'hour').format('YYYYMMDDHHmmss');
    const record: WatchLogRecord = {
      id: 'w2',
      parkWorkerId: 'p2',
      parkWorkerName: 'Test',
      workerType: '1',
      parkWorkerWorkTime: pastStart,
      parkWorkerLeaveTime: futureEnd,
      watchRecords: '',
      abnormalIssues: '',
      abnormalIssuesResult: '0',
      updatedAt: '',
    };
    expect(computeDutyStatus(record)).toBe('active');
  });

  it('computes duty status: leave when leave record exists', () => {
    const record: WatchLogRecord = {
      id: 'w3',
      parkWorkerId: 'p3',
      parkWorkerName: 'Test',
      workerType: '1',
      parkWorkerWorkTime: dayjs().format('YYYYMMDDHHmmss'),
      parkWorkerLeaveTime: dayjs().add(8, 'hour').format('YYYYMMDDHHmmss'),
      watchRecords: '',
      abnormalIssues: '',
      abnormalIssuesResult: '0',
      updatedAt: '',
    };
    const leaveRecord: LeaveRecord = {
      id: 'l1',
      parkWorkerId: 'p3',
      parkWorkerName: 'Test',
      workerType: '1',
      parkWorkerWorkTime: dayjs().format('YYYYMMDDHHmmss'),
      parkWorkerLeaveTime: dayjs().add(4, 'hour').format('YYYYMMDDHHmmss'),
      note: '',
      createdAt: '',
    };
    expect(computeDutyStatus(record, leaveRecord)).toBe('leave');
  });

  it('computes duty status: handover when handover record exists', () => {
    const record: WatchLogRecord = {
      id: 'w4',
      parkWorkerId: 'p4',
      parkWorkerName: 'Test',
      workerType: '1',
      parkWorkerWorkTime: dayjs().format('YYYYMMDDHHmmss'),
      parkWorkerLeaveTime: dayjs().add(8, 'hour').format('YYYYMMDDHHmmss'),
      watchRecords: '',
      abnormalIssues: '',
      abnormalIssuesResult: '0',
      updatedAt: '',
    };
    expect(computeDutyStatus(record, undefined, { id: 'h1' })).toBe('handover');
  });

  it('leave takes priority over handover', () => {
    const record: WatchLogRecord = {
      id: 'w5',
      parkWorkerId: 'p5',
      parkWorkerName: 'Test',
      workerType: '1',
      parkWorkerWorkTime: dayjs().format('YYYYMMDDHHmmss'),
      parkWorkerLeaveTime: dayjs().add(8, 'hour').format('YYYYMMDDHHmmss'),
      watchRecords: '',
      abnormalIssues: '',
      abnormalIssuesResult: '0',
      updatedAt: '',
    };
    const leaveRecord: LeaveRecord = {
      id: 'l2',
      parkWorkerId: 'p5',
      parkWorkerName: 'Test',
      workerType: '1',
      parkWorkerWorkTime: dayjs().format('YYYYMMDDHHmmss'),
      parkWorkerLeaveTime: dayjs().add(4, 'hour').format('YYYYMMDDHHmmss'),
      note: '',
      createdAt: '',
    };
    expect(computeDutyStatus(record, leaveRecord, { id: 'h2' })).toBe('leave');
  });

  it('requires at least one handover person and one successor', () => {
    expect(validateHandoverDetails([{ roleType: '1' }])).toBe('至少需要 1 名接班人');
    expect(
      validateHandoverDetails([{ roleType: '1' }, { roleType: '2' }]),
    ).toBeUndefined();
  });

  it('finds time conflict for overlapping leave of the same worker', () => {
    const records: LeaveRecord[] = [
      {
        id: 'leave-001',
        parkWorkerId: 'person-001',
        parkWorkerName: '张三',
        workerType: '1',
        parkWorkerWorkTime: '20260506090000',
        parkWorkerLeaveTime: '20260506180000',
        note: '家中有事',
        createdAt: '2026-05-05 12:00:00',
      },
    ];

    expect(
      findLeaveConflict(records, {
        parkWorkerId: 'person-001',
        parkWorkerWorkTime: '20260506100000',
        parkWorkerLeaveTime: '20260506120000',
      }),
    )?.toMatchObject({ id: 'leave-001' });

    expect(
      findLeaveConflict(records, {
        parkWorkerId: 'person-002',
        parkWorkerWorkTime: '20260506100000',
        parkWorkerLeaveTime: '20260506120000',
      }),
    ).toBeUndefined();
  });
});
