/**
 * 特殊作业看板的十二块面板：顶部 4 张指标卡 + 8 张图。
 *
 * 每张图只做两件事：把 model.ts 算好的数据画成图；把点到的图元翻译成明细条件。
 * 统计口径一律不在这里重算——图上数字与明细列表对不上，十次有九次是这里偷偷算了一遍。
 */
import {
  AlertFilled,
  ApartmentOutlined,
  BarChartOutlined,
  CheckCircleFilled,
  ClockCircleFilled,
  CloseCircleOutlined,
  ContactsFilled,
  EnvironmentOutlined,
  FireFilled,
  LineChartOutlined,
  PieChartOutlined,
  SafetyCertificateFilled,
  TeamOutlined,
} from '@ant-design/icons';
import { Empty, Typography, theme } from 'antd';
import type { FC, ReactNode } from 'react';
import { useState } from 'react';
import {
  Chart,
  COLUMN_UNIT_BLOCK_HEIGHT,
  type EChartsCoreOption,
  RIGHT_COLUMN_LABEL_GAP,
} from './chart';
import {
  ChartLegend,
  MetricStat,
  PanelCard,
  type PanelHintContent,
} from './components';
import { useDrilldown } from './drilldown';
import {
  bucketAlarmTrend,
  config,
  type DashboardData,
  highRiskKinds,
  type TrendBucket,
} from './model';
import { BLUE_RAMP, CHART, PANEL_ICON, PRESET } from './palette';
import {
  type AlarmPriority,
  type AlarmType,
  type LifeCycleStatus,
  NO_LEVEL,
  priorityLabel,
  WORK_TYPE_LEVELS,
  type WorkLevel,
  type WorkType,
} from './types';

/** 坐标轴统一样式：轴标签走次级文字色，网格线比轴浅一档 */
const useAxis = () => {
  const { token } = theme.useToken();
  return {
    axisLine: { lineStyle: { color: token.colorBorderSecondary } },
    axisTick: { show: false },
    axisLabel: { color: token.colorTextSecondary, fontSize: 11 },
    splitLine: { lineStyle: { color: token.colorFillTertiary } },
  };
};

type TooltipParam = {
  axisValueLabel?: string;
  color?: unknown;
  name?: string;
  percent?: number;
  seriesName?: string;
  value?: unknown;
  /** item 触发时给出：命中的是第几个类目（堆叠柱里就是第几根柱子） */
  dataIndex?: number;
};

const TOOLTIP_TEXT_COLOR = '#1D2129';
const TOOLTIP_META_COLOR = '#6B7280';

const escapeTooltipText = (value: unknown) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        char
      ] ?? char,
  );

const tooltipValue = (value: unknown) => {
  const scalar = Array.isArray(value) ? value[value.length - 1] : value;
  return typeof scalar === 'number'
    ? scalar.toLocaleString('zh-CN', { maximumFractionDigits: 2 })
    : String(scalar ?? '—');
};

