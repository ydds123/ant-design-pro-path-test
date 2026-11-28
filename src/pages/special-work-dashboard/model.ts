/**
 * 特殊作业看板 —— 口径与聚合
 *
 * 页面里不出现任何硬编码的图表数字：所有数值都由这里从 data/ 下的 JSON 明细算出来。
 * 口径集中在本文件，图上的 tooltip / 提示文案与明细表读的是同一份实现。
 */
import dayjs from 'dayjs';
import alarmFile from './data/alarm-records.json';
import configFile from './data/dashboard-config.json';
import workFile from './data/work-tickets.json';
import {
  ALARM_TYPES,
  type AlarmCriteria,
  type AlarmRecord,
  type AlarmStatus,
  type AlarmType,
  type DashboardConfig,
  type DashboardFilter,
  kindKey,
  LIFECYCLE_STATUSES,
  type LifeCycleStatus,
  NO_LEVEL,
  type TerminationKind,
  WORK_DATE_FIELDS,
  WORK_LEVELS,
  WORK_TYPES,
  type WorkCriteria,
  type WorkKind,
  type WorkStatus,
  type WorkTicket,
  type WorkType,
} from './types';

export const config = configFile as unknown as DashboardConfig;
export const workTickets = workFile.records as unknown as WorkTicket[];
export const alarmRecords = alarmFile.records as unknown as AlarmRecord[];

/**
 * 申请单位：**筛选、统计、明细、导出共用的唯一口径**。
 *
 * 申请单位就是「哪个企业部门提的票」——取 `applicantDeptName`（申请部门）。
 * 作业单位 `workUnitName` 是「谁来干活」，承包商票上两者不是同一个单位，不参与这里：
 * 承包商作业的票照样按提出申请的企业部门归集。
 */
export const applicationUnitOf = (work: WorkTicket) => work.applicantDeptName;

/** 申请单位名册：数据里出现过的企业申请部门（只算子票与单票，与统计口径一致）。 */
export const applicantUnitNames = Array.from(
  new Set(
    workTickets
      .filter((work) => work.ticketKind !== '任务票')
      .map(applicationUnitOf),
  ),
).sort((a, b) => a.localeCompare(b, 'zh-CN'));

export const TODAY = config.periodDates[config.periodDates.length - 1];
/** 时间字段可切换后，选择器边界必须覆盖所有作业时间里的最早日期 */
export const DATA_MIN_DATE = [
  config.periodDates[0],
  ...workTickets.flatMap((work) =>
    WORK_DATE_FIELDS.map((field) => work[field]).filter(Boolean),
  ),
]
  .map((value) => value.slice(0, 10))
  .sort()[0];

export const DEFAULT_FILTER: DashboardFilter = {
  dateField: 'applicationTime',
  dateRange: [addDays(config.defaultRange[0], 0), config.defaultRange[1]],
  kinds: [],
  areas: [],
  lifecycleStatuses: [],
  workStatuses: [],
  applicantUnits: [],
  alarmTypes: [],
  alarmPriorities: [],
  responseDepts: [],
};

export function addDays(day: string, delta: number): string {
  return dayjs(day).add(delta, 'day').format('YYYY-MM-DD');
}

// ---------------------------------------------------------------- 基础口径

/**
 * 作业数口径：只算子票与独立单票。
 * 任务票是组合容器——它下面挂着子票，把父行也计入会让同一套作业被数两遍。
 */
export const isCountableWork = (work: WorkTicket) =>
  work.ticketKind !== '任务票';

/** 源系统作业状态 → 看板生命周期分类；分类仅用于统计，不写回数据文件 */
export const lifecycleStatusOf = (status: WorkStatus): LifeCycleStatus => {
  if (status === '已预约' || status === '已申请') return '已申请';
  if (status === '待审批') return '待签批';
  if (status === '作业中') return '进行中';
  if (status === '已取消' || status === '已关闭') return '已终止';
  return '已验收';
};

