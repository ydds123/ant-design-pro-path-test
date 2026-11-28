/**
 * 特殊作业数据看板 —— 领域类型与维度常量
 *
 * 命名对齐《特殊作业看板-作业与报警详情列表字段方案》v0.2 的「数据映射」列：
 * 这里是 camelCase 的页面写法，每处注释给出对应的库字段，
 * 将来接真实接口时按注释逐项核对即可。
 *
 * 两条硬边界（来自同一份方案）：
 *   1. 只允许系统默认字段（`sys_custom_field_config.field_source=1`）、作业票固有系统字段，
 *      以及基于这些字段的名称翻译 / 状态归类；`field_source=2` 的自定义字段一律不进列表。
 *   2. 数据只保存源系统作业状态；生命周期分类在模型层即时归并。
 */

/** 八大特殊作业（GB 30871）。任务票不是作业类型，单独用 TASK_TYPE 表示。 */
export const WORK_TYPES = [
  '动火作业',
  '受限空间作业',
  '盲板抽堵作业',
  '高处作业',
  '吊装作业',
  '临时用电作业',
  '动土作业',
  '断路作业',
] as const;
export type WorkType = (typeof WORK_TYPES)[number];

/** 任务票在「作业票类型」列里的显示值，不参与八大特殊作业的统计 */
export const TASK_TYPE = '作业任务';

/**
 * 作业级别是**票据类型的子级**（父子结构：作业类型 → 作业级别），
 * 取值来自《安全作业票种类》表：
 *
 *   动火安全作业票   → 特级动火作业 / 一级动火作业 / 二级动火作业
 *   高处安全作业票   → Ⅰ级 / Ⅱ级 / Ⅲ级 / Ⅳ级高处作业
 *   吊装安全作业票   → 一级 / 二级 / 三级吊装作业
 *   受限空间 / 盲板抽堵 / 临时用电 / 动土 / 断路 → 不分级（库里是空值）
 *
 * 这个数组是**级别由高到低**的全局顺序。堆叠图按系列顺序自下而上画，
 * 所以动火是「特级在最下、二级在最上」，高处是「Ⅳ级最下、Ⅰ级最上」，
 * 吊装是「一级最下、三级最上」——各票种只用自己那几个子级，互不干扰。
 *
 * 每个票种的级别在附表里原本有合并档（「Ⅱ级、Ⅲ级高处作业」「二级、三级吊装作业」），
 * 这里按**单级**拆开统计：合并档是票据目录的写法，看板要能看出到底是哪一级多。
 */
export const WORK_LEVELS = [
  '特级',
  'Ⅳ级',
  '一级',
  'Ⅲ级',
  '二级',
  '三级',
  'Ⅱ级',
  'Ⅰ级',
] as const;
export type WorkLevel = (typeof WORK_LEVELS)[number];
export const NO_LEVEL = '不分级';

/** 父级（作业类型）→ 子级（作业级别），按级别由高到低；空数组 = 该票种不分级 */
export const WORK_TYPE_LEVELS: Record<WorkType, readonly WorkLevel[]> = {
  动火作业: ['特级', '一级', '二级'],
  高处作业: ['Ⅳ级', 'Ⅲ级', 'Ⅱ级', 'Ⅰ级'],
  吊装作业: ['一级', '二级', '三级'],
  受限空间作业: [],
  盲板抽堵作业: [],
  临时用电作业: [],
  动土作业: [],
  断路作业: [],
};

/**
 * 作业票种类 = 作业类型（父级）+ 作业级别（子级）。
 *
 * `workLevel` 为空串表示「这个类型不分级」——受限空间、盲板抽堵、临时用电、
 * 动土、断路都是这一类，它们在界面上就是树里的一个叶子。
 * 筛选、下钻、导出条件全部用它表达，不再把「类型」和「级别」拆成两个独立条件：
 * 拆开之后「选了动火全部级别，又只选高处Ⅰ级」这种组合根本没有交集可言。
 */
export interface WorkKind {
  workType: WorkType;
  workLevel: WorkLevel | '';
}