const tooltipSwatchColor = (value: unknown) =>
  typeof value === 'string' &&
  /^(#[\da-f]{3,8}|rgba?\([\d\s.,%]+\)|[a-z]+)$/i.test(value)
    ? value
    : CHART.bar;

/** 玻璃质感浮窗的外观（与人员定位看板一致），内容各图自己拼 */
const TOOLTIP_GLASS = {
  triggerOn: 'mousemove' as const,
  confine: true,
  renderMode: 'html' as const,
  padding: 9.6,
  backgroundColor: 'transparent',
  borderWidth: 0,
  textStyle: { color: TOOLTIP_TEXT_COLOR, fontSize: 12.8 },
  transitionDuration: 0,
  showDelay: 0,
  extraCssText:
    'box-sizing:border-box;min-width:96px;border-radius:9.6px;' +
    'background:linear-gradient(135deg,rgba(255,255,255,.68),rgba(255,255,255,.6));' +
    'backdrop-filter:blur(12px) saturate(1.08);-webkit-backdrop-filter:blur(12px) saturate(1.08);' +
    'box-shadow:0 1.6px 3.2px rgba(29,33,41,.04),0 4.8px 12.8px rgba(29,33,41,.08),inset 0 0 0 .8px rgba(255,255,255,.95);' +
    'pointer-events:none;',
};

const tooltipTitleHtml = (title: string) =>
  `<div style="height:19.2px;margin:3.2px 0 9.6px;padding-left:8px;font-weight:600;color:${TOOLTIP_TEXT_COLOR};">${escapeTooltipText(title)}</div>`;

/**
 * 浮窗里的一行：色点 + 名称 + 数值 + 单位。
 * 与人员定位看板同一套：不做命中强调、也不压暗其他行——
 * 浮窗只负责把这一行/这个点上的数字读全，标记「刚指的是哪一块」交给图上的整行高亮。
 */
const tooltipRowHtml = (row: {
  color: string;
  label: string;
  value: string;
  suffix: string;
}) =>
  `<div style="display:flex;align-items:center;gap:6.4px;min-height:35.2px;margin:0 -12.8px;padding:0 12.8px;border-radius:9.6px;background:#fff;box-shadow:4.8px 0 16px rgba(34,87,188,.1);">
    <span style="width:8px;height:8px;border-radius:50%;background:${row.color};"></span>
    <span style="color:${TOOLTIP_TEXT_COLOR};">${escapeTooltipText(row.label)}</span>
    <span style="flex:1 1 auto;min-width:6.4px;"></span>
    <span style="font-weight:600;color:${TOOLTIP_TEXT_COLOR};font-variant-numeric:tabular-nums;">${escapeTooltipText(row.value)}</span>
    <span style="padding-left:3.2px;color:${TOOLTIP_META_COLOR};">${escapeTooltipText(row.suffix)}</span>
  </div>`;

const tooltipHtml = (inner: string) =>
  `<div style="font-family:inherit;font-size:12.8px;line-height:19.2px;white-space:nowrap;">${inner}</div>`;

/** 与人员定位看板一致的玻璃质感数据浮窗（axis 触发：一行/一个点上的所有系列） */
const tooltip = (
  suffix: string,
  /**
   * 数据行的名字怎么取。默认用系列名；堆叠图里系列名往往只是「一级」这种半截名字，
   * 需要拼上类目才读得懂（见厂区作业总数的「一级动火作业」），由调用方给这个函数。
   */
  labelOf?: (param: TooltipParam) => string,
  /**
   * 标题怎么取。默认用类目名；分桶后的趋势图要显示区间（09-16 ~ 09-22）而不是起点，
   * 由调用方按桶类型给。
   */
  titleOf?: (params: TooltipParam[]) => string | undefined,
  /**
   * 单位怎么取。默认所有行同一个单位；「条数 + 百分比」这种混量纲的图
   * （报警类型与处置闭环）由调用方按系列给。
   */
  suffixOf?: (param: TooltipParam) => string | undefined,
) => ({
  ...TOOLTIP_GLASS,
  trigger: 'axis' as const,
  axisPointer: {
    type: 'shadow' as const,
    shadowStyle: { color: CHART.hoverBand },
  },
  formatter: (input: TooltipParam | TooltipParam[]) => {
    const params = (Array.isArray(input) ? input : [input]).filter(
      (param) => param.value !== null && param.value !== undefined,
    );
    if (params.length === 0) return '';
    const title =
      titleOf?.(params) ?? params[0].axisValueLabel ?? params[0].name ?? '';
    const rows = params
      .map((param) => {
        const label = labelOf
          ? labelOf(param)
          : param.seriesName || param.name || '';
        return tooltipRowHtml({
          color: tooltipSwatchColor(param.color),
          label,
          value: tooltipValue(param.value),
          suffix: suffixOf?.(param) ?? suffix,
        });
      })
      .join('');
    return tooltipHtml(`
      ${tooltipTitleHtml(title)}
      <div style="display:flex;flex-direction:column;gap:6.4px;padding:0 12.8px;">${rows}</div>
    `);
  },
});

const itemTooltip = (suffix: string, showPercent = false) => ({
  ...tooltip(suffix),
  trigger: 'item' as const,
  formatter: (param: TooltipParam) => {
    const color = tooltipSwatchColor(param.color);
    const percentRow = showPercent
      ? tooltipRowHtml({
          color,
          label: '占比',
          value: tooltipValue(param.percent),
          suffix: '%',
        })
      : '';
    return `<div style="font-family:inherit;font-size:12.8px;line-height:19.2px;white-space:nowrap;">
      <div style="height:19.2px;margin:3.2px 0 9.6px;padding-left:8px;font-weight:600;color:${TOOLTIP_TEXT_COLOR};">${escapeTooltipText(param.name)}</div>
      <div style="display:flex;flex-direction:column;gap:6.4px;padding:0 12.8px;">
      ${tooltipRowHtml({ color, label: '作业数', value: tooltipValue(param.value), suffix })}
      ${percentRow}
      </div>
    </div>`;
  },
});

/**
 * 厂区作业总数的配色：**统一蓝色**，级别只用同一蓝色的明度梯度区分——
 * 级别越高越深，最高级取主蓝；不分级的票种（整条只有一段）直接用主蓝。
 *
 * 蓝色顺序色板在 palette.BLUE_RAMP 里（由浅到深），这里从主蓝往浅取四档：
 * 一个票种最多三段，四档足够，也不会浅到看不清（最浅一档 #94BFFF 对白底仍在可读范围）。
 */
const LEVEL_BLUE_RAMP = [
  BLUE_RAMP[4],
  BLUE_RAMP[3],
  BLUE_RAMP[2],
  BLUE_RAMP[1],
];

/** 段颜色：按**该票种自己的级别序号**取（最高级最深），不分级的用主蓝 */
const workTypeLevelColor = (workType: string, level: string): string => {
  if (level === NO_LEVEL) return BLUE_RAMP[4];
  const levels = WORK_TYPE_LEVELS[workType as WorkType] ?? [];
  const rank = Math.max(0, levels.indexOf(level as WorkLevel));
  return LEVEL_BLUE_RAMP[Math.min(rank, LEVEL_BLUE_RAMP.length - 1)];
};

/**
 * 横排条形图的统一读数方式（与人员定位看板同一套）：
 * **隐藏数值轴**，靠「满量程浅灰底轨 + 右侧固定数值列」读数；
 * 条宽 16px、行距 32px 全站统一。
 *
 * 行数不同的图不是把行拉开、也不是把条加粗：画布高度按「行数 × 行距 + 上下留白」算，
 * 于是八行的图和七行的图，条与条的间距是同一个 32px。
 */
const BAR_THICKNESS = 16;
const BAR_ROW_HEIGHT = 32;
/**
 * 上下留白**必须相等**：条形按 32px 一行、条本身在行内居中，
 * 所以 grid.top / grid.bottom 差多少，图上看到的上下间距就差多少
 * （之前是 16 / 12，图上就成了上 24、下 20）。
 */
const BAR_GRID_TOP = 16;
const BAR_GRID_BOTTOM = 16;
/**
 * 横向条形图的类目标签列统一占 104px：最长的「作业区域气体报警」是 8 个汉字，
 * 11px 字号约占 88px，再给标签与轴线留出 8px 间距和少量安全边界。
 *
 * 这里必须固定，而不能继续用 `containLabel` 自动扩边：自动扩边会让每张图按自己的
 * 最长类目名决定绘图区起点，结果就是名称越长，灰色底轨越短；卡片虽然同宽，条形却
 * 看起来有大有小。固定标签列后，所有横向条形图的底轨左右边界完全一致。
 */
const BAR_CATEGORY_COLUMN_WIDTH = 104;
/**
 * 右侧固定数值列宽度。人员定位那边留 62px：它的数值带千分位（「1,268」要 50px 宽）。
 * 这个看板的数值是 1~3 位（最多两位数，闭环率最多三位），46px 已经够——
 * 留太宽会在图右侧空出一条，看着整体偏左。
 */
const RIGHT_COLUMN_WIDTH = 46;
const TRACK_COLOR = CHART.track;
const barChartLayout = (
  rows: number,
  minHeight = 248,
  opts: { unitInline?: boolean; align?: 'center' | 'start' } = {},
) => {
  /**
   * 单位表头（`columnUnitInline`）进了画布时，画布顶部多出这一行——
   * 行区域连同单位是**一整块**，所以这块高度既要算进基准高度，也要算进居中。
   */
  const unitBlock = opts.unitInline ? COLUMN_UNIT_BLOCK_HEIGHT : 0;
  const height = Math.max(
    minHeight,
    rows * BAR_ROW_HEIGHT + BAR_GRID_TOP + BAR_GRID_BOTTOM + unitBlock,
  );
  const plot = rows * BAR_ROW_HEIGHT + unitBlock;
  /*
    行数不足时（例如七行放进八行高的画布）富余高度**上下均分**：
    行距始终是 32px，而整块行区域在画布里垂直居中，不会一边空一大条。
  */
  const extra = Math.max(0, height - plot - BAR_GRID_TOP - BAR_GRID_BOTTOM);
  const topExtra = opts.align === 'start' ? 0 : Math.round(extra / 2);
  return {
    height,
    grid: {
      // 左侧标签列固定宽度，保证不同类目名称下的条形绘图区仍然等宽
      left: BAR_CATEGORY_COLUMN_WIDTH,
      right: RIGHT_COLUMN_WIDTH,
      top: BAR_GRID_TOP + topExtra + unitBlock,
      bottom: BAR_GRID_BOTTOM + (extra - topExtra),
    },
  };
};

/** 把最大值向上取到一个「整」刻度，用于底轨长度与右侧数值列的定位 */
function niceCeil(max: number): number {
  if (max <= 0) return 10;
  // 小样本不再强行抬到 5：只有 1 条时画成 1/5，会让唯一一条有效数据显得异常弱。
  if (max <= 5) return Math.ceil(max);
  const step =
    max > 2000
      ? 500
      : max > 1000
        ? 200
        : max > 500
          ? 100
          : max > 100
            ? 50
            : max > 20
              ? 10
              : 5;
  return Math.ceil(max / step) * step;
}

/** 低数据量场景：没有有效行时不再铺一整卡片的 0 值底轨。 */
const PanelEmpty: FC<{ description: string }> = ({ description }) => (
  <div
    style={{
      minHeight: 248,
      flex: '1 1 auto',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
    }}
  >
    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={description} />
  </div>
);

/** 固定分类中的 0 项默认折叠，但明确告诉用户这些分类存在且当前值为 0。 */
const ZeroCategoryNote: FC<{ count: number }> = ({ count }) =>
  count > 0 ? (
    <Typography.Text
      type="secondary"
      style={{
        display: 'block',
        marginTop: 4,
        fontSize: 12,
        textAlign: 'center',
      }}
    >
      其余 {count} 类为 0
    </Typography.Text>
  ) : null;

/**
 * 间隔只允许取 1/2/5×10ⁿ（含 25、250 这类），保证刻度线和标签都是「整数好读」的。
 * 按数量级生成到百万级，避免写死的列表到大数据量时被截断。
 */
const AXIS_INTERVALS = (() => {
  const out: number[] = [];
  for (let exp = 0; exp <= 6; exp++) {
    out.push(10 ** exp, 2 * 10 ** exp, 5 * 10 ** exp, 2.5 * 10 ** exp);
  }
  return out.sort((a, b) => a - b);
})();

/**
 * 值轴刻度：先定 max（向上取整），再从固定档位里挑一个能整除它的间隔，
 * 尽量落在 5 段上下（4~9 段）；挑不到才退回「先定间隔再抬 max」。
 * 底轨长度与右侧数值列的位置都由 max 决定，所以 max 一旦定下就不再变。
 */
function axisTicks(dataMax: number): { max: number; interval: number } {
  const top = Math.max(dataMax, 1);
  const max = niceCeil(top);
  const fits = AXIS_INTERVALS.filter(
    (interval) =>
      max % interval === 0 && max / interval >= 4 && max / interval <= 9,
  );
  if (fits.length) {
    const interval = fits.reduce((best, candidate) =>
      Math.abs(max / candidate - 5) < Math.abs(max / best - 5)
        ? candidate
        : best,
    );
    return { max, interval };
  }
  const interval =
    AXIS_INTERVALS.find((i) => Math.ceil(top / i) <= 5) ??
    AXIS_INTERVALS[AXIS_INTERVALS.length - 1];
  return { max: Math.ceil(top / interval) * interval, interval };
}

/**
 * 满量程的浅灰底轨：**独立系列**，不进图例、也不跟着图例隐藏。
 * 它是「这把尺子的刻度底」——跟哪条系列开着没关系；
 * `barGap: '-100%'` 让它压在柱子上不额外占槽位，`z: -1` 画在柱子下面。
 */
function trackSeries(opts: { count: number; axisMax: number }) {
  return {
    type: 'bar',
    barWidth: BAR_THICKNESS,
    barGap: '-100%',
    z: -1,
    tooltip: { show: false },
    silent: true,
    itemStyle: { color: TRACK_COLOR, borderRadius: 3 },
    data: Array.from({ length: opts.count }, () => opts.axisMax),
  };
}

/**
 * 右侧固定数值列：零尺寸散点 + 标签。
 * 用散点而不是条形自身的 label，是为了让数值落在同一列上——
 * 否则短条形的数字会贴着条形末端，各行参差不齐。
 */
function rightColumnSeries(opts: {
  axisMax: number;
  labels: string[];
  color: string;
}) {
  return [
    {
      type: 'scatter',
      symbolSize: 0,
      silent: true,
      tooltip: { show: false },
      z: 10,
      data: opts.labels.map((_, i) => [opts.axisMax, i]),
      label: {
        show: true,
        position: 'right',
        distance: RIGHT_COLUMN_LABEL_GAP,
        fontSize: 14,
        fontWeight: 400,
        color: opts.color,
        formatter: (p: { dataIndex: number }) => opts.labels[p.dataIndex] ?? '',
      },
    },
  ];
}

/**
 * 条形图的统一排序：按**当前可见系列**的合计从大到小（实时倒序）。
 *
 * 为什么要按「可见」算：点图例藏掉一段之后，排行榜还按含那一段的老合计排，
 * 条子的长短和顺序对不上；筛选条件变了同理。名字做兜底，保证同值时顺序稳定。
 */
const sortRowsDesc = <T,>(
  rows: T[],
  metricOf: (row: T) => number,
  nameOf: (row: T) => string,
): T[] =>
  [...rows].sort(
    (a, b) => metricOf(b) - metricOf(a) || nameOf(a).localeCompare(nameOf(b)),
  );

/**
 * 分级段的完整叫法：级别 + 作业类型（特级动火作业、Ⅲ级高处作业…），
 * 与《安全作业票种类》表逐行对得上；不分级的票种直接写票种本身
 * （受限空间作业），不拼成「不分级受限空间作业」。
 */
const gradedName = (workType: string, level: string): string =>
  level && level !== NO_LEVEL ? `${level}${workType}` : workType;

const CYCLE_COLOR = [
  PRESET.gray,
  PRESET.lightBlue,
  PRESET.orange,
  PRESET.blue,
  PRESET.green,
  PRESET.gray,
];

/**
 * 报警优先级的分段：数据取值 + 排序 + 配色。
 * 展示名统一走 priorityLabel（一级紧急报警 / 二级重要报警 / 三级一般报警），
 * 口径与人员定位看板一致；红 / 橙 / 灰是两套看板共用的语义色（越紧急越红）。
 */
const PRIORITY_SERIES = [
  { value: '紧急' as AlarmPriority, key: 'urgent' as const, color: PRESET.red },
  {
    value: '较高' as AlarmPriority,
    key: 'high' as const,
    color: PRESET.orange,
  },
  {
    value: '一般' as AlarmPriority,
    key: 'normal' as const,
    color: PRESET.gray,
  },
];

const hints: Record<string, PanelHintContent> = {
  metrics: {
    what: '四张卡片是本看板的起点：作业流程上「还没批完、正在干」的规模，以及报警还没走完处置链路的存量。',
    read: [
      '作业数只统计子票与独立单票，任务票是组合容器不重复计数。',
      '高危作业暂定为特级动火、一级动火和受限空间作业，后续由后台配置维护。',
      '未处置报警 = 确认状态为待确认，或处理状态为待处理；同一条只计一次。',
    ],
    actions: [
      ['点击任一卡片', '打开对应明细列表'],
      ['卡片右上角', '查看口径说明'],
    ],
  },
  workType: {
    what: '八大特殊作业各自的作业量，以及这些作业分别是什么级别。',
    read: [
      '横条是八大作业类型，条长是作业张数，条内按作业级别分段。',
      '一个作业类型一种颜色（动火是主蓝），条内越深的段级别越高。',
      '父子两级：作业类型是父级，作业级别是子级——动火分特级 / 一级 / 二级，高处分 Ⅰ / Ⅱ / Ⅲ / Ⅳ 级，吊装分一级 / 二级 / 三级，其余票种不分级。',
      '段的完整叫法就是「级别 + 票种」（特级动火作业、Ⅲ级高处作业），不分级的只写票种名。',
      '票据目录里「Ⅱ级、Ⅲ级高处作业」「二级、三级吊装作业」原本是合并档，这里按单级拆开统计。',
      '只统计子票与单票。',
    ],
    actions: [['点击某一段', '按「作业类型 + 级别」打开作业明细']],
  },
  applicantUnit: {
    what: '哪个企业部门申请的作业票最多。',
    read: [
      '横轴是申请单位（企业申请部门），每根柱表示该部门提交的作业票数。',
      '承包商作业的票也按提出申请的部门归集，不再单列承包商公司。',
    ],
    actions: [['点击条形', '按申请单位打开作业明细']],
  },
  lifecycle: {
    what: '作业票停在流程的哪一环：还没开始的、正在批的、干着的、验收完的和作废的各占多少。',
    read: [
      '状态固定归成五类：已申请、待签批、进行中、已验收、已终止；预约归入申请阶段。',
      '数据只保存源系统作业状态，五类生命周期由模型实时归并。',
      '已终止再按源状态分为手动终止（已取消）与自动终止（已关闭）：筛选的「作业状态」里可以展开已终止单独筛这两类，环图仍按五类口径统计。',
    ],
    actions: [
      ['点击扇区', '按该作业状态打开作业明细'],
      ['看中心数字', '当前区间内的作业总张数'],
    ],
  },
  areaRank: {
    what: '作业最密集的作业区域，用于判断风险与监护资源该往哪里压。',
    read: [
      '横向条形图，取作业次数前 8 名的作业区域。',
      '口径与看板一致：只算子票与单票。',
    ],
    actions: [['点击条形', '按该作业区域打开作业明细']],
  },
  termination: {
    what: '已终止的作业票集中在哪些作业类型上。',
    read: [
      '横轴是八大作业类型，柱内按「手动终止 / 自动终止」堆叠。',
      '只统计生命周期为「已终止」的票。',
      '没有终止票的作业类型照样列出来，柱高为 0。',
    ],
    actions: [
      ['点击某一段', '按「作业类型 + 终止方式」打开作业明细'],
      ['点图例', '只看手动终止或自动终止'],
    ],
  },
  alarmTrend: {
    what: '报警发生总数随时间的演变趋势，用于判断近期作业过程是否变紧张。',
    read: [
      '横轴是统计区间内的每一天，折线是当天的报警条数。',
      '条数包含已处置和未处置的全部报警。',
    ],
    actions: [['点击折线上的点', '按那一天打开报警明细']],
  },
  alarmClosure: {
    what: '每类报警的量级，以及这些报警里有多少已经消警关闭。',
    read: [
      '柱：该类报警的条数，按「未消警 / 已消警」堆叠。',
      '折线：闭环率 = 该类已消警报警数 ÷ 该类报警总数。',
      '未处置报警的口径是「待确认或待处理」，与消警状态是两件事。',
    ],
    actions: [
      ['点击某一段', '按「报警类型 + 消警状态」打开报警明细'],
      ['点击折线上的点', '按报警类型打开报警明细'],
    ],
  },
  violation: {
    what: '作业区域里报警最集中的地方，以及这些报警的紧急程度构成。',
    read: [
      '横向条形图，取报警次数前 8 名的作业区域，柱内按报警优先级堆叠。',
      '优先级取自报警记录本身的定级，不做二次加权。',
    ],
    actions: [
      ['点击某一段', '按「作业区域 + 报警优先级」打开报警明细'],
      ['点图例', '只看某一优先级'],
    ],
  },
};

/** 顶部五张指标卡 */
export const MetricsRow: FC<{ data: DashboardData }> = ({ data }) => {
  const drilldown = useDrilldown();
  const { token } = theme.useToken();
  const cards = [
    {
      key: 'totalWorks',
      title: '厂区作业总数',
      value: data.metrics.totalWorks,
      suffix: '张',
      color: PRESET.cyan,
      icon: <BarChartOutlined />,
      open: () =>
        drilldown?.open({
          kind: 'work',
          title: '厂区作业总数',
          work: {},
        }),
    },
    {
      key: 'pendingApproval',
      title: '待签批作业总数',
      value: data.metrics.pendingApproval,
      color: PRESET.orange,
      icon: <ClockCircleFilled />,
      open: () =>
        drilldown?.open({
          kind: 'work',
          title: '待签批作业总数',
          work: { lifecycleStatuses: ['待签批'] },
        }),
    },
    {
      key: 'inProgress',
      title: '进行中作业总数',
      value: data.metrics.inProgress,
      color: PRESET.blue,
      icon: <FireFilled />,
      open: () =>
        drilldown?.open({
          kind: 'work',
          title: '进行中作业总数',
          work: { lifecycleStatuses: ['进行中'] },
        }),
    },
    {
      key: 'highRisk',
      title: '高危作业总数',
      value: data.metrics.highRisk,
      color: token.colorError,
      icon: <SafetyCertificateFilled />,
      open: () =>
        drilldown?.open({
          kind: 'work',
          title: '高危作业总数',
          /**
           * 高危口径是后台配置的「票据类型 + 票据级别」组合，下钻直接复用同一清单。
           */
          work: { kinds: highRiskKinds },
        }),
    },
    {
      key: 'unhandledAlarms',
      title: '未处置报警总数',
      value: data.metrics.unhandledAlarms,
      color: token.colorError,
      icon: <AlertFilled />,
      open: () =>
        drilldown?.open({
          kind: 'alarm',
          title: '未处置报警总数',
          alarm: { unhandledOnly: true },
        }),
    },
  ];
  return (
    <PanelCard
      title="作业与报警指标"
      icon={<ContactsFilled />}
      iconColor={PANEL_ICON.alarmMetric}
      hint={{
        what: '当前筛选范围内的作业总量，以及待签批、进行中、高危作业与未处置报警存量。',
        read: [
          '厂区作业总数与「作业状态分布」中心总数口径一致。',
          '五张卡分别对应作业总量、作业流程、高危票据组合和报警处置四个管理切面。',
        ],
        actions: [['点击指标卡', '打开对应条件下的明细列表']],
      }}
      extra={
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          数据更新时间 · {config.snapshotTime}
        </Typography.Text>
      }
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
          gap: 12,
        }}
      >
        {cards.map((card) => (
          <MetricStat
            key={card.key}
            title={card.title}
            value={card.value}
            suffix={card.suffix ?? '项'}
            color={card.color}
            icon={card.icon}
            onClick={card.open}
          />
        ))}
      </div>
    </PanelCard>
  );
};

