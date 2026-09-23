/**
 * 人员定位数据看板
 *
 * 数据来源（全部来自 data/ 目录下的 JSON，页面内不含任何硬编码图数据）：
 *   - data/dashboard-config.json   维度定义、快照时刻、作业时段、口径说明
 *   - data/alarm-records.json      报警明细
 *   - data/person-positions.json   人员位置快照明细（含多次快照，用于环比）
 *
 * 数据流：JSON 明细 → aggregate.ts 聚合（纯函数）→ 面板组件渲染。
 * 面板组件不做任何求和，因此同一个「报警总数」在指标卡 / 类型分析 /
 * 区域排名 / 闭环状态里必然是同一个值。
 *
 * 重新生成数据：
 *   node scripts/generate-alarm-record-data.mjs [--seed=42]
 */

import {
  DownloadOutlined,
  InfoCircleOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import {
  App,
  Button,
  Card,
  Col,
  ConfigProvider,
  DatePicker,
  Row,
  Segmented,
  Select,
  Space,
  Tooltip,
  Typography,
  theme,
} from 'antd';
import dayjs from 'dayjs';
import { type FC, type ReactNode, useEffect, useMemo, useState } from 'react';
import {
  addDays,
  buildDashboardData,
  computeAlarmTrend,
  computeGatherTrend,
  filterAlarms,
  type TrendBucket,
} from './aggregate';
import { PanelHint, type PanelHintContent } from './components';
import alarmFile from './data/alarm-records.json';
import configFile from './data/dashboard-config.json';
import positionFile from './data/person-positions.json';
import {
  alarmExportColumns,
  buildAlarmExport,
  detailFromDashboardFilter,
  sameFilterState,
} from './detail';
import { DrilldownProvider } from './drilldown';
import {
  type AlarmFacetDim,
  alarmFacetCounts,
  FACET_POPUP,
  FacetOptionContent,
  facetOptions,
} from './facets';

import {
  AlarmMetricPanel,
  AlarmTrendPanel,
  AlarmTypePanel,
  AreaPopulationPanel,
  ClosedLoopPanel,
  GatherAreaPanel,
  GatherTrendPanel,
  HotspotPanel,
  LowBatteryPanel,
  OnlinePanel,
  ResponseEfficiencyPanel,
} from './panels';
import type {
  AlarmRecord,
  DashboardConfig,
  DashboardFilter,
  PersonPositionRecord,
} from './types';
import { downloadDetailXlsx } from './xlsx';

const config = configFile as unknown as DashboardConfig;
const alarms = alarmFile.records as unknown as AlarmRecord[];
const positions = positionFile.records as unknown as PersonPositionRecord[];

/** 数据实际覆盖的日期边界，用来限制日期选择器可选范围 */
const DATA_MIN_DATE = config.periodDates[0];
const DATA_MAX_DATE = config.periodDates[config.periodDates.length - 1];
/** 最后一天（= 最新快照日），既是「日」粒度，也是默认区间的右端 */
const TODAY = DATA_MAX_DATE;
/** 默认统计区间：数据最后 7 天 */
const DEFAULT_RANGE: [string, string] = [addDays(TODAY, -6), TODAY];

type Granularity = 'day' | 'week' | 'month' | 'year' | 'custom';

/**
 * 各粒度对应的统计区间：**自然周期**，右端一律是 TODAY（= 数据最后一天）。
 *
 *   日 = 今天、周 = 本周（**周一起算**）、月 = 本月 1 日起、年 = 本年 1 月 1 日起。
 *
 * 右端用**数据最后一天**而不是系统当天：数据比系统时间旧时才不会在末尾拖出
 * 一段没有数据的空白（折线掉到 0，看起来像报警量骤降）。数据刷新到当天时，
 * 两者是同一个日期，也就没有差别。
 */
const GRANULARITY_RANGES: Record<
  Exclude<Granularity, 'custom'>,
  [string, string]
> = {
  day: [TODAY, TODAY],
  // 本周一：dayjs 的 day() 周日是 0，(day + 6) % 7 才是「距本周一几天」
  week: [
    dayjs(TODAY)
      .subtract((dayjs(TODAY).day() + 6) % 7, 'day')
      .format('YYYY-MM-DD'),
    TODAY,
  ],
  month: [dayjs(TODAY).startOf('month').format('YYYY-MM-DD'), TODAY],
  year: [dayjs(TODAY).startOf('year').format('YYYY-MM-DD'), TODAY],
};

/**
 * 粒度选项。标签保持一字，省横向空间；真实含义挂在 title 上——
 * 四个都是自然周期，鼠标一悬停就能确认起止口径。
 */
/** 筛选区的行容器：换行 + 统一间距，两行共用 */
const FILTER_ROW: React.CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '12px 16px',
};

