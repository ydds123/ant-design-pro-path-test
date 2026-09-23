/**
 * 人员定位看板 —— 数据契约
 *
 * 2026-09-16 切换到真实字段口径（来源：`alarmRecord_1789538639840.xlsx` +
 * 与用户约定的 7 类报警类型）。字段名与真实系统一致，看板不做二次命名。
 *
 *   alarm-records.json      报警明细（16 字段）
 *   person-positions.json   人数统计快照（10 字段 + 快照日/时间）
 *   dashboard-config.json   维度词表
 */

// ---------------------------------------------------------------------------
// 维度元数据
// ---------------------------------------------------------------------------

export interface DimMeta {
  code: string;
  name: string;
  color?: string;
}

/** 人员类型：内部员工 / 承包商人员 / 访客/物流司机 */
export interface IdentityMeta extends DimMeta {
  color: string;
}

/** 区域：功能分区（由装置单元归并而来，另有几个新增分区不对应装置单元） */
export interface AreaMeta extends DimMeta {
  color: string;
}

/** 报警主体：区域类 / 人员类 / 设备类 */
export interface AlarmSubjectMeta extends DimMeta {
  color: string;
}

/** 报警类型：7 类，各自挂在某个主体下 */
export interface AlarmTypeMeta extends DimMeta {
  color: string;
  subject: string;
}

export interface PriorityMeta extends DimMeta {
  color: string;
}

/** 闭环状态：由三个状态字段推导出的互斥 5 片 */
export interface ClosedLoopMeta extends DimMeta {
  color: string;
}

export interface DashboardConfig {
  generatedAt: string;
  seed: number;
  source: string;
  scope: string;
  /** 数据覆盖的每一天（报警趋势的类目轴） */
  periodDates: string[];
  snapshotDates: string[];
  /** 最新一次快照时间（"实时快照"文案） */
  snapshotTime: string;
  defaultDateRange: number;
  identities: IdentityMeta[];
  areas: AreaMeta[];
  alarmSubjects: AlarmSubjectMeta[];
  alarmTypes: AlarmTypeMeta[];
  /** 类型 → 主体（按主体分组时查这张表） */
  alarmTypeSubject: Record<string, string>;
  priorities: PriorityMeta[];
  units: DimMeta[];
  departments: DimMeta[];
  confirmStatuses: DimMeta[];
  handleStatuses: DimMeta[];
  clearStatuses: DimMeta[];
  /** 闭环饼图的 5 片，顺序即判定优先级 */
  closedLoopStates: ClosedLoopMeta[];
}

// ---------------------------------------------------------------------------
// 明细记录
// ---------------------------------------------------------------------------

/** 报警明细：字段与真实系统一一对应 */
export interface AlarmRecord {
  record_id: string;
  /** `YYYY-MM-DD HH:mm:ss` */
  alarm_time: string;
  /** 7 类之一 */
  alarm_type: string;
  /** 区域类挂装置单元，人员类挂「姓名+电话(单位)」，设备类挂定位卡号 */
  alarm_target: string;
  alarm_content: string;
  /** 一级紧急报警 / 二级重要报警 / 三级一般报警 */
  priority: string;
  /** 区域（功能分区之一） */
  area: string;
  department: string | null;
  unit: string;
  confirm_status: string;
  confirmer: string | null;
  confirm_time: string | null;
  handle_status: string;
  handler: string | null;
  handle_time: string | null;
  handle_note: string | null;
  /**
   * 处理时长（秒）；未处理为 null。
   * 注意口径：文件里存的是「报警 → 处理完成」，而看板展示的「处理时长」是
   * 「确认 → 处理完成」（见 aggregate.handleDurationSeconds），两者差一段「报警→确认」。
   */
  handle_duration_sec: number | null;
  /** 处理时长的原始文本形态，如 `0小时0分钟52秒`；口径同 handle_duration_sec */
  handle_duration_text: string | null;
  clear_status: string;
  /** 自动消警时间；与「已消警」严格对应 */
  auto_clear_time: string | null;
  /** 报警主体：区域类 / 人员类 / 设备类 */
  subject: string;
}

/** 人数统计快照：一次快照 = 一份完整名单（含离线人员） */
export interface PersonPositionRecord {
  snapshot_date: string;
  snapshot_time: string;
  person_id: string;
  employee_no: string;
  person_name: string;
  /** 内部员工 / 承包商人员 / 访客/物流司机 */
  identity: string;
  org: string;
  post: string;
  online: boolean;
  card_no: string;
  /** 定位卡电量（0–100） */
  card_battery: number;
  /**
   * 低电量持续时长（分钟）：电量跌破分档线（<30%）之后已经持续了多久。
   * **只有低电量才有值**，其余为 null——「没这个数据」和「持续 0 分钟」是两件事，
   * 落成 0 会让明细里的「不足 1 小时」把正常电量的人也捞进来。
   */
  low_battery_duration_min: number | null;
  /** 低电量持续时长的展示文本，如 `3时05分`；非低电量为 null */
  low_battery_duration_text: string | null;
  /** 当前区域（功能分区之一） */
  area: string;
  area_name: string;
  updated_at: string;
}

export interface AlarmRecordsFile {
  source: string;
  description: string;
  recordCount: number;
  records: AlarmRecord[];
}

export interface PersonPositionsFile {
  source: string;
  description: string;
  recordCount: number;
  records: PersonPositionRecord[];
}

// ---------------------------------------------------------------------------
// 图表视图类型（形状与切换前一致，只换数据来源）
// ---------------------------------------------------------------------------

