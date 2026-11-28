import {
  alarmRecords,
  alarmStatusOf,
  applicantUnitNames,
  applicationUnitOf,
  buildDashboardData,
  buildWorkTreeRows,
  DATA_MIN_DATE,
  DEFAULT_FILTER,
  filterWorks,
  isCountableWork,
  isHighRiskWork,
  isUnhandledAlarm,
  lifecycleStatusOf,
  queryAlarms,
  queryWorks,
  TODAY,
  workFacetCounts,
  workTickets,
} from './model';
import {
  ALARM_STATUSES,
  type LifeCycleStatus,
  NO_LEVEL,
  WORK_TYPE_LEVELS,
  WORK_TYPES,
  type WorkLevel,
} from './types';

test('报警状态合并为互斥的闭环 5 状态，已消警优先', () => {
  const statuses = alarmRecords.map(alarmStatusOf);
  expect(statuses.every((status) => ALARM_STATUSES.includes(status))).toBe(
    true,
  );
  expect(statuses).toHaveLength(alarmRecords.length);
  for (const alarm of alarmRecords.filter(
    (item) => item.cancelStatus === '已消警',
  )) {
    expect(alarmStatusOf(alarm)).toBe('已消警');
  }
});

/** 用整个数据区间做断言，避免默认的「近 7 天」把历史记录挡在外面 */
const FULL_RANGE = {
  ...DEFAULT_FILTER,
  dateRange: [DATA_MIN_DATE, TODAY] as [string, string],
};

test('作业数口径：只算子票与单票，任务票不计入', () => {
  const works = filterWorks(FULL_RANGE);
  expect(works.length).toBeGreaterThan(0);
  expect(works.every(isCountableWork)).toBe(true);
  expect(works.length).toBe(
    workTickets.filter((work) => work.ticketKind !== '任务票').length,
  );
  expect(workTickets.some((work) => work.ticketKind === '任务票')).toBe(true);
});

test('作业明细可切换时间字段，空实际时间不会用计划时间兜底', () => {
  const work = workTickets.find(
    (item) =>
      item.applicationTime.slice(0, 10) !== item.planStartTime.slice(0, 10),
  );
  expect(work).toBeDefined();
  if (!work) return;
  const applicationDay = work.applicationTime.slice(0, 10);
  expect(
    queryWorks(
      {
        dateField: 'applicationTime',
        dateRange: [applicationDay, applicationDay],
      },
      FULL_RANGE,
    ).some((item) => item.id === work.id),
  ).toBe(true);
  expect(
    queryWorks(
      {
        dateField: 'planStartTime',
        dateRange: [applicationDay, applicationDay],
      },
      FULL_RANGE,
    ).some((item) => item.id === work.id),
  ).toBe(false);

  const unfinished = workTickets.find((item) => !item.actualEndTime);
  expect(unfinished).toBeDefined();
  if (!unfinished) return;
  expect(
    queryWorks(
      { dateField: 'actualEndTime', dateRange: FULL_RANGE.dateRange },
      FULL_RANGE,
    ).some((item) => item.id === unfinished.id),
  ).toBe(false);
});

test('厂区作业总数：类型柱高等于该类型各级别之和', () => {
  const data = buildDashboardData(FULL_RANGE);
  expect(data.workTypeLevels).toHaveLength(WORK_TYPES.length);
  for (const item of data.workTypeLevels) {
    const sum = Object.values(item.levels).reduce(
      (acc, value) => acc + value,
      0,
    );
    expect(sum).toBe(item.total);
  }
  const total = data.workTypeLevels.reduce((acc, item) => acc + item.total, 0);
  expect(total).toBe(filterWorks(FULL_RANGE).length);
});

test('图上某一段的数值等于点开后明细的条数', () => {
  const data = buildDashboardData(FULL_RANGE);
  for (const item of data.workTypeLevels) {
    const ownLevels = WORK_TYPE_LEVELS[item.name];
    for (const [level, value] of Object.entries(item.levels)) {
      /**
       * 有级别的票种（动火 / 高处 / 吊装）不会出现「不分级」的票：这一档恒为 0，
       * 图上是零高度的一段、点不到，所以这里只断言它是 0，不构造查询。
       */
      if (level === NO_LEVEL && ownLevels.length > 0) {
        expect(value).toBe(0);
        continue;
      }
      const rows = queryWorks(
        {
          kinds: [
            {
              workType: item.name,
              // 不分级的那一档在种类里用空字符串表示
              workLevel: level === NO_LEVEL ? '' : (level as WorkLevel),
            },
          ],
        },
        FULL_RANGE,
      );
      expect(rows).toHaveLength(value);
    }
  }
});