/** 种类的稳定字符串键：TreeSelect 的 value 与查询计数都用它 */
export const kindKey = (kind: WorkKind): string =>
  kind.workLevel ? `${kind.workType}|${kind.workLevel}` : kind.workType;

export const parseKindKey = (key: string): WorkKind => {
  const [workType, workLevel] = key.split('|');
  return {
    workType: workType as WorkType,
    workLevel: (workLevel ?? '') as WorkLevel | '',
  };
};

/** 种类在界面上怎么念：级别 + 类型（特级动火作业、Ⅲ级高处作业）；不分级的就是类型名 */
export const kindLabel = (kind: WorkKind): string =>
  kind.workLevel ? `${kind.workLevel}${kind.workType}` : kind.workType;

/** 作业风险等级（票面风险辨识结论，不是作业级别） */
export const RISK_LEVELS = ['一般', '较大', '重大'] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

/** 票据形态：任务票是父行，子票挂在其下，单票独立成行 */
export const TICKET_KINDS = ['任务票', '子票', '单票'] as const;
export type TicketKind = (typeof TICKET_KINDS)[number];

/**
 * 生命周期五类；预约归入申请阶段，原始的「已预约」仍在详情里展示。
 * 「已终止」再按源状态细分手动终止 / 自动终止（见下方 TERMINATION_SUBSETS），
 * 子集只用于筛选与明细条件，环图等统计仍按五类口径。
 */
export const LIFECYCLE_STATUSES = [
  '已申请',
  '待签批',
  '进行中',
  '已验收',
  '已终止',
] as const;
export type LifeCycleStatus = (typeof LIFECYCLE_STATUSES)[number];

/** 源系统作业状态：数据文件中唯一保存的状态字段 */
export const WORK_STATUSES = [
  '已预约',
  '已申请',
  '待审批',
  '作业中',
  '已验收',
  '已取消',
  '已关闭',
] as const;
export type WorkStatus = (typeof WORK_STATUSES)[number];

/**
 * 「已终止」的两个子集：手动终止（源状态「已取消」）与自动终止（源状态「已关闭」）。
 *
 * 生命周期仍是五类（顶部指标与「作业状态分布」环图口径不变），子集只作为
 * 「作业状态」筛选里的二级选项与明细条件：选中子集时同时落到 `lifecycleStatuses=['已终止']`
 * 和 `workStatuses=['已取消' | '已关闭']`，这样看板、明细、导出的条数才对得上。
 */
export const TERMINATION_SUBSETS = [
  { kind: 'manual', label: '手动终止', status: '已取消' },
  { kind: 'automatic', label: '自动终止', status: '已关闭' },
] as const;
export type TerminationKind = (typeof TERMINATION_SUBSETS)[number]['kind'];

/** 终止子集的展示名（手动终止 / 自动终止） */
export const terminationSubsetLabel = (kind: TerminationKind): string =>
  TERMINATION_SUBSETS.find((item) => item.kind === kind)?.label ?? kind;

/** 源状态 → 终止子集；不是「已取消 / 已关闭」的返回 undefined */
export const terminationSubsetOfStatus = (status: WorkStatus) =>
  TERMINATION_SUBSETS.find((item) => item.status === status);

/** 与特殊作业过程相关的报警类型 */
export const ALARM_TYPES = [
  '气体检测超时',
  '气体超限',
  '监护人离岗',
  '审批人未到现场',
  '未提级审批',
  '无证作业',
  '作业区域气体报警',
] as const;
export type AlarmType = (typeof ALARM_TYPES)[number];

export const ALARM_PRIORITIES = ['一般', '较高', '紧急'] as const;
export type AlarmPriority = (typeof ALARM_PRIORITIES)[number];

/**
 * 报警优先级的展示名：与人员定位看板同一套叫法（一级紧急 / 二级重要 / 三级一般）。
 * 数据里的取值仍然是「紧急 / 较高 / 一般」，只在展示层翻译——两套看板说的是同一件事，
 * 同一个优先级换个页面换种叫法，读的人会以为是两个字段（明细里筛的、导出的都跟着变）。
 */
export const PRIORITY_LABEL: Record<AlarmPriority, string> = {
  紧急: '一级紧急报警',
  较高: '二级重要报警',
  一般: '三级一般报警',
};

