/**
 * 明细下钻的查询层（2026-09-16 随数据源切换重写）。
 *
 * 只做一件事：把「条件」翻译成「明细行」。口径必须与 aggregate.ts 逐字一致，
 * 否则「点击图上 34 条、弹窗里却是 33 条」就会成为必然。
 *
 * 与切换前的差异：
 *   · 人员的维度从 `person_type` 改成 `identity`
 *   · 报警的状态从一个 `status` 拆成三组：闭环状态（5 片）、原始处理状态、原始消警状态
 *   · 明细列去掉「人员」「人员类型」（新报警表没有这两个字段）
 */

import {
  BATTERY_LEVELS,
  batteryLevelOf,
  closedLoopStateOf,
  GATHER_LEVELS,
  gatherLevelOf,
  handleDurationSeconds,
  inDateRange,
  LOW_BATTERY_THRESHOLD,
  type LowDurationBucket,
  lowDurationBucketOf,
  notClearedStates,
} from './aggregate';
import type {
  AlarmRecord,
  DashboardConfig,
  DashboardFilter,
  PersonPositionRecord,
} from './types';

export type DetailSource = 'alarms' | 'positions';

/**
 * 明细查询条件。
 *
 * 状态只有一个口径：闭环 5 片（互斥、给用户看的那套）。确认/处理/消警三列
 * 是它的原始字段，不再单独做条件——两套说法并存时，下钻条数就容易解释不清。
 */
export interface DetailFilter {
  source: DetailSource;
  range: [string, string];
  areas: string[];
  identities: string[];
  alarmTypes: string[];
  /** 报警优先级 */
  priorities: string[];
  /** 责任部门 */
  departments: string[];
  /** 闭环状态：待确认未消警 / 待处理未消警 / 已处理未消警 / 已忽略未消警 / 已消警 */
  closedLoop: string[];
  /**
   * 人员聚集等级：红色报警 / 橙色报警 / 黄色报警。
   * **只有人员聚集报警才有等级**，所以这个条件非空时等于同时限定「报警类型 = 人员聚集」
   * （见 queryAlarms）——否则「橙色」对闯入/SOS 这些没有等级的类型无从判定。
   */
  gatherLevel: string[];
  /**
   * 原始消警状态：未消警 / 已消警。
   *
   * 下钻用它而不是复用闭环片：明细里「消警状态」这一列就是它，勾上之后条数能跟
   * 列里看到的值一一对上。因为闭环判定是**已消警优先**（见 closedLoopStateOf），
   * 它和「未消警数」指标卡（闭环口径里除已消警）现在是同一个集合，两边同数。
   */
  clearStatuses: string[];
  /**
   * 人员快照专用：一个关键词**同时匹配工号 / 人员姓名 / 定位卡号**三列
   * （框内 OR、与其它条件 AND），「包含」匹配、大小写不敏感，空串 = 不限。
   *
   * 原先这三列各占一个输入框、三个条件彼此 AND。用户手里通常是一串编号，
   * 不一定知道它属于哪一列——分开填要么填错框、要么什么都查不到；
   * 而且三个框并排把筛选行挤到换行。合成一个框后，语义等价于
   * 「这一串在任意一列里出现过」。
   *
   * `keywordField` 给需要精确定位某一列的人用：默认 `all` = 三列都匹配，
   * 选了具体列就只在这一列里找（例如搜「01」时想排除卡号里的 01）。
   */
  keyword: string;
  /** 关键词匹配哪一列；`all` = 工号 / 人员姓名 / 定位卡号任一命中 */
  keywordField: KeywordField;
  /** 所属部门/单位（多选，空 = 全部） */
  orgs: string[];
  /** 岗位（多选，空 = 全部） */
  posts: string[];
  /**
   * 定位卡电量三档：高 ≥70% / 中 30%~69% / 低 ＜30%（与看板电量图同一套分档，
   * 见 aggregate.BATTERY_LEVELS）；空数组 = 全部。
   */
  battery: BatteryBucket[];
  /**
   * 低电量持续时长三档：不足 1 小时 / 1~4 小时 / 4 小时以上。
   * **只有低电量的人有这段时长**，所以选了它就等于同时限定「低电量」——
   * 正常电量的人这段是 null，不会被任何时长条件捞进来。
   */
  lowDuration: LowDurationBucket[];
}

/** 定位卡电量的三档，取值与 aggregate.BATTERY_LEVELS 的 code 一致 */
export type BatteryBucket = 'high' | 'medium' | 'low';

/** 低电量持续时长的三档，取值与 aggregate.LowDurationBucket 一致 */
export type { LowDurationBucket };

/**
 * 低电量持续时长的筛选项：三档的取值、名称、顺序只有这一份，
 * 下拉和导出的条件说明共用它——两处各写一份，措辞迟早会对不上
 * （下拉写「1~4 小时」、导出写「1-4h」，看的人就得自己猜是不是同一个条件）。
 * 边界与 aggregate.lowDurationBucketOf 一致：不足 1 小时 / 1~4 小时（含 4 小时）/ 4 小时以上。
 */
export const LOW_DURATION_OPTIONS: {
  value: LowDurationBucket;
  label: string;
}[] = [
  { value: 'lt1h', label: '不足 1 小时' },
  { value: 'h1to4', label: '1~4 小时' },
  { value: 'gt4h', label: '4 小时以上' },
];

/** 关键词的匹配范围 */
export type KeywordField = 'all' | 'employeeNo' | 'personName' | 'cardNo';