test('未处置报警：待确认或待处理，同一条只计一次', () => {
  const data = buildDashboardData(FULL_RANGE);
  const expected = alarmRecords.filter(isUnhandledAlarm).length;
  expect(data.metrics.unhandledAlarms).toBe(expected);
  // 未处置集合与「确认且处理」集合互斥且完备
  const closed = alarmRecords.filter(
    (alarm) => !isUnhandledAlarm(alarm),
  ).length;
  expect(closed + expected).toBe(alarmRecords.length);
});

test('厂区作业总数与生命周期状态分布总数一致', () => {
  const data = buildDashboardData(FULL_RANGE);
  expect(data.metrics.totalWorks).toBe(
    data.lifecycle.reduce((total, item) => total + item.value, 0),
  );
  expect(data.lifecycle.map((item) => item.name)).not.toContain('已预约');
  expect(workTickets.some((work) => work.workStatus === '已预约')).toBe(true);
  expect(
    workTickets
      .filter((work) => work.workStatus === '已预约')
      .every((work) => lifecycleStatusOf(work.workStatus) === '已申请'),
  ).toBe(true);
});

test('高危作业按配置的票据类型与票据级别组合判定', () => {
  const data = buildDashboardData(FULL_RANGE);
  expect(data.metrics.highRisk).toBe(
    filterWorks(FULL_RANGE).filter(isHighRiskWork).length,
  );
  expect(
    filterWorks(FULL_RANGE)
      .filter(isHighRiskWork)
      .every(
        (work) =>
          (work.jobTypeName === '动火作业' &&
            ['特级', '一级'].includes(work.workLevel)) ||
          (work.jobTypeName === '受限空间作业' && work.workLevel === ''),
      ),
  ).toBe(true);
});

test('作业明细是树形：任务票父行只做上下文，不计入命中数', () => {
  const matched = queryWorks({}, FULL_RANGE);
  const rows = buildWorkTreeRows(matched);
  const countableInRows = rows.reduce(
    (acc, row) =>
      acc + (row.ticketKind === '任务票' ? (row.children?.length ?? 0) : 1),
    0,
  );
  expect(countableInRows).toBe(matched.length);
});

test('筛选只命中子票时仍保留所属任务分组，不把子票提升为根行', () => {
  const child = workTickets.find(
    (work) => work.ticketKind === '子票' && work.parentId,
  );
  expect(child).toBeDefined();
  if (!child) return;
  const rows = buildWorkTreeRows([child]);
  expect(rows).toHaveLength(1);
  expect(rows[0].ticketKind).toBe('任务票');
  expect(rows[0].id).toBe(child.parentId);
  expect(rows[0].children?.map((work) => work.id)).toEqual([child.id]);
});

test('作业明细按计划开始时间倒序', () => {
  const rows = queryWorks({}, FULL_RANGE);
  const expected = rows
    .map((work) => work.planStartTime)
    .sort((a, b) => b.localeCompare(a));
  expect(rows.map((work) => work.planStartTime)).toEqual(expected);
});

test('报警明细按报警产生时间倒序', () => {
  const rows = queryAlarms({}, FULL_RANGE);
  const expected = rows
    .map((alarm) => alarm.alarmTime)
    .sort((a, b) => b.localeCompare(a));
  expect(rows.map((alarm) => alarm.alarmTime)).toEqual(expected);
});

test('人员性质取决于作业人员，而不是作业单位', () => {
  // 数据不变式：票的性质必须等于「作业人员里有承包商人员」
  for (const work of workTickets) {
    expect(work.isContractor).toBe(
      work.workers.some((worker) => worker.isContractor),
    );
  }
  // 并且确实存在「本厂单位 + 承包商人员」的票，否则这条规则测不出来
  expect(
    workTickets.some(
      (work) => work.isContractor && /部$/.test(work.workUnitName),
    ),
  ).toBe(true);
});