export const priorityLabel = (priority: string): string =>
  PRIORITY_LABEL[priority as AlarmPriority] ?? priority;

export const CONFIRM_STATUSES = ['待确认', '已确认'] as const;
export type ConfirmStatus = (typeof CONFIRM_STATUSES)[number];

export const HANDLE_STATUSES = ['待处理', '已处理', '已忽略'] as const;
export type HandleStatus = (typeof HANDLE_STATUSES)[number];

/**
 * 消警状态：独立字段，不参与顶部「未处置报警总数」的口径。
 * 用词与人员定位看板统一（都叫「消警」）——同一件事在两套看板里换名字，
 * 看的人会以为是两个字段。
 */
export const CANCEL_STATUSES = ['未消警', '已消警'] as const;
export type CancelStatus = (typeof CANCEL_STATUSES)[number];

/** 由确认、处理、消警三个原始字段判定出的互斥闭环状态 */
export const ALARM_STATUSES = [
  '待确认未消警',
  '待处理未消警',
  '已处理未消警',
  '已忽略未消警',
  '已消警',
] as const;
export type AlarmStatus = (typeof ALARM_STATUSES)[number];

/** 作业人员：作业人员字段的结构化名单，带单位属性 */
export interface Worker {
  name: string;
  /** 人员所属单位；本厂人员为内部部门 */
  company: string;
  /** 是否承包商人员，用来判定整张票的性质 */
  isContractor: boolean;
}

/** 作业票（任务票 / 子票 / 单票共用一张表） */
export interface WorkTicket {
  id: string;
  /** source_table + source_pk 的组合键（方案 §3.1），原型里与 id 一致 */
  sourceKey: string;
  /** 作业编号 */
  code: string;
  ticketKind: TicketKind;
  /** 子票所属任务票；单票与任务票为空 */
  parentId: string | null;
  /** 作业票类型：八大特殊作业之一，任务票为「作业任务」 */
  jobTypeName: WorkType | typeof TASK_TYPE;
  /** 作业级别；不带级别的票种为空串 */
  workLevel: WorkLevel | '';
  riskLevel: RiskLevel;
  /** 作业内容 */
  workName: string;
  /** 作业区域名称 */
  areaName: string;
  /** 作业单位名称 */
  workUnitName: string;
  /** 申请部门名称 */
  applicantDeptName: string;
  applicant: string;
  applicationTime: string;
  planStartTime: string;
  planEndTime: string;
  actualStartTime: string;
  actualEndTime: string;
  /** 作业阶段：当前所处业务节点 */
  phase: string;
  /** 源系统作业状态；数据中不再另存生命周期状态 */
  workStatus: WorkStatus;
  supervisors: string[];
  guardian: string;
  workers: Worker[];
  /** 由作业人员推导：任一作业人员来自承包商，人员性质即归为承包商 */
  isContractor: boolean;
  workflowName: string;
  currentApprover: string;
  /** 固定为 1：本看板只用系统默认字段 */
  fieldSource: 1;
}

/** 报警记录：一行一条，取系统报警表及系统关联数据 */
export interface AlarmRecord {
  id: string;
  /** 报警首次发生时间 */
  alarmTime: string;
  alarmType: AlarmType;
  /** 报警来源业务模块，用于拼「业务模块-报警类型」完整名称 */
  businessModule: string;
  priority: AlarmPriority;
  workId: string;
  workCode: string;
  /** 关联作业票类型 */
  workPermitCategory: WorkType | typeof TASK_TYPE | '';
  areaName: string;
  content: string;
  confirmStatus: ConfirmStatus;
  confirmer: string;
  confirmTime: string;
  handleStatus: HandleStatus;
  handler: string;
  handleTime: string;
  handleNote: string;
  cancelStatus: CancelStatus;
  cancelTime: string;
  /** 责任部门 */
  responseDept: string;
  fieldSource: 1;
}

