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
  Typography,
} from 'antd';
import dayjs from 'dayjs';
import { type ReactNode, useMemo, useState } from 'react';
import {
  addDays,
  buildDashboardData,
  filterAlarms,
  filterPositions,
  resolveSnapshotPair,
} from './aggregate';
import alarmFile from './data/alarm-records.json';
import configFile from './data/dashboard-config.json';
import positionFile from './data/person-positions.json';
import {
  alarmExportColumns,
  buildAlarmExport,
  detailFromDashboardFilter,
} from './detail';
import { DrilldownProvider } from './drilldown';
import {
  type AlarmFacetDim,
  alarmFacetCounts,
  FacetOptionContent,
  facetOptions,
  type PositionFacetDim,
  positionFacetCounts,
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
 * 各粒度对应的统计区间：**四个粒度都是「最近 N 天」的滚动窗口**。
 *
 *   日 = 最近 1 天、周 = 最近 7 天、月 = 最近 30 天、年 = 最近 365 天。
 *
 * 右端一律是 TODAY（= **数据最后一天**，不是系统当天），所以四个粒度共用一套
 * 算法，页面上「近 N 天」的文案也就名实相符。
 * 不用自然月/自然年：数据只到 DATA_MAX_DATE，自然区间会在末尾拖出一大段空白，
 * 折线突然掉到 0，看起来像报警量骤降。
 */
const GRANULARITY_RANGES: Record<
  Exclude<Granularity, 'custom'>,
  [string, string]
> = {
  day: [TODAY, TODAY],
  week: DEFAULT_RANGE,
  month: [addDays(TODAY, -29), TODAY],
  year: [addDays(TODAY, -364), TODAY],
};

/**
 * 粒度选项。标签保持一字，省横向空间；真实含义挂在 title 上——
 * 「月」实际是最近 30 天、「年」实际是最近 365 天，鼠标一悬停就能确认。
 */
const granularityOptions = (
  [
    ['日', 'day', '最近 1 天'],
    ['周', 'week', '最近 7 天'],
    ['月', 'month', '最近 30 天'],
    ['年', 'year', '最近 365 天'],
    ['自定义', 'custom', '自己选起止日期'],
  ] as const
).map(([label, value, hint]) => ({
  value,
  label: <span title={hint}>{label}</span>,
}));

/**
 * 图表面板栅格：一行最多 3 个（xl 断点 24/8=3）。
 * 8 个图表面板 → 3 + 3 + 2 排布；最后一行只剩两张，用 CHART_COL_WIDE 铺满整行，
 * 不留右边那 1/3 空白。md 断点降为 2 个一行，xs 单列。
 */
const CHART_COL = { xs: 24, sm: 24, md: 12, xl: 8 } as const;
/** 最后一行的两张：xl 下各占一半，把整行铺满 */
const CHART_COL_WIDE = { xs: 24, sm: 24, md: 12, xl: 12 } as const;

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

export default function PersonnelPositioningDashboard() {
  const { message } = App.useApp();

  const [draft, setDraft] = useState<DraftFilter>(INITIAL_DRAFT);
  const [applied, setApplied] = useState<DraftFilter>(INITIAL_DRAFT);
  /** 导出中：exceljs 是点导出时才动态加载的（体积不小），首次点会等一会儿，
   *  按钮必须有个转圈，否则像是没反应 */
  const [exporting, setExporting] = useState(false);

  const range = toDateRange(applied);
  const filter = useMemo(() => toFilter(applied), [applied]);

  // 所有模块的数字都从这一次聚合里出，是自洽性的来源
  const data = useMemo(
    () => buildDashboardData({ config, alarms, positions, filter }),
    [filter],
  );

  const dirty = !sameFilter(draft, applied);
  const draftRange = toDateRange(draft);

  /**
   * 总筛选区下拉里的条数（分面计数）——与明细弹窗**共用 facets.tsx 里的同一份实现**，
   * 口径就是明细那套：摘掉这一维自己的条件、其余条件照常生效，数出来的是
   * 「选它会有多少条」。不摘自己的话，选了液氯罐区之后其余区域全是 0。
   *
   * 用**草稿态**算（你正在编辑的这组条件），所以勾选时数字会跟着动。
   * 数据源：报警维度数报警；「区域」两者都能筛，这里取**报警口径**（另外五个报警控件
   * 都挂着它）；「人员类型」数人数快照。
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
    /**
     * 人员侧只摘「人员类型」——总筛选区就这一维；
     * orgs / posts / battery 是明细弹窗专有的，这里没有可摘的条件。
     */
    const withoutPosition = (dim: PositionFacetDim): DashboardFilter => ({
      ...baseFilter,
      identities: dim === 'identities' ? [] : baseFilter.identities,
    });
    const snapshotDay =
      resolveSnapshotPair(config.snapshotDates, draftRange).current ?? '';
    return {
      ...alarmFacetCounts((dim) => filterAlarms(alarms, withoutAlarm(dim))),
      ...positionFacetCounts((dim) =>
        filterPositions(positions, withoutPosition(dim), snapshotDay),
      ),
    };
  }, [draft]);

  /** 选项右侧的条数；渲染组件与明细弹窗同款 */
  const renderFacetOption = (option: {
    label?: ReactNode;
    data?: { count?: number };
  }) => <FacetOptionContent label={option.label} count={option.data?.count} />;

  const handleQuery = () => {
    setApplied(draft);
    message.success('已按当前条件刷新');
  };

  const handleReset = () => {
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
      options: facetOptions(config.priorities, facets.priorities),
      onChange: (priorities) => setDraft((d) => ({ ...d, priorities })),
    },
    {
      label: '责任部门',
      placeholder: '全部部门',
      // 部门名最长 12 个字（浙江镇洋发展股份有限公司），窄了下拉里读不全
      minWidth: 200,
      value: draft.departments,
      options: facetOptions(config.departments, facets.departments),
      onChange: (departments) => setDraft((d) => ({ ...d, departments })),
    },
    {
      label: '报警状态',
      placeholder: '全部状态',
      minWidth: 128,
      value: draft.closedLoopStates,
      options: facetOptions(config.closedLoopStates, facets.closedLoop),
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
            title: '人员定位数据看板',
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
            <Space size={16} wrap>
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
                      setDraft((d) => ({ ...d, granularity: v as Granularity }))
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
                <Typography.Text type="secondary">人员类型</Typography.Text>
                <Select
                  mode="multiple"
                  allowClear
                  // rc-select 默认拿 value 去匹配（我们这边是 AREA_PROD / out_of_bounds 这种编码），
                  // 所以输中文一个都搜不到；指定按 label 匹配才符合「输入名字就能筛」的预期
                  optionFilterProp="label"
                  placeholder="全部"
                  style={{ minWidth: 128 }}
                  value={draft.identities}
                  onChange={(v) => setDraft((d) => ({ ...d, identities: v }))}
                  // 条数：人员类型只数人数快照（口径见 facets.tsx）
                  options={facetOptions(config.identities, facets.identities)}
                  optionRender={renderFacetOption}
                  maxTagCount="responsive"
                />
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
                  // 区域既筛报警也筛人数，这里取报警口径（与其它五个报警控件一致）
                  options={facetOptions(config.areas, facets.areas)}
                  optionRender={renderFacetOption}
                  maxTagCount="responsive"
                />
              </Space>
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
                  options={facetOptions(config.alarmTypes, facets.alarmTypes)}
                  optionRender={renderFacetOption}
                  maxTagCount="responsive"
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
                  />
                </Space>
              ))}
              <Space size={8}>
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
            </Space>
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

            <Col {...CHART_COL}>
              <AlarmTypePanel data={data.alarmByType} config={config} />
            </Col>
            <Col {...CHART_COL}>
              <AlarmTrendPanel data={data.alarmTrend} config={config} />
            </Col>
            <Col {...CHART_COL}>
              <AreaPopulationPanel data={data.areaPopulation} config={config} />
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

            {/* 最后一行两张铺满：聚集风险趋势、聚集区域分析 */}
            <Col {...CHART_COL_WIDE}>
              <GatherTrendPanel data={data.gatherTrend} config={config} />
            </Col>
            <Col {...CHART_COL_WIDE}>
              <GatherAreaPanel data={data.gatherAreas} config={config} />
            </Col>
          </Row>
        </PageContainer>
      </DrilldownProvider>
    </ConfigProvider>
  );
}
