/**
 * 数据下钻单测（2026-09-16 随数据源切换重写）
 *
 * 这个功能只有一个正确性标准：**图上的数字 == 弹窗里的条数**。
 * 所以每个入口都把「图上那个数」和「点击后查出来的条数」摆在一起比。
 */

import ExcelJS from 'exceljs';
import {
  BATTERY_LEVELS,
  batteryLevelOf,
  buildDashboardData,
  closedLoopStateOf,
  filterAlarms,
  filterPositions,
  GATHER_LEVELS,
  gatherLevelOf,
  LOW_BATTERY_THRESHOLD,
  lowDurationBucketOf,
  resolveSnapshotPair,
} from './aggregate';
import alarmFile from './data/alarm-records.json';
import configFile from './data/dashboard-config.json';
import positionFile from './data/person-positions.json';
import {
  alarmColumns,
  alarmExportColumns,
  alarmMainColumns,
  areaFacetUnit,
  buildAlarmExport,
  type DetailFilter,
  detailFromDashboardFilter,
  emptyDetailFilter,
  initialDetailFilter,
  LOW_DURATION_OPTIONS,
  positionColumns,
  positionExportColumns,
  queryAlarms,
  queryPositions,
  sameDetailFilter,
  sameFilterState,
  translate,
} from './detail';
import { alarmFacetCounts } from './facets';
import type {
  AlarmRecord,
  DashboardConfig,
  DashboardFilter,
  PersonPositionRecord,
} from './types';
import { buildDetailWorkbook } from './xlsx';

const config = configFile as unknown as DashboardConfig;
const allAlarms = alarmFile.records as unknown as AlarmRecord[];
const allPositions = positionFile.records as unknown as PersonPositionRecord[];

/** 看板某一刻的完整状态 */
function dashboardState(input: Partial<DashboardFilter> = {}) {
  const filter: DashboardFilter = {
    dateRange: [
      config.periodDates[config.periodDates.length - 7],
      config.periodDates[config.periodDates.length - 1],
    ],
    identities: [],
    areas: [],
    alarmTypes: [],
    priorities: [],
    departments: [],
    closedLoopStates: [],
    ...input,
  };
  const snapshot = resolveSnapshotPair(config.snapshotDates, filter.dateRange);
  const snapshotDay = snapshot.current ?? '';
  const base = detailFromDashboardFilter(filter, 'alarms');
  return {
    filter,
    range: filter.dateRange,
    snapshotDay,
    base,
    data: buildDashboardData({
      alarms: allAlarms,
      positions: allPositions,
      config,
      filter,
    }),
    alarms: filterAlarms(allAlarms, filter),
    positions: filterPositions(allPositions, filter, snapshot.current),
    opened(
      scope: Parameters<typeof translate>[0],
      params: { name?: string; seriesName?: string; visibleSeries?: string[] },
    ) {
      const request = translate(scope, params, config, base);
      if (!request) throw new Error(`scope ${scope} 没翻译出条件`);
      return initialDetailFilter(request, base, snapshotDay);
    },
  };
}

const alarmCount = (f: Parameters<typeof queryAlarms>[1]) =>
  queryAlarms(allAlarms, f).length;
const positionCount = (f: Parameters<typeof queryPositions>[1]) =>
  queryPositions(allPositions, f).length;

const scenarios: [string, Partial<DashboardFilter>][] = [
  ['默认近 7 天', {}],
  [
    '叠加筛选（承包商 / 液氯罐区 / 人员聚集）',
    {
      identities: ['承包商人员'],
      areas: ['液氯罐区'],
      alarmTypes: ['人员聚集'],
    },
  ],
];

