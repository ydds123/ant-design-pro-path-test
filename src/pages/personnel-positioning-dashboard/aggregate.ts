/**
 * 人员定位看板 —— 聚合层（2026-09-16 按真实字段口径重写）
 *
 * 唯一的取数入口：面板不许自己过滤明细，所有数字都从这里算出来，
 * 这样"图上说 128、另一张图说 130"这类不自洽不可能发生。
 *
 * 与切换前相比的三处**口径变化**（不是改名）：
 *   1. 未消警数 = `消警状态 = 未消警`（真实数据里这占九成，量级与旧口径完全不同）
 *   2. 闭环状态按优先级切 5 片（**已消警优先**，其余片一律是「未消警」的）
 *   3. 响应效率的三段时长改从 `确认时间`/`处理时间`/`自动消警时间` 算
 */

import { PRESET } from './palette';
import type {
  AlarmMetrics,
  AlarmRecord,
  BatteryBreakdown,
  Coverage,
  DashboardConfig,
  DashboardData,
  DashboardFilter,
  DeltaInfo,
  GatherAreaItem,
  GatherTrendPoint,
  OnlineStats,
  PersonPositionRecord,
  RatioItem,
  ResponseEfficiencyItem,
  ResponseStageMetric,
  StackBreakdown,
  TrendPoint,
} from './types';

// ---------------------------------------------------------------------------
// 日期与小工具
// ---------------------------------------------------------------------------

