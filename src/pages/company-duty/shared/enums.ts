import type {
  AbnormalIssuesResult,
  DutyStatus,
  RoleType,
  WorkerType,
} from './types';

export const workerTypeOptions = [
  { label: '值班领导', value: '0' },
  { label: '值班员', value: '1' },
] satisfies Array<{ label: string; value: WorkerType }>;

export const abnormalIssuesResultOptions = [
  { label: '已完成', value: '0' },
  { label: '待处理', value: '1' },
  { label: '待追踪', value: '2' },
] satisfies Array<{ label: string; value: AbnormalIssuesResult }>;

export const roleTypeOptions = [
  { label: '交班人', value: '1' },
  { label: '接班人', value: '2' },
] satisfies Array<{ label: string; value: RoleType }>;

export const dutyStatusOptions = [
  { label: '待值班', value: 'pending' },
  { label: '值班中', value: 'active' },
  { label: '请假中', value: 'leave' },
  { label: '已交班', value: 'handover' },
] satisfies Array<{ label: string; value: DutyStatus }>;

export const workerTypeMap: Record<WorkerType, string> = {
  '0': '值班领导',
  '1': '值班员',
};

export const abnormalIssuesResultMap: Record<AbnormalIssuesResult, string> = {
  '0': '已完成',
  '1': '待处理',
  '2': '待追踪',
};

export const roleTypeMap: Record<RoleType, string> = {
  '1': '交班人',
  '2': '接班人',
};

export const dutyStatusMap: Record<DutyStatus, string> = {
  pending: '待值班',
  active: '值班中',
  leave: '请假中',
  handover: '已交班',
};

export const abnormalIssuesResultBadgeStatusMap: Record<
  AbnormalIssuesResult,
  'success' | 'processing' | 'warning'
> = {
  '0': 'success',
  '1': 'processing',
  '2': 'warning',
};

export const dutyStatusBadgeStatusMap: Record<
  DutyStatus,
  'default' | 'processing' | 'warning' | 'success'
> = {
  pending: 'default',
  active: 'processing',
  leave: 'warning',
  handover: 'success',
};