describe.each(scenarios)('下钻条数 == 图上数值 · %s', (_label, input) => {
  const state = dashboardState(input);

  test('报警类型分析：每根条 == 该类型**未消警**的报警条数（未消警 = 除已消警之外）', () => {
    const bars = state.data.alarmByType;
    expect(bars.length).toBeGreaterThan(0);
    for (const bar of bars) {
      const expected = state.alarms.filter(
        (r) => r.alarm_type === bar.name && closedLoopStateOf(r) !== '已消警',
      ).length;
      expect(expected).toBe(bar.value);
      expect(alarmCount(state.opened('alarmType', { name: bar.name }))).toBe(
        expected,
      );
    }
  });

  test('报警新增趋势：点哪天都 == 当天全部新增（三类之和，不按主体切）', () => {
    for (const point of state.data.alarmTrend) {
      const label = point.date.slice(5);
      expect(alarmCount(state.opened('alarmTrend', { name: label }))).toBe(
        point.total,
      );
      // 点在线上会带上系列名，也得是当天全部——三条线只是当天的拆解
      expect(
        alarmCount(
          state.opened('alarmTrend', { name: label, seriesName: '区域类' }),
        ),
      ).toBe(point.total);
    }
  });

  test('区域人数统计：每根堆叠条 == 该区域在线人数', () => {
    const bars = state.data.areaPopulation;
    expect(bars.length).toBeGreaterThan(0);
    for (const bar of bars) {
      expect(
        positionCount(state.opened('areaPopulation', { name: bar.areaName })),
      ).toBe(bar.total);
    }
  });

  test('部门电量分布：每个部门 == 该部门在线人数，单开某一档 == 该档人数', () => {
    const rows = state.data.batteryByOrg;
    expect(rows.length).toBeGreaterThan(0);
    // 与「区域人数统计」同一批人：部门之和也等于在线总人数
    expect(rows.reduce((acc, row) => acc + row.total, 0)).toBe(
      state.data.online.total.value,
    );
    for (const row of rows) {
      // 点类目（图例全开）== 整个部门，与区域人数统计同一条规则
      expect(positionCount(state.opened('battery', { name: row.org }))).toBe(
        row.total,
      );
      for (const level of row.byLevel) {
        expect(
          positionCount(
            state.opened('battery', {
              name: row.org,
              seriesName: level.name,
              // 只留这一档，另外两档在图例里被关掉
              visibleSeries: [level.name],
            }),
          ),
        ).toBe(level.value);
      }
      // 三档全开着 = 不加电量约束（与「图例全开时不加条件」一致）
      expect(
        positionCount(
          state.opened('battery', {
            name: row.org,
            visibleSeries: BATTERY_LEVELS.map((level) => level.name),
          }),
        ),
      ).toBe(row.total);
    }
  });

  test('高频报警分析：每个区域 == 该区域报警条数', () => {
    for (const bar of state.data.hotspotByArea) {
      expect(alarmCount(state.opened('hotspot', { name: bar.areaName }))).toBe(
        bar.total,
      );
    }
  });

  test('报警状态：每片 == 该闭环状态的条数，且各片之和 == 报警总数', () => {
    const slices = state.data.closedLoop;
    for (const slice of slices) {
      expect(alarmCount(state.opened('closedLoop', { name: slice.name }))).toBe(
        slice.value,
      );
    }
    expect(slices.reduce((acc, s) => acc + s.value, 0)).toBe(
      state.alarms.length,
    );
  });

  test('聚集风险趋势：点哪天 == 当天「图例还开着」的聚集报警（与饼图同源的判定）', () => {
    let hit = 0;
    for (const point of state.data.gatherTrend) {
      const date = point.date.slice(5);
      const dayTotal = GATHER_LEVELS.reduce(
        (acc, level) => acc + (point.byLevel[level.code] ?? 0),
        0,
      );
      // 三档都开着（或没有图例信息）→ 当天全部；点在哪根线上都不收窄
      for (const seriesName of [
        ...GATHER_LEVELS.map((l) => l.name),
        undefined,
      ]) {
        expect(
          alarmCount(state.opened('gatherTrend', { name: date, seriesName })),
        ).toBe(dayTotal);
      }
      // 关掉一档 → 明细里只剩还开着的那两档（看得见的才算数）
      for (const hidden of GATHER_LEVELS) {
        const visible = GATHER_LEVELS.filter((l) => l.code !== hidden.code);
        expect(
          alarmCount(
            state.opened('gatherTrend', {
              name: date,
              visibleSeries: visible.map((l) => l.name),
            }),
          ),
        ).toBe(dayTotal - (point.byLevel[hidden.code] ?? 0));
      }
      // 三档全关 → 没有可下钻的行
      expect(
        translate(
          'gatherTrend',
          { name: date, visibleSeries: [] },
          config,
          state.base,
        ),
      ).toBeNull();
      // 三根线之和就是当天的总数（等级不重不漏）
      for (const level of GATHER_LEVELS) {
        if ((point.byLevel[level.code] ?? 0) > 0) hit += 1;
      }
    }
    expect(hit).toBeGreaterThan(0);
  });

  test('聚集区域分析：条形总长 == 该区域聚集报警条数，段 == 该区域该等级的条数', () => {
    for (const bar of state.data.gatherAreas) {
      expect(
        alarmCount(state.opened('gatherArea', { name: bar.areaName })),
      ).toBe(bar.count);
      // 三档之和 == 条形总长（等级不重不漏）
      expect(
        GATHER_LEVELS.reduce(
          (acc, level) => acc + (bar.byLevel[level.code] ?? 0),
          0,
        ),
      ).toBe(bar.count);
      // 点某一段（带可见系列）只出那一档
      for (const level of GATHER_LEVELS) {
        expect(
          alarmCount(
            state.opened('gatherArea', {
              name: bar.areaName,
              visibleSeries: [level.name],
            }),
          ),
        ).toBe(bar.byLevel[level.code] ?? 0);
      }
    }
  });

  test('响应效率分析：每组柱 == 该报警类型的全部报警', () => {
    for (const item of state.data.responseEfficiency) {
      const expected = state.alarms.filter(
        (r) => r.alarm_type === item.typeCode,
      ).length;
      if (expected === 0) continue;
      expect(
        alarmCount(state.opened('response', { name: item.typeName })),
      ).toBe(expected);
    }
  });
});