export const addDays = (date: string, n: number): string => {
  const d = new Date(`${date}T00:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const diffDays = (from: string, to: string): number =>
  Math.round(
    (new Date(`${to}T00:00:00`).getTime() -
      new Date(`${from}T00:00:00`).getTime()) /
      86400000,
  );

export const dateRangeList = (from: string, to: string): string[] => {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
};

/**
 * 趋势轴的时间桶：天 / 周（**周一起算**）/ 月。
 *
 * 桶只影响「一根点代表多长时间」，不影响统计区间——区间还是筛选区给的那段，
 * 桶把它切成若干份再求和。所以点上的 from/to 要带出去：下钻时按桶的真实起止
 * 查明细，而不是按桶起始的那一天查（否则点一周只筛出一天的数据）。
 */
export type TrendBucket = 'day' | 'week' | 'month';

/** 某一天落在哪个桶里，返回该桶的起始日（月桶返回当月 1 日） */
export const bucketStartOf = (date: string, bucket: TrendBucket): string => {
  if (bucket === 'day') return date;
  const day = new Date(`${date}T00:00:00Z`);
  if (bucket === 'week') {
    // getUTCDay() 周日是 0，(day + 6) % 7 才是「距本周一几天」
    return new Date(day.getTime() - ((day.getUTCDay() + 6) % 7) * 86_400_000)
      .toISOString()
      .slice(0, 10);
  }
  return `${date.slice(0, 7)}-01`;
};

/**
 * 按桶把「一天一个点」合并成「一个桶一个点」。
 *
 * `merge` 负责把桶内若干天的点合成一个桶的值；合并后的日期用**桶起始日**存，
 * 轴上的显示文案（「3月」还是「03-16」）由面板按桶类型决定——数据和展示分开，
 * 免得标签里带着「月」字又被当成日期去筛明细。
 */
const mergeByBucket = <T extends { date: string }, R>(
  points: T[],
  bucket: TrendBucket,
  merge: (group: T[], from: string, to: string) => R,
): R[] => {
  if (bucket === 'day') {
    return points.map((p) => merge([p], p.date, p.date));
  }
  const groups = new Map<string, T[]>();
  for (const point of points) {
    const key = bucketStartOf(point.date, bucket);
    const list = groups.get(key);
    if (list) list.push(point);
    else groups.set(key, [point]);
  }
  return [...groups.entries()].map(([from, group]) =>
    // 桶的右端取桶内最后一天，但不超过统计区间（首尾桶可能是半个桶）
    merge(group, from, group[group.length - 1].date),
  );
};

export const percent = (part: number, whole: number): number =>
  whole === 0 ? 0 : Math.round((part / whole) * 10000) / 100;

export const deltaPercent = (
  value: number,
  previous: number,
): number | null => {
  if (previous === 0) return value === 0 ? 0 : null;
  return Math.round(((value - previous) / previous) * 10000) / 100;
};

const dateOf = (stamp: string | null): string =>
  stamp ? stamp.slice(0, 10) : '';
const secondsBetween = (a: string, b: string): number =>
  Math.round(
    (new Date(b.replace(' ', 'T')).getTime() -
      new Date(a.replace(' ', 'T')).getTime()) /
      1000,
  );
const countBy = <T>(
  list: T[],
  key: (item: T) => string,
): Record<string, number> =>
  list.reduce<Record<string, number>>((acc, item) => {
    const k = key(item);
    acc[k] = (acc[k] ?? 0) + 1;
    return acc;
  }, {});
const buildDelta = (value: number, previous: number): DeltaInfo => ({
  value,
  previous,
  deltaPercent: deltaPercent(value, previous),
});

// ---------------------------------------------------------------------------
// 过滤
// ---------------------------------------------------------------------------

/**
 * 报警时间是否落在 `[from, to]` 这个**按天**的区间里。
 *
 * 只比较日期部分、不看时刻 —— 等价于「左闭右开到次日 00:00」：
 *   · `2026-09-16 23:59:59`     ∈ 区间
 *   · `2026-09-16 23:59:59.500` ∈ 区间（带毫秒也照样算当天）
 *   · `2026-09-17 00:00:00`     ∉ 区间
 * 不用 `<= "${to} 23:59:59"` 那种字符串比较：时间戳一旦带毫秒或时区后缀，
 * 它会排在 `23:59:59` 之后被漏掉，于是「图上 N 条、弹窗 N+1 条」。
 *
 * **聚合层与明细查询共用这一个函数**——两边各写一份，迟早会分叉。
 */
export function inDateRange(
  alarmTime: string,
  range: [string, string],
): boolean {
  const day = alarmTime.slice(0, 10);
  const [from, to] = range;
  return (!from || day >= from) && (!to || day <= to);
}

/**
 * 报警口径：日期区间 + 区域 + 报警类型 + 优先级 + 责任部门 + 报警状态
 * （每个维度空数组 = 全部，维度之间是「与」）。
 */
export function filterAlarms(
  records: AlarmRecord[],
  filter: DashboardFilter,
): AlarmRecord[] {
  return records.filter(
    (r) =>
      inDateRange(r.alarm_time, filter.dateRange) &&
      (filter.areas.length === 0 || filter.areas.includes(r.area)) &&
      (filter.alarmTypes.length === 0 ||
        filter.alarmTypes.includes(r.alarm_type)) &&
      (filter.priorities.length === 0 ||
        filter.priorities.includes(r.priority)) &&
      // 责任部门在数据里可能是空的，空值不匹配任何选项
      (filter.departments.length === 0 ||
        (r.department !== null && filter.departments.includes(r.department))) &&
      // 报警状态用派生的闭环 5 片判定，跟饼图、跟明细弹窗是同一份口径
      (filter.closedLoopStates.length === 0 ||
        filter.closedLoopStates.includes(closedLoopStateOf(r))),
  );
}

/** 人数快照：指定快照日 + 在线（离线的人不计入任何在线口径） */
export function filterPositions(
  records: PersonPositionRecord[],
  filter: DashboardFilter,
  snapshotDate: string | null,
): PersonPositionRecord[] {
  if (!snapshotDate) return [];
  return records.filter(
    (r) =>
      r.snapshot_date === snapshotDate &&
      r.online &&
      (filter.identities.length === 0 ||
        filter.identities.includes(r.identity)) &&
      (filter.areas.length === 0 || filter.areas.includes(r.area)),
  );
}

/**
 * 选出「当前快照」与「对比快照」：
 *   当前 = ≤ 区间结束 的最近一天；对比 = 多日区间取 < 区间开始 的最近一天，
 *   单日区间取前一天。这样"较上期/较昨日"都是从明细算出来的。
 */
export function resolveSnapshotPair(
  snapshotDates: string[],
  range: [string, string],
): { current: string | null; previous: string | null } {
  const sorted = [...snapshotDates].sort();
  if (sorted.length === 0) return { current: null, previous: null };
  const current = [...sorted].reverse().find((d) => d <= range[1]) ?? null;
  const multiDay = diffDays(range[0], range[1]) > 0;
  const boundary = multiDay ? range[0] : range[1];
  const previous = [...sorted].reverse().find((d) => d < boundary) ?? null;
  return { current, previous };
}

export function previousDateRange(range: [string, string]): [string, string] {
  const span = diffDays(range[0], range[1]);
  return [addDays(range[0], -(span + 1)), addDays(range[0], -1)];
}

// ---------------------------------------------------------------------------
// 模块 1：当前在线人数
// ---------------------------------------------------------------------------

/** 低电量口径：定位卡电量低于这个值算低电量 */
/**
 * 定位卡电量分档线：低于这个值就算「电量不足」。
 * **全局唯一口径**——指标卡、电量三档（低 ＜30% / 中 30%~69% / 高 ≥70%）、
 * 明细标签红点、生成脚本里的电量分布与「低于 30%」文案，全都以它为准，
 * 别在别处再写一个数。
 */
export const LOW_BATTERY_THRESHOLD = 30;

/**
 * 电量「高」的下限。分档线共三条边界，全局唯一：
 *   低 ＜30%（= LOW_BATTERY_THRESHOLD）｜中 30%~69%｜高 ≥70%
 * 三个数只在生成脚本与这里各写一份，别在别处再写死一个 70。
 */
export const BATTERY_HIGH_THRESHOLD = 70;

export type BatteryLevelCode = 'high' | 'medium' | 'low';

export interface BatteryLevel {
  code: BatteryLevelCode;
  /** 图例与堆叠段的名字（图例栏窄，只写「电量高」这种短名） */
  name: string;
  color: string;
  /** 区间的文字说明，给筛选下拉和 ⓘ 用：`30%~69%` */
  rangeText: string;
}

/**
 * 电量三档，**数组顺序即图例顺序与堆叠顺序**：高 → 中 → 低。
 * 从「够用」排到「要换电池」，最需要处理的那一档落在条形的最右端，
 * 扫一眼条形的右端就知道哪个部门该去催换卡。
 */
export const BATTERY_LEVELS: BatteryLevel[] = [
  {
    code: 'high',
    name: '电量高',
    color: PRESET.green,
    rangeText: `≥${BATTERY_HIGH_THRESHOLD}%`,
  },
  {
    code: 'medium',
    name: '电量中',
    color: PRESET.gold,
    // 70% 已经算「高」（见 BATTERY_HIGH_THRESHOLD），所以这里上界写 69 才不重叠
    rangeText: `${LOW_BATTERY_THRESHOLD}%~${BATTERY_HIGH_THRESHOLD - 1}%`,
  },
  {
    code: 'low',
    name: '电量低',
    color: PRESET.red,
    rangeText: `＜${LOW_BATTERY_THRESHOLD}%`,
  },
];

/** 一个人的电量落在哪一档（明细筛选项、堆叠段、分面计数共用这一个判定） */
export function batteryLevelOf(battery: number): BatteryLevel['code'] {
  if (battery < LOW_BATTERY_THRESHOLD) return 'low';
  return battery >= BATTERY_HIGH_THRESHOLD ? 'high' : 'medium';
}

/**
 * 低电量持续时长的三档：不足 1 小时 / 1~4 小时 / 4 小时以上。
 * 口径与生成脚本的分档自检、明细筛选项一致（边界含 1 小时、含 4 小时）。
 */
export type LowDurationBucket = 'lt1h' | 'h1to4' | 'gt4h';

export function lowDurationBucketOf(
  record: PersonPositionRecord,
): LowDurationBucket | null {
  const minutes = record.low_battery_duration_min;
  // 非低电量没有这段时长，任何时长条件都匹配不上它（null 不等于「很短」）
  if (minutes === null) return null;
  if (minutes < 60) return 'lt1h';
  return minutes <= 240 ? 'h1to4' : 'gt4h';
}

export function computeOnlineStats(
  positions: PersonPositionRecord[],
  config: DashboardConfig,
  filter: DashboardFilter,
  snapshotPair: { current: string | null; previous: string | null },
): OnlineStats {
  const current = filterPositions(positions, filter, snapshotPair.current);
  const previous = filterPositions(positions, filter, snapshotPair.previous);
  const currentBy = countBy(current, (r) => r.identity);
  const previousBy = countBy(previous, (r) => r.identity);
  return {
    snapshotDate: snapshotPair.current ?? '',
    snapshotTime: config.snapshotTime,
    total: buildDelta(current.length, previous.length),
    byIdentity: config.identities.map((t) => ({
      ...buildDelta(currentBy[t.code] ?? 0, previousBy[t.code] ?? 0),
      code: t.code,
      name: t.name,
      color: t.color,
    })),
    lowBattery: current.filter((r) => r.card_battery < LOW_BATTERY_THRESHOLD)
      .length,
  };
}

// ---------------------------------------------------------------------------
// 模块 2：报警指标卡组
// ---------------------------------------------------------------------------

/**
 * 「未消警」的闭环口径：报警状态（闭环 5 片）里**除「已消警」之外的全部**。
 *
 * 全看板对「未消警」只有这一种说法——未消警数指标卡、报警类型分析、以及它们的下钻
 * 都走它。因为 `closedLoopStateOf` 把**已消警排在第一位**（消了警的报警不属于任何
 * 「未消警」片），这条口径与原始 `clear_status` 字段是同一个集合：
 * 未消警数 == 消警状态为「未消警」的条数（单测守着）。反过来，任何时候都别再按
 * `clear_status` 单写一遍判定——两套数法迟早分叉。
 */
export const notClearedStates = (config: DashboardConfig): string[] =>
  config.closedLoopStates.filter((s) => s.name !== '已消警').map((s) => s.code);

/** 一条报警算不算「未消警」（闭环口径，见 notClearedStates） */
export const isNotCleared = (record: AlarmRecord): boolean =>
  closedLoopStateOf(record) !== '已消警';

/**
 * 「还没处理完」的两片：**待确认未消警 + 待处理未消警**。
 *
 * 指标卡的「待处理数」用它，卡片下钻的筛选项也是这两片——现场口径：没人确认过的
 * 报警同样属于「还没处理完」，不能因为它还没进到「待处理」片就不算。
 * 两片都只在「未消警」里取（已消警优先，见 closedLoopStateOf），所以自己消了警的
 * 单子不会被算成「还没处理完」。
 */
export const PENDING_STATES = ['待确认未消警', '待处理未消警'];

export function computeAlarmMetrics(
  currentAlarms: AlarmRecord[],
  previousAlarms: AlarmRecord[],
  todayAlarms: AlarmRecord[],
): AlarmMetrics {
  const countWhere = (
    records: AlarmRecord[],
    fn: (r: AlarmRecord) => boolean,
  ) => records.filter(fn).length;
  return {
    total: buildDelta(currentAlarms.length, previousAlarms.length),
    todayNew: todayAlarms.length,
    /**
     * 待处理 = 报警状态（闭环 5 片）里的**「待确认未消警」+「待处理未消警」**两片，
     * 与占比图同源。
     *
     * 现场口径：没人确认过的报警同样是「还没处理完」，必须算进来——只数「待处理」
     * 那一片会出现「待处理数 0、饼图里却挂着 11 条待确认」这种自相矛盾的界面
     * （实测就是这么显示的）。卡片、卡片下钻的筛选项、气泡文案三处保持同一口径。
     *
     * 未消警 = 闭环 5 片里除「已消警」之外的全部（见 notClearedStates）。
     */
    pending: buildDelta(
      countWhere(currentAlarms, (r) =>
        PENDING_STATES.includes(closedLoopStateOf(r)),
      ),
      countWhere(previousAlarms, (r) =>
        PENDING_STATES.includes(closedLoopStateOf(r)),
      ),
    ),
    toClose: buildDelta(
      countWhere(currentAlarms, isNotCleared),
      countWhere(previousAlarms, isNotCleared),
    ),
  };
}

// ---------------------------------------------------------------------------
// 模块 3 / 9：报警类型分析、闭环状态
// ---------------------------------------------------------------------------

/**
 * 报警类型分析：**只数还没消警的报警**（报警状态里除「已消警」之外的全部，
 * 口径见 notClearedStates——和未消警数指标卡是同一个说法）。
 *
 * 这张图回答的是「眼下还有哪些类型的报警没消」，不是「区间内一共发生过多少」——
 * 已自动消警的那些不该混进来，所以这张图的合计正好等于未消警数指标卡。
 */
export function computeAlarmByType(
  alarms: AlarmRecord[],
  config: DashboardConfig,
): RatioItem[] {
  const open = alarms.filter(isNotCleared);
  const counts = countBy(open, (r) => r.alarm_type);
  return (
    config.alarmTypes
      .map((t) => ({
        key: t.code,
        name: t.name,
        value: counts[t.code] ?? 0,
        percent: percent(counts[t.code] ?? 0, open.length),
        color: t.color,
      }))
      // 条数为 0 的类型不画空条
      .filter((item) => item.value > 0)
      .sort((a, b) => b.value - a.value)
  );
}

/**
 * 闭环状态：**互斥的 5 片**，判定按优先级、一条都不重复计。
 *
 * 判定顺序由两件事定死：
 *   ① **已消警最先判**：消了警的报警不再属于任何「未消警」片。真实数据里有 22 条
 *      「待确认 + 待处理 + 已消警」的单子（没人处理、自己消警了），先判待确认的话
 *      它们会被算进「待确认未消警」——片名就叫错了，未消警数也会凭空多出这 22 条
 *      （实测：未消警数 2927 → 修正后 2899，正好等于消警状态为「未消警」的条数）。
 *   ② 余下的都还没消警，按「待确认 → 待处理 → 已忽略 →（兜底）已处理」判：
 *      真实数据里待确认的 96 条**就是**待处理的 96 条（没确认自然没处理），并列判定
 *      会让它们被两片同时算进去；而已确认也可能还是待处理，所以待确认必须排在前面。
 *
 * 所以**图例顺序和判定顺序不必一致**：图例按 config 的排列读
 * （待确认未消警 → 待处理未消警 → 已处理未消警 → 已忽略未消警 → 已消警），
 * 判定永远以本函数的 if 链为准。
 */
export function closedLoopStateOf(record: AlarmRecord): string {
  // 已消警优先：消了警就不属于任何「未消警」片（4 个未消警片名的后缀也是这个意思）
  if (record.clear_status === '已消警') return '已消警';
  if (record.confirm_status === '待确认') return '待确认未消警';
  if (record.handle_status === '待处理') return '待处理未消警';
  // 到了这一片说明已经处理过（忽略）且没消警：名字里带上「未消警」，
  // 否则光看「已忽略」会以为消警与否已经无关紧要
  if (record.handle_status === '已忽略') return '已忽略未消警';
  return '已处理未消警';
}

export function computeClosedLoop(
  alarms: AlarmRecord[],
  config: DashboardConfig,
): RatioItem[] {
  const counts = countBy(alarms, closedLoopStateOf);
  return config.closedLoopStates.map((s) => ({
    key: s.code,
    name: s.name,
    value: counts[s.code] ?? 0,
    percent: percent(counts[s.code] ?? 0, alarms.length),
    color: s.color,
  }));
}

// ---------------------------------------------------------------------------
// 模块 4：报警趋势
// ---------------------------------------------------------------------------

/**
 * 报警趋势：每天新增的报警按**主体**拆开（区域类 / 人员类 / 设备类）。
 * 主体由报警类型决定（见 config.alarmTypeSubject），所以三条线之和恒等于当天新增总数；
 * 主体清单和顺序都取自 config，跟「高频报警分析」的堆叠段是同一套词汇。
 */
export function computeAlarmTrend(
  alarms: AlarmRecord[],
  config: DashboardConfig,
  range: [string, string],
  bucket: TrendBucket = 'day',
): TrendPoint[] {
  const byDate = new Map<string, AlarmRecord[]>();
  for (const r of alarms) {
    const day = dateOf(r.alarm_time);
    const list = byDate.get(day);
    if (list) list.push(r);
    else byDate.set(day, [r]);
  }
  const daily = dateRangeList(range[0], range[1]).map((date) => {
    const day = byDate.get(date) ?? [];
    // 没有数据的日期也要有 0，否则折线会断在空白处
    const bySubject: Record<string, number> = {};
    for (const s of config.alarmSubjects) bySubject[s.code] = 0;
    for (const r of day) bySubject[r.subject] = (bySubject[r.subject] ?? 0) + 1;
    return { date, total: day.length, bySubject };
  });
  return mergeByBucket(daily, bucket, (group, from, to) => {
    const bySubject: Record<string, number> = {};
    for (const s of config.alarmSubjects) {
      bySubject[s.code] = group.reduce(
        (sum, p) => sum + (p.bySubject[s.code] ?? 0),
        0,
      );
    }
    return {
      date: from,
      from,
      to,
      total: group.reduce((sum, p) => sum + p.total, 0),
      bySubject,
    };
  });
}

// ---------------------------------------------------------------------------
// 模块 5：区域人数统计（区域 × 身份堆叠）
// ---------------------------------------------------------------------------

export function computeAreaPopulation(
  positions: PersonPositionRecord[],
  config: DashboardConfig,
  filter: DashboardFilter,
): StackBreakdown[] {
  const areas =
    filter.areas.length > 0
      ? config.areas.filter((a) => filter.areas.includes(a.code))
      : config.areas;
  return (
    areas
      .map((area) => {
        const inArea = positions.filter((p) => p.area === area.code);
        return {
          areaId: area.code,
          areaName: area.name,
          total: inArea.length,
          byType: config.identities
            .filter(
              (t) =>
                filter.identities.length === 0 ||
                filter.identities.includes(t.code),
            )
            .map((t) => ({
              code: t.code,
              name: t.name,
              value: inArea.filter((p) => p.identity === t.code).length,
            })),
        };
      })
      /**
       * 没人的区域不占一行。11 个功能分区里有 5 个本来就没安排人员（新分区是给报警搬
       * 数据用的），把它们列出来就是 5 行「0 人」的纯噪音，还会把有数据的行挤出窗口。
       * 与「高频报警分析」同一条口径（那边也是 `.filter(total > 0)`）。
       */
      .filter((item) => item.total > 0)
      .sort((a, b) => b.total - a.total)
  );
}

/**
 * 部门（所属部门/单位）词表：整份人员文件里出现过的部门，按人数降序。
 *
 * 为什么要单独给一份词表：区域有 config 里的固定清单（11 个功能分区），
 * 部门没有——它是「人数统计表」这一列的取值。电量图要跟「区域人数统计」同一个脾气：
 * **部门固定列全，筛选后没人就画一排 0**，而不是那一行凭空消失（空态口径统一）。
 */
export function orgVocabulary(positions: PersonPositionRecord[]): string[] {
  const tally = new Map<string, number>();
  for (const record of positions) {
    tally.set(record.org, (tally.get(record.org) ?? 0) + 1);
  }
  return [...tally.entries()].sort((a, b) => b[1] - a[1]).map(([org]) => org);
}

/**
 * 低电量人数统计：部门 × **电量低**的在线人数，人数多的部门排前面。
 *
 * 与「区域人数统计」同一套人员快照口径（同一张快照、同一批筛选后的人员），
 * 所以「区域人数统计」的总计正好等于在线人数，而这张图的总计等于在线人数里电量低的那部分
 * （两者是包含关系，不是并列关系——同一批人，这张图只挑出电量低的那一档）。
 *
 * 传进来的 `orgs` 是全量词表：图上部门一个不少，只是数字会跟着筛选变小。
 */
export function computeLowBatteryByDepartment(
  positions: PersonPositionRecord[],
  orgs: string[],
): BatteryBreakdown[] {
  const rows = orgs
    .map((org) => {
      const inOrg = positions.filter((r) => r.org === org);
      return {
        org,
        total: inOrg.filter((r) => r.card_battery < LOW_BATTERY_THRESHOLD)
          .length,
      };
    })
    // 一个低电量都没有的部门不占行（与「区域人数统计」「高频报警分析」同一条口径）
    .filter((item) => item.total > 0);
  /**
   * 全厂一个低电量都没有时（没有快照落在区间里、或条件筛空了），把部门补回域、值都是 0：
   * 空态照旧是「一排 0 长条」而不是一张空图——与「区域人数统计」「高频报警分析」同一条
   * 空态口径。兜底放这里而不是面板里：**部门词表只有数据层有**（面板拿不到），
   * 而区域/报警主体在 config 里，所以那两张图的兜底放在面板。
   */
  if (rows.length === 0) return orgs.map((org) => ({ org, total: 0 }));
  return rows.sort((a, b) => b.total - a.total);
}

// ---------------------------------------------------------------------------
// 模块 6：高频报警分析（区域 × 报警主体堆叠）
// ---------------------------------------------------------------------------

/**
 * 堆叠段用**报警主体**（区域类 / 人员类 / 设备类）而不是人员身份：
 * 新报警表里没有人员身份字段，而主体是这张表能算出来的、且业务含义更贴的组合。
 */
export function computeHotspotByArea(
  alarms: AlarmRecord[],
  config: DashboardConfig,
): StackBreakdown[] {
  return config.areas
    .map((area) => {
      const inArea = alarms.filter((r) => r.area === area.code);
      return {
        areaId: area.code,
        areaName: area.name,
        total: inArea.length,
        byType: config.alarmSubjects.map((s) => ({
          code: s.code,
          name: s.name,
          value: inArea.filter((r) => r.subject === s.code).length,
        })),
      };
    })
    .filter((item) => item.total > 0)
    .sort((a, b) => b.total - a.total);
}

// ---------------------------------------------------------------------------
// 模块 7：聚集风险趋势
// ---------------------------------------------------------------------------

/** 参与"聚集风险"口径的报警类型（区域类的聚集类）——等级只有这一类报警才有 */
export const GATHER_ALARM_TYPE = '人员聚集';
const GATHER_TYPES = [GATHER_ALARM_TYPE];

/**
 * 人员聚集等级：**只有「人员聚集」报警才有**，其余类型没有等级。
 *
 * 分档依据是报警内容里的同一特定区域内聚集人数（`人数为4`），按 **AQ 3064.3-2025**：
 * **黄色 3 人、橙色 ≤6 人（4~6 人）、红色 ＞6 人（7 人及以上）**——现场口径明确
 * 「6 人仍算橙色」，所以红色下限是 7，三档之间不再重叠。
 * 求等级时按数组顺序取第一个满足的档，所以数组**从重到轻**排。
 *
 * 阈值不是数据里读得出来的，所以写死在代码里——**要调阈值只改这里和生成脚本**
 * （`scripts/generate-alarm-record-data.mjs` 按同一套规则写正文里的颜色词；
 * 两边写岔会出现「正文说橙色、看板算成红色」的自相矛盾，有单测守着）。
 * 数组顺序即图例与折线顺序：越靠前越严重。
 */
export interface GatherLevel {
  /** 等级标识，也是明细筛选值与聚合键 */
  code: string;
  /** 等级自己的名字，如「红色预警」 */
  name: string;
  /** 正文里的颜色词（源系统写的是「…触发聚集黄色报警」），用来校验正文与等级一致 */
  colorWord: string;
  color: string;
  /** 分档下限（含）：人数 ≥ 这个值就落到这一档 */
  minPeople: number;
  /** 档位在人话里的写法，气泡直接引用，避免阈值和文案两处各写一份 */
  rangeText: string;
}

export const GATHER_LEVELS: GatherLevel[] = [
  {
    code: '红色预警',
    name: '红色预警',
    colorWord: '红色',
    color: PRESET.red,
    minPeople: 7,
    rangeText: '7 人及以上',
  },
  {
    code: '橙色预警',
    name: '橙色预警',
    colorWord: '橙色',
    color: PRESET.orange,
    minPeople: 4,
    rangeText: '4~6 人',
  },
  {
    code: '黄色预警',
    name: '黄色预警',
    colorWord: '黄色',
    color: PRESET.gold,
    minPeople: 3,
    rangeText: '3 人',
  },
];

/** 报警内容里的在场人数，如「人数为4」；解析不出来返回 null */
function gatherPeople(record: AlarmRecord): number | null {
  const matched = /人数为(\d+)/.exec(record.alarm_content);
  return matched ? Number(matched[1]) : null;
}

/**
 * 一条报警的人员聚集等级；不是人员聚集报警、或内容里读不出人数时返回 null。
 * 趋势图、明细筛选、下拉条数三处共用这一个函数——各解一份正则迟早会分叉。
 */
export function gatherLevelOf(record: AlarmRecord): string | null {
  if (!GATHER_TYPES.includes(record.alarm_type)) return null;
  const people = gatherPeople(record);
  if (people === null) return null;
  return GATHER_LEVELS.find((level) => people >= level.minPeople)?.code ?? null;
}

function averageStage(
  records: AlarmRecord[],
  pick: (r: AlarmRecord) => number | null,
): ResponseStageMetric {
  const values = records
    .map(pick)
    .filter((v): v is number => v != null && Number.isFinite(v));
  if (values.length === 0) return { minutes: null, samples: 0 };
  const avg = values.reduce((a, b) => a + b, 0) / values.length;
  return { minutes: Math.round((avg / 60) * 10) / 10, samples: values.length };
}

/**
 * 处理时长 = 确认 → 处理完成（业务口径）。
 *
 * 明细文件里的 `handle_duration_sec` / `handle_duration_text` 是「报警 → 处理完成」，
 * 比业务口径多算了「报警 → 确认」那一段（生成脚本里 handleAt 是从 confirmAt 往后推的，
 * 而落库的秒数却从 alarm_time 起算），所以看板一律用两个时间戳现算。
 * 聚集风险趋势和响应效率分析共用这一处，避免两处各算一套口径。
 *
 * 没有确认时间或没有处理时间（还没处理完）返回 null——那是「没有这段时长」，不是 0。
 */
export function handleDurationSeconds(record: AlarmRecord): number | null {
  if (!record.confirm_time || !record.handle_time) return null;
  return Math.max(0, secondsBetween(record.confirm_time, record.handle_time));
}

export function computeGatherTrend(
  alarms: AlarmRecord[],
  config: DashboardConfig,
  range: [string, string],
  bucket: TrendBucket = 'day',
): GatherTrendPoint[] {
  void config;
  const gather = alarms.filter((r) => GATHER_TYPES.includes(r.alarm_type));
  const daily = dateRangeList(range[0], range[1]).map((date) => {
    const day = gather.filter((r) => dateOf(r.alarm_time) === date);
    // 三档都要有键：某天某一档没有报警时折线要走 0，不能断
    const byLevel: Record<string, number> = {};
    for (const level of GATHER_LEVELS) byLevel[level.code] = 0;
    for (const record of day) {
      const level = gatherLevelOf(record);
      if (level) byLevel[level] += 1;
    }
    return { date, byLevel };
  });
  return mergeByBucket(daily, bucket, (group, from, to) => {
    const byLevel: Record<string, number> = {};
    for (const level of GATHER_LEVELS) {
      byLevel[level.code] = group.reduce(
        (sum, p) => sum + (p.byLevel[level.code] ?? 0),
        0,
      );
    }
    return { date: from, from, to, byLevel };
  });
}

// ---------------------------------------------------------------------------
// 模块 8：聚集区域分析
// ---------------------------------------------------------------------------

export function computeGatherAreas(
  alarms: AlarmRecord[],
  config: DashboardConfig,
): GatherAreaItem[] {
  const gather = alarms.filter((r) => GATHER_TYPES.includes(r.alarm_type));
  return config.areas
    .map((a) => {
      const inArea = gather.filter((r) => r.area === a.code);
      // 三档都要有键：堆叠条里某档为 0 时那一段自然不画，但键得在
      const byLevel: Record<string, number> = {};
      for (const level of GATHER_LEVELS) byLevel[level.code] = 0;
      for (const record of inArea) {
        const level = gatherLevelOf(record);
        if (level) byLevel[level] += 1;
      }
      return {
        areaId: a.code,
        areaName: a.name,
        count: inArea.length,
        byLevel,
      };
    })
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count);
}

// ---------------------------------------------------------------------------
// 模块 10：响应效率分析
// ---------------------------------------------------------------------------

/**
 * 每个报警类型的三个响应阶段（三段各自统计自己的样本，互不填补）：
 *   确认时长      = 报警 → 确认       （confirm_time − alarm_time）
 *   处理/忽略时长  = 确认 → 处理完成   （handle_time − confirm_time）
 *   消警时长      = 处理/忽略 → 自动消警（auto_clear_time − handle_time）
 *
 * 三段首尾相接，合起来才是「报警到消警」的全过程；每一段都从上一段的结束时刻起算，
 * 不重复计前面的等待。消警那段的起点是处理/忽略时间——没有被处理过的记录（没确认或
 * 还挂着）即使后来自动消警，也没有这一段时长，计入 null 而不是拿报警时间凑一个数。
 *
 * 次序在数据层定死，卡片和导出共用一份：三项均值之和降序；和相同看「消警时长」，
 * 再相同看「处理/忽略时长」，最后看「确认时长」——越靠近消警的环节优先级越高。
 * 缺样本的阶段按 0 参与比较，避免 null 把整行沉底（null 的语义是「没有数据」，
 * 不是「很快」）。排序留在这里而不是面板里，导出的「响应效率分析」才不会跟
 * 屏幕上的柱序对不上。
 */
export function computeResponseEfficiency(
  alarms: AlarmRecord[],
  config: DashboardConfig,
): ResponseEfficiencyItem[] {
  const stageMinutes = (
    item: ResponseEfficiencyItem,
    key: 'confirm' | 'handle' | 'close',
  ) => item[key].minutes ?? 0;
  const totalMinutes = (item: ResponseEfficiencyItem) =>
    stageMinutes(item, 'confirm') +
    stageMinutes(item, 'handle') +
    stageMinutes(item, 'close');

  return config.alarmTypes
    .map((t) => {
      const ofType = alarms.filter((r) => r.alarm_type === t.code);
      return {
        typeCode: t.code,
        typeName: t.name,
        confirm: averageStage(ofType, (r) =>
          r.confirm_time ? secondsBetween(r.alarm_time, r.confirm_time) : null,
        ),
        handle: averageStage(ofType, handleDurationSeconds),
        close: averageStage(ofType, (r) =>
          r.handle_time && r.auto_clear_time
            ? secondsBetween(r.handle_time, r.auto_clear_time)
            : null,
        ),
      };
    })
    .sort(
      (a, b) =>
        totalMinutes(b) - totalMinutes(a) ||
        stageMinutes(b, 'close') - stageMinutes(a, 'close') ||
        stageMinutes(b, 'handle') - stageMinutes(a, 'handle') ||
        stageMinutes(b, 'confirm') - stageMinutes(a, 'confirm'),
    );
}

// ---------------------------------------------------------------------------
// 数据覆盖
// ---------------------------------------------------------------------------

export function computeCoverage(
  config: DashboardConfig,
  range: [string, string],
): Coverage {
  const days = diffDays(range[0], range[1]) + 1;
  const dataDays = dateRangeList(range[0], range[1]).filter((d) =>
    config.periodDates.includes(d),
  ).length;
  return {
    from: range[0],
    to: range[1],
    days,
    dataDays,
    partial: dataDays < days,
  };
}

// ---------------------------------------------------------------------------
// 汇总
// ---------------------------------------------------------------------------

export function buildDashboardData(params: {
  alarms: AlarmRecord[];
  positions: PersonPositionRecord[];
  config: DashboardConfig;
  filter: DashboardFilter;
  /**
   * 两个趋势图的时间桶（天/周/月）。默认按天——测试与其它调用方不必关心，
   * 页面按统计区间推出来再传进来（见 index.tsx 的 autoTrendBucket）。
   * 两张趋势图的下拉是各自独立的，所以调用方要传两次（见 index.tsx 里的 useMemo）。
   */
  trendBucket?: TrendBucket;
}): DashboardData {
  const { alarms, positions, config, filter, trendBucket = 'day' } = params;
  const range = filter.dateRange;
  const current = filterAlarms(alarms, filter);
  const previous = filterAlarms(alarms, {
    ...filter,
    dateRange: previousDateRange(range),
  });
  const snapshotPair = resolveSnapshotPair(config.snapshotDates, range);
  const snapshotDay = snapshotPair.current;
  /**
   * 「今日新增」= **服务器当天**（= 数据最后一天，每日平移脚本保证它就是当天）发生的报警。
   *
   * 刻意**不用统计区间**去掐：这张卡和「报警总数」不是一个尺度——区间选上周、选上个月，
   * 它都该是今天这个数。之前拿「区间内 + 快照日」去数，区间不含最后一天时会直接掉到 0
   * （快照日落在区间外 → 一条都匹配不上），看起来就像统计坏了。
   * 其它维度（区域 / 类型 / 优先级 / 部门 / 报警状态）照常生效——它们不是时间条件。
   */
  const today = config.periodDates[config.periodDates.length - 1];
  const todayAlarms = filterAlarms(alarms, {
    ...filter,
    dateRange: [today, today],
  });

  return {
    filter,
    range,
    online: computeOnlineStats(positions, config, filter, snapshotPair),
    alarmMetrics: computeAlarmMetrics(current, previous, todayAlarms),
    alarmByType: computeAlarmByType(current, config),
    alarmTrend: computeAlarmTrend(current, config, range, trendBucket),
    areaPopulation: computeAreaPopulation(
      filterPositions(positions, filter, snapshotDay),
      config,
      filter,
    ),
    // 与区域人数统计同一批人（同一张快照 + 同一套筛选），部门词表取全量
    lowBatteryByOrg: computeLowBatteryByDepartment(
      filterPositions(positions, filter, snapshotDay),
      orgVocabulary(positions),
    ),
    hotspotByArea: computeHotspotByArea(current, config),
    gatherTrend: computeGatherTrend(current, config, range, trendBucket),
    gatherAreas: computeGatherAreas(current, config),
    closedLoop: computeClosedLoop(current, config),
    responseEfficiency: computeResponseEfficiency(current, config),
    coverage: computeCoverage(config, range),
  };
}
