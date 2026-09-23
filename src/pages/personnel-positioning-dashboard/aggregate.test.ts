/**
 * 人员定位看板 —— 聚合层单测（2026-09-16 随数据源切换重写）
 *
 * 目的不是「跑通」，而是**锁死自洽性与业务约定**：
 *   报警类型各条之和 == 闭环各片之和 == 区域各条之和 == 报警总数
 *   区域人数各条之和 == 身份各条之和 == 在线总人数
 *   闭环 5 片互斥且完整；待确认 ⊂ 待处理；已消警 ⇔ 有自动消警时间
 * 只要有人改坏口径，这些断言会立刻失败，而不是等到评审时被肉眼发现。
 */

import {
  BATTERY_HIGH_THRESHOLD,
  BATTERY_LEVELS,
  batteryLevelOf,
  buildDashboardData,
  closedLoopStateOf,
  computeAlarmByType,
  computeClosedLoop,
  computeCoverage,
  filterAlarms,
  filterPositions,
  GATHER_LEVELS,
  gatherLevelOf,
  inDateRange,
  LOW_BATTERY_THRESHOLD,
  lowDurationBucketOf,
  notClearedStates,
  PENDING_STATES,
  previousDateRange,
  resolveSnapshotPair,
} from './aggregate';
import alarmFile from './data/alarm-records.json';
import configFile from './data/dashboard-config.json';
import positionFile from './data/person-positions.json';
import { type DetailFilter, emptyDetailFilter, queryAlarms } from './detail';
import { type AlarmFacetDim, alarmFacetCounts } from './facets';
import type {
  AlarmRecord,
  DashboardConfig,
  DashboardFilter,
  PersonPositionRecord,
} from './types';

const config = configFile as unknown as DashboardConfig;
const alarms = alarmFile.records as unknown as AlarmRecord[];
const positions = positionFile.records as unknown as PersonPositionRecord[];

const DEFAULT_RANGE: [string, string] = [
  config.periodDates[config.periodDates.length - 7],
  config.periodDates[config.periodDates.length - 1],
];
const filter: DashboardFilter = {
  dateRange: DEFAULT_RANGE,
  identities: [],
  areas: [],
  alarmTypes: [],
  priorities: [],
  departments: [],
  closedLoopStates: [],
};
const data = buildDashboardData({ alarms, positions, config, filter });
const current = filterAlarms(alarms, filter);

test('数据契约与配置一致（7 类 / 11 区域 / 3 身份 / 5 闭环片）', () => {
  expect(config.alarmTypes).toHaveLength(7);
  // 原有 6 个功能分区 + 新增 5 个（新增分区不对应装置单元，靠随机搬迁带上数据）
  expect(config.areas).toHaveLength(11);
  expect(config.identities).toHaveLength(3);
  expect(config.closedLoopStates).toHaveLength(5);
  // 每个报警类型都必须能查到主体，否则高频报警的堆叠会漏段
  for (const t of config.alarmTypes) {
    expect(['区域类', '人员类', '设备类']).toContain(t.subject);
  }
});

test('报警口径自洽：闭环 / 区域切分之和 == 报警总数，类型切分只看未消警', () => {
  const byType = computeAlarmByType(current, config);
  const byState = computeClosedLoop(current, config);
  const sum = (items: { value: number }[]) =>
    items.reduce((acc, i) => acc + i.value, 0);
  // 报警类型分析的口径是「还没消警的报警」：合计 == 未消警数指标卡，而不是报警总数
  expect(sum(byType)).toBe(
    current.filter((r) => closedLoopStateOf(r) !== '已消警').length,
  );
  expect(sum(byType)).toBe(data.alarmMetrics.toClose.value);
  expect(sum(byState)).toBe(current.length);
  expect(sum(data.hotspotByArea.map((a) => ({ value: a.total })))).toBe(
    current.length,
  );
  expect(data.alarmMetrics.total.value).toBe(current.length);
});

test('报警状态筛选项 == 饼图那 5 片：单选取该片，多选取各片之和', () => {
  const base: DashboardFilter = { ...filter, closedLoopStates: [] };
  const totalOf = (states: string[]) =>
    filterAlarms(alarms, { ...base, closedLoopStates: states }).length;
  // 逐片：筛选项的条数必须等于饼图这一片的数值，否则「点了图上 N 条、筛完却是 M 条」
  for (const slice of data.closedLoop) {
    expect(totalOf([slice.name])).toBe(slice.value);
  }
  // 多选：互斥且完整，所以各片之和就是总数
  expect(totalOf(config.closedLoopStates.map((s) => s.code))).toBe(totalOf([]));
});