test('在线人数 KPI：四张卡各自点下去条数对得上', () => {
  const state = dashboardState();
  const card = (identities: string[]) =>
    positionCount(
      initialDetailFilter(
        { source: 'positions', from: '当前在线人数', patch: { identities } },
        state.base,
        state.snapshotDay,
      ),
    );
  expect(card([])).toBe(state.positions.length);
  for (const identity of config.identities) {
    const expected = state.positions.filter(
      (p) => p.identity === identity.code,
    ).length;
    expect(card([identity.code])).toBe(expected);
  }
  const sum = config.identities.reduce((acc, t) => acc + card([t.code]), 0);
  expect(sum).toBe(card([]));
});

test('人员快照锁死在看板快照日：换一天必然是 0 条', () => {
  const state = dashboardState();
  const locked = initialDetailFilter(
    { source: 'positions', from: '当前在线人数', patch: {} },
    state.base,
    state.snapshotDay,
  );
  expect(locked.range).toEqual([state.snapshotDay, state.snapshotDay]);
  expect(positionCount(locked)).toBeGreaterThan(0);
  const otherDay = config.periodDates.find(
    (d) => !config.snapshotDates.includes(d),
  ) as string;
  expect(positionCount({ ...locked, range: [otherDay, otherDay] })).toBe(0);
});

test('趋势分桶下钻：按桶的真实区间筛，不是只筛起始那一天', () => {
  const state = dashboardState();
  const base = initialDetailFilter(
    { source: 'alarms', from: '报警新增趋势', patch: {} },
    state.base,
    state.snapshotDay,
  );
  // 月桶：类目名只是桶起始日，真正要筛的是整月
  const month = translate(
    'alarmTrend',
    { name: '09-01', from: '2026-09-01', to: '2026-09-30' },
    config,
    base,
  );
  expect(month?.patch.range).toEqual(['2026-09-01', '2026-09-30']);
  const wholeMonth = queryAlarms(allAlarms, { ...base, ...month?.patch });
  const firstDay = queryAlarms(allAlarms, {
    ...base,
    range: ['2026-09-01', '2026-09-01'],
  });
  // 只筛起始那一天的话，图上那个点代表的条数会比明细多——这里必须严格更多
  expect(wholeMonth.length).toBeGreaterThan(firstDay.length);

  // 没有桶信息时（天桶 / 旧调用方）仍然只筛那一天
  const single = translate('alarmTrend', { name: '09-01' }, config, base);
  expect(single?.patch.range).toEqual(['2026-09-01', '2026-09-01']);

  // 聚集风险趋势同理
  const gather = translate(
    'gatherTrend',
    { name: '09-01', from: '2026-09-01', to: '2026-09-30' },
    config,
    base,
  );
  expect(gather?.patch.range).toEqual(['2026-09-01', '2026-09-30']);
  expect(gather?.patch.alarmTypes).toEqual(['人员聚集']);
});

test('人员快照：一个关键词同时匹配工号/姓名/卡号（框内 OR、对外 AND）', () => {
  const state = dashboardState();
  const base = initialDetailFilter(
    { source: 'positions', from: '当前在线人数', patch: {} },
    state.base,
    state.snapshotDay,
  );
  const day = state.snapshotDay;
  const pool = allPositions.filter((p) => p.snapshot_date === day && p.online);
  const target = pool[0];
  if (!target) throw new Error('快照日没有在线人员');

  // 三列各拿自己的值当关键词，都能查到人（不再要求「填对框」）
  for (const value of [
    target.employee_no,
    target.person_name,
    target.card_no,
  ]) {
    expect(positionCount({ ...base, keyword: value })).toBeGreaterThan(0);
  }

  // 语义 = 「这一串在三列任意一列里出现过」：逐条比一遍，不是三条件 AND
  const keyword = target.employee_no;
  const expected = pool.filter((p) =>
    [p.employee_no, p.person_name, p.card_no].some((v) =>
      v.toLowerCase().includes(keyword.toLowerCase()),
    ),
  );
  expect(positionCount({ ...base, keyword })).toBe(expected.length);
  // 大小写不敏感 + 首尾空格自动忽略
  expect(
    positionCount({ ...base, keyword: `  ${keyword.toLowerCase()} ` }),
  ).toBe(expected.length);

  // 三列都不沾的词 → 0 条
  expect(positionCount({ ...base, keyword: 'ZZZ-不存在' })).toBe(0);

  // 收窄到某一列：姓名只在该列里找，落到工号/卡号上就是 0 条
  expect(positionCount({ ...base, keyword: '周镇波' })).toBeGreaterThan(0);
  expect(
    positionCount({ ...base, keyword: '周镇波', keywordField: 'employeeNo' }),
  ).toBe(0);
  expect(
    positionCount({ ...base, keyword: '周镇波', keywordField: 'personName' }),
  ).toBe(positionCount({ ...base, keyword: '周镇波' }));
  // 反过来：卡号只在 cardNo 列里命中，收窄到姓名就查不到
  expect(
    positionCount({
      ...base,
      keyword: target.card_no,
      keywordField: 'cardNo',
    }),
  ).toBeGreaterThan(0);
  expect(
    positionCount({
      ...base,
      keyword: target.card_no,
      keywordField: 'personName',
    }),
  ).toBe(0);
  // 对外仍是 AND：关键词叠一个目标没有的岗位 → 查不到他
  const otherPost = [...new Set(pool.map((p) => p.post))].find(
    (post) => post !== target.post,
  );
  if (otherPost) {
    const combined = queryPositions(allPositions, {
      ...base,
      keyword: target.person_name,
      keywordField: 'all',
      posts: [otherPost],
    });
    expect(combined.some((r) => r.employee_no === target.employee_no)).toBe(
      false,
    );
    expect(combined.every((r) => r.post === otherPost)).toBe(true);

    // 收窄到姓名列后同样与岗位取交集（不是「收窄就绕过其它条件」）
    const narrowed = queryPositions(allPositions, {
      ...base,
      keyword: target.person_name,
      keywordField: 'personName',
      posts: [otherPost],
    });
    expect(narrowed.every((r) => r.post === otherPost)).toBe(true);
    expect(narrowed.some((r) => r.employee_no === target.employee_no)).toBe(
      false,
    );
  }
});