/**
 * 厂区作业总数：按作业类型分组、按级别堆叠的**横向**条形图。
 *
 * 颜色按**作业类型**分配（八大作业票八种色相），级别用同色相的明度梯度——
 * 所以这张图不再挂级别图例：那个图例给的是每个级别的固定颜色，
 * 而级别现在只是类型的深浅，挂上去反而暗示「每个类型都该有红橙蓝青」。
 *
 * 横过来而不是竖着：八个票种名都是 5~6 个汉字，竖排柱状图里只能把字斜过去、
 * 斜了还放不下八个（自动开数据窗口只看得到一半）。横排之后类目名平铺在左侧，
 * 八个全看得见，段名也能按 GB 30871 写全：「特级动火作业 / 一级动火作业 / 二级动火作业」。
 */
export const WorkTypePanel: FC<{ data: DashboardData }> = ({ data }) => {
  const axis = useAxis();
  const { token } = theme.useToken();
  const drilldown = useDrilldown();
  // 实时倒序：作业张数从多到少
  const rows = sortRowsDesc(
    data.workTypeLevels,
    (item) => item.total,
    (item) => item.name,
  );
  // 行距、条宽全站统一：八个票种一行 32px，条宽 16px
  /*
    这张图的「张」单位进了画布（columnUnitInline）：画布最上面多出单位那一行，
    所以行区域整体往下让出它的高度、画布基准高度也一起加高——
    否则单位会贴在画布顶边，看着跟各行是两截。
  */
  const baseHeight = barChartLayout(rows.length, 248, {
    unitInline: true,
    align: 'start',
  }).height;
  /** 底轨长度与右侧数值列的位置都由这个满量程决定 */
  const { max: axisMax, interval: axisInterval } = axisTicks(
    Math.max(...rows.map((item) => item.total), 1),
  );
  /** 画布实际高度由卡片决定（stretch），网格按当下高度现算 */
  const option = (chartHeight: number): EChartsCoreOption => ({
    grid: {
      ...barChartLayout(rows.length, chartHeight, {
        unitInline: true,
        align: 'start',
      }).grid,
      // 标签列宽已经显式计入 grid.left，不再让 ECharts 按最长名称二次收窄绘图区
      containLabel: false,
    },
    // 一行上的所有级别平铺出来；「一级动火作业」这种全名靠 labelOf 拼
    tooltip: tooltip('张', (param) =>
      gradedName(param.name ?? '', param.seriesName ?? ''),
    ),
    // 与人员定位看板一致：值轴不画，读数靠右侧数值列
    xAxis: { type: 'value', max: axisMax, interval: axisInterval, show: false },
    yAxis: {
      type: 'category',
      inverse: true,
      data: rows.map((item) => item.name),
      ...axis,
      // 类目名平铺；标签落在统一的固定列内，绘图区起点不再随文字长度漂移
      axisLabel: { ...axis.axisLabel, interval: 0 },
      axisLine: { show: false },
      axisTick: { show: false },
    },
    series: [
      ...data.levelSeries.map((level, levelIndex) => ({
        name: level,
        type: 'bar',
        stack: 'level',
        barWidth: BAR_THICKNESS,
        data: rows.map((item) => {
          /**
           * 只画这个票种**自己**的级别：别的票种的级别在这里是 null，不是 0。
           * 写成 0 虽然柱子上看不出来，但浮窗会老老实实列出
           * 「Ⅳ级动火作业 0 张」「三级动火作业 0 张」这些根本不存在的组合。
           */
          const ownLevels = WORK_TYPE_LEVELS[item.name] ?? [];
          const belongs =
            level === NO_LEVEL
              ? ownLevels.length === 0
              : ownLevels.includes(level as WorkLevel);
          return {
            value: belongs ? (item.levels[level] ?? 0) : null,
            itemStyle: { color: workTypeLevelColor(item.name, level) },
          };
        }),
        // 横向堆叠的外端在右边：圆角也落在右边
        itemStyle:
          levelIndex === data.levelSeries.length - 1
            ? { borderRadius: [0, 3, 3, 0] }
            : undefined,
      })),
      trackSeries({ count: rows.length, axisMax }),
      ...rightColumnSeries({
        axisMax,
        labels: rows.map((item) => String(item.total)),
        color: token.colorText,
      }),
    ],
  });
  return (
    <PanelCard
      title="厂区作业总数"
      icon={<BarChartOutlined />}
      iconColor={PANEL_ICON.online}
      hint={hints.workType}
    >
      <Chart
        option={option}
        /*
          八个票种横排，一行 32px：卡片默认的 248px 只装得下 6 行，剩下的要拖滚动条。
          这里按行数把画布加高，八个票种一屏看完，行距也仍是统一的 32px。
        */
        height={baseHeight}
        // 画布跟着卡片长高：行区域连同单位在画布里垂直居中
        stretch
        categoryHover
        columnUnit={{ text: '张', color: token.colorText }}
        // 「张」进画布，跟各行一起居中，而不是钉在画布顶边
        columnUnitInline
        onElementClick={({ name, seriesName }) => {
          if (!name) return;
          drilldown?.open({
            kind: 'work',
            title: `厂区作业总数 · ${gradedName(name, seriesName ?? '')}`,
            work: {
              kinds: [
                {
                  workType: name as WorkType,
                  // 不分级的那一段，级别留空 = 该票种的全部级别
                  workLevel:
                    seriesName && seriesName !== NO_LEVEL
                      ? (seriesName as WorkLevel)
                      : '',
                },
              ],
            },
          });
        }}
      />
    </PanelCard>
  );
};