/**
 * 关键词下拉的选项：值是 KeywordField，名称同时用于下拉和导出说明。
 * 只此一份，避免下拉里写「人员」、导出里写「人员姓名」这种对不上的情况。
 */
export const KEYWORD_FIELDS: { value: KeywordField; name: string }[] = [
  // 「全部字段」而不是「全部」：这一个下拉是唯一的范围说明，
  // 光写「全部」看不出是对哪几个字段而言
  { value: 'all', name: '全部字段' },
  { value: 'employeeNo', name: '工号' },
  { value: 'personName', name: '人员' },
  { value: 'cardNo', name: '定位卡号' },
];

export interface DrilldownRequest {
  source: DetailSource;
  /** 弹窗标题里的来源，如「报警类型分析 · 人员聚集」 */
  from: string;
  /** 叠在「看板当前筛选」之上的条件 */
  patch: Partial<DetailFilter>;
}

/**
 * 「区域」这一维的分面计数单位。
 *
 * 区域是唯一**两种明细都用**的维度（报警按发生区域筛、人员按所在区域筛），
 * 而分面计数本来就跟着明细来源走（报警数报警条数、人员数人数，见 facets 的调用处）：
 * 单位写死「起」的话，人员明细里会出现「液氯罐区 225 起」这种自相矛盾的说法。
 * 抽成函数是为了让这条规则能被单测钉住——写在 JSX 的三元里没法测。
 */
export const areaFacetUnit = (source: DetailSource): string =>
  source === 'positions' ? '人' : '起';

/** 图表只需声明「我是哪张图」，条件翻译表在 translate 里 */
export type DrilldownScope =
  | 'alarmType'
  | 'alarmTrend'
  | 'areaPopulation'
  | 'battery'
  | 'hotspot'
  | 'gatherTrend'
  | 'gatherArea'
  | 'closedLoop'
  | 'response';

export function emptyDetailFilter(source: DetailSource): DetailFilter {
  return {
    source,
    range: ['', ''],
    areas: [],
    identities: [],
    alarmTypes: [],
    priorities: [],
    departments: [],
    closedLoop: [],
    gatherLevel: [],
    clearStatuses: [],
    keyword: '',
    keywordField: 'all',
    orgs: [],
    posts: [],
    battery: [],
    lowDuration: [],
  };
}

/** 看板筛选 → 明细条件（时间维度由调用方补） */
export function detailFromDashboardFilter(
  filter: DashboardFilter,
  source: DetailSource,
): DetailFilter {
  return {
    ...emptyDetailFilter(source),
    range: filter.dateRange,
    areas: [...filter.areas],
    identities: [...filter.identities],
    alarmTypes: [...filter.alarmTypes],
    priorities: [...filter.priorities],
    departments: [...filter.departments],
    closedLoop: [...filter.closedLoopStates],
  };
}

/**
 * 图表 → 条件的翻译表。集中在一处，面板只声明 scope，规则只有一份。
 * 每条规则都必须让弹窗条数等于图上的数值——这是这个功能唯一的正确性标准。
 */
/**
 * 「图例关掉的主体不算数」：把还开着的系列翻成报警类型清单。
 *
 * 返回 null = 不加约束（没有图例信息，或三条线都还开着——这时候保持原样最省事）；
 * 返回 [] = 一条线都没开，或者与看板已有的类型条件没有交集，调用方据此不下钻。
 */
function alarmTypesOfVisibleSubjects(
  config: DashboardConfig,
  visibleSeries: string[] | undefined,
  baseTypes: string[],
): string[] | null {
  if (!visibleSeries) return null;
  const on = config.alarmSubjects.filter((s) => visibleSeries.includes(s.name));
  if (on.length === config.alarmSubjects.length) return null;
  const codes = config.alarmTypes
    .filter((t) => on.some((s) => s.code === t.subject))
    .map((t) => t.code);
  // 看板已经按类型筛过时取交集，否则下钻会把看板的类型条件顶掉
  return baseTypes.length === 0
    ? codes
    : codes.filter((code) => baseTypes.includes(code));
}

/**
 * 「图例关掉的等级不算数」：把还开着的系列翻成聚集等级清单（聚集区域分析的堆叠段）。
 * 返回 null = 不加约束（没有图例信息，或三档都还开着）；返回 [] = 一段都没开，不下钻。
 */
function visibleGatherLevels(visibleSeries?: string[]): string[] | null {
  if (!visibleSeries) return null;
  const on = GATHER_LEVELS.filter((l) => visibleSeries.includes(l.name));
  if (on.length === GATHER_LEVELS.length) return null;
  return on.map((l) => l.code);
}

/**
 * 同上，换成电量三档（部门电量分布的堆叠段）。
 * 返回 null = 不加约束（没有图例信息，或三档都还开着）；返回 [] = 一段都没开，不下钻。
 */
function visibleBatteryLevels(
  visibleSeries?: string[],
): BatteryBucket[] | null {
  if (!visibleSeries) return null;
  const on = BATTERY_LEVELS.filter((level) =>
    visibleSeries.includes(level.name),
  );
  if (on.length === BATTERY_LEVELS.length) return null;
  return on.map((level) => level.code);
}

/** 同上，换成人身份这一维（区域人数统计的堆叠段） */
function visibleIdentities(
  config: DashboardConfig,
  visibleSeries: string[] | undefined,
  baseIdentities: string[],
): string[] | null {
  if (!visibleSeries) return null;
  const on = config.identities.filter((i) => visibleSeries.includes(i.name));
  if (on.length === config.identities.length) return null;
  const codes = on.map((i) => i.code);
  return baseIdentities.length === 0
    ? codes
    : codes.filter((code) => baseIdentities.includes(code));
}