test('报警指标 KPI：今日新增点下去 == 服务器当天全部报警（与统计区间无关）', () => {
  const today = config.periodDates[config.periodDates.length - 1];
  // 故意把统计区间挪到不含最后一天的一段：卡片上的数不该变，下钻也不该变空
  const state = dashboardState({
    dateRange: ['2026-09-01', '2026-09-02'],
  });
  const opened = initialDetailFilter(
    {
      source: 'alarms',
      from: '报警指标 · 今日新增',
      patch: { range: [today, today] },
    },
    state.base,
    state.snapshotDay,
  );
  expect(opened.range).toEqual([today, today]);
  expect(alarmCount(opened)).toBe(state.data.alarmMetrics.todayNew);
  expect(state.data.alarmMetrics.todayNew).toBe(
    allAlarms.filter((r) => r.alarm_time.slice(0, 10) === today).length,
  );
});

test('报警明细按报警时间倒序：最近报警在最上面', () => {
  const state = dashboardState();
  const rows = queryAlarms(
    allAlarms,
    state.opened('alarmType', { name: '人员聚集' }),
  );
  expect(rows.length).toBeGreaterThan(1);
  // 文件里是生成顺序（跟时间无关），列表必须自己排：逐行比对，允许同一时刻并列
  const times = rows.map((r) => r.alarm_time);
  expect(times).toEqual([...times].sort().reverse());
});

test('图例关掉的系列不计入下钻：图上看得见多少，明细就查多少', () => {
  const state = dashboardState();

  // 趋势图：只剩两个主体时，条数 = 那天这两个主体之和
  const last = state.data.alarmTrend[state.data.alarmTrend.length - 1];
  const visibleSubjects = ['区域类', '人员类'];
  const expectedTrend = config.alarmSubjects
    .filter((s) => visibleSubjects.includes(s.name))
    .reduce((acc, s) => acc + last.bySubject[s.code], 0);
  expect(
    alarmCount(
      state.opened('alarmTrend', {
        name: last.date.slice(5),
        visibleSeries: visibleSubjects,
      }),
    ),
  ).toBe(expectedTrend);
  // 三条线全关：图上没有可下钻的行，翻译层直接给 null
  expect(
    translate(
      'alarmTrend',
      { name: last.date.slice(5), visibleSeries: [] },
      config,
      state.base,
    ),
  ).toBeNull();

  // 高频报警：堆叠条只算还开着的那一段
  const hotspot = state.data.hotspotByArea[0];
  const deviceTypes = config.alarmTypes
    .filter((t) => t.subject === '设备类')
    .map((t) => t.code);
  expect(
    alarmCount(
      state.opened('hotspot', {
        name: hotspot.areaName,
        visibleSeries: ['设备类'],
      }),
    ),
  ).toBe(
    state.alarms.filter(
      (r) => r.area === hotspot.areaId && deviceTypes.includes(r.alarm_type),
    ).length,
  );

  // 区域人数：堆叠条只算还开着的身份
  const pop = state.data.areaPopulation[0];
  expect(
    positionCount(
      state.opened('areaPopulation', {
        name: pop.areaName,
        visibleSeries: ['内部员工'],
      }),
    ),
  ).toBe(
    state.positions.filter(
      (p) => p.area === pop.areaId && p.identity === '内部员工',
    ).length,
  );
});

test('枚举列贴标签、其余列保持纯文本', () => {
  const alarmTagged = alarmColumns(config)
    .filter((c) => c.tag)
    .map((c) => c.key);
  expect(alarmTagged).toEqual([
    'type',
    'priority',
    'department',
    'confirmStatus',
    'handleStatus',
    'clearStatus',
    // 派生列排在最后（前 16 列照源表顺序不动）
    'closedLoop',
  ]);
  const positionTagged = positionColumns(config)
    .filter((c) => c.tag)
    .map((c) => c.key);
  expect(positionTagged).toEqual([
    'identity',
    'org',
    'post',
    'battery',
    // 低电量持续时长：4 小时以上才标红（见列上的注释）
    'lowDuration',
    'area',
  ]);

  // 颜色：分类列取 config 色板，状态列取语义色，中性列返回 undefined（走灰底）
  const alarmTag = (key: string) =>
    alarmColumns(config).find((c) => c.key === key)?.tag;
  expect(alarmTag('priority')?.('一级紧急报警')).toBe('#F53F3F');
  expect(alarmTag('confirmStatus')?.('待确认')).toBe('#FF7D00');
  expect(alarmTag('department')?.('氯车间')).toBeUndefined();
  // 电量：低电量标红，正常走中性灰（阈值与看板同源）
  const batteryTag = positionColumns(config).find(
    (c) => c.key === 'battery',
  )?.tag;
  // 分档线是 30%（低于 30% 标红），跟看板 20% 的低电量指标不是一回事
  expect(batteryTag?.('29%')).toBe('#F53F3F');
  expect(batteryTag?.('30%')).toBeUndefined();
});