/** 申请单位统计：按企业申请部门统计作业票数（承包商作业的票也按申请部门归集）。 */
export const ApplicantUnitPanel: FC<{ data: DashboardData }> = ({ data }) => {
  const axis = useAxis();
  const { token } = theme.useToken();
  const drilldown = useDrilldown();
  /*
    行距、条宽与「厂区作业总数」一致（32px 一行、16px 宽）：申请单位只有 5 个企业部门，
    比八个票种少几行，少的行留在图底当空行，两行的行距才不会一个 32 一个 39。
    画布高度取「八行」那一档，第一行三张卡片等高。
  */
  /*
    「张」进画布（columnUnitInline）后，画布顶多出单位那一行：
    基准高度与网格都按 unitInline 算，单位才跟各行是一整块。
  */
  const baseHeight = barChartLayout(data.applicationUnits.length, 304, {
    unitInline: true,
    align: 'start',
  }).height;
  const rows = sortRowsDesc(
    data.applicationUnits,
    (row) => row.value,
    (row) => row.name,
  );
  const { max: axisMax, interval: axisInterval } = axisTicks(
    Math.max(...rows.map((row) => row.value), 1),
  );
  /** 画布实际高度由卡片决定（stretch），网格按当下高度现算 */
  const option = (chartHeight: number): EChartsCoreOption => ({
    grid: {
      ...barChartLayout(rows.length, chartHeight, {
        unitInline: true,
        align: 'start',
      }).grid,
      containLabel: false,
    },
    tooltip: tooltip('张'),
    /*
      横过来：申请单位名是 3~5 个汉字，竖向柱状图里只能把字斜过去、斜了还看不全，
      横排之后类目名平铺在左侧，一个不省。inverse 让条数多的排在上面——
      和「厂区作业总数」「作业区域频次排行」的读法一致，从左上角读起就是排行榜。
    */
    xAxis: { type: 'value', max: axisMax, interval: axisInterval, show: false },
    yAxis: {
      type: 'category',
      inverse: true,
      data: rows.map((item) => item.name),
      ...axis,
      axisLabel: { ...axis.axisLabel, interval: 0 },
      axisLine: { show: false },
      axisTick: { show: false },
    },
    series: [
      {
        name: '作业票',
        type: 'bar',
        barWidth: BAR_THICKNESS,
        itemStyle: {
          color: PRESET.blue,
          borderRadius: [0, 3, 3, 0],
        },
        data: rows.map((row) => row.value),
      },
      trackSeries({ count: rows.length, axisMax }),
      ...rightColumnSeries({
        axisMax,
        labels: rows.map((row) => String(row.value)),
        color: token.colorText,
      }),
    ],
  });
  return (
    <PanelCard
      title="申请单位统计"
      icon={<TeamOutlined />}
      iconColor={PANEL_ICON.online}
      hint={hints.applicantUnit}
    >
      {rows.length ? (
        <Chart
          option={option}
          /*
          与左边「厂区作业总数」同高：两张图的行距都按 32px 算，
          申请单位比票种少几行，卡片照样等高，第一行三张卡片不会一个高两个矮。
        */
          height={baseHeight}
          // 覆盖那行把画布拉伸长：行区域连同单位在画布里垂直居中
          stretch
          categoryHover
          columnUnit={{ text: '张', color: token.colorText }}
          // 「张」进画布，跟各行一起居中（与「厂区作业总数」同一套）
          columnUnitInline
          onElementClick={({ name }) => {
            if (!name) return;
            drilldown?.open({
              kind: 'work',
              title: `申请单位统计 · ${name}`,
              work: {
                applicantUnits: [name],
              },
            });
          }}
        />
      ) : (
        <PanelEmpty description="当前筛选范围暂无申请单位数据" />
      )}
    </PanelCard>
  );
};