test('闭环 5 片互斥且完整，且顺序就是判定优先级', () => {
  const names = config.closedLoopStates.map((s) => s.name);
  expect(names).toEqual([
    '待确认未消警',
    '待处理未消警',
    '已处理未消警',
    '已忽略未消警',
    '已消警',
  ]);
  // 每一行恰好落一片
  for (const record of current) {
    expect(names).toContain(closedLoopStateOf(record));
  }
  const closed = computeClosedLoop(current, config);
  expect(closed.reduce((acc, i) => acc + i.value, 0)).toBe(current.length);
  // 占比之和应是 100%（浮点留 0.5 的余量）
  const percentSum = closed.reduce((acc, i) => acc + i.percent, 0);
  expect(Math.abs(percentSum - 100)).toBeLessThan(0.5);
});

test('业务约定：「待确认」必然是「待处理」；已消警必定有自动消警时间', () => {
  for (const r of current) {
    if (r.confirm_status === '待确认') {
      expect(r.handle_status).toBe('待处理');
    }
    expect(r.clear_status === '已消警').toBe(Boolean(r.auto_clear_time));
  }
});

test('闭环片口径：已消警优先，任何「未消警」片里都不会混进已消警的单子', () => {
  const cleared = current.filter((r) => r.clear_status === '已消警');
  expect(cleared.length).toBeGreaterThan(0);
  // 每一条已消警的都落在「已消警」片，哪怕它还没确认/还没处理（数据里有 22 条这种）
  for (const r of cleared) {
    expect(closedLoopStateOf(r)).toBe('已消警');
  }
  expect(
    cleared.filter(
      (r) => r.confirm_status === '待确认' || r.handle_status === '待处理',
    ).length,
  ).toBeGreaterThan(0);
  // 反过来：四个「未消警」片里的记录，消警状态一律是未消警
  for (const r of current) {
    const state = closedLoopStateOf(r);
    if (state !== '已消警') expect(r.clear_status).toBe('未消警');
  }
  // 于是「未消警数」与原始 clear_status 是同一个集合（两边同数）
  expect(data.alarmMetrics.toClose.value).toBe(
    current.filter((r) => r.clear_status === '未消警').length,
  );
});

test('未消警口径 = 报警状态里除「已消警」之外的全部', () => {
  const notCleared = current.filter(
    (r) => closedLoopStateOf(r) !== '已消警',
  ).length;
  expect(data.alarmMetrics.toClose.value).toBe(notCleared);
  // 与饼图同源：未消警数 + 已消警片 == 区间报警总数
  const cleared = data.closedLoop.find((s) => s.name === '已消警')?.value ?? 0;
  expect(notCleared + cleared).toBe(current.length);
  // 待处理数 = 报警状态（闭环 5 片）里的「待确认 + 待处理」，与占比图同源：
  // 没人确认过的也属于「还没处理完」，否则会出现「待处理数 0、饼图里却挂着待确认」
  const pending = current.filter((r) =>
    PENDING_STATES.includes(closedLoopStateOf(r)),
  ).length;
  expect(data.alarmMetrics.pending.value).toBe(pending);
  // 这一档里「待确认」必须真的有数，否则「包含待确认」这件事根本没被测到
  expect(
    current.filter((r) => closedLoopStateOf(r) === '待确认未消警').length,
  ).toBeGreaterThan(0);
});

test('今日新增 = 服务器当天全部报警，换统计区间也不变', () => {
  const today = config.periodDates[config.periodDates.length - 1];
  const onToday = alarms.filter(
    (r) => r.alarm_time.slice(0, 10) === today,
  ).length;
  expect(onToday).toBeGreaterThan(0);
  expect(data.alarmMetrics.todayNew).toBe(onToday);
  // 区间挪到「不含最后一天」的一段：今日新增不该跟着掉到 0（那是之前的 bug）
  const shifted = buildDashboardData({
    alarms,
    positions,
    config,
    filter: { ...filter, dateRange: ['2026-09-01', '2026-09-02'] },
  });
  expect(shifted.alarmMetrics.todayNew).toBe(onToday);
  // 但其它维度照常生效：按类型筛过的今日新增 = 当天该类型的条数
  const onlyGather = buildDashboardData({
    alarms,
    positions,
    config,
    filter: { ...filter, alarmTypes: ['人员聚集'] },
  });
  expect(onlyGather.alarmMetrics.todayNew).toBe(
    alarms.filter(
      (r) => r.alarm_type === '人员聚集' && r.alarm_time.slice(0, 10) === today,
    ).length,
  );
});