test('人员明细的电量三档与低电量时长：三档互斥且完整，时长只覆盖低电量的人', () => {
  const state = dashboardState();
  const base: DetailFilter = {
    ...emptyDetailFilter('positions'),
    range: [state.snapshotDay, state.snapshotDay],
  };
  const all = queryPositions(allPositions, base);
  expect(all.length).toBeGreaterThan(0);

  // 电量三档：每档只收自己那一段，三档相加 == 在线人数（不多不少）
  const byBattery = BATTERY_LEVELS.map((level) =>
    queryPositions(allPositions, { ...base, battery: [level.code] }),
  );
  expect(byBattery.reduce((acc, rows) => acc + rows.length, 0)).toBe(
    all.length,
  );
  BATTERY_LEVELS.forEach((level, index) => {
    expect(
      byBattery[index].every(
        (r) => batteryLevelOf(r.card_battery) === level.code,
      ),
    ).toBe(true);
  });

  // 持续时长三档：只捞低电量的人，三档相加 == 低电量人数
  const low = queryPositions(allPositions, { ...base, battery: ['low'] });
  const byDuration = LOW_DURATION_OPTIONS.map((option) =>
    queryPositions(allPositions, { ...base, lowDuration: [option.value] }),
  );
  expect(byDuration.reduce((acc, rows) => acc + rows.length, 0)).toBe(
    low.length,
  );
  LOW_DURATION_OPTIONS.forEach((option, index) => {
    expect(
      byDuration[index].every((r) => lowDurationBucketOf(r) === option.value),
    ).toBe(true);
  });
});

test('明细的低电量持续时长列：非低电量写「—」，低电量写「X时XX分」', () => {
  const column = positionColumns(config).find((c) => c.key === 'lowDuration');
  if (!column) throw new Error('缺少低电量持续时长列');
  expect(column.title).toBe('低电量持续时长');
  const long = allPositions.find(
    (r) => (r.low_battery_duration_min ?? 0) > 240,
  );
  const normal = allPositions.find(
    (r) => r.card_battery >= LOW_BATTERY_THRESHOLD,
  );
  if (!long || !normal) throw new Error('样本缺失');
  expect(column.value(long)).toBe(long.low_battery_duration_text);
  expect(column.value(long)).toMatch(/^\d+时\d{2}分$/);
  expect(column.value(normal)).toBe('—');
  // 4 小时以上标红；1 小时以内和「—」都走中性灰
  expect(column.tag?.('', long)).toBe('#F53F3F');
  expect(column.tag?.('', normal)).toBeUndefined();
});

test('区域筛选的单位跟着明细来源走：人员明细数人、报警明细数起', () => {
  expect(areaFacetUnit('positions')).toBe('人');
  expect(areaFacetUnit('alarms')).toBe('起');

  // 计数本身也要跟着来源：同一天，同一个区域，人员明细数的是人、报警明细数的是起
  const state = dashboardState();
  const day = state.snapshotDay;
  const areaCode = config.areas[0].code;
  const people = queryPositions(allPositions, {
    ...emptyDetailFilter('positions'),
    range: [day, day],
    areas: [areaCode],
  }).length;
  const alarms = queryAlarms(allAlarms, {
    ...emptyDetailFilter('alarms'),
    range: [day, day],
    areas: [areaCode],
  }).length;
  // 两个数各自成立：人员的分面计数读 queryPositions（人）、报警的读 queryAlarms（起）
  expect(people).toBe(
    allPositions.filter(
      (r) => r.snapshot_date === day && r.online && r.area === areaCode,
    ).length,
  );
  expect(alarms).toBe(
    allAlarms.filter(
      (r) => r.alarm_time.slice(0, 10) === day && r.area === areaCode,
    ).length,
  );
});

test('人员导出：在页面那 10 列之上补「低电量持续时长（分钟）」，位置紧跟时长列', () => {
  const exported = positionExportColumns(config);
  expect(exported.map((c) => c.key)).toEqual(
    positionColumns(config).flatMap((c) =>
      c.key === 'lowDuration' ? [c.key, 'lowDurationMinutes'] : [c.key],
    ),
  );
  const minutes = exported.find((c) => c.key === 'lowDurationMinutes');
  if (!minutes) throw new Error('缺少导出专用的分钟列');
  expect(minutes.title).toBe('低电量持续时长（分钟）');
  const low = allPositions.find((r) => r.low_battery_duration_min !== null);
  const normal = allPositions.find((r) => r.low_battery_duration_min === null);
  if (!low || !normal) throw new Error('样本缺失');
  // 数值单元格：不带单位、不带「分」，Excel 里能直接求和排序
  expect(minutes.value(low)).toBe(String(low.low_battery_duration_min));
  expect(minutes.value(normal)).toBe('—');
});