/** 看板维度定义（data/dashboard-config.json） */
export interface DashboardConfig {
  generatedAt: string;
  source: string;
  scope: string;
  /** 数据覆盖的完整日期区间，用于区间选择与数据边界提示 */
  periodDates: string[];
  snapshotTime: string;
  /** 默认统计区间（近 7 天） */
  defaultRange: [string, string];
  areas: string[];
  /** 作业单位原始字典：只用于明细展示「谁来干活」，不参与申请单位口径 */
  workUnits: string[];
  /** 申请部门原始字典：即「申请单位」口径（见 applicationUnitOf） */
  applicantDepts: string[];
  responseDepts: string[];
  /** 判定「高风险作业」的级别集合；只对有级别的票种生效（方案 §5） */
  highRiskLevels: string[];
  /** 口径说明，页面顶部提示直接读它，避免同一口径两处各写一遍 */
  calibers: { label: string; text: string }[];
}

/** 看板上生效的筛选条件 */
export interface DashboardFilter {
  /** 作业类指标采用的时间字段；报警类指标始终按报警时间 */
  dateField: WorkDateField;
  dateRange: [string, string];
  /** 作业票种类（作业类型 + 作业级别）；空数组 = 不限 */
  kinds: WorkKind[];
  areas: string[];
  lifecycleStatuses: LifeCycleStatus[];
  /** 已终止的二级子集：已取消=手动终止、已关闭=自动终止；空数组 = 已终止不再细分 */
  workStatuses: WorkStatus[];
  /** 申请单位：企业申请部门（applicantDeptName），唯一口径见 applicationUnitOf */
  applicantUnits: string[];
  alarmTypes: AlarmType[];
  alarmPriorities: AlarmPriority[];
  responseDepts: string[];
}

export const WORK_DATE_FIELDS = [
  'applicationTime',
  'planStartTime',
  'planEndTime',
  'actualStartTime',
  'actualEndTime',
] as const;
export type WorkDateField = (typeof WORK_DATE_FIELDS)[number];

export const workDateFieldLabel = (field: WorkDateField) =>
  ({
    applicationTime: '申请时间',
    planStartTime: '计划开始时间',
    planEndTime: '计划结束时间',
    actualStartTime: '实际开始时间',
    actualEndTime: '实际结束时间',
  })[field];

/** 穿透到作业明细的条件；空对象 = 只看看板本身的范围 */
export interface WorkCriteria {
  /** 作业明细日期范围对应的时间字段；默认申请时间 */
  dateField?: WorkDateField;
  /** 可在作业明细中调整的日期范围 */
  dateRange?: [string, string];
  /** 作业票种类（作业类型 + 作业级别） */
  kinds?: WorkKind[];
  areas?: string[];
  lifecycleStatuses?: LifeCycleStatus[];
  /** 申请单位：企业申请部门（applicantDeptName） */
  applicantUnits?: string[];
  riskLevels?: RiskLevel[];
  /** 已终止的二级子集：已取消=手动终止、已关闭=自动终止 */
  workStatuses?: WorkStatus[];
  /** 只看任务票（树形父行） */
  onlyTasks?: boolean;
}

/** 穿透到报警明细的条件 */
export interface AlarmCriteria {
  alarmTypes?: AlarmType[];
  areas?: string[];
  priorities?: AlarmPriority[];
  /** 报警状态：确认 + 处理 + 消警归类后的闭环 5 状态 */
  statuses?: AlarmStatus[];
  responseDepts?: string[];
  /** 作业票种类：报警是挂在作业票上的，这里按关联票的种类收窄 */
  kinds?: WorkKind[];
  lifecycleStatuses?: LifeCycleStatus[];
  /** 已终止的二级子集：已取消=手动终止、已关闭=自动终止 */
  workStatuses?: WorkStatus[];
  /** 申请单位：企业申请部门（applicantDeptName） */
  applicantUnits?: string[];
  /** 只看未处置（待确认或待处理） */
  unhandledOnly?: boolean;
  /** 更细的时间窗（按天），与看板区间取交集 */
  dateRange?: [string, string];
}

/** 图表 / 指标卡点击后生成的明细请求 */
export type DrilldownRequest =
  | { kind: 'work'; title: string; work: WorkCriteria }
  | { kind: 'alarm'; title: string; alarm: AlarmCriteria };