/**
 * 趋势轴的时间桶怎么定（自动档）：
 *
 *   日 / 周 → 按天：一周之内一天一个点，正好；
 *   月     → 按周：30 天左右，一天一个点太密，一周一个点读得出来；
 *   年     → 按月：365 天按月收成 12 个点；
 *   自定义 → 按天数分档：>360 天按月、>30 天按周、其余按天。
 *
 * 边界取「大于」：正好 30 天按天（一个月的日线还看得过来），正好 360 天按周。
 */
const autoTrendBucket = (
  granularity: Granularity,
  range: [string, string],
): TrendBucket => {
  if (granularity === 'day' || granularity === 'week') return 'day';
  if (granularity === 'month') return 'week';
  if (granularity === 'year') return 'month';
  const days =
    Math.round(
      (new Date(`${range[1]}T00:00:00Z`).getTime() -
        new Date(`${range[0]}T00:00:00Z`).getTime()) /
        86_400_000,
    ) + 1;
  return days > 360 ? 'month' : days > 30 ? 'week' : 'day';
};

/** 手动粒度选择：auto = 跟着统计区间自动推 */
type BucketChoice = TrendBucket | 'auto';

const BUCKET_OPTIONS: { value: BucketChoice; label: string }[] = [
  { value: 'auto', label: '自动' },
  { value: 'day', label: '日' },
  { value: 'week', label: '周' },
  { value: 'month', label: '月' },
];

/** 趋势图标题左侧的粒度下拉：只管自己那张图 */
const BucketSelect: FC<{
  value: BucketChoice;
  onChange: (value: BucketChoice) => void;
}> = ({ value, onChange }) => (
  <Select
    size="small"
    variant="borderless"
    style={{ width: 68 }}
    value={value}
    onChange={onChange}
    options={BUCKET_OPTIONS}
    // 与标题同排，点开时别把标题挤走
    popupMatchSelectWidth={false}
    aria-label="时间粒度"
  />
);

/**
 * 筛选项的作用范围说明。与卡片标题旁的 ⓘ 同一套观感（13px、次级色、可聚焦），
 * 但内容只有一句话——这里要回答的是「这行条件影响哪些图」，不是「这张图怎么读」，
 * 所以不套用卡片那套「看什么 / 怎么读 / 能做什么」三段式。
 *
 * `padding: 6 + margin: -6`：把命中区撑到约 25px，同时不占额外排版位置。
 */
const ScopeHint: FC<{ text: string }> = ({ text }) => {
  const { token } = theme.useToken();
  return (
    <Tooltip
      title={text}
      trigger={['hover', 'focus']}
      styles={{ root: { maxWidth: 380 } }}
    >
      <InfoCircleOutlined
        tabIndex={0}
        aria-label="筛选范围说明"
        style={{
          fontSize: 13,
          color: token.colorTextTertiary,
          cursor: 'help',
          padding: 6,
          margin: -6,
        }}
      />
    </Tooltip>
  );
};

const granularityOptions = (
  [
    ['日', 'day', '今天'],
    ['周', 'week', '本周（周一起算）'],
    ['月', 'month', '本月'],
    ['年', 'year', '本年'],
    ['自定义', 'custom', '自己选起止日期'],
  ] as const
).map(([label, value, hint]) => ({
  value,
  label: <span title={hint}>{label}</span>,
}));

/**
 * 图表面板栅格：一行最多 3 个（xl 断点 24/8=3）。
 * 9 个图表面板 → 3 + 3 + 3 排布，每张都占三分之一，最后一行不留空白
 * （补「低电量人数统计」之前是 3 + 3 + 2，最后一行要拉宽才铺得满）。
 * md 断点降为 2 个一行，xs 单列。
 */