/** 未处置报警：未消警，且仍处于待确认或待处理；与闭环 5 状态的前两片一致 */
export const isUnhandledAlarm = (alarm: AlarmRecord) =>
  alarm.cancelStatus !== '已消警' &&
  (alarm.confirmStatus === '待确认' || alarm.handleStatus === '待处理');

/**
 * 高危作业暂定配置：特级动火、一级动火、受限空间作业。
 * 后续接入后台配置时只替换这份组合，不引入独立的「风险等级」展示字段。
 */
export const highRiskKinds: WorkKind[] = [
  { workType: '动火作业', workLevel: '特级' },
  { workType: '动火作业', workLevel: '一级' },
  { workType: '受限空间作业', workLevel: '' },
];

/** 高危判断与指标卡下钻使用同一组「票据类型 + 票据级别」配置。 */
export const isHighRiskWork = (work: WorkTicket) =>
  highRiskKinds.some(
    (kind) =>
      kind.workType === work.jobTypeName && kind.workLevel === work.workLevel,
  );

/** 报警闭环状态：已消警优先，其余按确认、处理阶段归入一个互斥状态 */
export const alarmStatusOf = (alarm: AlarmRecord): AlarmStatus => {
  if (alarm.cancelStatus === '已消警') return '已消警';
  if (alarm.confirmStatus === '待确认') return '待确认未消警';
  if (alarm.handleStatus === '待处理') return '待处理未消警';
  if (alarm.handleStatus === '已忽略') return '已忽略未消警';
  return '已处理未消警';
};

/** 报警类型在列表里的完整名称：需要区分来源时带业务模块前缀 */
export const alarmTypeText = (alarm: AlarmRecord) =>
  alarm.businessModule === '作业区域气体监测'
    ? alarm.alarmType
    : `作业票报警-${alarm.alarmType}`;

/** 作业级别的展示值：不带级别的票种给「—」，堆叠图里另有归并档（见 levelBucket） */
export const levelText = (work: WorkTicket) => work.workLevel || '—';

/** 堆叠用的级别分档：不带级别归到「不分级」，避免图上出现空柱 */
export const levelBucket = (work: WorkTicket) => work.workLevel || NO_LEVEL;

export const isTerminatedWork = (work: WorkTicket) =>
  lifecycleStatusOf(work.workStatus) === '已终止';

/** 原始状态里的「已取消」归为手动终止，「已关闭」归为自动终止；其它状态返回 undefined。 */
export const terminationKindOf = (
  work: WorkTicket,
): TerminationKind | undefined =>
  work.workStatus === '已取消'
    ? 'manual'
    : work.workStatus === '已关闭'
      ? 'automatic'
      : undefined;

// ---------------------------------------------------------------- 看板筛选

const inRange = (value: string, range: [string, string]) => {
  const day = value.slice(0, 10);
  return day >= range[0] && day <= range[1];
};

const empty = (list: unknown[]) => list.length === 0;

/**
 * 票据种类匹配：类型相同，并且种类本身没写级别（= 这个类型的全部级别），
 * 或者写的级别正好等于这张票的级别档。
 *
 * 这样「动火作业全部级别」和「高处作业 Ⅰ级」可以同时选中——换成类型、级别两个
 * 独立条件表达不出来（两个数组之间是 AND，等于要求级别既是「全部」又是「Ⅰ级」）。
 */
export const matchesKind = (work: WorkTicket, kinds: WorkKind[]): boolean =>
  kinds.length === 0 ||
  kinds.some(
    (kind) =>
      kind.workType === work.jobTypeName &&
      (kind.workLevel === '' || kind.workLevel === levelBucket(work)),
  );

/** 这张票属于哪个种类（不分级的类型给空级别） */
export const workKindOf = (work: WorkTicket): WorkKind => ({
  workType: work.jobTypeName as WorkType,
  workLevel: (work.workLevel || '') as WorkKind['workLevel'],
});

