export type Priority = '一级紧急报警' | '二级重要报警' | '三级一般报警';

export type ConsequenceSeverity = '高' | '中' | '低';

export type ResponseTimeLimit = '≤ 5分钟' | '5–15分钟' | '> 15分钟';

/** 四维度推送目标 */
export interface PushTarget {
  userIds: string[];
  postIds: string[];
  roleIds: string[];
  deptIds: string[];
}

/** 报警处理人员 */
export interface HandleStaff extends PushTarget {
  isResponsibleDept: '0' | '1';
}

/** 分级通知规则 */
export interface NoticeRule extends PushTarget {
  time: number | null;
  isResponsibleDept: '0' | '1';
}

export interface EventRule {
  id: number;
  eventTypeCode: string;
  eventTypeName: string;
  brand: string;
  brandEventCode: string;
  isSubscribed: boolean;
  consequenceSeverity: ConsequenceSeverity;
  responseTimeLimit: ResponseTimeLimit | null;
  priority: Priority | null;
  handlestaff: HandleStaff;
  noticeRules: NoticeRule[];
  alarmTemplate: string;
  isPreset: boolean;
}

/** SelectPush 组件回传的四维度展示数据（仅用于模板渲染，不持久化） */
export interface PushDisplayData {
  pushUser: { name: string; id: string }[];
  pushPost: { name: string; id: string }[];
  pushRole: { name: string; id: string }[];
  pushDept: { name: string; id: string }[];
}