export function translate(
  scope: DrilldownScope,
  params: {
    name?: string;
    seriesName?: string;
    /** 图例里还开着的系列名；由 Chart 从图表实例上读，见 chart.tsx */
    visibleSeries?: string[];
    /**
     * 趋势图的「桶」区间（含首尾）。趋势轴按天/周/月分桶时，类目名只是桶起始日，
     * 下钻要按桶的真实区间筛——只筛起始那一天会出现「图上 N 条、明细 1 条」。
     */
    from?: string;
    to?: string;
  },
  config: DashboardConfig,
  base: DetailFilter,
): DrilldownRequest | null {
  const name = params.name ?? '';
  const area = config.areas.find((a) => a.name === name);
  const type = config.alarmTypes.find((t) => t.name === name);
  const state = config.closedLoopStates.find((s) => s.name === name);
  // 趋势类图的类目是 'MM-DD'，年份取当前区间起点补全（未分桶时的旧路径）
  const day = `${base.range[0].slice(0, 4)}-${name}`;
  const isDay = /^\d{4}-\d{2}-\d{2}$/.test(day);
  /** 分桶后的趋势区间；没有桶信息时退回到「单日」 */
  const trendRange: [string, string] | null =
    params.from && params.to
      ? [params.from, params.to]
      : isDay
        ? [day, day]
        : null;

  switch (scope) {
    case 'alarmType':
      return type
        ? {
            source: 'alarms',
            from: `报警类型分析 · ${name}`,
            // 这张图只数未消警（= 报警状态里除「已消警」之外的全部，见 computeAlarmByType），
            // 下钻就把这几片勾进「报警状态」筛选：图上 N 条 == 明细 N 条，条件也看得见
            patch: {
              alarmTypes: [type.code],
              closedLoop: notClearedStates(config),
            },
          }
        : null;
    case 'alarmTrend': {
      /**
       * 三条线是「当天新增」按主体的拆解。点哪天就是那天的行，但**图例关掉的主体不算数**——
       * 看不见的线不该出现在明细里；三条全关就没有可下钻的行。
       */
      if (!trendRange) return null;
      const types = alarmTypesOfVisibleSubjects(
        config,
        params.visibleSeries,
        base.alarmTypes,
      );
      if (types !== null && types.length === 0) return null;
      return {
        source: 'alarms',
        from:
          trendRange[0] === trendRange[1]
            ? `报警新增趋势 · ${trendRange[0]}`
            : `报警新增趋势 · ${trendRange[0]} ~ ${trendRange[1]}`,
        patch: { range: trendRange, ...(types ? { alarmTypes: types } : {}) },
      };
    }
    case 'areaPopulation': {
      if (!area) return null;
      const identities = visibleIdentities(
        config,
        params.visibleSeries,
        base.identities,
      );
      if (identities !== null && identities.length === 0) return null;
      return {
        source: 'positions',
        from: `区域人数统计 · ${name}`,
        patch: {
          areas: [area.code],
          ...(identities ? { identities } : {}),
        },
      };
    }
    /**
     * 部门电量分布：类目是部门（不是区域），堆叠段是电量三档。
     * 部门名与人员快照的 `org` 一一对应，直接按 `orgs` 下钻；
     * 图例关掉的电量档不算数（与其它堆叠图同一条规则）。
     */
    case 'battery': {
      // 类目名就是部门本身（轴标签虽然截断显示，但 ECharts 的类目值仍是全名）
      if (!name) return null;
      const levels = visibleBatteryLevels(params.visibleSeries);
      if (levels !== null && levels.length === 0) return null;
      return {
        source: 'positions',
        from: `部门电量分布 · ${name}`,
        patch: {
          orgs: [name],
          ...(levels ? { battery: levels } : {}),
        },
      };
    }
    case 'hotspot': {
      // 高频报警分析点的是「区域 × 主体」的某一段：区域是类目，主体是堆叠段
      if (!area) return null;
      const types = alarmTypesOfVisibleSubjects(
        config,
        params.visibleSeries,
        base.alarmTypes,
      );
      if (types !== null && types.length === 0) return null;
      return {
        source: 'alarms',
        from: `高频报警分析 · ${name}`,
        patch: { areas: [area.code], ...(types ? { alarmTypes: types } : {}) },
      };
    }
    case 'gatherTrend': {
      /**
       * 点哪天都是「**看得见的**当天」：只看图例里还开着的等级——线都关掉了就不该出现在
       * 明细里。但**不按点在哪根线上收窄**：点在红色线上，橙色、黄色只要开着就照样算进来。
       */
      if (!trendRange) return null;
      const levels = visibleGatherLevels(params.visibleSeries);
      if (levels !== null && levels.length === 0) return null;
      return {
        source: 'alarms',
        from:
          trendRange[0] === trendRange[1]
            ? `聚集风险趋势 · ${trendRange[0]}`
            : `聚集风险趋势 · ${trendRange[0]} ~ ${trendRange[1]}`,
        patch: {
          range: trendRange,
          alarmTypes: ['人员聚集'],
          ...(levels ? { gatherLevel: levels } : {}),
        },
      };
    }
    case 'gatherArea': {
      // 堆叠段是三个等级：点某一段就带那一段（图例关掉的段不算数），其余按区域下钻
      if (!area) return null;
      const levels = visibleGatherLevels(params.visibleSeries);
      if (levels !== null && levels.length === 0) return null;
      return {
        source: 'alarms',
        from: `聚集区域分析 · ${name}`,
        patch: {
          areas: [area.code],
          alarmTypes: ['人员聚集'],
          ...(levels ? { gatherLevel: levels } : {}),
        },
      };
    }
    case 'closedLoop':
      return state
        ? {
            source: 'alarms',
            from: `报警状态 · ${name}`,
            patch: { closedLoop: [state.code] },
          }
        : null;
    case 'response':
      return type
        ? {
            source: 'alarms',
            from: `响应效率分析 · ${name}`,
            patch: { alarmTypes: [type.code] },
          }
        : null;
    default:
      return null;
  }
}