export function filterWorks(
  filter: DashboardFilter,
  source: WorkTicket[] = workTickets,
): WorkTicket[] {
  return source.filter(
    (work) =>
      isCountableWork(work) &&
      Boolean(work[filter.dateField]) &&
      inRange(work[filter.dateField], filter.dateRange) &&
      matchesKind(work, filter.kinds) &&
      (empty(filter.areas) || filter.areas.includes(work.areaName)) &&
      (empty(filter.lifecycleStatuses) ||
        filter.lifecycleStatuses.includes(
          lifecycleStatusOf(work.workStatus),
        )) &&
      /** 已终止的二级子集：只在选了子集时收窄，父级「已终止」不细分 */
      (empty(filter.workStatuses) ||
        filter.workStatuses.includes(work.workStatus)) &&
      (empty(filter.applicantUnits) ||
        filter.applicantUnits.includes(applicationUnitOf(work))),
  );
}

export function filterAlarms(
  filter: DashboardFilter,
  source: AlarmRecord[] = alarmRecords,
): AlarmRecord[] {
  const byId = new Map(workTickets.map((work) => [work.id, work]));
  return source.filter((alarm) => {
    if (!inRange(alarm.alarmTime, filter.dateRange)) return false;
    if (
      !empty(filter.alarmTypes) &&
      !filter.alarmTypes.includes(alarm.alarmType)
    )
      return false;
    if (
      !empty(filter.alarmPriorities) &&
      !filter.alarmPriorities.includes(alarm.priority)
    )
      return false;
    if (!empty(filter.areas) && !filter.areas.includes(alarm.areaName))
      return false;
    if (
      !empty(filter.responseDepts) &&
      !filter.responseDepts.includes(alarm.responseDept)
    )
      return false;
    /**
     * 作业侧的条件对报警同样生效：报警是挂在作业票上的，
     * 「动了火」和「动火的报警」应该同时变化，否则两块数字各说各话。
     */
    const work = byId.get(alarm.workId);
    if (!work) return false;
    if (!matchesKind(work, filter.kinds)) return false;
    if (
      !empty(filter.lifecycleStatuses) &&
      !filter.lifecycleStatuses.includes(lifecycleStatusOf(work.workStatus))
    )
      return false;
    if (
      !empty(filter.workStatuses) &&
      !filter.workStatuses.includes(work.workStatus)
    )
      return false;
    if (
      !empty(filter.applicantUnits) &&
      !filter.applicantUnits.includes(applicationUnitOf(work))
    )
      return false;
    return true;
  });
}

// ---------------------------------------------------------------- 明细查询

/** 作业明细：看板筛选 ∩ 穿透条件 */
export function queryWorks(
  criteria: WorkCriteria,
  filter: DashboardFilter,
): WorkTicket[] {
  const dateField = criteria.dateField ?? 'planStartTime';
  const matched = filterWorks(filter).filter((work) => {
    const range = criteria.dateRange ?? filter.dateRange;
    if (!inRange(work[dateField], range)) return false;
    if (!matchesKind(work, criteria.kinds ?? [])) return false;
    if (
      !empty(criteria.areas ?? []) &&
      !criteria.areas?.includes(work.areaName)
    )
      return false;
    if (
      !empty(criteria.lifecycleStatuses ?? []) &&
      !criteria.lifecycleStatuses?.includes(lifecycleStatusOf(work.workStatus))
    )
      return false;
    if (
      !empty(criteria.applicantUnits ?? []) &&
      !criteria.applicantUnits?.includes(applicationUnitOf(work))
    )
      return false;
    if (
      !empty(criteria.riskLevels ?? []) &&
      !criteria.riskLevels?.includes(work.riskLevel)
    )
      return false;
    if (
      !empty(criteria.workStatuses ?? []) &&
      !criteria.workStatuses?.includes(work.workStatus)
    )
      return false;
    return true;
  });
  return matched.sort(sortWorks);
}

/** 作业票按计划开始时间倒序。 */
export function sortWorks(a: WorkTicket, b: WorkTicket): number {
  return b.planStartTime.localeCompare(a.planStartTime);
}

/**
 * 作业明细的树形行：任务票当父行（只提供层级上下文，不计入命中数），
 * 命中的子票挂在其下；独立单票自己一行。
 */