/**
 * 作业状态分布：占比图。
 *
 * 图例放在**环下面**（与人员定位看板的「报警状态」环图同一套布局）：六类状态名
 * 两个字到六个字都有，挤在卡片右上角会把标题顶掉，也读不出各占多少；
 * 排到环下一行，颜色照样可点、可关。
 */
export const LifecyclePanel: FC<{ data: DashboardData }> = ({ data }) => {
  const { token } = theme.useToken();
  const drilldown = useDrilldown();
  const total = data.lifecycle.reduce((acc, item) => acc + item.value, 0);
  /** 图例项：与扇区一一对应，点一下把这一片从环上摘掉 */
  const legend = data.lifecycle.map((item, index) => ({
    key: item.name,
    name: item.name,
    value: item.value,
    color: CYCLE_COLOR[index] ?? PRESET.gray,
  }));
  const [hidden, setHidden] = useState<string[]>([]);
  const visible = legend.filter((item) => !hidden.includes(item.key));
  const toggle = (key: string) =>
    setHidden((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  const option: EChartsCoreOption = {
    tooltip: itemTooltip('张', true),
    series: [
      {
        type: 'pie',
        // 全是 0 的时候不摆等分扇区：那看起来像「六类各占一成」
        stillShowZeroSum: false,
        radius: ['58%', '80%'],
        center: ['50%', '50%'],
        avoidLabelOverlap: true,
        label: { show: false },
        labelLine: { show: false },
        itemStyle: { borderColor: token.colorBgContainer, borderWidth: 2 },
        data: visible.map((item) => ({
          name: item.name,
          value: item.value,
          itemStyle: { color: item.color },
        })),
      },
    ],
  };
  return (
    <PanelCard
      title="作业状态分布"
      icon={<PieChartOutlined />}
      iconColor={PANEL_ICON.closedLoop}
      hint={hints.lifecycle}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 8,
        }}
      >
        {/* 与同排两张图同高（312 − 图例那一行的高度），三张卡片的画布底边对齐 */}
        <div style={{ position: 'relative', width: '100%', height: 260 }}>
          <Chart
            option={option}
            height={260}
            onElementClick={({ name }) => {
              if (!name) return;
              drilldown?.open({
                kind: 'work',
                title: `作业状态分布 · ${name}`,
                work: { lifecycleStatuses: [name as LifeCycleStatus] },
              });
            }}
          />
          {/* 圆心总数：比正文大一号，一眼读到这一档合计多少张 */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              pointerEvents: 'none',
            }}
          >
            <span
              style={{
                fontSize: 34,
                fontWeight: 700,
                lineHeight: 1.1,
                color: token.colorTextHeading,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {total.toLocaleString('en-US')}
            </span>
            <span
              style={{
                marginTop: 2,
                fontSize: 12,
                color: token.colorTextSecondary,
              }}
            >
              作业票
            </span>
          </div>
        </div>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: '4px 12px',
          }}
        >
          {legend.map((item) => {
            const off = hidden.includes(item.key);
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={!off}
                onClick={() => toggle(item.key)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: 0,
                  border: 0,
                  appearance: 'none',
                  background: 'none',
                  font: 'inherit',
                  fontSize: 12,
                  textAlign: 'left',
                  color: token.colorText,
                  cursor: 'pointer',
                  opacity: off ? 0.45 : 1,
                }}
              >
                <span
                  style={{
                    width: 9,
                    height: 9,
                    borderRadius: '50%',
                    flex: '0 0 auto',
                    background: off ? token.colorTextQuaternary : item.color,
                  }}
                />
                <span>{item.name}</span>
              </button>
            );
          })}
        </div>
      </div>
    </PanelCard>
  );
};

