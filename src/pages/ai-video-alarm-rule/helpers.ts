import type { HandleStaff, NoticeRule, PushTarget } from './data.d';
import { deptMap, postMap, roleMap, userMap } from './constants';

type PushTargetLike = Partial<PushTarget> | null | undefined;

const normalizeIds = (ids?: string[]) => (Array.isArray(ids) ? ids.filter(Boolean) : []);

export const normalizePushTarget = (target?: PushTargetLike): PushTarget => ({
  userIds: normalizeIds(target?.userIds),
  postIds: normalizeIds(target?.postIds),
  roleIds: normalizeIds(target?.roleIds),
  deptIds: normalizeIds(target?.deptIds),
});

export const createEmptyHandleStaff = (): HandleStaff => ({
  isResponsibleDept: '0',
  ...normalizePushTarget(),
});

export const createEmptyNoticeRule = (): NoticeRule => ({
  time: null,
  isResponsibleDept: '0',
  ...normalizePushTarget(),
});

export const cloneHandleStaff = (value?: Partial<HandleStaff> | null): HandleStaff => ({
  ...createEmptyHandleStaff(),
  ...normalizePushTarget(value),
  isResponsibleDept: value?.isResponsibleDept ?? '0',
});

export const cloneNoticeRule = (value?: Partial<NoticeRule> | null): NoticeRule => ({
  ...createEmptyNoticeRule(),
  ...normalizePushTarget(value),
  time: typeof value?.time === 'number' ? value.time : null,
  isResponsibleDept: value?.isResponsibleDept ?? '0',
});

export const cloneNoticeRules = (rules?: NoticeRule[] | null): NoticeRule[] =>
  Array.isArray(rules) ? rules.map((item) => cloneNoticeRule(item)) : [];

export const hasSelectedTargets = (target?: PushTargetLike) => {
  const normalized = normalizePushTarget(target);
  return (
    normalized.userIds.length > 0 ||
    normalized.postIds.length > 0 ||
    normalized.roleIds.length > 0 ||
    normalized.deptIds.length > 0
  );
};

export const getPushTargetLabels = (target?: PushTargetLike) => {
  const normalized = normalizePushTarget(target);
  return {
    user: normalized.userIds.map((id) => userMap[id] ?? id),
    post: normalized.postIds.map((id) => postMap[id] ?? id),
    dept: normalized.deptIds.map((id) => deptMap[id] ?? id),
    role: normalized.roleIds.map((id) => roleMap[id] ?? id),
  };
};

export const formatPushTargetSummary = (target?: PushTargetLike) => {
  const labels = getPushTargetLabels(target);
  const items = [...labels.user, ...labels.post, ...labels.dept, ...labels.role];
  return items.length > 0 ? items.join('、') : '—';
};