export interface WorkTreeRow extends WorkTicket {
  children?: WorkTreeRow[];
}

export function buildWorkTreeRows(
  matched: WorkTicket[],
  source: WorkTicket[] = workTickets,
): WorkTreeRow[] {
  const tasks = new Map(
    source
      .filter((work) => work.ticketKind === '任务票')
      .map((work) => [work.id, work]),
  );
  const childrenByParent = new Map<string, WorkTicket[]>();
  const rows: WorkTreeRow[] = [];
  for (const work of matched) {
    const parentId = work.parentId;
    const parent = parentId ? tasks.get(parentId) : undefined;
    // 父任务只承担关系上下文：只要子票命中，就必须回挂所属任务，不能把子票提升成根行。
    if (parent && parentId) {
      const group = childrenByParent.get(parentId) ?? [];
      group.push(work);
      childrenByParent.set(parentId, group);
    } else {
      rows.push({ ...work });
    }
  }
  for (const [parentId, children] of childrenByParent) {
    const parent = tasks.get(parentId);
    if (!parent) continue;
    rows.push({
      ...parent,
      children: children.sort(sortWorks).map((child) => ({ ...child })),
    });
  }
  return rows.sort(sortWorks);
}

/** 报警明细：看板筛选 ∩ 穿透条件；按报警产生时间倒序。 */
export function queryAlarms(
  criteria: AlarmCriteria,
  filter: DashboardFilter,
): AlarmRecord[] {
  const workById = new Map(workTickets.map((work) => [work.id, work]));
  const matched = filterAlarms(filter).filter((alarm) => {
    const range = criteria.dateRange ?? filter.dateRange;
    if (!inRange(alarm.alarmTime, range)) return false;
    if (
      !empty(criteria.alarmTypes ?? []) &&
      !criteria.alarmTypes?.includes(alarm.alarmType)
    )
      return false;
    if (
      !empty(criteria.areas ?? []) &&
      !criteria.areas?.includes(alarm.areaName)
    )
      return false;
    if (
      !empty(criteria.priorities ?? []) &&
      !criteria.priorities?.includes(alarm.priority)
    )
      return false;
    if (
      !empty(criteria.statuses ?? []) &&
      !criteria.statuses?.includes(alarmStatusOf(alarm))
    )
      return false;
    if (
      !empty(criteria.responseDepts ?? []) &&
      !criteria.responseDepts?.includes(alarm.responseDept)
    )
      return false;
    const work = workById.get(alarm.workId);
    if (!work) return false;
    if (!matchesKind(work, criteria.kinds ?? [])) return false;
    if (
      !empty(criteria.lifecycleStatuses ?? []) &&
      !criteria.lifecycleStatuses?.includes(lifecycleStatusOf(work.workStatus))
    )
      return false;
    if (
      !empty(criteria.workStatuses ?? []) &&
      !criteria.workStatuses?.includes(work.workStatus)
    )
      return false;
    if (
      !empty(criteria.applicantUnits ?? []) &&
      !criteria.applicantUnits?.includes(applicationUnitOf(work))
    )
      return false;
    if (criteria.unhandledOnly && !isUnhandledAlarm(alarm)) return false;
    return true;
  });
  return matched.sort((a, b) => b.alarmTime.localeCompare(a.alarmTime));
}

// ---------------------------------------------------------------- 聚合

