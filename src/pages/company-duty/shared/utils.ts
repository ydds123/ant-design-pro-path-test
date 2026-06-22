import dayjs, { type Dayjs } from 'dayjs';
import type { DutyLogRecord, LeaveRecord, WatchLogRecord } from './types';

export const validateTimeRange = (start?: Dayjs | null, end?: Dayjs | null) => {
  if (!start || !end) return undefined;
  if (start.isAfter(end)) return '开始时间不能晚于结束时间';
  return undefined;
};

/**
 * Compute the duty status for a watch log record.
 * Priority: leave > handover > active (time-based) > pending
 */
export const computeDutyStatus = (
  record: WatchLogRecord,
  leaveRecord?: LeaveRecord,
  handoverRecord?: { id: string },
): DutyLogRecord['status'] => {
  if (leaveRecord) return 'leave';
  if (handoverRecord) return 'handover';

  const now = dayjs();
  const start = dayjs(record.parkWorkerWorkTime, 'YYYYMMDDHHmmss');
  const end = dayjs(record.parkWorkerLeaveTime, 'YYYYMMDDHHmmss');

  if (now.isAfter(start) && now.isBefore(end)) return 'active';
  return 'pending';
};

export const validateHandoverDetails = (
  details: Array<{ roleType: '1' | '2' }>,
) => {
  const handoverCount = details.filter((item) => item.roleType === '1').length;
  const successorCount = details.filter((item) => item.roleType === '2').length;
  if (handoverCount < 1) return '至少需要 1 名交班人';
  if (successorCount < 1) return '至少需要 1 名接班人';
  return undefined;
};

const isOverlap = (startA: string, endA: string, startB: string, endB: string) => {
  const aStart = dayjs(startA, 'YYYYMMDDHHmmss');
  const aEnd = dayjs(endA, 'YYYYMMDDHHmmss');
  const bStart = dayjs(startB, 'YYYYMMDDHHmmss');
  const bEnd = dayjs(endB, 'YYYYMMDDHHmmss');
  return aStart.isBefore(bEnd) && bStart.isBefore(aEnd);
};

export const findLeaveConflict = (
  records: LeaveRecord[],
  input: { parkWorkerId: string; parkWorkerWorkTime: string; parkWorkerLeaveTime: string },
) =>
  records.find(
    (r) =>
      r.parkWorkerId === input.parkWorkerId &&
      isOverlap(
        r.parkWorkerWorkTime,
        r.parkWorkerLeaveTime,
        input.parkWorkerWorkTime,
        input.parkWorkerLeaveTime,
      ),
  );