const CHART_COL = { xs: 24, sm: 24, md: 12, xl: 8 } as const;

/** 草稿态筛选条件：改它不影响图表，点「查询」才生效 */
interface DraftFilter {
  granularity: Granularity;
  customRange: [string, string];
  identities: string[];
  areas: string[];
  alarmTypes: string[];
  priorities: string[];
  departments: string[];
  closedLoopStates: string[];
}

const INITIAL_DRAFT: DraftFilter = {
  granularity: 'week',
  customRange: DEFAULT_RANGE,
  identities: [],
  areas: [],
  alarmTypes: [],
  priorities: [],
  departments: [],
  closedLoopStates: [],
};

const toDateRange = (d: DraftFilter): [string, string] =>
  d.granularity === 'custom'
    ? d.customRange
    : GRANULARITY_RANGES[d.granularity];

const toFilter = (d: DraftFilter): DashboardFilter => ({
  dateRange: toDateRange(d),
  identities: d.identities,
  areas: d.areas,
  alarmTypes: d.alarmTypes,
  priorities: d.priorities,
  departments: d.departments,
  closedLoopStates: d.closedLoopStates,
});

const sameFilter = (a: DraftFilter, b: DraftFilter) =>
  JSON.stringify({ ...a, customRange: toDateRange(a) }) ===
  JSON.stringify({ ...b, customRange: toDateRange(b) });

/**
 * 看板级说明，挂在标题旁的 ⓘ 上。
 *
 * 九张图各自有 ⓘ 讲「这张图看什么」，但没有一处回答「整个看板是干什么的」——
 * 第一次打开的人得把九张图挨个 hover 一遍才能拼出来。这里用同一套三段式写成总览，
 * 一句话说清三个板块、怎么看、能点什么。
 */
const BOARD_HINT: PanelHintContent = {
  what: '厂区里有哪些人、都在哪个区域；报警多不多、处理得怎么样；有没有人员聚集风险',
  read: [
    '左边两组指标卡：人数与报警的总量、当前积压',
    '中间九张图：分布（谁在哪个区域/部门、哪类最多）、趋势（每天怎么变）、效率（处理得快不快）',
    '顶部筛选：统计区间与六个维度；改完点「查询」生效，点「重置」回到初始条件',
  ],
  actions: [
    ['点击图形', '卡片 / 条形 / 折线点 / 扇区都能打开明细'],
    ['点图例', '只看或隐藏某一类'],
    ['图标题后的 ⓘ', '这张图的口径与操作'],
    ['右上角导出数据', '导出当前条件下的报警明细'],
  ],
};