/** 「看板当前条件 + 被点对象 + 快照日」→ 弹窗初始条件（重置按钮走同一条路） */
export function initialDetailFilter(
  request: DrilldownRequest,
  base: DetailFilter,
  snapshotDay: string,
): DetailFilter {
  const baseForSource: DetailFilter =
    request.source === 'positions'
      ? { ...base, source: 'positions', range: [snapshotDay, snapshotDay] }
      : { ...base, source: 'alarms' };
  return { ...baseForSource, ...request.patch, source: request.source };
}

/**
 * 两个筛选状态是不是同一个——「重置」按钮用它判断还有没有可回退的东西。
 * 明细弹窗（DetailFilter）和看板顶部筛选区（DraftFilter）共用这一份。
 *
 * 逐字段比、而不是手写一份字段清单：以后给任一筛选结构加条件时不用回来改这里。
 * 忘了改的后果很隐蔽——只动了新加的那个条件，点重置却提示「已是初始条件」，
 * 而且真的不回退。
 *
 * 数组按**集合**比：用户把「区域」勾上又取消，内容一样、只是顺序不同，查询结果
 * 完全一致，这种就该算已经回到初始状态；直接拼字符串比会把「顺序不同」判成有变化，
 * 于是点重置又变成没反应。`orderedKeys` 里的字段例外（区间 [起, 止] 反过来不是同一个
 * 区间，要先还原顺序再说）。
 */
export function sameFilterState<T extends object>(
  a: T,
  b: T,
  orderedKeys: readonly string[] = [],
): boolean {
  const av = a as Record<string, unknown>;
  const bv = b as Record<string, unknown>;
  const keys = new Set([...Object.keys(av), ...Object.keys(bv)]);
  for (const key of keys) {
    const x = av[key];
    const y = bv[key];
    if (Array.isArray(x) || Array.isArray(y)) {
      if (!Array.isArray(x) || !Array.isArray(y)) return false;
      if (orderedKeys.includes(key)) {
        if (x.length !== y.length || x.some((v, i) => v !== y[i])) return false;
      } else {
        const sx = [...x].sort();
        const sy = [...y].sort();
        if (sx.length !== sy.length || sx.some((v, i) => v !== sy[i]))
          return false;
      }
    } else if (x !== y) {
      return false;
    }
  }
  return true;
}

/** 明细弹窗的筛选条件比较：只有 range 那一对讲顺序 */
export function sameDetailFilter(a: DetailFilter, b: DetailFilter): boolean {
  return sameFilterState(a, b, ['range']);
}

/**
 * 报警明细查询。
 *
 * 排序是「最近报警在最上面」：数据文件是按生成顺序落盘的，跟报警时间无关，
 * 不排的话列表一眼看过去是乱的（实测相邻三行可能是 06:12、20:46、17:40）。
 * 时间戳是定宽的 `YYYY-MM-DD HH:mm:ss`，直接比字符串就是比时间；
 * sort 本身稳定，同一时刻的多条保持文件里的先后。
 */
export function queryAlarms(
  records: AlarmRecord[],
  filter: DetailFilter,
): AlarmRecord[] {
  return records
    .filter((r) => {
      return (
        // 与聚合层共用同一个按天判定：图上 N 条 == 弹窗 N 条
        inDateRange(r.alarm_time, filter.range) &&
        (filter.areas.length === 0 || filter.areas.includes(r.area)) &&
        (filter.alarmTypes.length === 0 ||
          filter.alarmTypes.includes(r.alarm_type)) &&
        (filter.priorities.length === 0 ||
          filter.priorities.includes(r.priority)) &&
        // 责任部门可能是空的，空值不匹配任何选项（与看板 filterAlarms 同口径）
        (filter.departments.length === 0 ||
          (r.department !== null &&
            filter.departments.includes(r.department))) &&
        (filter.closedLoop.length === 0 ||
          filter.closedLoop.includes(closedLoopStateOf(r))) &&
        // 等级只属于人员聚集：非聚集的类型解析不出等级（返回 null），也就匹配不上任何
        // 等级条件——选了等级等于同时收窄到人员聚集，不会出现「橙色对闯入无从判定」
        (filter.gatherLevel.length === 0 ||
          filter.gatherLevel.includes(gatherLevelOf(r) ?? '')) &&
        (filter.clearStatuses.length === 0 ||
          filter.clearStatuses.includes(r.clear_status))
      );
    })
    .sort((a, b) => b.alarm_time.localeCompare(a.alarm_time));
}

/**
 * 人数快照查询：range 只取起点那一天——快照是「某一时刻的观测」，区间求和是伪口径。
 * 恒等过滤 `online`：看板的每一个在线人数都只数在线的人，明细必须同源。
 */