test('区间边界按天：23:59:59.500 不算漏，次日 00:00:00 不算进', () => {
  const range: [string, string] = ['2026-09-10', '2026-09-16'];
  expect(inDateRange('2026-09-10 00:00:00', range)).toBe(true);
  expect(inDateRange('2026-09-16 23:59:59', range)).toBe(true);
  // 关键：带毫秒也不能被漏掉（`<= "to 23:59:59"` 那种写法会漏）
  expect(inDateRange('2026-09-16 23:59:59.500', range)).toBe(true);
  expect(inDateRange('2026-09-17 00:00:00', range)).toBe(false);
  expect(inDateRange('2026-09-09 23:59:59', range)).toBe(false);
});

test('同一区间：聚合层与明细查询条数必须一致（边界也不许差）', () => {
  for (const range of [
    DEFAULT_RANGE,
    ['2026-09-16', '2026-09-16'],
    ['2026-07-08', '2026-09-16'],
  ] as [string, string][]) {
    const viaAggregate = filterAlarms(alarms, {
      ...filter,
      dateRange: range,
    }).length;
    const viaDetail = queryAlarms(alarms, {
      ...emptyDetailFilter('alarms'),
      range,
    }).length;
    expect(viaDetail).toBe(viaAggregate);
  }
});

test('分面计数：摘掉自己那一维、其余照旧（总筛选区与明细共用同一实现）', () => {
  const base: DashboardFilter = { ...filter, areas: ['液氯罐区'] };
  const without = (dim: AlarmFacetDim): DashboardFilter => {
    const next: DashboardFilter = { ...base };
    if (dim === 'closedLoop') next.closedLoopStates = [];
    // 等级只在明细弹窗里筛，看板筛选没有这一维
    else if (dim === 'gatherLevel') return next;
    else next[dim] = [];
    return next;
  };
  const counts = alarmFacetCounts((dim) => filterAlarms(alarms, without(dim)));
  const sum = (counts_: Map<string, number>) =>
    [...counts_.values()].reduce((a, b) => a + b, 0);

  // 类型这一维：区域条件仍然生效 → 各类型之和 == 该区域的行数
  expect(sum(counts.alarmTypes)).toBe(filterAlarms(alarms, base).length);
  // 区域这一维：自己的条件被摘掉 → 各区域之和 == 不限区域的总数
  // （不摘的话其余区域全是 0，统计就白做了 —— 这条断言就是防这个）
  expect(sum(counts.areas)).toBe(
    filterAlarms(alarms, { ...base, areas: [] }).length,
  );
  // 而且单个区域仍然回答「换选它会有多少条」
  expect(counts.areas.get('液氯罐区')).toBe(filterAlarms(alarms, base).length);
});

test('人员聚集等级：按人数分档、只有聚集报警有、三档之和 == 当天聚集条数', () => {
  /** 阈值在测试里重写一遍：不从 gatherLevelOf 反推，否则等于自证 */
  const expectedLevel = (record: AlarmRecord): string | null => {
    if (record.alarm_type !== '人员聚集') return null;
    const people = Number(/人数为(\d+)/.exec(record.alarm_content)?.[1] ?? 0);
    // AQ 3064.3-2025：3 人黄 / 4~6 人橙（≤6）/ 红色 ＞6 人（7 人及以上）
    if (people >= 7) return '红色预警';
    if (people >= 4) return '橙色预警';
    if (people >= 3) return '黄色预警';
    return null;
  };

  const gather = alarms.filter((r) => r.alarm_type === '人员聚集');
  expect(gather.length).toBeGreaterThan(0);
  for (const record of gather) {
    expect(gatherLevelOf(record)).toBe(expectedLevel(record));
  }
  // 其他类型一律没有等级（等级是人员聚集专属）
  expect(
    alarms.filter(
      (r) => r.alarm_type !== '人员聚集' && gatherLevelOf(r) !== null,
    ),
  ).toHaveLength(0);
  // 三档都要真的有数据，否则趋势图上会有两根平线
  for (const level of GATHER_LEVELS) {
    expect(
      alarms.filter((r) => gatherLevelOf(r) === level.code).length,
    ).toBeGreaterThan(0);
  }
  // 趋势图：某天三档之和 == 当天聚集报警条数（等级不重不漏）
  for (const point of data.gatherTrend) {
    const day = current.filter(
      (r) =>
        r.alarm_type === '人员聚集' && r.alarm_time.slice(0, 10) === point.date,
    );
    const sum = GATHER_LEVELS.reduce(
      (acc, level) => acc + (point.byLevel[level.code] ?? 0),
      0,
    );
    expect(sum).toBe(day.length);
  }
  // 聚集区域分析：每个区域三档之和 == 该区域聚集报警条数
  for (const area of data.gatherAreas) {
    const sum = GATHER_LEVELS.reduce(
      (acc, level) => acc + (area.byLevel[level.code] ?? 0),
      0,
    );
    expect(sum).toBe(area.count);
  }
});