export interface DashboardData {
  metrics: {
    totalWorks: number;
    pendingApproval: number;
    inProgress: number;
    highRisk: number;
    unhandledAlarms: number;
  };
  /** 厂区作业总数：按作业类型分组、按级别堆叠 */
  workTypeLevels: {
    name: WorkType;
    total: number;
    levels: Record<string, number>;
  }[];
  /** 图上要画的级别系列（只在数据里出现过的档，顺序固定） */
  levelSeries: string[];
  /** 申请单位统计：按申请单位统计作业票数 */
  applicationUnits: { name: string; value: number }[];
  /** 作业全生命周期状态分布（占比图） */
  lifecycle: { name: LifeCycleStatus; value: number }[];
  /** 作业区域频次排行 Top N */
  areaRank: { name: string; value: number }[];
  /** 票据终止分析：按作业类型分组、按手动 / 自动终止堆叠 */
  terminations: {
    name: WorkType;
    manual: number;
    automatic: number;
  }[];
  /** 报警时段分析：按天一条折线 */
  alarmTrend: { name: string; day: string; value: number }[];
  /** 报警类型与处置闭环：柱（未消警 / 已消警堆叠）+ 折线（闭环率） */
  alarmClosure: {
    name: AlarmType;
    unclosed: number;
    closed: number;
    total: number;
    rate: number;
  }[];
  /** 作业违规报警分析：按区域分组、按优先级堆叠的 Top N */
  violationRank: {
    name: string;
    normal: number;
    high: number;
    urgent: number;
  }[];
}

/** 排行图取前几名：区域 / 违规报警都按这个数截断 */
export const RANK_SIZE = 8;

const countBy = <T>(list: T[], keyOf: (item: T) => string) => {
  const map = new Map<string, number>();
  for (const item of list) {
    const key = keyOf(item);
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return map;
};

export function buildDashboardData(filter: DashboardFilter): DashboardData {
  const works = filterWorks(filter);
  const alarms = filterAlarms(filter);

  const levelNames = [...WORK_LEVELS, NO_LEVEL].filter((level) =>
    works.some((work) => levelBucket(work) === level),
  );

  const trendDays = daysBetween(filter.dateRange[0], filter.dateRange[1]);

  return {
    metrics: {
      totalWorks: works.length,
      pendingApproval: works.filter(
        (work) => lifecycleStatusOf(work.workStatus) === '待签批',
      ).length,
      inProgress: works.filter(
        (work) => lifecycleStatusOf(work.workStatus) === '进行中',
      ).length,
      highRisk: works.filter(isHighRiskWork).length,
      unhandledAlarms: alarms.filter(isUnhandledAlarm).length,
    },
    workTypeLevels: WORK_TYPES.map((name) => {
      const current = works.filter((work) => work.jobTypeName === name);
      return {
        name,
        total: current.length,
        levels: Object.fromEntries(
          levelNames.map((level) => [
            level,
            current.filter((work) => levelBucket(work) === level).length,
          ]),
        ),
      };
    }),
    levelSeries: levelNames,
    applicationUnits: Array.from(countBy(works, applicationUnitOf))
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name)),
    lifecycle: LIFECYCLE_STATUSES.map((name) => ({
      name,
      value: works.filter((work) => lifecycleStatusOf(work.workStatus) === name)
        .length,
    })),
    areaRank: Array.from(countBy(works, (work) => work.areaName))
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name))
      .slice(0, RANK_SIZE),
    terminations: WORK_TYPES.map((name) => {
      const current = works.filter(
        (work) => work.jobTypeName === name && isTerminatedWork(work),
      );
      return {
        name,
        manual: current.filter((work) => terminationKindOf(work) === 'manual')
          .length,
        automatic: current.filter(
          (work) => terminationKindOf(work) === 'automatic',
        ).length,
      };
    }),
    alarmTrend: trendDays.map((day) => ({
      name: day.slice(5),
      day,
      value: alarms.filter((alarm) => alarm.alarmTime.startsWith(day)).length,
    })),
    alarmClosure: ALARM_TYPES.map((name) => {
      const current = alarms.filter((alarm) => alarm.alarmType === name);
      const closed = current.filter(
        (alarm) => alarm.cancelStatus === '已消警',
      ).length;
      return {
        name,
        unclosed: current.length - closed,
        closed,
        total: current.length,
        rate: current.length ? Math.round((closed / current.length) * 100) : 0,
      };
    }),
    violationRank: Array.from(new Set(alarms.map((alarm) => alarm.areaName)))
      .map((name) => {
        const current = alarms.filter((alarm) => alarm.areaName === name);
        return {
          name,
          normal: current.filter((alarm) => alarm.priority === '一般').length,
          high: current.filter((alarm) => alarm.priority === '较高').length,
          urgent: current.filter((alarm) => alarm.priority === '紧急').length,
        };
      })
      .sort(
        (a, b) => b.normal + b.high + b.urgent - (a.normal + a.high + a.urgent),
      )
      .slice(0, RANK_SIZE),
  };
}