export function queryPositions(
  records: PersonPositionRecord[],
  filter: DetailFilter,
): PersonPositionRecord[] {
  const day = filter.range[0];
  if (!day) return [];
  // 关键词做「包含」匹配，大小写不敏感；先 trim，避免多打一个空格就查不到。
  // 默认在三列里找，选了具体列就只找那一列
  const keyword = filter.keyword.trim().toLowerCase();
  const hitKeyword = (r: PersonPositionRecord) => {
    if (keyword === '') return true;
    const values =
      filter.keywordField === 'employeeNo'
        ? [r.employee_no]
        : filter.keywordField === 'personName'
          ? [r.person_name]
          : filter.keywordField === 'cardNo'
            ? [r.card_no]
            : [r.employee_no, r.person_name, r.card_no];
    return values.some((value) => value.toLowerCase().includes(keyword));
  };
  return records.filter((r) => {
    // 与 queryAlarms 一样用块体：持续时长要解一次就知道有没有，写成表达式得解两遍
    const duration = lowDurationBucketOf(r);
    return (
      r.snapshot_date === day &&
      r.online &&
      (filter.identities.length === 0 ||
        filter.identities.includes(r.identity)) &&
      (filter.areas.length === 0 || filter.areas.includes(r.area)) &&
      hitKeyword(r) &&
      (filter.orgs.length === 0 || filter.orgs.includes(r.org)) &&
      (filter.posts.length === 0 || filter.posts.includes(r.post)) &&
      // 电量三档与看板、标签、生成脚本共用同一套分档（见 aggregate.BATTERY_LEVELS）
      (filter.battery.length === 0 ||
        filter.battery.includes(batteryLevelOf(r.card_battery))) &&
      // 持续时长只有低电量才有：非低电量解析出 null，任何时长条件都匹配不上它
      (filter.lowDuration.length === 0 ||
        (duration !== null && filter.lowDuration.includes(duration)))
    );
  });
}

// ---------------------------------------------------------------------------
// 列定义：表格与导出共用一份
// ---------------------------------------------------------------------------

export interface DetailColumn<T> {
  key: string;
  title: string;
  value: (row: T) => string;
  /**
   * 列宽。所有单元格都是「限宽 + 换行」——定宽是防止一条长文本把整行撑开，
   * 换行是保证内容一个字符都不省略（渲染规则统一在 drilldown 的 toTable 里）。
   */
  width?: number;
  /**
   * 枚举型字段：给了它就渲染成标签，返回值是标签颜色（`#RRGGBB`），
   * 返回 undefined 走中性灰。
   * 只给「取值就那么几个」的列——时间、编号、人名、自由文本贴标签只会更吵。
   *
   * 第二个参数是整行：标签颜色偶尔要看**别的字段**才能定（低电量持续时长那列
   * 要读 `low_battery_duration_min` 才判得出档位），光看格式化后的文本会逼着
   * 实现方去反解字符串——分档线就有两份了。用不上的列照旧只写 value 一个参数，
   * 所以它是可选的。
   */
  tag?: (value: string, row?: T) => string | undefined;
  /**
   * 是否进主表。
   *
   * 16 列的宽度合计约 2180px，而弹窗只有 1180px——全平铺必然要左右拖。
   * 所以把列分两层：主表只放「扫列表时真正在比的几列」，其余收进展开行。
   * 导出仍用完整的 `alarmColumns`，字段一个不少。
   */
  primary?: boolean;
  /**
   * 展开区里的分组：报警内容 / 确认 / 处理 / 消警。
   * 展开行按这个分组逐行排——确认一行、处理一行、消警一行，读起来就是业务链路。
   */
  phase?: string;
}

/**
 * 标签色：config 里各维度本来就带色板（跟图表同一套），取值 → 颜色直接查表。
 * 状态类字段另有语义色（见 STATUS_COLOR），它们没有 config 色板。
 */
const colorByCode = (list: { code: string; color?: string }[]) =>
  new Map(list.map((i) => [i.code, i.color]));

/**
 * 状态类字段的语义色。跟闭环饼图保持一致：要人处理的用橙、完成用绿、跳过/默认用灰。
 * 「未消警」刻意用灰不用红——它是常态（已处理未消警占八成），涂红会让整张表发警报。
 */
const STATUS_COLOR: Record<string, string> = {
  待确认: '#FF7D00',
  已确认: '#00B42A',
  待处理: '#FF7D00',
  已处理: '#00B42A',
  已忽略: '#86909C',
  未消警: '#86909C',
  已消警: '#00B42A',
};

const statusTag = (value: string) => STATUS_COLOR[value];

/**
 * 「0小时0分钟52秒」：与源表里时长字段的写法一致，读者不用换算单位。
 * 没有这段时长（还没处理完）时给「—」，不写 0——那是两件事。
 */
function formatDuration(seconds: number | null): string {
  if (seconds === null) return '—';
  return `${Math.floor(seconds / 3600)}小时${Math.floor(
    (seconds % 3600) / 60,
  )}分钟${seconds % 60}秒`;
}

/**
 * 报警类型的展示值：**只有人员聚集才把等级拼在类型后面**（`人员聚集/红色预警`），
 * 其余类型原样输出。
 *
 * 为什么拼在类型里而不是单开一列：等级只是人员聚集的子分类，独立成列后 96% 的行
 * 都是空的；拼进类型这一格，读者扫列表时一眼就知道这条聚集报警有多严重，列数不变。
 * 注意这是**展示值**：筛选、聚合仍然按 `alarm_type` + `gatherLevelOf()` 两个字段走。
 */
