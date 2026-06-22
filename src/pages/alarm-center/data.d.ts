/** 报警优先级 */
export type AlarmPriority = '1' | '2' | '3';

/** 确认状态 */
export type ConfirmStatus = '1' | '2';

/** 处理状态 */
export type HandleStatus = '1' | '2' | '3';

/** 消警状态 */
export type CancelStatus = '1' | '2';

/** 报警记录 */
export interface AlarmRecord {
  recordId: number;
  alarmTime: string;
  category: string;
  businessTemplate: string;
  alarmType: string;
  alarmTargetObj: string;
  alarmContent: string;
  alarmPriority: AlarmPriority;
  alarmPriorityDesc: string;
  alarmPriorityColor: string;
  responseDeptName: string;
  confirmStatus: ConfirmStatus;
  confirmerName: string;
  confirmTime: string;
  handleStatus: HandleStatus;
  handlerName: string;
  handleTime: string;
  handleDesc: string;
  handleTimeLong: string;
  cancelStatus: CancelStatus;
  cancelTime: string;
  /** 抄送人员 — 用于「我的抄送」Tab 筛选 */
  ccUsers: string[];
  /** 抓拍图片附件（AI视频报警特有） */
  attachments?: string[];
}

/** 统计面板行 */
export interface StatsRow {
  businessTemplate: string;
  alarmType: string;
  priorities: StatsPriorityCell[];
}

export interface StatsPriorityCell {
  priorityId: string;
  priorityName: string;
  color: string;
  pendingConfirm: number;
  confirmedNotHandled: number;
  handledNotCanceled: number;
  ignoredNotCanceled: number;
}

/** 左侧树节点 */
export interface TreeNodeData {
  dictLabel: string;
  dictValue: string;
  parentLabel?: string;
  children?: TreeNodeData[];
}