/** 区间内的每一天（含首尾） */
export function daysBetween(from: string, to: string): string[] {
  const days: string[] = [];
  let cursor = dayjs(from);
  const last = dayjs(to);
  while (!cursor.isAfter(last, 'day')) {
    days.push(cursor.format('YYYY-MM-DD'));
    cursor = cursor.add(1, 'day');
  }
  return days;
}

/** 趋势桶：日 / 周 / 月（与人员定位看板同一套口径，周从周一起算） */
export type TrendBucket = 'day' | 'week' | 'month';

/** 某一天落在哪个桶里，返回桶的起始日（月桶返回当月 1 日） */
export const bucketStartOf = (date: string, bucket: TrendBucket): string => {
  if (bucket === 'day') return date;
  const day = dayjs(date);
  return bucket === 'week'
    ? day.subtract((day.day() + 6) % 7, 'day').format('YYYY-MM-DD')
    : day.startOf('month').format('YYYY-MM-DD');
};

/**
 * 报警时段分析：把「一天一个点」按桶合并成「一个桶一个点」。
 *
 * 桶的 `from` 是桶起点、`to` 是桶内最后一个**有数据**的日子（不越过区间末）——
 * 下钻按 `from ~ to` 查，点上的数字和明细条数才对得上；
 * 拿桶起点单独去查，点了一周只会筛出一天。
 */
export function bucketAlarmTrend(
  daily: { day: string; value: number }[],
  bucket: TrendBucket,
): { from: string; to: string; value: number }[] {
  const groups = new Map<string, { from: string; to: string; value: number }>();
  for (const point of daily) {
    const from = bucketStartOf(point.day, bucket);
    const current = groups.get(from);
    if (current) {
      current.value += point.value;
      current.to = point.day;
    } else {
      groups.set(from, { from, to: point.day, value: point.value });
    }
  }
  return [...groups.values()].sort((a, b) => a.from.localeCompare(b.from));
}

/**
 * 统计区间 → 趋势桶（自动档），与人员定位看板同一套规则：
 * 日 / 周区间按天，月区间按周，年区间按月；自定义按跨度分档（>360 天按月、>30 天按周）。
 */
export function autoTrendBucket(
  rangeMode: string,
  range: [string, string],
): TrendBucket {
  if (rangeMode === '日' || rangeMode === '周') return 'day';
  if (rangeMode === '月') return 'week';
  if (rangeMode === '年') return 'month';
  const days = daysBetween(range[0], range[1]).length;
  return days > 360 ? 'month' : days > 30 ? 'week' : 'day';
}

/** 筛选下拉里的条数：口径与 filterWorks / filterAlarms 完全一致 */
export const workFacetCounts = (filter: DashboardFilter) => {
  const works = filterWorks(filter);
  return {
    /** 每个票种的条数，键是 kindKey（不分级的类型用类型名当键） */
    kinds: countBy(works, (work) => kindKey(workKindOf(work))),
    areas: countBy(works, (work) => work.areaName),
    lifecycleStatuses: countBy(works, (work) =>
      lifecycleStatusOf(work.workStatus),
    ),
    /** 「已终止」两个子集的条数：手动终止 / 自动终止 */
    terminationKinds: countBy(
      works.filter(isTerminatedWork),
      (work) => terminationKindOf(work) ?? '',
    ),
    applicantUnits: countBy(works, applicationUnitOf),
  };
};

export const alarmFacetCounts = (filter: DashboardFilter) => {
  const alarms = filterAlarms(filter);
  return {
    alarmTypes: countBy(alarms, (alarm) => alarm.alarmType),
    alarmPriorities: countBy(alarms, (alarm) => alarm.priority),
    areas: countBy(alarms, (alarm) => alarm.areaName),
    responseDepts: countBy(alarms, (alarm) => alarm.responseDept),
  };
};