/** 作业区域频次排行：Top 横向条形图 */
export const AreaRankPanel: FC<{ data: DashboardData }> = ({ data }) => {
  const axis = useAxis();
  const { token } = theme.useToken();
  const drilldown = useDrilldown();
  // 行距 32、条宽 16 与其它条形图一致（行数少就把高度收回来）
  // 「张」进画布（columnUnitInline）：基准高度与网格都按 unitInline 算，见 barChartLayout
  const baseHeight = barChartLayout(data.areaRank.length, 248, {
    unitInline: true,
    align: 'start',
  }).height;
  // 实时倒序：作业次数从多到少（筛选条件一变，由 model 重算后再排一次，顺序始终是倒序）
  const rows = sortRowsDesc(
    data.areaRank,
    (item) => item.value,
    (item) => item.name,
  );
  const { max: axisMax, interval: axisInterval } = axisTicks(
    Math.max(...rows.map((item) => item.value), 1),
  );
  /** 画布实际高度由卡片决定（stretch），网格按当下高度现算 */
  const option = (chartHeight: number): EChartsCoreOption => ({
    grid: {
      ...barChartLayout(rows.length, chartHeight, {
        unitInline: true,
        align: 'start',
      }).grid,
      containLabel: false,
    },
    color: [PRESET.blue],
    tooltip: tooltip('张'),
    xAxis: { type: 'value', max: axisMax, interval: axisInterval, show: false },
    yAxis: {
      type: 'category',
      inverse: true,
      data: rows.map((item) => item.name),
      ...axis,
      axisLabel: { ...axis.axisLabel, interval: 0 },
      axisLine: { show: false },
      axisTick: { show: false },
    },
    series: [
      {
        name: '作业数',
        type: 'bar',
        barWidth: BAR_THICKNESS,
        itemStyle: { color: CHART.bar, borderRadius: [0, 3, 3, 0] },
        data: rows.map((item) => item.value),
      },
      // 底轨与数值列：与人员定位看板的横排条形图同一套读数方式
      trackSeries({ count: rows.length, axisMax }),
      ...rightColumnSeries({
        axisMax,
        labels: rows.map((item) => String(item.value)),
        color: token.colorText,
      }),
    ],
  });
  return (
    <PanelCard
      title="作业区域频次排行"
      icon={<EnvironmentOutlined />}
      iconColor={PANEL_ICON.areaPopulation}
      hint={hints.areaRank}
    >
      {rows.length ? (
        <Chart
          option={option}
          height={baseHeight}
          // 画布跟着卡片长高：行区域连同单位在画布里垂直居中
          stretch
          categoryHover
          columnUnit={{ text: '张', color: token.colorText }}
          // 「张」进画布，跟各行一起居中（与「厂区作业总数」同一套）
          columnUnitInline
          onElementClick={({ name }) => {
            if (!name) return;
            drilldown?.open({
              kind: 'work',
              title: `作业区域频次排行 · ${name}`,
              work: { areas: [name] },
            });
          }}
        />
      ) : (
        <PanelEmpty description="当前筛选范围暂无作业区域数据" />
      )}
    </PanelCard>
  );
};

/**
 * 票据终止分析：按作业类型分组、按手动 / 自动终止堆叠的**横向**条形图。
 *
 * 与「厂区作业总数 / 申请单位统计 / 作业区域频次排行」同一套读法：
 * 类目名平铺在左侧（竖排时要斜着写 90°），一行一个票种，行距 32、条宽 16。
 */
export const TerminationPanel: FC<{ data: DashboardData }> = ({ data }) => {
  const axis = useAxis();
  const { token } = theme.useToken();
  const drilldown = useDrilldown();
  const legend = [
    { name: '手动终止', color: PRESET.orange },
    { name: '自动终止', color: PRESET.gray },
  ];
  const [hidden, setHidden] = useState<string[]>([]);
  const toggle = (name: string) =>
    setHidden((prev) =>
      prev.includes(name)
        ? prev.filter((item) => item !== name)
        : [...prev, name],
    );
  const series = [
    { name: '手动终止', key: 'manual' as const },
    { name: '自动终止', key: 'automatic' as const },
  ].filter((item) => !hidden.includes(item.name));
  /** 实时倒序：按当前还开着的终止类型合计排。 */
  const rows = sortRowsDesc(
    data.terminations,
    (row) =>
      (hidden.includes('手动终止') ? 0 : row.manual) +
      (hidden.includes('自动终止') ? 0 : row.automatic),
    (row) => row.name,
  );
  /** 右侧数值列读当前还开着的那几段合计 */
  const visibleTotal = (row: (typeof rows)[number]) =>
    series.reduce((acc, item) => acc + row[item.key], 0);
  const { max: axisMax, interval: axisInterval } = axisTicks(
    Math.max(...rows.map(visibleTotal), 1),
  );
  /*
    画布基准高度按行数算（实际高度由卡片决定，见 option 里的 chartHeight）；
    「张」进画布（columnUnitInline），所以基准高度与网格都按 unitInline 算。
  */
  const baseHeight = barChartLayout(rows.length, 248, {
    unitInline: true,
    align: 'start',
  }).height;
  const option = (chartHeight: number): EChartsCoreOption => ({
    grid: {
      ...barChartLayout(rows.length, chartHeight, {
        unitInline: true,
        align: 'start',
      }).grid,
      containLabel: false,
    },
    tooltip: tooltip('张'),
    xAxis: { type: 'value', max: axisMax, interval: axisInterval, show: false },
    yAxis: {
      type: 'category',
      inverse: true,
      // 票据类型是固定业务维度：无论是否为 0，都必须完整展示
      data: rows.map((item) => item.name),
      ...axis,
      axisLabel: { ...axis.axisLabel, interval: 0 },
      axisLine: { show: false },
      axisTick: { show: false },
    },
    series: [
      ...series.map((item, index) => ({
        name: item.name,
        type: 'bar',
        stack: 'termination',
        barWidth: BAR_THICKNESS,
        itemStyle: {
          color: legend.find((row) => row.name === item.name)?.color,
          ...(index === series.length - 1
            ? { borderRadius: [0, 3, 3, 0] }
            : {}),
        },
        data: rows.map((row) => row[item.key]),
      })),
      trackSeries({ count: rows.length, axisMax }),
      ...rightColumnSeries({
        axisMax,
        labels: rows.map((row) => String(visibleTotal(row))),
        color: token.colorText,
      }),
    ],
  });
  return (
    <PanelCard
      title="票据终止分析"
      icon={<CloseCircleOutlined />}
      iconColor={PANEL_ICON.hotspot}
      hint={hints.termination}
      extra={<ChartLegend items={legend} hidden={hidden} onToggle={toggle} />}
    >
      <Chart
        option={option}
        height={baseHeight}
        // 画布跟着卡片长高：行区域连同单位在画布里垂直居中
        stretch
        categoryHover
        columnUnit={{ text: '张', color: token.colorText }}
        // 「张」进画布，跟各行一起居中（与「厂区作业总数」同一套）
        columnUnitInline
        onElementClick={({ name, seriesName }) => {
          if (!name) return;
          drilldown?.open({
            kind: 'work',
            title: `票据终止分析 · ${name}${seriesName ? ` · ${seriesName}` : ''}`,
            work: {
              kinds: [{ workType: name as WorkType, workLevel: '' }],
              lifecycleStatuses: ['已终止'],
              workStatuses: seriesName
                ? seriesName === '手动终止'
                  ? ['已取消']
                  : ['已关闭']
                : undefined,
            },
          });
        }}
      />
    </PanelCard>
  );
};