test('明细的报警类型列：人员聚集拼上等级，其余类型原样', () => {
  const typeColumn = alarmColumns(config).find((c) => c.key === 'type');
  const gather = allAlarms.find((r) => r.alarm_type === '人员聚集');
  const other = allAlarms.find((r) => r.alarm_type !== '人员聚集');
  if (!typeColumn || !gather || !other) throw new Error('列或样本缺失');
  // 只有人员聚集才有等级，拼成「人员聚集/红色预警」
  expect(typeColumn.value(gather)).toBe(`人员聚集/${gatherLevelOf(gather)}`);
  expect(typeColumn.value(other)).toBe(other.alarm_type);
  // 标签色仍按报警类型取：拼上等级后要削掉后缀再查表，否则聚集那三档会掉色
  expect(typeColumn.tag?.(typeColumn.value(gather))).toBe(
    typeColumn.tag?.('人员聚集'),
  );
});

test('明细主表列序：报警状态排到责任部门前面，导出列序仍照源表', () => {
  const mainKeys = alarmMainColumns(config).map((c) => c.key);
  expect(mainKeys).toContain('closedLoop');
  expect(mainKeys.indexOf('closedLoop')).toBeLessThan(
    mainKeys.indexOf('department'),
  );
  // 导出用的是 alarmColumns：源表 16 列顺序照旧，派生的报警状态仍在最后
  const allKeys = alarmColumns(config).map((c) => c.key);
  expect(allKeys[5]).toBe('department');
  expect(allKeys[allKeys.length - 1]).toBe('closedLoop');
});

test('明细的报警状态列：由三个原始状态判定，色值取闭环色板', () => {
  const state = dashboardState();
  const column = alarmColumns(config).find((c) => c.key === 'closedLoop');
  if (!column) throw new Error('缺少报警状态列');
  expect(column.title).toBe('报警状态');
  // 与饼图、看板筛选同一套判定：每一条都能算出来，且落在 5 片里
  const names = config.closedLoopStates.map((s) => s.name);
  for (const record of state.alarms.slice(0, 200)) {
    const value = column.value(record);
    expect(names).toContain(value);
    // 色值与闭环饼图同一来源（缺色走中性灰）
    expect(column.tag?.(value)).toBe(
      config.closedLoopStates.find((s) => s.name === value)?.color,
    );
  }
});

test('弹窗内继续改条件：条件越窄，条数只减不增', () => {
  const state = dashboardState();
  const opened = state.opened('alarmType', { name: '人员聚集' });
  expect(alarmCount({ ...opened, areas: [] })).toBeGreaterThanOrEqual(
    alarmCount(opened),
  );
  expect(
    alarmCount({ ...opened, identities: ['内部员工'] }),
  ).toBeLessThanOrEqual(alarmCount(opened));
});

test('明细筛选：人员聚集等级只筛聚集报警，下拉条数 == 选中后的条数', () => {
  const state = dashboardState();
  // 不选等级时，其他类型照常出现（等级是人员聚集专属条件，不该影响别人）
  expect(alarmCount({ ...state.base, gatherLevel: [] })).toBe(
    state.alarms.length,
  );
  // 分面口径：摘掉等级自己、其余条件照旧 —— 数出来的就是「选它会有多少条」
  const facets = alarmFacetCounts(() => queryAlarms(allAlarms, state.base));
  for (const level of GATHER_LEVELS) {
    const expected = state.alarms.filter(
      (r) => r.alarm_type === '人员聚集' && gatherLevelOf(r) === level.code,
    ).length;
    expect(expected).toBeGreaterThan(0);
    const rows = queryAlarms(allAlarms, {
      ...state.base,
      gatherLevel: [level.code],
    });
    // 列表里不会混进非聚集类型：选了等级等于同时限定「报警类型 = 人员聚集」
    expect(rows.every((r) => r.alarm_type === '人员聚集')).toBe(true);
    expect(rows).toHaveLength(expected);
    expect(facets.gatherLevel.get(level.code)).toBe(expected);
  }
  // 三档全选 == 区间内全部聚集报警（等级不重不漏）
  expect(
    alarmCount({
      ...state.base,
      gatherLevel: GATHER_LEVELS.map((l) => l.code),
    }),
  ).toBe(state.alarms.filter((r) => r.alarm_type === '人员聚集').length);
});

