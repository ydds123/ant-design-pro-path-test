import type { ConsequenceSeverity, EventRule, Priority, ResponseTimeLimit } from './data.d';

// ═══════════════════════════════════════════════════════════════
// Enum Maps
// ═══════════════════════════════════════════════════════════════

export const priorityMap: Record<string, string> = {
  '一级紧急报警': '一级紧急报警',
  '二级重要报警': '二级重要报警',
  '三级一般报警': '三级一般报警',
};

export const severityMap: Record<string, string> = {
  '高': '高 — 可能造成人员伤亡、重大财产损失或严重环境破坏',
  '中': '中 — 可能造成人员轻伤、中等财产损失或局部环境影响',
  '低': '低 — 无人员伤亡风险、轻微财产损失或轻微环境影响',
};

export const responseTimeLimitMap: Record<string, string> = {
  '≤ 5分钟': '≤ 5分钟',
  '5–15分钟': '5–15分钟',
  '> 15分钟': '> 15分钟',
};

export const subscriptionMap: Record<string, string> = {
  true: '已订阅',
  false: '未订阅',
};

export const priorityColorMap: Record<string, string> = {
  '一级紧急报警': 'red',
  '二级重要报警': 'orange',
  '三级一般报警': 'gold',
};

export const severityColorMap: Record<ConsequenceSeverity, string> = {
  '高': 'red',
  '中': 'orange',
  '低': 'gold',
};

// ═══════════════════════════════════════════════════════════════
// Priority Computation
// ═══════════════════════════════════════════════════════════════

/**
 * 报警优先级矩阵：后果严重性 × 允许响应时间
 *
 *               ≤ 5分钟       5–15分钟       > 15分钟
 *   高          一级紧急        一级紧急        二级重要
 *   中          一级紧急        二级重要        三级一般
 *   低          二级重要        三级一般        三级一般
 */
export const computePriority = (severity: ConsequenceSeverity | undefined, responseTimeLimit: ResponseTimeLimit | null | undefined): Priority | null => {
  if (!severity || !responseTimeLimit) return null;

  if (severity === '高') {
    return responseTimeLimit === '> 15分钟' ? '二级重要报警' : '一级紧急报警';
  }
  if (severity === '中') {
    if (responseTimeLimit === '≤ 5分钟') return '一级紧急报警';
    if (responseTimeLimit === '5–15分钟') return '二级重要报警';
    return '三级一般报警';
  }
  // severity === '低'
  if (responseTimeLimit === '≤ 5分钟') return '二级重要报警';
  return '三级一般报警';
};

// ═══════════════════════════════════════════════════════════════
// Mock Reference Data
// ═══════════════════════════════════════════════════════════════

export const userMap: Record<string, string> = {
  '张三': '张三',
  '李四': '李四',
  '王五': '王五',
  '赵六': '赵六',
};

export const deptMap: Record<string, string> = {
  '安环部': '安环部',
  '消防队': '消防队',
  '运维部': '运维部',
};

export const postMap: Record<string, string> = {
  '安全主管': '安全主管',
  '中控值守': '中控值守',
  '巡检员': '巡检员',
};

export const roleMap: Record<string, string> = {
  '值班经理': '值班经理',
  '应急指挥员': '应急指挥员',
  '园区管理员': '园区管理员',
};

export const userDirectory = [
  { personId: '张三', personName: '张三', jobNum: 'A1001', deptName: '安环部', postName: '安全主管' },
  { personId: '李四', personName: '李四', jobNum: 'A1002', deptName: '安环部', postName: '中控值守' },
  { personId: '王五', personName: '王五', jobNum: 'F2001', deptName: '消防队', postName: '巡检员' },
  { personId: '赵六', personName: '赵六', jobNum: 'O3001', deptName: '运维部', postName: '巡检员' },
];

export const postDirectory = [
  { postId: '安全主管', postName: '安全主管', postCode: 'POST-001' },
  { postId: '中控值守', postName: '中控值守', postCode: 'POST-002' },
  { postId: '巡检员', postName: '巡检员', postCode: 'POST-003' },
];

export const deptDirectory = [
  { deptId: '安环部', deptName: '安环部', deptCategory: 'SAFE' },
  { deptId: '消防队', deptName: '消防队', deptCategory: 'FIRE' },
  { deptId: '运维部', deptName: '运维部', deptCategory: 'OPS' },
];

export const roleDirectory = [
  { roleId: '值班经理', roleName: '值班经理' },
  { roleId: '应急指挥员', roleName: '应急指挥员' },
  { roleId: '园区管理员', roleName: '园区管理员' },
];

// ═══════════════════════════════════════════════════════════════
// Initial Mock Data
// ═══════════════════════════════════════════════════════════════