/**
 * 报警时段分析：单折线，报警条数随时间的演变。
 *
 * 粒度（日 / 周 / 月）由卡片标题左侧的下拉决定，与人员定位看板的「报警新增趋势」同一套做法：
 * 一年 366 个日点不可能都塞进一张卡片，**先分桶再画**，而不是给一条滚动条让人拖。
 * 桶一多（比如自定义区间强制按天）仍由 chartPresentation 的窗口兜底。
 */
export const AlarmTrendPanel: FC<{
  data: DashboardData;
  bucket: TrendBucket;
  /** 卡片标题左侧的粒度下拉 */
  bucketControl?: ReactNode;
}> = ({ data, bucket, bucketControl }) => {
  const axis = useAxis();
  const drilldown = useDrilldown();
  const points = bucketAlarmTrend(data.alarmTrend, bucket);
  /**
   * 轴上的短标签：日 / 周桶给「09-16」（桶起始日）；月桶给「9月」——
   * 跨年区间里两个「9月」会分不清，这时才带上年份（与人员定位看板同一套写法）。
   */
  const monthYears = new Set(points.map((point) => point.from.slice(0, 4)));
  const labels = points.map((point) =>
    bucket !== 'month'
      ? point.from.slice(5)
      : monthYears.size > 1
        ? point.from.slice(0, 7)
        : `${Number(point.from.slice(5, 7))}月`,
  );
  /** 桶的时间文案：单日是那一天，周 / 月是区间（09-16 ~ 09-22） */
  const rangeText = (point: { from: string; to: string }) =>
    point.from === point.to ? point.from : `${point.from} ~ ${point.to}`;
  const option: EChartsCoreOption = {
    tooltip: {
      ...tooltip('条', undefined, (params) => {
        // 分桶后一根点代表一段时间：悬浮要读得出区间，不能只给起始日
        const point = points[params[0]?.dataIndex ?? -1];
        return point ? rangeText(point) : undefined;
      }),
      axisPointer: { type: 'line' },
    },
    /*
      上下留白按「看得见的间距」配平：底部还压着日期刻度文字（约 24px，
      containLabel 会把它算进 bottom 里），所以 bottom 比 top 少 6px，
      量出来上下才是齐的（条形图那边没有底部刻度，上下都用 16）。
    */
    grid: { left: 8, right: 16, top: 16, bottom: 13, containLabel: true },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: labels,
      ...axis,
      axisLabel: { ...axis.axisLabel, interval: 0 },
    },
    yAxis: { type: 'value', minInterval: 1, ...axis },
    series: [
      {
        name: '报警数',
        type: 'line',
        // 与人员定位看板的折线一致：直线段 + 5px 圆点 + 2px 线宽，不铺面积
        smooth: false,
        symbolSize: 5,
        data: points.map((item) => item.value),
        itemStyle: { color: PRESET.purple },
        lineStyle: { width: 2, color: PRESET.purple },
      },
    ],
  };
  return (
    <PanelCard
      title="报警时段分析"
      icon={<LineChartOutlined />}
      iconColor={PANEL_ICON.alarmTrend}
      hint={hints.alarmTrend}
      titlePrefix={bucketControl}
    >
      <Chart
        option={option}
        /* 与同排的条形图同高：卡片不会在折线图下面留出一块空白 */
        height={304}
        onElementClick={({ dataIndex }) => {
          const point = dataIndex === undefined ? undefined : points[dataIndex];
          if (!point) return;
          drilldown?.open({
            kind: 'alarm',
            title: `报警时段分析 · ${rangeText(point)}`,
            alarm: { dateRange: [point.from, point.to] },
          });
        }}
      />
    </PanelCard>
  );
};

/**
 * 报警类型与处置闭环：柱（未消警 / 已消警堆叠）+ 折线（闭环率）——**横向**。
 *
 * 口径用词与人员定位看板一致：叫「消警」不叫「销号」——两套看板说的是同一件事，
 * 换个页面换一种叫法，读的人会以为是两个字段。
 *
 * 横过来之后：类目名平铺在左侧（原来要斜着写 90°），行距 32、条宽 16 与其它条形图一致；
 * 闭环率是百分比、条数是条数，两个量纲各占一条横轴——条数在下方、百分比在上方，
 * 折线点落在上轴对应的位置上，读法和原来一样。
 */