export const alarmTypeText = (record: AlarmRecord): string => {
  const level = gatherLevelOf(record);
  return level ? `${record.alarm_type}/${level}` : record.alarm_type;
};

/**
 * 报警明细列。
 *
 * **完全照搬 `alarmRecord_*.xlsx` 的「报警记录」表：16 列，顺序一致，不多不少。**
 * 那份表就是契约，看板不在这上面加列、也不改顺序：
 *
 *   报警时间 / 报警类型 / 报警对象 / 报警内容 / 报警优先级 / 责任部门 /
 *   确认状态 / 确认人 / 确认时间 / 处理状态 / 处理人 / 处理时间 /
 *   处理说明 / 处理时长 / 消警状态 / 自动消警时间
 *
 * 所有单元格都是限宽 + 换行显示，一个字符都不省略（见 DetailColumn.width 的注释）。
 * 「区域 / 装置单元 / 主体 / 闭环状态」这些是看板的派生口径，不进明细表。
 *
 * 唯一按业务口径修正过值的是「处理时长」：源表那个字段从报警时间起算，而业务要的是
 * 「确认 → 处理完成」，所以按两个时间戳现算（列名、位置、写法都不变，见列上的注释）。
 */
export function alarmColumns(
  config: DashboardConfig,
): DetailColumn<AlarmRecord>[] {
  const typeColor = colorByCode(config.alarmTypes);
  const priorityColor = colorByCode(config.priorities);
  /** 报警状态（闭环 5 片）的色值取 config，与饼图同一套 */
  const closedLoopColor = colorByCode(config.closedLoopStates);
  return [
    // 主表 6 列：什么时候、什么事、谁触发的、发生了什么、多严重、哪个部门——
    // 扫列表时真正在比的就是这几个；其余 10 列进展开行。
    {
      key: 'time',
      title: '报警时间',
      value: (r) => r.alarm_time,
      // 折成两行（日期一行、时分秒一行）：14px 下最长的一行是日期「2026-09-04」
      // 约 76px，加单元格内边距需要 92px，取 118 留足余量
      width: 118,
      primary: true,
    },
    {
      key: 'type',
      title: '报警类型',
      // 人员聚集带上等级（人员聚集/红色预警）：等级折进类型这一格，不另开列
      value: (r) => alarmTypeText(r),
      // 宽度按最长取值留（人员聚集/红色预警 = 9 字）：标签胶囊一律不折行，
      // 留窄了会被裁掉。
      width: 150,
      // 颜色仍按报警类型取：标签值是「类型/等级」，拼上等级后要削掉后半段再查表
      tag: (value) => typeColor.get(value.split('/')[0]),
      primary: true,
    },
    // 报警对象 = 触发者：区域类挂装置单元、人员类挂人、设备类挂定位卡
    {
      key: 'target',
      title: '报警对象',
      value: (r) => r.alarm_target,
      width: 180,
      primary: true,
    },
    // 报警内容放在「报警对象」右侧：它是这条报警到底发生了什么的唯一说明，
    // 扫列表时就要能读到，不能收进展开行。限宽 + 换行，不省略。
    {
      key: 'content',
      title: '报警内容',
      value: (r) => r.alarm_content,
      width: 360,
      primary: true,
    },
    {
      key: 'priority',
      title: '报警优先级',
      value: (r) => r.priority,
      // 标签不折行，列宽要装下最长值「三级一般报警」（6 个字 = 84）+ 标签内边距 12 + 单元格 16
      width: 120,
      tag: (value) => priorityColor.get(value),
      primary: true,
    },
    {
      key: 'department',
      title: '责任部门',
      value: (r) => r.department ?? '—',
      // 最长「浙江镇洋发展股份有限公司」12 个字 = 168，加内边距后要 196 才不折行
      width: 210,
      // 中性灰标签，不折行
      tag: () => undefined,
      primary: true,
    },
    {
      key: 'confirmStatus',
      title: '确认状态',
      value: (r) => r.confirm_status,
      width: 90,
      tag: statusTag,
      phase: '确认',
    },
    {
      key: 'confirmer',
      title: '确认人',
      value: (r) => r.confirmer ?? '—',
      width: 90,
      phase: '确认',
    },
    {
      key: 'confirmTime',
      title: '确认时间',
      value: (r) => r.confirm_time ?? '—',
      width: 150,
      phase: '确认',
    },

    // —— 处理 ——
    {
      key: 'handleStatus',
      title: '处理状态',
      value: (r) => r.handle_status,
      width: 90,
      tag: statusTag,
      phase: '处理',
    },
    {
      key: 'handler',
      title: '处理人',
      value: (r) => r.handler ?? '—',
      width: 90,
      phase: '处理',
    },
    {
      key: 'handleTime',
      title: '处理时间',
      value: (r) => r.handle_time ?? '—',
      width: 150,
      phase: '处理',
    },
    {
      key: 'note',
      title: '处理说明',
      value: (r) => r.handle_note ?? '—',
      width: 130,
      phase: '处理',
    },
    // 处理时长 = 确认 → 处理完成：文件里的 handle_duration_text 起算点是报警时间，
    // 比业务口径多一段「报警 → 确认」，所以这里按两个时间戳现算，
    // 写法沿用文件里的「0小时0分钟52秒」，不换算成分钟
    {
      key: 'handle',
      title: '处理时长',
      value: (r) => formatDuration(handleDurationSeconds(r)),
      width: 110,
      phase: '处理',
    },

    // —— 消警 ——
    {
      key: 'clearStatus',
      title: '消警状态',
      value: (r) => r.clear_status,
      width: 90,
      tag: statusTag,
      phase: '消警',
    },
    {
      key: 'autoClear',
      title: '自动消警时间',
      value: (r) => r.auto_clear_time ?? '—',
      width: 150,
      phase: '消警',
    },

    /**
     * 报警状态 = 由确认 / 处理 / 消警三个原始状态**判定出来的闭环 5 片**
     * （口径见 aggregate.closedLoopStateOf，与饼图、看板筛选同一套）。
     *
     * 排在最后：前 16 列照源表顺序不动，派生列跟在后面（与「区域/装置单元/主体」
     * 当初的处理方式一致）。标记 primary 搬进主表——扫列表时最想知道「这条卡在哪一步」；
     * 三个原始状态在展开行里仍然逐条可查，所以这里只放判定结果。
     */
    {
      key: 'closedLoop',
      title: '报警状态',
      value: (r) => closedLoopStateOf(r),
      // 最长「已处理未消警」6 个字，标签不折行
      width: 110,
      tag: (value) => closedLoopColor.get(value),
      primary: true,
    },
  ];
}

