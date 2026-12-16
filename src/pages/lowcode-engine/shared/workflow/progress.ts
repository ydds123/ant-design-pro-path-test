/**
 * 审批进度展示规则（纯函数）。
 * Q-通用说明第 5 节：办理中的行办理完成时间显示「-」；待办理的行抵达时间显示「-」。
 */
import type { FlowRecordRow } from '../../engine/serviceContract';
import { fmtDateTimeSec } from '../format';

const DASH_TEXT = '-';

/** 办理中是 active，待办理是 pending。 */
export function flowArrivedAtText(row: FlowRecordRow): string {
  if (row.state === 'pending') {
    return DASH_TEXT;
  }
  return row.arrivedAt ? fmtDateTimeSec(row.arrivedAt) : DASH_TEXT;
}

export function flowCompletedAtText(row: FlowRecordRow): string {
  if (row.state === 'active' || row.state === 'pending') {
    return DASH_TEXT;
  }
  return row.completedAt ? fmtDateTimeSec(row.completedAt) : DASH_TEXT;
}

export function flowDurationText(row: FlowRecordRow): string {
  if (row.state === 'active' || row.state === 'pending') {
    return row.durationText ?? DASH_TEXT;
  }
  return row.durationText ?? DASH_TEXT;
}

export function flowCommentText(row: FlowRecordRow): string {
  return row.comment && row.comment.length > 0 ? row.comment : DASH_TEXT;
}

export function hasFlowAttachments(row: FlowRecordRow): boolean {
  return row.attachments.length > 0 || row.signatures.length > 0;
}