export const AlarmClosurePanel: FC<{ data: DashboardData }> = ({ data }) => {
  const axis = useAxis();
  const { token } = theme.useToken();
  const drilldown = useDrilldown();
  const allRows = sortRowsDesc(
    data.alarmClosure,
    (row) => row.unclosed + row.closed,
    (row) => row.name,
  );
  const rows = allRows.filter((row) => row.unclosed + row.closed > 0);
  const zeroCount = allRows.length - rows.length;
  /*
    顶部那条百分比轴（轴名 + 刻度）要占位置：上下给它留够，画布再高出 20px，
    这样七行的行距仍然是 32px（与其它条形图一致），不会挤成 28。
  */
  const layout = barChartLayout(rows.length, 324, { align: 'start' });
  const grid = {
    ...layout.grid,
    /*
      顶部百分比轴固定占 40px；有效行从顶部开始按 32px 排，剩余空间全部留在底部。
      这样只有一两类报警时不会漂在卡片中央。
    */
    top: 40,
    bottom: Math.max(16, layout.height - rows.length * BAR_ROW_HEIGHT - 40),
  };
  const legend = [
    { name: '未消警', color: PRESET.orange },
    { name: '已消警', color: PRESET.green },
    { name: '闭环率', color: PRESET.purple },
  ];
  const [hidden, setHidden] = useState<string[]>([]);
  const toggle = (name: string) =>
    setHidden((prev) =>
      prev.includes(name)
        ? prev.filter((item) => item !== name)
        : [...prev, name],
    );
  const showUnclosed = !hidden.includes('未消警');
  const showClosed = !hidden.includes('已消警');
  const showRate = !hidden.includes('闭环率');
  const visibleTotal = (row: (typeof rows)[number]) =>
    (showUnclosed ? row.unclosed : 0) + (showClosed ? row.closed : 0);
  const { max: axisMax, interval: axisInterval } = axisTicks(
    Math.max(...rows.map(visibleTotal), 1),
  );
  const option: EChartsCoreOption = {
    // 条数按「条」、闭环率按「%」：混量纲，单位按系列给
    tooltip: tooltip('条', undefined, undefined, (param) =>
      param.seriesName === '闭环率' ? '%' : '条',
    ),
    // 顶部百分比轴与左侧类目列都已手动预留空间，避免 containLabel 再次改变条形宽度
    grid: { ...grid, containLabel: false },
    xAxis: [
      // 值轴不画：读数靠右侧数值列（与人员定位的横排条形图一致）
      { type: 'value', max: axisMax, interval: axisInterval, show: false },
      {
        type: 'value',
        min: 0,
        max: 100,
        name: '%',
        position: 'top',
        ...axis,
        show: showRate,
        splitLine: { show: false },
      },
    ],
    yAxis: {
      type: 'category',
      inverse: true,
      data: rows.map((item) => item.name),
      ...axis,
      axisLabel: { ...axis.axisLabel, interval: 0 },
      axisLine: { show: false },
      axisTick: { show: false },
    },
    series: [
      ...(showUnclosed
        ? [
            {
              name: '未消警',
              type: 'bar',
              stack: 'closure',
              // 与人员定位看板一致：条形定宽 16，段再多也不会挤成一块
              barWidth: BAR_THICKNESS,
              itemStyle: { color: PRESET.orange },
              data: rows.map((item) => item.unclosed),
            },
          ]
        : []),
      ...(showClosed
        ? [
            {
              name: '已消警',
              type: 'bar',
              stack: 'closure',
              barWidth: BAR_THICKNESS,
              itemStyle: { color: PRESET.green, borderRadius: [0, 3, 3, 0] },
              data: rows.map((item) => item.closed),
            },
          ]
        : []),
      ...(showRate
        ? [
            {
              name: '闭环率',
              type: 'line',
              xAxisIndex: 1,
              // 与人员定位看板的折线统一：直线段 + 5px 圆点 + 2px 线宽
              smooth: false,
              symbolSize: 5,
              itemStyle: { color: PRESET.purple },
              lineStyle: { width: 2, color: PRESET.purple },
              data: rows.map((item) => item.rate),
            },
          ]
        : []),
      trackSeries({ count: rows.length, axisMax }),
      ...rightColumnSeries({
        axisMax,
        labels: rows.map((row) => String(visibleTotal(row))),
        color: token.colorText,
      }),
    ],
  };
  return (
    <PanelCard
      title="报警类型与处置闭环"
      icon={<CheckCircleFilled />}
      iconColor={PANEL_ICON.response}
      hint={hints.alarmClosure}
      extra={
        <ChartLegend
          items={legend}
          fontSize={12}
          hidden={hidden}
          onToggle={toggle}
        />
      }
    >
      {rows.length ? (
        <>
          <Chart
            option={option}
            height={layout.height}
            categoryHover
            columnUnit={{ text: '条', color: token.colorText }}
            onElementClick={({ name, seriesName }) => {
              if (!name) return;
              drilldown?.open({
                kind: 'alarm',
                title: `报警类型与处置闭环 · ${name}${
                  seriesName && seriesName !== '闭环率'
                    ? ` · ${seriesName}`
                    : ''
                }`,
                alarm: {
                  alarmTypes: [name as AlarmType],
                  statuses:
                    seriesName === '已消警'
                      ? ['已消警']
                      : seriesName === '未消警'
                        ? [
                            '待确认未消警',
                            '待处理未消警',
                            '已处理未消警',
                            '已忽略未消警',
                          ]
                        : undefined,
                },
              });
            }}
          />
          <ZeroCategoryNote count={zeroCount} />
        </>
      ) : (
        <PanelEmpty description="当前筛选范围暂无报警数据" />
      )}
    </PanelCard>
  );
};

/** 作业违规报警分析：按作业区域分组、按报警优先级堆叠的 Top 横向条形图 */
export const ViolationPanel: FC<{ data: DashboardData }> = ({ data }) => {
  const axis = useAxis();
  const { token } = theme.useToken();
  const drilldown = useDrilldown();
  // 行距 32、条宽 16 与其它条形图一致（行数少就把高度收回来）
  /*
    与同排的「报警类型与处置闭环」同高（那一张顶上还压着一条百分比轴，
    baseHeight 里也已经把那条轴的轴带算进去，见 AlarmClosurePanel）。
    「条」进画布（columnUnitInline），所以基准高度与网格都按 unitInline 算。
  */
  const baseHeight = barChartLayout(data.violationRank.length, 324, {
    unitInline: true,
    align: 'start',
  }).height;
  const [hidden, setHidden] = useState<string[]>([]);
  const toggle = (name: string) =>
    setHidden((prev) =>
      prev.includes(name)
        ? prev.filter((item) => item !== name)
        : [...prev, name],
    );
  /** 图例与系列名都用展示名（一级紧急报警…），隐藏/点击都按它匹配 */
  const series = PRIORITY_SERIES.filter(
    (item) => !hidden.includes(priorityLabel(item.value)),
  );
  /** 实时倒序：按当前还开着的那几档优先级合计排（藏掉「三级一般报警」就按前两档排） */
  const rows = sortRowsDesc(
    data.violationRank,
    (row) => series.reduce((acc, item) => acc + row[item.key], 0),
    (row) => row.name,
  );
  const legend = PRIORITY_SERIES.map((item) => ({
    name: priorityLabel(item.value),
    color: item.color,
  }));
  /** 右侧数值列读当前还开着的那几档优先级合计 */
  const visibleTotal = (row: (typeof rows)[number]) =>
    series.reduce((acc, item) => acc + row[item.key], 0);
  const { max: axisMax, interval: axisInterval } = axisTicks(
    Math.max(...rows.map(visibleTotal), 1),
  );
  /** 画布实际高度由卡片决定（stretch），网格按当下高度现算 */
  const option = (chartHeight: number): EChartsCoreOption => ({
    tooltip: tooltip('条'),
    grid: {
      ...barChartLayout(rows.length, chartHeight, {
        unitInline: true,
        align: 'start',
      }).grid,
      containLabel: false,
    },
    xAxis: { type: 'value', max: axisMax, interval: axisInterval, show: false },
    yAxis: {
      type: 'category',
      inverse: true,
      data: rows.map((item) => item.name),
      ...axis,
      axisLabel: { ...axis.axisLabel, interval: 0 },
      axisLine: { show: false },
      axisTick: { show: false },
    },
    series: [
      ...series.map((item, index) => ({
        name: priorityLabel(item.value),
        type: 'bar',
        stack: 'priority',
        barWidth: BAR_THICKNESS,
        itemStyle: {
          // 颜色按优先级自己带：关掉一档时剩下的档不会顺位换成别人的颜色
          color: item.color,
          ...(index === series.length - 1
            ? { borderRadius: [0, 3, 3, 0] }
            : {}),
        },
        data: rows.map((row) => row[item.key]),
      })),
      trackSeries({ count: rows.length, axisMax }),
      ...rightColumnSeries({
        axisMax,
        labels: rows.map((row) => String(visibleTotal(row))),
        color: token.colorText,
      }),
    ],
  });
  return (
    <PanelCard
      title="作业违规报警分析"
      icon={<ApartmentOutlined />}
      iconColor={PANEL_ICON.hotspot}
      hint={hints.violation}
      extra={
        <ChartLegend
          items={legend}
          fontSize={12}
          hidden={hidden}
          onToggle={toggle}
        />
      }
    >
      {rows.length ? (
        <Chart
          option={option}
          height={baseHeight}
          // 画布跟着卡片长高：行区域连同单位在画布里垂直居中
          stretch
          categoryHover
          columnUnit={{ text: '条', color: token.colorText }}
          // 「条」进画布，跟各行一起居中（与「厂区作业总数」同一套）
          columnUnitInline
          onElementClick={({ name, seriesName }) => {
            if (!name) return;
            // 图例/系列名是展示名，下钻条件要换回数据取值
            const picked = PRIORITY_SERIES.find(
              (item) => priorityLabel(item.value) === seriesName,
            );
            drilldown?.open({
              kind: 'alarm',
              title: `作业违规报警分析 · ${name}${
                seriesName ? ` · ${seriesName}` : ''
              }`,
              alarm: {
                areas: [name],
                priorities: picked ? [picked.value] : undefined,
              },
            });
          }}
        />
      ) : (
        <PanelEmpty description="当前筛选范围暂无违规报警" />
      )}
    </PanelCard>
  );
};