/** 占比类切分的一项：报警类型分析、闭环状态共用 */
export interface RatioItem {
  key: string;
  name: string;
  value: number;
  percent: number;
  color: string;
}

export interface DeltaInfo {
  value: number;
  previous: number;
  deltaPercent: number | null;
}

export interface OnlineStats {
  snapshotDate: string;
  snapshotTime: string;
  total: DeltaInfo;
  byIdentity: (DeltaInfo & { code: string; name: string; color: string })[];
  /** 定位卡电量低于阈值的在线人数 */
  lowBattery: number;
}

export interface AlarmMetrics {
  total: DeltaInfo;
  todayNew: number;
  /** 处理状态 = 待处理 */
  pending: DeltaInfo;
  /** 消警状态 = 未消警 */
  toClose: DeltaInfo;
}

export interface TrendPoint {
  /** 这个点代表的时间段起始日（天/周/月桶都取起始日）；轴上的文案由面板格式化 */
  date: string;
  /** 这个点覆盖的**真实**起止日期（含首尾）：下钻按它查，不能只用 date */
  from: string;
  to: string;
  /** 当天新增报警总数（= 各主体之和） */
  total: number;
  /**
   * 当天新增报警按**主体**拆开：区域类 / 人员类 / 设备类。
   * key 与 config.alarmSubjects 的 code 一致；主体由报警类型决定，
   * 所以各主体之和恒等于 total。
   */
  bySubject: Record<string, number>;
}

/** 区域 × 维度 的堆叠条（区域人数统计、高频报警分析共用） */
export interface StackBreakdown {
  areaId: string;
  areaName: string;
  total: number;
  /** 堆叠段：人数统计里是身份，高频报警里是报警主体 */
  byType: { code: string; name: string; value: number }[];
}

/**
 * 部门 × 低电量人数（低电量人数统计）。
 *
 * 只留「人数」一列：这张图只数**电量低（＜30%）**的在线人员，不像「区域人数统计」
 * 那样按身份堆叠。电量三档的完整拆分仍在明细弹窗里（那边可以按档位自由筛）。
 *
 * 不复用 StackBreakdown：那个类型的字段名是 areaId / areaName（区域维度），
 * 塞部门进去会让「区域人数」和「低电量人数」两张图的代码看着像在算同一件事。
 */
export interface BatteryBreakdown {
  /** 所属部门/单位 */
  org: string;
  /** 该部门**电量低**的在线人数 */
  total: number;
}

export interface GatherTrendPoint {
  /** 这个点代表的时间段起始日（天/周/月桶都取起始日） */
  date: string;
  /** 这个点覆盖的真实起止日期（含首尾） */
  from: string;
  to: string;
  /**
   * 当天各等级的聚集报警条数（key = GATHER_LEVELS 的 code）。
   * 【只有人员聚集报警才有等级】，所以三档之和就是当天全部聚集报警；
   * 某一档当天没有报警是 0，不是缺键——折线要走 0 不断线。
   */
  byLevel: Record<string, number>;
}

export interface GatherAreaItem {
  areaId: string;
  areaName: string;
  count: number;
  /** 该区域各等级的聚集报警条数（key = GATHER_LEVELS 的 code）；三档之和 = count */
  byLevel: Record<string, number>;
}

export interface ResponseStageMetric {
  minutes: number | null;
  samples: number;
}

export interface ResponseEfficiencyItem {
  typeCode: string;
  typeName: string;
  /** 报警 → 确认 */
  confirm: ResponseStageMetric;
  /** 确认 → 处理完成 */
  handle: ResponseStageMetric;
  /** 处理/忽略 → 自动消警 */
  close: ResponseStageMetric;
}

export interface DashboardData {
  filter: DashboardFilter;
  range: [string, string];
  online: OnlineStats;
  alarmMetrics: AlarmMetrics;
  alarmByType: RatioItem[];
  alarmTrend: TrendPoint[];
  areaPopulation: StackBreakdown[];
  /** 低电量人数统计：部门 × 低电量在线人数（人员快照口径） */
  lowBatteryByOrg: BatteryBreakdown[];
  /** 高频报警分析：区域 × 报警主体 */
  hotspotByArea: StackBreakdown[];
  gatherTrend: GatherTrendPoint[];
  gatherAreas: GatherAreaItem[];
  closedLoop: RatioItem[];
  responseEfficiency: ResponseEfficiencyItem[];
  coverage: Coverage;
}

/** 数据覆盖情况（区间远大于数据跨度时页面要如实提示） */
export interface Coverage {
  from: string;
  to: string;
  days: number;
  dataDays: number;
  partial: boolean;
}

// ---------------------------------------------------------------------------
// 筛选
// ---------------------------------------------------------------------------

export interface DashboardFilter {
  dateRange: [string, string];
  /** 人员类型（人数统计用） */
  identities: string[];
  areas: string[];
  alarmTypes: string[];
  /** 报警优先级：一级紧急报警 / 二级重要报警 / 三级一般报警 */
  priorities: string[];
  /** 责任部门 */
  departments: string[];
  /**
   * 报警状态：闭环 5 片（待确认未消警 / 待处理未消警 / 已处理未消警 /
   * 已忽略未消警 / 已消警）——除「已消警」外都是未消警里的，片名自带口径。
   * 与饼图同一套口径——确认/处理/消警三列是它的原始字段，不再单独做筛选项，
   * 否则同一个状态会有两套说法。
   */
  closedLoopStates: string[];
}