test('聚集报警正文里的颜色词 == 该条的等级（正文和等级不许打架）', () => {
  for (const record of alarms.filter((r) => r.alarm_type === '人员聚集')) {
    const level = gatherLevelOf(record);
    if (!level) throw new Error('人员聚集报警必须有等级');
    const colorWord = GATHER_LEVELS.find((l) => l.code === level)?.colorWord;
    // 正文里写的就是这条的颜色（源系统行文是「触发聚集黄色报警」），且只出现一次
    expect(record.alarm_content).toContain(`${colorWord}报警`);
    expect(
      record.alarm_content.match(/触发聚集(黄色|橙色|红色)报警/g),
    ).toHaveLength(1);
  }
});

test('指标卡数字 == 点进去的条数：待处理、未消警都按闭环片', () => {
  // 待处理数：与占比图同源（闭环 5 片里的「待确认 + 待处理」——
  // 没人确认过的也算没处理完，现场口径）
  const pendingFilter: DetailFilter = {
    ...emptyDetailFilter('alarms'),
    range: DEFAULT_RANGE,
    closedLoop: [...PENDING_STATES],
  };
  expect(queryAlarms(alarms, pendingFilter).length).toBe(
    data.alarmMetrics.pending.value,
  );
  // 未消警数：报警状态里除「已消警」之外的全部（下钻就把这几片勾进报警状态筛选）
  const notClearedFilter: DetailFilter = {
    ...emptyDetailFilter('alarms'),
    range: DEFAULT_RANGE,
    closedLoop: notClearedStates(config),
  };
  expect(notClearedStates(config)).toHaveLength(4);
  expect(queryAlarms(alarms, notClearedFilter).length).toBe(
    data.alarmMetrics.toClose.value,
  );
});

test('人数口径自洽：区域各条之和 == 身份各条之和 == 在线总人数', () => {
  const areas = data.areaPopulation.reduce((acc, a) => acc + a.total, 0);
  const identities = data.online.byIdentity.reduce(
    (acc, t) => acc + t.value,
    0,
  );
  expect(areas).toBe(data.online.total.value);
  expect(identities).toBe(data.online.total.value);
  // 区域内部的堆叠段之和 == 该区域人数
  for (const area of data.areaPopulation) {
    const seg = area.byType.reduce((acc, t) => acc + t.value, 0);
    expect(seg).toBe(area.total);
  }
});

test('人数为 0 的区域不占行（与高频报警分析同一口径），但等式不受影响', () => {
  // 11 个功能分区里有 5 个没有人员安排，图上不该给它们留行
  expect(data.areaPopulation.length).toBeGreaterThan(0);
  expect(data.areaPopulation.every((a) => a.total > 0)).toBe(true);
  expect(data.areaPopulation.length).toBeLessThan(config.areas.length);
  expect(data.hotspotByArea.every((a) => a.total > 0)).toBe(true);
  // 0 行不贡献数字，所以「各区域之和 == 在线总人数」这条等式照旧成立
  expect(data.areaPopulation.reduce((acc, a) => acc + a.total, 0)).toBe(
    data.online.total.value,
  );
  // 全 0 时（没有快照落在区间里）聚合层返回空数组——面板会补回分区画一排 0（空态口径）
  const empty = buildDashboardData({
    alarms,
    positions,
    config,
    filter: { ...filter, dateRange: ['2026-01-01', '2026-01-02'] },
  });
  expect(empty.areaPopulation).toEqual([]);
  expect(empty.online.total.value).toBe(0);
});