/**
 * 主表列：扫列表时真正在看的那几列。
 * 声明宽度合计 1248px（含展开列 51 = 1299），弹窗可视宽度 ≈1297，正好一对一渲染，
 * 所以弹窗宽度一动（见 drilldown 的 Modal width），这里的声明值要跟着看一眼。
 * 标签列按最长取值留宽——标签不折行，宁可列宽一点。
 *
 * 展示顺序和 `alarmColumns` 有两处不同：**「报警状态」提到「责任部门」前面**
 * （扫列表时状态比部门更常看）。`alarmColumns` 自己保持源表 16 列顺序不动——
 * 导出的 CSV 用的是它，列序必须跟源表一致。
 */
export const alarmMainColumns = (config: DashboardConfig) => {
  const columns = alarmColumns(config).filter((c) => c.primary);
  // 只把这两列的位置对调，其余原样——对调的是整列（key / 标题 / 取值 / 列宽一起走）
  const department = columns.findIndex((c) => c.key === 'department');
  const status = columns.findIndex((c) => c.key === 'closedLoop');
  if (department < 0 || status < 0) return columns;
  const swapped = [...columns];
  [swapped[department], swapped[status]] = [
    swapped[status],
    swapped[department],
  ];
  return swapped;
};

/** 展开行里的字段：主表放不下的细节，一个字段都没少 */
export const alarmDetailFields = (config: DashboardConfig) =>
  alarmColumns(config).filter((c) => !c.primary);

export function positionColumns(
  config: DashboardConfig,
): DetailColumn<PersonPositionRecord>[] {
  const identityColor = colorByCode(config.identities);
  const areaColor = colorByCode(config.areas);
  /**
   * 照搬人数统计表的列和顺序，只去掉「在线状态」——这份明细恒等过滤在线人员，
   * 那一列永远写着「在线」，标题旁和导出 meta 里也都注明了「仅在线人员」，
   * 摆一列常量只是占宽度。
   *
   * 列宽是**按内容量出来的预算**：10 列合计 1144px，小于弹窗里表格的可视宽度
   * ≈1297px（弹窗 `min(1360px, 94vw)` − 左右内边距 63），所以不需要横向滚动。
   * 每列下限 = 最长内容（或表头）× 实测字宽 + 单元格内边距；标签列额外留出
   * 标签的左右内边距 12px——标签不折行，宽度必须给够。逐列写在注释里。
   */
  return [
    {
      key: 'employeeNo',
      title: '工号',
      value: (r) => r.employee_no,
      width: 80, // 最长 HY00001 ≈ 69
    },
    { key: 'person', title: '人员', value: (r) => r.person_name, width: 80 },
    {
      key: 'identity',
      title: '身份',
      value: (r) => r.identity,
      width: 120, // 最长「访客/物流司机」，标签不折行
      tag: (value) => identityColor.get(value),
    },
    {
      key: 'org',
      title: '所属部门/单位',
      value: (r) => r.org,
      width: 168, // 最长 10 个字（宁波中天工程有限公司），标签不折行
      tag: () => undefined,
    },
    {
      key: 'post',
      title: '岗位',
      value: (r) => r.post,
      width: 112, // 最长「危化品押运员」
      tag: () => undefined,
    },
    {
      key: 'card',
      title: '定位卡号',
      value: (r) => r.card_no,
      // 「CARD-00001」实测 82px：写 96 会让它在连字符处折成两行（实测过），104 才稳
      width: 104,
    },
    {
      key: 'battery',
      title: '定位卡电量',
      value: (r) => `${r.card_battery}%`,
      width: 88, // 表头 5 个字
      // 低电量是要人管的，标红；正常电量用中性灰，别让整列都发绿光
      tag: (value) =>
        Number(value.replace('%', '')) < LOW_BATTERY_THRESHOLD
          ? '#F53F3F'
          : undefined,
    },
    /**
     * 低电量持续时长：电量为「低于 30%」的人才有值，正常电量给「—」。
     *
     * 紧跟在电量的右边——两列要连着读（「28%，6 小时」= 这张卡早该换了）。
     * 展示直接用数据里的文本（`6时03分`），不在这里做换算：筛选与导出的分钟数
     * 走 `low_battery_duration_min`，两处是同一个数的两种写法。
     */
    {
      key: 'lowDuration',
      title: '低电量持续时长',
      value: (r) => r.low_battery_duration_text ?? '—',
      width: 114, // 表头 7 个字（98）+ 单元格内边距
      // 掉电超过 4 小时还没换卡才标红：1 小时以内属于正常巡检节奏，
      // 整列都发红等于没提醒（分档线只认 lowDurationBucketOf，别在这里再写一遍阈值）
      tag: (_value, row) =>
        row && lowDurationBucketOf(row) === 'gt4h' ? '#F53F3F' : undefined,
    },
    {
      key: 'area',
      title: '当前区域',
      value: (r) => r.area,
      width: 130, // 最长「PVC/EDC装置区」，标签不折行
      tag: (value) => areaColor.get(value),
    },
    {
      key: 'updated',
      title: '数据更新时间',
      value: (r) => r.updated_at,
      width: 160, // 19 位时间戳一个字符都不能少
    },
  ];
}