test('报警下钻：按天取到的条数等于折线上的点', () => {
  const data = buildDashboardData(FULL_RANGE);
  const day = data.alarmTrend[Math.floor(data.alarmTrend.length / 2)];
  expect(
    queryAlarms({ dateRange: [day.day, day.day] }, FULL_RANGE),
  ).toHaveLength(day.value);
});

// ---------------------------------------------------------------- 申请单位口径

const sorted = (names: string[]) =>
  [...names].sort((a, b) => a.localeCompare(b, 'zh-CN'));

test('申请单位口径：取企业申请部门，承包商作业的票也按申请部门归集', () => {
  // 承包商票：申请单位取「谁提的票」（申请部门），不是作业公司（谁来干活）
  const contractor = workTickets.find(
    (work) =>
      work.ticketKind !== '任务票' &&
      work.isContractor &&
      work.workUnitName !== work.applicantDeptName,
  );
  expect(contractor).toBeDefined();
  if (!contractor) return;
  expect(applicationUnitOf(contractor)).toBe(contractor.applicantDeptName);
  expect(
    filterWorks({
      ...FULL_RANGE,
      applicantUnits: [contractor.applicantDeptName],
    }).map((work) => work.id),
  ).toContain(contractor.id);
  expect(
    filterWorks({
      ...FULL_RANGE,
      applicantUnits: [contractor.workUnitName],
    }).map((work) => work.id),
  ).not.toContain(contractor.id);

  // 企业票：申请单位同样取申请部门，不是作业人员所属部门
  const internal = workTickets.find(
    (work) =>
      work.ticketKind !== '任务票' &&
      !work.isContractor &&
      work.workUnitName !== work.applicantDeptName,
  );
  expect(internal).toBeDefined();
  if (!internal) return;
  expect(applicationUnitOf(internal)).toBe(internal.applicantDeptName);
  expect(
    filterWorks({
      ...FULL_RANGE,
      applicantUnits: [internal.applicantDeptName],
    }).map((work) => work.id),
  ).toContain(internal.id);
  expect(
    filterWorks({
      ...FULL_RANGE,
      applicantUnits: [internal.workUnitName],
    }).map((work) => work.id),
  ).not.toContain(internal.id);
});

test('申请单位筛选、分面计数与「申请单位统计」图同一口径', () => {
  const data = buildDashboardData(FULL_RANGE);
  const facetCounts = workFacetCounts(FULL_RANGE).applicantUnits;
  expect(
    data.applicationUnits.reduce((total, row) => total + row.value, 0),
  ).toBe(data.metrics.totalWorks);
  for (const row of data.applicationUnits) {
    // 下拉里显示的数
    expect(facetCounts.get(row.name)).toBe(row.value);
    // 看板筛选出来的数
    expect(
      filterWorks({ ...FULL_RANGE, applicantUnits: [row.name] }),
    ).toHaveLength(row.value);
    // 点条形打开明细后的条数（与下钻用同一个时间字段）
    expect(
      queryWorks(
        { dateField: 'applicationTime', applicantUnits: [row.name] },
        FULL_RANGE,
      ),
    ).toHaveLength(row.value);
  }
});

test('申请单位名册只包含企业申请部门，不含承包商公司', () => {
  const countable = workTickets.filter((work) => work.ticketKind !== '任务票');
  const deptNames = countable.map((work) => work.applicantDeptName);
  expect(applicantUnitNames).toEqual(sorted(Array.from(new Set(deptNames))));

  // 「作业单位」里的承包商公司不会出现在申请单位名册里
  const deptSet = new Set(deptNames);
  const company = countable
    .map((work) => work.workUnitName)
    .find((name) => !deptSet.has(name));
  expect(company).toBeDefined();
  expect(applicantUnitNames).not.toContain(company);

  // 统计图 / 下拉 / 明细列同源：只有这 5 个企业部门
  const data = buildDashboardData(FULL_RANGE);
  expect(sorted(data.applicationUnits.map((row) => row.name))).toEqual(
    sorted(applicantUnitNames),
  );
});

