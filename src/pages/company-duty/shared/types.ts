export type WorkerType = '0' | '1';
export type AbnormalIssuesResult = '0' | '1' | '2';
export type RoleType = '1' | '2';
export type DutyStatus = 'pending' | 'active' | 'leave' | 'handover';

export interface PersonnelOption {
  value: string;
  label: string;
  workerType: WorkerType;
  arkWorkerName?: string;
  leaderphone?: string;
}

export interface WatchLogRecord {
  id: string;
  parkWorkerId: string;
  parkWorkerName: string;
  workerType: WorkerType;
  arkWorkerName?: string;
  leaderphone?: string;
  parkWorkerWorkTime: string;
  parkWorkerLeaveTime: string;
  watchRecords: string;
  abnormalIssues: string;
  abnormalIssuesResult: AbnormalIssuesResult;
  updatedAt: string;
}

export interface HandoverDetailRecord {
  id: string;
  handoverId: string;
  personnelId: string;
  personnelName: string;
  roleType: RoleType;
}

export interface HandoverLogRecord {
  id: string;
  handoverTime: string;
  watchRecords: string;
  onCallMessage: string;
  abnormalIssues: string;
  abnormalIssuesResult: AbnormalIssuesResult;
  sourceWatchLogId: string;
  details: HandoverDetailRecord[];
  createdAt: string;
}

export interface LeaveRecord {
  id: string;
  parkWorkerId: string;
  parkWorkerName: string;
  workerType: WorkerType;
  arkWorkerName?: string;
  leaderphone?: string;
  parkWorkerWorkTime: string;
  parkWorkerLeaveTime: string;
  note: string;
  createdAt: string;
}

/** Unified duty log record displayed in the list table */
export interface DutyLogRecord extends WatchLogRecord {
  status: DutyStatus;
  leaveRecord?: LeaveRecord;
  handoverRecord?: HandoverLogRecord;
}

export interface LeaveConflictInput {
  parkWorkerId: string;
  parkWorkerWorkTime: string;
  parkWorkerLeaveTime: string;
}