test('明细列定义：前 16 列照源表、每列定宽；人员快照表同款', () => {
  // 前 16 列与顺序对齐源表的「报警记录」表（导出与表格共用这份定义）
  expect(
    alarmColumns(config)
      .slice(0, 16)
      .map((c) => c.title),
  ).toEqual([
    '报警时间',
    '报警类型',
    '报警对象',
    '报警内容',
    '报警优先级',
    '责任部门',
    '确认状态',
    '确认人',
    '确认时间',
    '处理状态',
    '处理人',
    '处理时间',
    '处理说明',
    '处理时长',
    '消警状态',
    '自动消警时间',
  ]);
  // 每列都必须定宽：单元格是「限宽 + 换行、不省略」，靠列宽挡住长文本，
  // 否则一条报警内容就能把表格撑到几千像素
  for (const column of alarmColumns(config)) {
    expect(column.width).toBeGreaterThan(0);
  }
  // 明细里不再有「人员 / 人员类型」两列（新报警表没有这两个字段）
  expect(alarmColumns(config).map((c) => c.title)).not.toContain('人员类型');
  // 人员快照的「在线状态」列已移除：这份明细恒为在线人员，那一列是常量（说明表里写明了）
  expect(positionColumns(config).map((c) => c.title)).not.toContain('在线状态');
  for (const column of positionColumns(config)) {
    expect(column.width).toBeGreaterThan(0);
  }
});

test('报警类型分析下钻：「未消警」= 报警状态里除已消警的 4 片，勾进筛选看得见', () => {
  const state = dashboardState();
  const bar = state.data.alarmByType[0];
  const opened = state.opened('alarmType', { name: bar.name });
  // 条件落在闭环「报警状态」上：除已消警之外的 4 片，弹窗里能看见、能取消
  expect(opened.closedLoop).toEqual(
    config.closedLoopStates
      .filter((s) => s.name !== '已消警')
      .map((s) => s.code),
  );
  expect(opened.clearStatuses).toEqual([]);
  expect(alarmCount(opened)).toBe(bar.value);
  // 就地放宽：清掉「报警状态」就回到该类型的全部报警，条数只增不减
  expect(alarmCount({ ...opened, closedLoop: [] })).toBeGreaterThan(bar.value);
});

test('Excel 导出：数据一张表（表头在第一行）、条件说明一张表，冻结+筛选+真日期都在', async () => {
  const state = dashboardState({ areas: ['液氯罐区'] });
  const { rows, meta } = buildAlarmExport(
    allAlarms,
    config,
    state.base,
    '来源：人员定位数据看板 · 当前筛选条件',
  );
  // 与看板筛选后的条数一致：导的不是聚合汇总，是一条报警一行
  expect(rows).toHaveLength(state.alarms.length);
  // 条件写全，数字才复现得出来
  expect(meta.join('\n')).toContain('区域：液氯罐区');
  expect(meta).toContain(`记录数：${rows.length}`);

  const columns = alarmExportColumns(config);
  // 字段一个不少：源表 16 列 + 报警状态 + 导出专用的「处理时长（分钟）」
  expect(columns.map((c) => c.title)).toContain('报警状态');
  expect(columns.map((c) => c.title)).toContain('处理时长（分钟）');
  expect(columns).toHaveLength(18);

  const workbook = buildDetailWorkbook(ExcelJS, {
    sheetName: '报警明细',
    columns,
    rows,
    meta,
  });
  // 两张表：数据 + 说明（条件说明不再顶在数据前面把表头挤到第 14 行）
  expect(workbook.worksheets.map((w) => w.name)).toEqual(['报警明细', '说明']);

  const sheet = workbook.getWorksheet('报警明细');
  if (!sheet) throw new Error('缺少数据表');
  // 第一行就是表头
  expect(sheet.getRow(1).getCell(1).value).toBe(columns[0].title);
  expect(sheet.rowCount).toBe(rows.length + 1);
  // 冻结首行 + 自动筛选覆盖到数据末行
  expect(sheet.views?.[0]).toMatchObject({ state: 'frozen', ySplit: 1 });
  expect(sheet.autoFilter).toMatchObject({
    from: { row: 1, column: 1 },
    to: { row: rows.length + 1, column: columns.length },
  });
  // 列宽沿用页面表格那套（px → Excel 字符宽）
  columns.forEach((column, index) => {
    expect(sheet.getColumn(index + 1).width).toBe(
      Math.max(8, Math.round((column.width ?? 100) / 7)),
    );
  });
  // 数据溢出折行、默认左对齐：长文本不被切成「####」也不用先自动调整列宽
  expect(sheet.getRow(1).alignment).toMatchObject({
    horizontal: 'left',
    wrapText: true,
  });
  for (let index = 2; index <= sheet.rowCount; index += 1) {
    expect(sheet.getRow(index).alignment).toMatchObject({
      horizontal: 'left',
      vertical: 'top',
      wrapText: true,
    });
  }
  // 时间戳写进 Excel 是真日期，且墙上时间不变（exceljs 按毫秒时间线换算，必须用 UTC 构造）
  const firstRow = sheet.getRow(2);
  const firstTime = firstRow.getCell(1).value;
  expect(firstTime).toBeInstanceOf(Date);
  expect((firstTime as Date).toISOString()).toBe(
    `${rows[0].alarm_time.replace(' ', 'T')}.000Z`,
  );
  // 处理时长另给一列可计算的分钟数（数值单元格），不是「0小时0分钟52秒」文本
  const minutesIndex = columns.findIndex((c) => c.key === 'handleMinutes') + 1;
  expect(minutesIndex).toBeGreaterThan(1);
  // 数字列也左对齐：整张表一个起点（Excel 默认会把数字靠右）
  expect(sheet.getRow(2).getCell(minutesIndex).alignment).toMatchObject({
    horizontal: 'left',
    wrapText: true,
  });
  const minutes = rows.map(
    (_, index) => sheet.getRow(index + 2).getCell(minutesIndex).value,
  );
  expect(
    minutes.filter((value) => typeof value === 'number').length,
  ).toBeGreaterThan(0);
  for (const value of minutes) {
    expect(typeof value === 'number' || value === '—').toBe(true);
  }

  // 说明表：两列「项目 / 内容」，条件一条一行
  const notes = workbook.getWorksheet('说明');
  if (!notes) throw new Error('缺少说明表');
  expect(notes.getRow(1).getCell(1).value).toBe('项目');
  expect(notes.getRow(2).getCell(1).value).toBe('来源');
  expect(notes.getRow(2).getCell(2).value).toBe(
    '人员定位数据看板 · 当前筛选条件',
  );
  expect(notes.rowCount).toBe(meta.length + 1);
  expect(notes.getRow(2).alignment).toMatchObject({
    horizontal: 'left',
    wrapText: true,
  });
});