export const initialMockData: EventRule[] = [
  {
    id: 1,
    eventTypeCode: 'AREA_INTRUSION',
    eventTypeName: '区域入侵',
    brand: '海康',
    brandEventCode: '131588',
    isSubscribed: true,
    consequenceSeverity: '高',
    responseTimeLimit: '≤ 5分钟',
    priority: '一级紧急报警',
    handlestaff: { isResponsibleDept: "0", userIds: ['张三', '李四'], postIds: [], roleIds: [], deptIds: [] },
    noticeRules: [{ time: 30, isResponsibleDept: "0", userIds: ['王五'], postIds: [], roleIds: [], deptIds: [] }],
    alarmTemplate: '{摄像头}（{品牌厂商}）检测到{事件类型}，请立即处理',
    isPreset: true,
  },
  {
    id: 2,
    eventTypeCode: 'LINE_CROSS',
    eventTypeName: '越界侦测',
    brand: '海康',
    brandEventCode: '131585',
    isSubscribed: true,
    consequenceSeverity: '中',
    responseTimeLimit: '5–15分钟',
    priority: '二级重要报警',
    handlestaff: { isResponsibleDept: "0", userIds: ['李四'], postIds: [], roleIds: [], deptIds: [] },
    noticeRules: [],
    alarmTemplate: '{摄像头}（{品牌厂商}）检测到{事件类型}，请立即处理',
    isPreset: true,
  },
  {
    id: 3,
    eventTypeCode: 'FIRE_SMOKE',
    eventTypeName: '烟火检测',
    brand: '海康',
    brandEventCode: '192514',
    isSubscribed: true,
    consequenceSeverity: '高',
    responseTimeLimit: '≤ 5分钟',
    priority: '一级紧急报警',
    handlestaff: { isResponsibleDept: "0", userIds: ['王五'], postIds: [], roleIds: [], deptIds: [] },
    noticeRules: [{ time: 30, isResponsibleDept: "0", userIds: ['张三'], postIds: [], roleIds: [], deptIds: [] }],
    alarmTemplate: '{摄像头}（{品牌厂商}）检测到{事件类型}，请立即处理',
    isPreset: true,
  },
  {
    id: 4,
    eventTypeCode: 'MOTION_DETECT',
    eventTypeName: '移动侦测',
    brand: '海康',
    brandEventCode: '131331',
    isSubscribed: false,
    consequenceSeverity: '低',
    responseTimeLimit: '> 15分钟',
    priority: '三级一般报警',
    handlestaff: { isResponsibleDept: "0", userIds: [], postIds: [], roleIds: [], deptIds: [] },
    noticeRules: [],
    alarmTemplate: '{摄像头}（{品牌厂商}）检测到{事件类型}，请立即处理',
    isPreset: true,
  },
  {
    id: 5,
    eventTypeCode: 'VIDEO_BLOCK',
    eventTypeName: '视频遮挡',
    brand: '海康',
    brandEventCode: '131330',
    isSubscribed: false,
    consequenceSeverity: '低',
    responseTimeLimit: '> 15分钟',
    priority: '三级一般报警',
    handlestaff: { isResponsibleDept: "0", userIds: [], postIds: [], roleIds: [], deptIds: [] },
    noticeRules: [],
    alarmTemplate: '{摄像头}（{品牌厂商}）检测到{事件类型}，请立即处理',
    isPreset: true,
  },
  {
    id: 6,
    eventTypeCode: 'LOITERING',
    eventTypeName: '徘徊侦测',
    brand: '海康',
    brandEventCode: '131590',
    isSubscribed: true,
    consequenceSeverity: '低',
    responseTimeLimit: '> 15分钟',
    priority: '三级一般报警',
    handlestaff: { isResponsibleDept: "0", userIds: [], postIds: [], roleIds: [], deptIds: [] },
    noticeRules: [],
    alarmTemplate: '{摄像头}（{品牌厂商}）检测到{事件类型}，请立即处理',
    isPreset: true,
  },
  {
    id: 7,
    eventTypeCode: 'CROWD',
    eventTypeName: '人员聚集',
    brand: '海康',
    brandEventCode: '131593',
    isSubscribed: true,
    consequenceSeverity: '高',
    responseTimeLimit: '≤ 5分钟',
    priority: '一级紧急报警',
    handlestaff: { isResponsibleDept: "0", userIds: ['张三'], postIds: [], roleIds: [], deptIds: [] },
    noticeRules: [],
    alarmTemplate: '{摄像头}（{品牌厂商}）检测到{事件类型}，请立即处理',
    isPreset: true,
  },
  {
    id: 8,
    eventTypeCode: 'FALL_DOWN',
    eventTypeName: '倒地',
    brand: '海康',
    brandEventCode: '131605',
    isSubscribed: true,
    consequenceSeverity: '高',
    responseTimeLimit: '≤ 5分钟',
    priority: '一级紧急报警',
    handlestaff: { isResponsibleDept: "0", userIds: ['张三'], postIds: [], roleIds: [], deptIds: [] },
    noticeRules: [],
    alarmTemplate: '{摄像头}（{品牌厂商}）检测到{事件类型}，请立即处理',
    isPreset: true,
  },
  {
    id: 9,
    eventTypeCode: 'SCENE_CHANGE',
    eventTypeName: '场景变更',
    brand: '海康',
    brandEventCode: '131612',
    isSubscribed: false,
    consequenceSeverity: '低',
    responseTimeLimit: '> 15分钟',
    priority: '三级一般报警',
    handlestaff: { isResponsibleDept: "0", userIds: [], postIds: [], roleIds: [], deptIds: [] },
    noticeRules: [],
    alarmTemplate: '{摄像头}（{品牌厂商}）检测到{事件类型}，请立即处理',
    isPreset: true,
  },
  {
    id: 10,
    eventTypeCode: 'BLUR',
    eventTypeName: '虚焦',
    brand: '海康',
    brandEventCode: '131613',
    isSubscribed: false,
    consequenceSeverity: '低',
    responseTimeLimit: '> 15分钟',
    priority: '三级一般报警',
    handlestaff: { isResponsibleDept: "0", userIds: [], postIds: [], roleIds: [], deptIds: [] },
    noticeRules: [],
    alarmTemplate: '{摄像头}（{品牌厂商}）检测到{事件类型}，请立即处理',
    isPreset: true,
  },
];