/**
 * 导出用的报警条件说明：数字脱离条件没法复现，所以每个维度都写一行。
 * 看板右上角的「导出数据」和明细弹窗的「导出明细」共用它——两处各写一份，
 * 措辞迟早会分叉（导出的行数也就没法互相解释）。
 */
export function alarmFilterMeta(
  config: DashboardConfig,
  filter: DetailFilter,
): string[] {
  const labelOf = (list: { code: string; name: string }[], codes: string[]) =>
    codes.length === 0
      ? '全部'
      : codes.map((c) => list.find((i) => i.code === c)?.name ?? c).join('、');
  return [
    `时间区间：${filter.range[0]} ~ ${filter.range[1]}`,
    `区域：${labelOf(config.areas, filter.areas)}`,
    `人员类型：${labelOf(config.identities, filter.identities)}`,
    `报警类型：${labelOf(config.alarmTypes, filter.alarmTypes)}`,
    `报警优先级：${labelOf(config.priorities, filter.priorities)}`,
    `责任部门：${labelOf(config.departments, filter.departments)}`,
    `报警状态：${labelOf(config.closedLoopStates, filter.closedLoop)}`,
    `人员聚集等级：${labelOf(GATHER_LEVELS, filter.gatherLevel)}`,
    // 「未消警数」卡片下钻带的是原始消警状态，不在筛选控件里，导出要写清楚
    `消警状态：${labelOf(config.clearStatuses, filter.clearStatuses)}`,
  ];
}

/**
 * 导出专用的列：**只在 Excel 里出现，页面表格不显示**。
 * 处理时长原来只有「0小时0分钟52秒」这种给人读的文本，没法求和/平均；
 * 这里补一列分钟数（Excel 里是数值单元格），做透视、算均值时直接可用。
 */
const exportDurationColumn: DetailColumn<AlarmRecord> = {
  key: 'handleMinutes',
  title: '处理时长（分钟）',
  value: (r) => {
    const seconds = handleDurationSeconds(r);
    return seconds === null
      ? '—'
      : String(Math.round((seconds / 60) * 10) / 10);
  },
  width: 110,
};

/**
 * 人员侧同理：「低电量持续时长」在页面上是 `26时11分`，这种写法排不出大小、
 * 也算不了平均，所以导出的 Excel 里紧跟一列分钟数（数值单元格）。
 * 非低电量为空，不写 0——0 会被透视表当成「持续 0 分钟」。
 */
const exportLowBatteryMinutesColumn: DetailColumn<PersonPositionRecord> = {
  key: 'lowDurationMinutes',
  title: '低电量持续时长（分钟）',
  value: (r) =>
    r.low_battery_duration_min === null
      ? '—'
      : String(r.low_battery_duration_min),
  width: 150,
};

/** 人员明细导出的列：页面那 10 列 + 导出专用的「低电量持续时长（分钟）」 */
export function positionExportColumns(
  config: DashboardConfig,
): DetailColumn<PersonPositionRecord>[] {
  const columns = positionColumns(config);
  const afterDuration = columns.findIndex((c) => c.key === 'lowDuration') + 1;
  return [
    ...columns.slice(0, afterDuration),
    exportLowBatteryMinutesColumn,
    ...columns.slice(afterDuration),
  ];
}

/** 报警明细导出的列：源表 16 列 + 派生的「报警状态」+ 导出专用的时长分钟数（紧跟处理时长） */
export function alarmExportColumns(
  config: DashboardConfig,
): DetailColumn<AlarmRecord>[] {
  const columns = alarmColumns(config);
  const afterHandle = columns.findIndex((c) => c.key === 'handle') + 1;
  return [
    ...columns.slice(0, afterHandle),
    exportDurationColumn,
    ...columns.slice(afterHandle),
  ];
}

/**
 * 报警明细导出：一条报警一行，列用 `alarmExportColumns`（字段一个不少）；
 * 条件说明单独返回——写进 Excel 时它进「说明」工作表，数据表第一行就是表头。
 */
export function buildAlarmExport(
  records: AlarmRecord[],
  config: DashboardConfig,
  filter: DetailFilter,
  from: string,
): { rows: AlarmRecord[]; meta: string[] } {
  const rows = queryAlarms(records, filter);
  const meta = [
    from,
    ...alarmFilterMeta(config, filter),
    `记录数：${rows.length}`,
  ];
  return { rows, meta };
}