test('处理时长按「确认 → 处理完成」现算，空值显示「—」', () => {
  const handleColumn = alarmColumns(config).find((c) => c.key === 'handle');
  const autoClearColumn = alarmColumns(config).find(
    (c) => c.key === 'autoClear',
  );
  expect(handleColumn).toBeDefined();
  expect(autoClearColumn).toBeDefined();
  // 还没处理完的记录：处理时长为空 → 「—」；已消警之外的记录：自动消警时间为空 → 「—」
  const unhandled = allAlarms.find((r) => r.handle_time === null);
  if (unhandled) expect(handleColumn?.value(unhandled)).toBe('—');
  const notCleared = allAlarms.find((r) => r.auto_clear_time === null);
  if (notCleared) expect(autoClearColumn?.value(notCleared)).toBe('—');
  // 有处理时间的按两个时间戳现算，写法沿用「0小时0分钟52秒」
  const handled = allAlarms.find((r) => r.confirm_time && r.handle_time);
  if (handled?.confirm_time && handled.handle_time) {
    const seconds = Math.round(
      (Date.parse(handled.handle_time.replace(' ', 'T')) -
        Date.parse(handled.confirm_time.replace(' ', 'T'))) /
        1000,
    );
    const expected = `${Math.floor(seconds / 3600)}小时${Math.floor(
      (seconds % 3600) / 60,
    )}分钟${seconds % 60}秒`;
    expect(handleColumn?.value(handled)).toBe(expected);
    // 文件里的文本从报警时间起算，比业务口径多一段「报警 → 确认」，两者不该相等
    expect(handleColumn?.value(handled)).not.toBe(handled.handle_duration_text);
  }
});

test('重置判断：条件没变（含多选顺序不同）算初始状态，任一条件变了就不算', () => {
  const state = dashboardState();
  const opened = initialDetailFilter(
    {
      source: 'positions',
      from: '当前在线人数',
      patch: { identities: ['employee'] },
    },
    state.base,
    state.snapshotDay,
  );

  // 原样、以及「多选只是顺序不同」都算已经回到初始状态——否则点重置照样没反应
  expect(sameDetailFilter(opened, { ...opened })).toBe(true);
  expect(
    sameDetailFilter(
      { ...opened, posts: ['a', 'b'] },
      { ...opened, posts: ['b', 'a'] },
    ),
  ).toBe(true);

  // 关键词、多选增删、区间变化、单值枚举档位变化——都必须算「改过」
  expect(sameDetailFilter({ ...opened, keyword: 'HY0001' }, opened)).toBe(
    false,
  );
  expect(sameDetailFilter({ ...opened, identities: [] }, opened)).toBe(false);
  expect(
    sameDetailFilter(
      { ...opened, range: ['2026-09-01', '2026-09-02'] },
      opened,
    ),
  ).toBe(false);
  expect(sameDetailFilter({ ...opened, battery: ['low'] }, opened)).toBe(false);
});

test('通用筛选比较：orderedKeys 里的字段讲顺序，其余字段按集合比', () => {
  const a = {
    range: ['2026-09-15', '2026-09-21'],
    areas: ['液氯罐区', '氯处理区'],
    granularity: 'week',
  };
  const keys = ['range'];
  // 多选顺序不同 = 同一个状态
  expect(
    sameFilterState(a, { ...a, areas: ['氯处理区', '液氯罐区'] }, keys),
  ).toBe(true);
  // 区间顺序不同 = 不同状态（起止反了）
  expect(
    sameFilterState(a, { ...a, range: ['2026-09-21', '2026-09-15'] }, keys),
  ).toBe(false);
  // 单值字段变了就是变了
  expect(sameFilterState(a, { ...a, granularity: 'month' }, keys)).toBe(false);
});