export default function PersonnelPositioningDashboard() {
  const { message } = App.useApp();

  const [draft, setDraft] = useState<DraftFilter>(INITIAL_DRAFT);
  const [applied, setApplied] = useState<DraftFilter>(INITIAL_DRAFT);
  /** 导出中：exceljs 是点导出时才动态加载的（体积不小），首次点会等一会儿，
   *  按钮必须有个转圈，否则像是没反应 */
  const [exporting, setExporting] = useState(false);

  const range = toDateRange(applied);
  const filter = useMemo(() => toFilter(applied), [applied]);

  /**
   * 两张趋势图的粒度：默认「自动」（按统计区间推），卡片头上的下拉可各自手动切换。
   * 统计区间一变就回到自动——手动选的「周」是相对当时那段区间选的，换了区间还沿用
   * 会得到一段没人预期的聚合（比如年区间还按天画，365 个点糊成一片）。
   */
  const [alarmBucket, setAlarmBucket] = useState<BucketChoice>('auto');
  const [gatherBucket, setGatherBucket] = useState<BucketChoice>('auto');
  const rangeKey = `${range[0]}~${range[1]}`;
  useEffect(() => {
    setAlarmBucket('auto');
    setGatherBucket('auto');
  }, [rangeKey]);
  const autoBucket = autoTrendBucket(applied.granularity, range);
  const resolveBucket = (choice: BucketChoice): TrendBucket =>
    choice === 'auto' ? autoBucket : choice;

  // 所有模块的数字都从这一次聚合里出，是自洽性的来源
  const data = useMemo(
    () => buildDashboardData({ config, alarms, positions, filter }),
    [filter],
  );

  /**
   * 两张趋势图的时间桶**各自独立**（卡片头上各有下拉），所以不能共用
   * buildDashboardData 里那一份（它按天算）。这里按解析出的桶单独聚合：
   * 过滤一遍 3396 条报警的开销可以忽略，换来的是两张图各按各的粒度画。
   */
  const trendAlarms = useMemo(
    () => filterAlarms(alarms, filter),
    [filter, alarms],
  );
  const alarmTrend = useMemo(
    () =>
      computeAlarmTrend(trendAlarms, config, range, resolveBucket(alarmBucket)),
    [trendAlarms, config, range, alarmBucket, autoBucket],
  );
  const gatherTrend = useMemo(
    () =>
      computeGatherTrend(
        trendAlarms,
        config,
        range,
        resolveBucket(gatherBucket),
      ),
    [trendAlarms, config, range, gatherBucket, autoBucket],
  );

  const dirty = !sameFilter(draft, applied);
  const draftRange = toDateRange(draft);

  /**
   * 总筛选区下拉里的条数（分面计数）——与明细弹窗**共用 facets.tsx 里的同一份实现**，
   * 口径就是明细那套：摘掉这一维自己的条件、其余条件照常生效，数出来的是
   * 「选它会有多少条」。不摘自己的话，选了液氯罐区之后其余区域全是 0。
   *
   * 用**草稿态**算（你正在编辑的这组条件），所以勾选时数字会跟着动。
   * 数据源：总筛选区现在只剩报警维度和「区域」，全部按**报警口径**数。
   * （原先还数一份人员快照口径的「人员类型」，那个筛选项已按需求移除，
   * 少算一份分面也少一次全量过滤。）
   */
  const facets = useMemo(() => {
    const baseFilter = toFilter(draft);
    /** 摘掉报警侧的某一维；看板筛把闭环状态叫 closedLoopStates */
    const withoutAlarm = (dim: AlarmFacetDim): DashboardFilter => {
      const next: DashboardFilter = { ...baseFilter };
      if (dim === 'closedLoop') next.closedLoopStates = [];
      // 人员聚集等级只在明细弹窗里筛，看板总筛选区没有这一维——没有条件可摘
      else if (dim === 'gatherLevel') return next;
      else next[dim] = [];
      return next;
    };
    return alarmFacetCounts((dim) => filterAlarms(alarms, withoutAlarm(dim)));
  }, [draft]);

  /** 选项右侧的条数；渲染组件与明细弹窗同款 */
  const renderFacetOption = (option: {
    label?: ReactNode;
    data?: { count?: number; unit?: string };
  }) => (
    <FacetOptionContent
      label={option.label}
      count={option.data?.count}
      unit={option.data?.unit}
    />
  );

  const handleQuery = () => {
    setApplied(draft);
    message.success('已按当前条件刷新');
  };

  const handleReset = () => {
    /**
     * 草稿和已应用的条件都是初始值时才提示。
     *
     * 必须**两边都比**：只比 draft 的话，用户改了条件、点过查询，之后自己把表单又
     * 调回初始的样子（没再点查询），这时点重置会让数据真的变一次——提示「无需重置」
     * 就是错的。反过来只比 applied 也不行：表单上有没提交的改动时，点重置会把这些
     * 改动抹掉，控件看得见地回退，那种情况不该提示。
     */
    if (
      sameFilterState(draft, INITIAL_DRAFT, ['customRange']) &&
      sameFilterState(applied, INITIAL_DRAFT, ['customRange'])
    ) {
      message.info('当前已是初始筛选条件，无需重置');
      return;
    }
    setDraft(INITIAL_DRAFT);
    setApplied(INITIAL_DRAFT);
  };

  /**
   * 报警侧补充的筛选维度：优先级 / 责任部门 / 报警状态。
   * 「报警状态」就是饼图那 5 片闭环状态——确认/处理/消警三列是它的原始字段，
   * 两边都放会变成同一件事的两种说法，所以只留这一套。
   * 每个都是「空 = 全部」，维度之间是「与」，跟区域、报警类型是同一套语义。
   * 控件长得一样、只有标题和取值不同，所以写成一列，避免再复制五份 JSX；
   * onChange 各自写死 key，省掉计算属性把 DraftFilter 推成索引签名的类型麻烦。
   */
  const alarmDimensions: {
    label: string;
    placeholder: string;
    minWidth: number;
    value: string[];
    /** 带分面条数的选项（FacetOption） */
    options: { label: string; value: string; count: number }[];
    onChange: (v: string[]) => void;
  }[] = [
    {
      label: '报警优先级',
      placeholder: '全部',
      minWidth: 128,
      value: draft.priorities,
      // 报警口径 → 起
      options: facetOptions(config.priorities, facets.priorities, '起'),
      onChange: (priorities) => setDraft((d) => ({ ...d, priorities })),
    },
    {
      label: '责任部门',
      placeholder: '全部部门',
      // 部门名最长 12 个字（浙江镇洋发展股份有限公司），窄了下拉里读不全
      minWidth: 200,
      value: draft.departments,
      options: facetOptions(config.departments, facets.departments, '起'),
      onChange: (departments) => setDraft((d) => ({ ...d, departments })),
    },
    {
      label: '报警状态',
      placeholder: '全部状态',
      minWidth: 128,
      value: draft.closedLoopStates,
      options: facetOptions(config.closedLoopStates, facets.closedLoop, '起'),
      onChange: (closedLoopStates) =>
        setDraft((d) => ({ ...d, closedLoopStates })),
    },
  ];

  const handleExport = async () => {
    /**
     * 导出的是**报警明细**（按看板当前筛选条件），不是聚合汇总：一条报警一行、字段一个不少。
     * 写 xlsx：数据一个工作表、条件说明一个工作表，列宽/冻结/筛选/日期都带过去，
     * 打开就能筛选排序，不用先「自动调整列宽 + 分列」。
     */
    const base = detailFromDashboardFilter(toFilter(applied), 'alarms');
    const { rows, meta } = buildAlarmExport(
      alarms,
      config,
      base,
      '来源：人员定位数据看板 · 当前筛选条件',
    );
    setExporting(true);
    try {
      await downloadDetailXlsx({
        filename: `人员定位数据看板_报警明细_${range[0]}_${range[1]}.xlsx`,
        sheetName: '报警明细',
        columns: alarmExportColumns(config),
        rows,
        meta,
      });
      message.success(`已导出 ${rows.length} 条报警明细`);
    } catch (error) {
      // 导出失败要说出来：按钮转完圈什么都不发生，比报错更难查
      message.error('导出失败，请重试');
      throw error;
    } finally {
      setExporting(false);
    }
  };

  return (
    /**
     * 只在这个看板里把「辅助文字」抬到 AA 线以上：antd 默认的
     * colorTextDescription / colorTextTertiary 是 α=0.45（对白底 3.35:1）、
     * colorTextPlaceholder 是 α=0.25（1.83:1），都低于正文要求的 4.5:1。
     * 受影响的是筛选行 7 个字段名、卡片副信息与角标、下拉框的「全部…」占位
     * ——都是 12–14px 的小字，而且占位色 1.83:1 是全页最差的一处。
     *
     * 用页面级 ConfigProvider 而不是改全局 theme token：同一个值在其他页面
     * 用得很广，改全站会顺手改掉一堆没人评审过的界面。要全站统一时，
     * 把这三个 token 挪到 config/config.ts 的 theme.token 即可。
     * 0.55 对白底 ≈4.76:1：既过线，又比正文的 0.65 浅，层级没被压平。
     */
    <ConfigProvider
      theme={{
        token: {
          colorTextDescription: 'rgba(0, 0, 0, 0.55)',
          colorTextTertiary: 'rgba(0, 0, 0, 0.55)',
          colorTextPlaceholder: 'rgba(0, 0, 0, 0.55)',
        },
      }}
    >
      <DrilldownProvider
        config={config}
        alarms={alarms}
        positions={positions}
        // 下钻继承看板当前生效的筛选；人员快照的「哪一天」用它当前展示的那张快照
        base={detailFromDashboardFilter(toFilter(applied), 'alarms')}
        snapshotDay={data.online.snapshotDate}
      >
        <PageContainer
          header={{
            title: (
              <span
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                人员定位数据看板
                <PanelHint
                  content={BOARD_HINT}
                  whatLabel="这个看板看什么"
                  ariaLabel="看板说明"
                  maxWidth={360}
                />
              </span>
            ),
            subTitle: '人员定位分析 / 报警分析 / 聚集风险监测',
            extra: (
              <Button
                icon={<DownloadOutlined />}
                loading={exporting}
                onClick={handleExport}
              >
                导出数据
              </Button>
            ),
          }}
        >
          <Card
            variant="borderless"
            style={{ marginBottom: 16 }}
            styles={{ body: { padding: 16 } }}
          >
            {/*
              筛选区按「影响范围」分两行，不是排版折行：
                第一行 = 对下面全部图表都生效的条件（统计区间、区域）；
                第二行 = 只对报警类图表生效的条件（报警类型 / 优先级 / 责任部门 / 报警状态），
                       右侧留着放「只对人员生效」的条件（目前没有，先空着）。
              每行**行首**一个 ⓘ 说明这一行到底影响哪些图——不写的话，用户只能靠试。
              放行首而不是行尾：行尾那个位置紧挨着「查询 / 重置」，读起来像是它们的说明；
              放行首则是「这一整行是什么」的注脚，从左边读起正好先看到它。
            */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              <div style={FILTER_ROW}>
                <ScopeHint text="统计区间与区域对下面全部图表生效：区间决定时间范围；区域同时收窄报警、区域人数统计和低电量人数统计。" />
                <Space size={8}>
                  <Typography.Text type="secondary">统计区间</Typography.Text>
                  {/* 粒度是区间的决定项，放在同一组里读更顺：先选粒度，再读区间。
                用普通 Space 而不是 Space.Compact——Compact 会把两者拼成无缝的一个控件，
                粒度切换块和日期框之间需要留一点间距才分得开 */}
                  <Space size={8}>
                    <Segmented
                      options={granularityOptions}
                      value={draft.granularity}
                      onChange={(v) =>
                        setDraft((d) => ({
                          ...d,
                          granularity: v as Granularity,
                        }))
                      }
                    />
                    <DatePicker.RangePicker
                      // 默认宽度按「两次完整日期 + 分隔箭头」铺开，占了近 280px，把这一行挤得很长。
                      // 但收得过头会把日期本身截掉：实测 220px 时两段日期各被切掉 4px
                      // （内容需要 77px，容器只给到 73）。按「2×77 + 74（内边距/箭头/后缀图标）」
                      // 算，228 是下限，留几像素余量取 240。
                      style={{ width: 240 }}
                      value={[dayjs(draftRange[0]), dayjs(draftRange[1])]}
                      allowClear={false}
                      disabled={draft.granularity !== 'custom'}
                      onChange={(dates) => {
                        const [start, end] = dates ?? [];
                        if (start && end) {
                          setDraft((d) => ({
                            ...d,
                            customRange: [
                              start.format('YYYY-MM-DD'),
                              end.format('YYYY-MM-DD'),
                            ],
                          }));
                        }
                      }}
                      disabledDate={(current) =>
                        current.isBefore(dayjs(DATA_MIN_DATE), 'day') ||
                        current.isAfter(dayjs(DATA_MAX_DATE), 'day')
                      }
                    />
                  </Space>
                </Space>
                <Space size={8}>
                  <Typography.Text type="secondary">区域</Typography.Text>
                  <Select
                    mode="multiple"
                    allowClear
                    optionFilterProp="label"
                    placeholder="全部区域"
                    style={{ minWidth: 128 }}
                    value={draft.areas}
                    onChange={(v) => setDraft((d) => ({ ...d, areas: v }))}
                    // 区域既筛报警也筛人数，这里取报警口径（与其它五个报警控件一致）→ 起
                    options={facetOptions(config.areas, facets.areas, '起')}
                    optionRender={renderFacetOption}
                    maxTagCount="responsive"
                    {...FACET_POPUP}
                  />
                </Space>
              </div>
              <div style={FILTER_ROW}>
                <ScopeHint text="只影响报警类的图：报警类型分析、报警新增趋势、高频报警分析、报警状态、聚集风险趋势、聚集区域分析、响应效率分析。区域人数统计、低电量人数统计不受影响。" />
                <Space size={8}>
                  <Typography.Text type="secondary">报警类型</Typography.Text>
                  <Select
                    mode="multiple"
                    allowClear
                    optionFilterProp="label"
                    placeholder="全部"
                    style={{ minWidth: 128 }}
                    value={draft.alarmTypes}
                    onChange={(v) => setDraft((d) => ({ ...d, alarmTypes: v }))}
                    options={facetOptions(
                      config.alarmTypes,
                      facets.alarmTypes,
                      '起',
                    )}
                    optionRender={renderFacetOption}
                    maxTagCount="responsive"
                    {...FACET_POPUP}
                  />
                </Space>
                {alarmDimensions.map((dim) => (
                  <Space size={8} key={dim.label}>
                    <Typography.Text type="secondary">
                      {dim.label}
                    </Typography.Text>
                    <Select
                      mode="multiple"
                      allowClear
                      optionFilterProp="label"
                      placeholder={dim.placeholder}
                      style={{ minWidth: dim.minWidth }}
                      value={dim.value}
                      onChange={dim.onChange}
                      options={dim.options}
                      optionRender={renderFacetOption}
                      maxTagCount="responsive"
                      {...FACET_POPUP}
                    />
                  </Space>
                ))}
                {/* 查询 / 重置 作用于整组条件，放在表单末尾 */}
                <Space size={8} style={{ marginLeft: 'auto' }}>
                  <Button
                    type="primary"
                    icon={<SearchOutlined />}
                    onClick={handleQuery}
                    disabled={!dirty}
                  >
                    查询
                  </Button>
                  <Button icon={<ReloadOutlined />} onClick={handleReset}>
                    重置
                  </Button>
                </Space>
              </div>
            </div>
          </Card>

          <Row gutter={[16, 16]}>
            {/* 两块指标卡组各占一半：两侧都是 4 张卡，等宽分栏才能让八张卡宽度一致 */}
            <Col xs={24} xl={12}>
              <OnlinePanel online={data.online} />
            </Col>
            <Col xs={24} xl={12}>
              <AlarmMetricPanel
                metrics={data.alarmMetrics}
                range={range}
                today={TODAY}
                config={config}
              />
            </Col>

            {/* 两张人员口径的图排最前：它们看的是「此刻厂区里的人」，是这张看板的起点 */}
            <Col {...CHART_COL}>
              <AreaPopulationPanel data={data.areaPopulation} config={config} />
            </Col>
            <Col {...CHART_COL}>
              <LowBatteryPanel data={data.lowBatteryByOrg} />
            </Col>
            <Col {...CHART_COL}>
              <AlarmTypePanel data={data.alarmByType} config={config} />
            </Col>
            <Col {...CHART_COL}>
              <AlarmTrendPanel
                data={alarmTrend}
                config={config}
                bucket={resolveBucket(alarmBucket)}
                bucketControl={
                  <BucketSelect value={alarmBucket} onChange={setAlarmBucket} />
                }
              />
            </Col>

            <Col {...CHART_COL}>
              <HotspotPanel byAreaType={data.hotspotByArea} config={config} />
            </Col>
            <Col {...CHART_COL}>
              <ClosedLoopPanel
                data={data.closedLoop}
                total={data.closedLoop.reduce(
                  (acc, item) => acc + item.value,
                  0,
                )}
              />
            </Col>
            <Col {...CHART_COL}>
              <ResponseEfficiencyPanel data={data.responseEfficiency} />
            </Col>

            {/* 最后两张：聚集风险趋势、聚集区域分析 */}
            <Col {...CHART_COL}>
              <GatherTrendPanel
                data={gatherTrend}
                config={config}
                bucket={resolveBucket(gatherBucket)}
                bucketControl={
                  <BucketSelect
                    value={gatherBucket}
                    onChange={setGatherBucket}
                  />
                }
              />
            </Col>
            <Col {...CHART_COL}>
              <GatherAreaPanel data={data.gatherAreas} config={config} />
            </Col>
          </Row>
        </PageContainer>
      </DrilldownProvider>
    </ConfigProvider>
  );
}