test('高频报警按报警主体堆叠，每段之和 == 该区域报警数', () => {
  const names = config.alarmSubjects.map((s) => s.name);
  expect(names).toEqual(['区域类', '人员类', '设备类']);
  for (const area of data.hotspotByArea) {
    const seg = area.byType.reduce((acc, t) => acc + t.value, 0);
    expect(seg).toBe(area.total);
    for (const t of area.byType) {
      const actual = current.filter(
        (r) => r.area === area.areaId && r.subject === t.code,
      ).length;
      expect(t.value).toBe(actual);
    }
  }
});

test('快照口径：在线才算人数，低电量按卡电量阈值统计', () => {
  const snapshot = resolveSnapshotPair(config.snapshotDates, DEFAULT_RANGE);
  expect(snapshot.current).toBe(
    config.snapshotDates[config.snapshotDates.length - 1],
  );
  const online = filterPositions(positions, filter, snapshot.current);
  expect(online.every((r) => r.online)).toBe(true);
  expect(data.online.lowBattery).toBe(
    online.filter((r) => r.card_battery < LOW_BATTERY_THRESHOLD).length,
  );
});

test('电量三档：边界与低电量口径一致（29/30 切低中，69/70 切中高）', () => {
  expect([29, 30, 31, 69, 70, 100].map(batteryLevelOf)).toEqual([
    'low',
    'medium',
    'medium',
    'medium',
    'high',
    'high',
  ]);
  // 三档的边界文字必须和判定函数对得上，否则下拉里写着 ≥70% 却被归到「中」
  expect(BATTERY_LEVELS.map((l) => l.rangeText)).toEqual([
    `≥${BATTERY_HIGH_THRESHOLD}%`,
    `${LOW_BATTERY_THRESHOLD}%~${BATTERY_HIGH_THRESHOLD - 1}%`,
    `＜${LOW_BATTERY_THRESHOLD}%`,
  ]);
  expect(BATTERY_LEVELS.map((l) => l.code)).toEqual(['high', 'medium', 'low']);
});

test('低电量持续时长：只有低电量才有值，文本与分钟数一致，档位边界不含糊', () => {
  const low = positions.filter((r) => r.card_battery < LOW_BATTERY_THRESHOLD);
  const normal = positions.filter(
    (r) => r.card_battery >= LOW_BATTERY_THRESHOLD,
  );
  expect(low.length).toBeGreaterThan(0);
  expect(low.every((r) => r.low_battery_duration_min !== null)).toBe(true);
  // 非低电量必须是 null——落成 0 会让「不足 1 小时」把正常电量的人捞进来
  expect(normal.every((r) => r.low_battery_duration_min === null)).toBe(true);
  expect(normal.every((r) => r.low_battery_duration_text === null)).toBe(true);
  // 文本 `X时XX分` 里的数字 == 分钟数（两处不一样就是同一件事两种说法）
  for (const r of low) {
    const [h, m] = (r.low_battery_duration_text ?? '').match(/\d+/g) ?? [];
    expect(Number(h) * 60 + Number(m)).toBe(r.low_battery_duration_min);
  }
  // 分档边界：59 分钟算「不足 1 小时」、60 / 240 算「1~4 小时」、241 算「4 小时以上」
  const withMinutes = (minutes: number | null) =>
    lowDurationBucketOf({
      ...positions[0],
      low_battery_duration_min: minutes,
    });
  expect([null, 5, 59, 60, 240, 241].map(withMinutes)).toEqual([
    null,
    'lt1h',
    'lt1h',
    'h1to4',
    'h1to4',
    'gt4h',
  ]);
  // 三档都要有数据可筛（真生成出来的样本里不能有一档是空的）
  for (const bucket of ['lt1h', 'h1to4', 'gt4h']) {
    expect(
      low.filter((r) => lowDurationBucketOf(r) === bucket).length,
    ).toBeGreaterThan(0);
  }
});