test('作业单位字段不再参与筛选：同一名字不会被多算', () => {
  const countable = workTickets.filter((work) => work.ticketKind !== '任务票');
  // 挑一个两种口径下条数不同的名字，否则这条用例测不出差别
  const name = applicantUnitNames.find((unit) => {
    const byApplicantUnit = countable.filter(
      (work) => applicationUnitOf(work) === unit,
    ).length;
    const byWorkUnit = countable.filter(
      (work) => work.workUnitName === unit,
    ).length;
    return byApplicantUnit !== byWorkUnit;
  });
  expect(name).toBeDefined();
  if (!name) return;
  const byApplicantUnit = countable.filter(
    (work) => applicationUnitOf(work) === name,
  ).length;
  const byWorkUnit = countable.filter(
    (work) => work.workUnitName === name,
  ).length;
  expect(filterWorks({ ...FULL_RANGE, applicantUnits: [name] })).toHaveLength(
    byApplicantUnit,
  );
  expect(
    filterWorks({ ...FULL_RANGE, applicantUnits: [name] }),
  ).not.toHaveLength(byWorkUnit);
});

test('报警明细的申请单位口径与作业侧一致', () => {
  const byId = new Map(workTickets.map((work) => [work.id, work]));
  const inFullRange = (time: string) =>
    time.slice(0, 10) >= FULL_RANGE.dateRange[0] &&
    time.slice(0, 10) <= FULL_RANGE.dateRange[1];
  for (const unit of applicantUnitNames) {
    const expected = alarmRecords.filter((alarm) => {
      if (!inFullRange(alarm.alarmTime)) return false;
      const work = byId.get(alarm.workId);
      return work ? applicationUnitOf(work) === unit : false;
    }).length;
    expect(queryAlarms({ applicantUnits: [unit] }, FULL_RANGE)).toHaveLength(
      expected,
    );
  }
});

// ---------------------------------------------------------------- 已终止子集

const TERMINATED_FILTER = {
  ...FULL_RANGE,
  lifecycleStatuses: ['已终止'] as LifeCycleStatus[],
};

test('已终止的子集：手动终止 = 已取消，自动终止 = 已关闭', () => {
  const all = filterWorks(TERMINATED_FILTER);
  expect(all.length).toBeGreaterThan(0);

  const manual = filterWorks({
    ...TERMINATED_FILTER,
    workStatuses: ['已取消'],
  });
  const automatic = filterWorks({
    ...TERMINATED_FILTER,
    workStatuses: ['已关闭'],
  });
  expect(manual.length).toBeGreaterThan(0);
  expect(automatic.length).toBeGreaterThan(0);
  // 两个子集互斥且完备：加起来正好是「已终止」的总数
  expect(manual.length + automatic.length).toBe(all.length);
  expect(manual.every((work) => work.workStatus === '已取消')).toBe(true);
  expect(automatic.every((work) => work.workStatus === '已关闭')).toBe(true);

  // 下拉里的子集条数 = 筛出来的条数
  const counts = workFacetCounts(TERMINATED_FILTER).terminationKinds;
  expect(counts.get('manual')).toBe(manual.length);
  expect(counts.get('automatic')).toBe(automatic.length);

  // 环图仍按五类口径统计：已终止 = 两个子集之和
  const lifecycle = buildDashboardData(TERMINATED_FILTER).lifecycle;
  expect(lifecycle.find((item) => item.name === '已终止')?.value).toBe(
    all.length,
  );
});

test('已终止子集同样收窄报警明细', () => {
  const byId = new Map(workTickets.map((work) => [work.id, work]));
  const inRange = (time: string) =>
    time.slice(0, 10) >= FULL_RANGE.dateRange[0] &&
    time.slice(0, 10) <= FULL_RANGE.dateRange[1];
  for (const status of ['已取消', '已关闭'] as const) {
    const filter = { ...TERMINATED_FILTER, workStatuses: [status] };
    const expected = alarmRecords.filter((alarm) => {
      if (!inRange(alarm.alarmTime)) return false;
      const work = byId.get(alarm.workId);
      return work?.workStatus === status;
    });
    expect(queryAlarms({}, filter)).toHaveLength(expected.length);
  }
});