test('低电量人数统计：只数电量低的人，部门之和 == 在线人数里电量低的那部分', () => {
  const rows = data.lowBatteryByOrg;
  expect(rows.length).toBeGreaterThan(0);
  // 全图合计 == 顶部「低电量」口径（同一张快照、同一批筛选后的人）
  expect(rows.reduce((acc, row) => acc + row.total, 0)).toBe(
    data.online.lowBattery,
  );
  // 一个低电量都没有的部门不占行
  expect(rows.every((row) => row.total > 0)).toBe(true);
  // 部门按人数降序，与明细下拉同序
  const totals = rows.map((row) => row.total);
  expect([...totals].sort((a, b) => b - a)).toEqual(totals);

  const snapshot = resolveSnapshotPair(config.snapshotDates, DEFAULT_RANGE);
  const online = filterPositions(positions, filter, snapshot.current);
  for (const row of rows) {
    const low = online.filter(
      (r) => r.org === row.org && batteryLevelOf(r.card_battery) === 'low',
    );
    expect(row.total).toBe(low.length);
  }
  // 它一定是「区域人数统计」那批人的子集，不是另算的一批
  expect(data.online.lowBattery).toBeLessThan(data.online.total.value);
});

test('低电量人数统计的空态：全厂一个低电量都没有时，部门照列、值全为 0', () => {
  // 造一个「没有低电量人员」的快照：把电量全部抬到分档线以上
  const healthy = positions.map((r) => ({
    ...r,
    card_battery: Math.max(r.card_battery, 90),
  }));
  const empty = buildDashboardData({
    alarms,
    positions: healthy,
    config,
    filter,
  });
  expect(empty.online.lowBattery).toBe(0);
  // 聚合层补回部门词表（词表只有数据层有），所以图上是一排 0 而不是空图
  expect(empty.lowBatteryByOrg.length).toBeGreaterThan(0);
  expect(empty.lowBatteryByOrg.every((row) => row.total === 0)).toBe(true);
});

test('响应效率三段各自统计样本，缺样本为 null 而不是 0', () => {
  for (const item of data.responseEfficiency) {
    const total = current.filter((r) => r.alarm_type === item.typeCode).length;
    expect(item.confirm.samples).toBeLessThanOrEqual(total);
    expect(item.handle.samples).toBeLessThanOrEqual(total);
    expect(item.close.samples).toBeLessThanOrEqual(total);
    for (const stage of [item.confirm, item.handle, item.close]) {
      if (stage.samples === 0) expect(stage.minutes).toBeNull();
      else expect(stage.minutes).toBeGreaterThan(0);
    }
  }
});

test('响应效率按三项均值之和降序：卡片与导出共用这一份次序', () => {
  const total = (item: (typeof data.responseEfficiency)[number]) =>
    (item.confirm.minutes ?? 0) +
    (item.handle.minutes ?? 0) +
    (item.close.minutes ?? 0);
  const totals = data.responseEfficiency.map(total);
  expect(totals.length).toBeGreaterThan(1);
  expect(totals).toEqual([...totals].sort((a, b) => b - a));
});

test('趋势：每天三类计数与明细一致，类目覆盖整个区间', () => {
  expect(data.alarmTrend).toHaveLength(
    config.periodDates.filter(
      (d) => d >= DEFAULT_RANGE[0] && d <= DEFAULT_RANGE[1],
    ).length,
  );
  for (const point of data.alarmTrend) {
    const ofDay = current.filter(
      (r) => r.alarm_time.slice(0, 10) === point.date,
    );
    expect(point.total).toBe(ofDay.length);
    // 每个主体一条线：先对明细，再验「三条线之和 == 当天新增总数」
    for (const s of config.alarmSubjects) {
      expect(point.bySubject[s.code]).toBe(
        ofDay.filter((r) => r.subject === s.code).length,
      );
    }
    expect(
      config.alarmSubjects.reduce((acc, s) => acc + point.bySubject[s.code], 0),
    ).toBe(point.total);
  }
});

test('环比区间不重叠，覆盖提示如实反映数据跨度', () => {
  const prev = previousDateRange(DEFAULT_RANGE);
  expect(prev[1] < DEFAULT_RANGE[0]).toBe(true);
  const coverage = computeCoverage(config, DEFAULT_RANGE);
  expect(coverage.days).toBe(7);
  expect(coverage.dataDays).toBe(7);
  expect(coverage.partial).toBe(false);
  const wide = computeCoverage(config, [
    `${DEFAULT_RANGE[0].slice(0, 4)}-01-01`,
    `${DEFAULT_RANGE[0].slice(0, 4)}-12-31`,
  ]);
  expect(wide.partial).toBe(true);
  expect(wide.dataDays).toBeLessThan(wide.days);
});
