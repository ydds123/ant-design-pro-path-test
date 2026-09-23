/**
 * 人员定位数据看板 —— 11 个模块面板
 *
 * 约定：每个面板只接收「聚合层算好的结果」，组件内部不做任何取数、
 * 求和或换算。页面里出现的每个数字都能在 aggregate.ts 里找到出处。
 *
 * 图表实现：Apache ECharts（按需引入，见 ./chart.tsx）。
 * 这里只负责把聚合结果映射成 ECharts option，不产生任何新数字。
 *
 * 配色与形态对齐原型图：
 *   - 单系列条形统一用色板主蓝 + 浅灰底轨，不用「每类一色」
 *   - 右对齐的数值列用「零尺寸散点 + 标签」实现固定列，而不是跟着条形末端跑
 */

import {
  AlertFilled,
  AppstoreFilled,
  BellFilled,
  BoxPlotFilled,
  CheckCircleFilled,
  ClockCircleFilled,
  ContactsFilled,
  EnvironmentFilled,
  FireFilled,
  FundFilled,
  IdcardFilled,
  PlusCircleFilled,
  SafetyCertificateFilled,
  ThunderboltFilled,
  TruckFilled,
} from '@ant-design/icons';
import { Typography, theme } from 'antd';
import { type FC, type ReactNode, useState } from 'react';
import {
  BATTERY_LEVELS,
  GATHER_LEVELS,
  notClearedStates,
  PENDING_STATES,
  type TrendBucket,
} from './aggregate';
import type { EChartsCoreOption } from './chart';
import { Chart, RIGHT_COLUMN_LABEL_GAP, truncateCategoryLabel } from './chart';
import {
  ChartLegend,
  MetricStat,
  PanelCard,
  type PanelHintContent,
} from './components';
import { useDrilldown } from './drilldown';
import {
  CHART,
  mixOn,
  PANEL_ICON,
  PRESET,
  RANK_BADGE,
  STAGE_RAMP,
  tagTextColor,
} from './palette';
import type {
  AlarmMetrics,
  BatteryBreakdown,
  DashboardConfig,
  GatherAreaItem,
  GatherTrendPoint,
  OnlineStats,
  RatioItem,
  ResponseEfficiencyItem,
  StackBreakdown,
  TrendPoint,
} from './types';

/** 图表统一高度，保证同一行的卡片底部对齐 */
const CHART_HEIGHT = 248;

/** 浅灰底轨 */
const TRACK_COLOR = CHART.track;

/**
 * 手势文案，与 chart.tsx 里的实现一一对应，按「动作 | 手势」两列排。
 * 动作在前——先看能得到什么，再看怎么操作；同一个动作有多个入口并成一行，
 * 不让「平移窗口」重复出现。
 * 滚轮一律限定在滚动条上（绘图区里滚轮归页面），所以手势列都带了这个前提。
 * 跨度锁死的图（条形）不写缩放——那不是它的能力，写了等于骗人。
 */
const PAN_ACTION: [string, string] = ['平移窗口', '滚动条上滚轮、拖动滑块'];
const ZOOM_ACTION: [string, string] = ['缩放跨度', '滚动条上 Ctrl / ⌘ + 滚轮'];
const STRETCH_ACTION: [string, string] = ['拉伸窗口', '拖动滑块两端'];

/**
 * 每张图标题旁 ⓘ 里的说明，统一三段：**这张图看什么 / 怎么读 / 能做什么**。
 *
 * 「看什么」是给第一次打开看板的人写的——只说操作（平移、缩放）的话，hover 完
 * 还是不知道这张图在讲什么事；「怎么读」写口径（数字怎么来的、和谁相等），
 * 免得同一个数在两处对不上时不知道信哪个；「能做什么」把下钻和图例切换也写出来，
 * 这两条比平移缩放更常用，但光看图看不出来。
 */
const HINTS = {
  alarmType: {
    what: '眼下哪类报警积压最多',
    read: [
      '条形长度＝未消警的报警条数，从多到少排',
      '图上合计＝「未消警数」指标卡',
    ],
    actions: [['点击条形', '看这类报警的明细'], PAN_ACTION],
  },
  alarmTrend: {
    what: '每天新增多少报警、以哪类主体为主',
    read: [
      '三条线之和＝当天新增报警总数',
      '区域类：人员聚集、超员、缺员',
      '人员类：闯入、SOS、静默报警',
      '设备类：低电量报警',
    ],
    actions: [
      ['点击折线上的点', '看当天的报警明细'],
      ['点图例', '只看某一类主体'],
      ZOOM_ACTION,
      STRETCH_ACTION,
    ],
  },
  areaPopulation: {
    what: '此刻各区域有多少人、都是谁',
    read: [
      '条形总长＝该区域的在线人数',
      '颜色＝内部员工／承包商／访客·物流司机',
    ],
    actions: [
      ['点击条形', '看该区域的人员明细'],
      ['点图例', '隐藏某一类，右侧数字同步变'],
      PAN_ACTION,
    ],
  },
  battery: {
    what: '哪个部门的定位卡快没电了、有多少人的卡要换',
    read: [
      '条形总长＝该部门此刻的在线人数，按人数从多到少排',
      '颜色＝电量档：低 ＜30%／中 30%~69%／高 ≥70%',
      '只统计在线人员，与「区域人数统计」同一张快照、同一批人',
      '条形右端的红段越长＝这个部门要做换卡/充电的人越多',
    ],
    actions: [
      ['点击条形', '看该部门的人员明细（带着这一档电量）'],
      ['点图例', '只看某一档，右侧数字同步变'],
      PAN_ACTION,
    ],
  },
  hotspot: {
    what: '哪个区域报警最多、报警以什么为主',
    read: ['条形按报警数从多到少排', '颜色＝区域类／人员类／设备类'],
    actions: [
      ['点击条形', '看该区域的报警明细'],
      ['点图例', '隐藏某一类，右侧数字同步变'],
      PAN_ACTION,
    ],
  },
  gatherTrend: {
    what: '每天的人员聚集报警走势，分三档预警',
    read: [
      '等级依据 AQ 3064.3-2025，按同一特定区域内的聚集人数分档',
      '黄色 3 人｜橙色 4~6 人｜红色 7 人及以上（即超过 6 人）',
      '三条线各数各的档，加起来＝当天聚集报警条数',
    ],
    actions: [
      ['点击折线上的点', '看当天的聚集明细'],
      ['点图例', '只看某一档'],
      ZOOM_ACTION,
      STRETCH_ACTION,
    ],
  },
  gatherArea: {
    what: '哪些区域发生过人员聚集、严重程度如何',
    read: ['条形按聚集报警数从多到少排', '颜色＝红／橙／黄三档预警'],
    actions: [
      ['点击条形', '看该区域的聚集明细'],
      ['点图例', '只看某一档'],
      PAN_ACTION,
    ],
  },
  closedLoop: {
    what: '这些报警现在走到哪一步了',
    read: [
      '一片＝一个状态：待确认未消警 → 待处理未消警 → 已处理未消警 → 已忽略未消警 → 已消警',
      '前四片都还没消警，只是卡在不同环节；只有「已消警」是收口的',
      '百分比＝占区间内报警总数的比例',
      '最大的一片就是当前的积压',
    ],
    actions: [['点击扇区', '看该状态的报警明细']],
  },
  response: {
    what: '各类报警处置得快不快',
    read: [
      '每根柱＝该类报警在该阶段的平均用时（分钟）',
      '确认时长：报警 → 确认',
      '处理／忽略时长：确认 → 处理完成',
      '消警时长：处理／忽略 → 自动消警',
      '三段各自统计样本、互不填补：没处理过的记录没有消警那段，图上不画柱',
    ],
    actions: [
      ['点击柱子', '看该类报警的明细'],
      ['点图例', '只看某一阶段'],
      PAN_ACTION,
    ],
  },
  online: {
    what: '此刻厂区里有多少人、人员构成',
    read: ['数字是最近一次人员快照的在线人数，不是区间累计'],
    actions: [['点击卡片', '看这类人员的明细']],
  },
  alarmMetric: {
    what: '区间内的报警总量、当天新增和当前积压',
    read: [
      '报警总数／待处理数／未消警数按统计区间统计',
      '今日新增只数服务器当天',
      '「待处理数」＝待确认未消警＋待处理未消警：还没人确认的也算没处理完',
      '「未消警数」＝报警状态里除「已消警」之外的四片',
    ],
    actions: [['点击卡片', '看对应条件的报警明细']],
  },
} satisfies Record<string, PanelHintContent>;

/** 堆叠条最外端的圆角，与「报警类型分析」单条的右端（3px）对齐 */
const STACK_END_RADIUS: [number, number, number, number] = [0, 3, 3, 0];

/**
 * 右侧数值列的合计，只统计图例里还开着的那些人员类型。
 * 条形长度按可见段求和（ECharts 原生的隐藏语义），数字必须跟着走——
 * 否则条变短了、旁边的数还是完整合计，两边对不上。
 */
function visibleTotal(
  /** 这一行的段：StackBreakdown 取 byType、BatteryBreakdown 取 byLevel */
  values: { code: string; value: number }[],
  /** 堆叠段的清单：人数统计传身份，高频报警传报警主体，电量图传三档电量 */
  segments: readonly { code: string; name: string }[],
  hidden: string[],
) {
  return segments.reduce(
    (sum, type) =>
      hidden.includes(type.name)
        ? sum
        : sum + (values.find((x) => x.code === type.code)?.value ?? 0),
    0,
  );
}

/**
 * 给堆叠条按行算出「整摞最外侧的那一段」，只给这一段加圆角。
 * 必须按行算：末尾系列为 0、或被图例关掉时，圆角要顺延到前一段，
 * 否则同一张图里会出现有的行是圆头、有的行是方头。
 */
function stackedBarData(matrix: number[][], names: string[], hidden: string[]) {
  const shown = names.map((name) => !hidden.includes(name));
  const lastOfRow = (matrix[0] ?? []).map((_, row) => {
    for (let s = matrix.length - 1; s >= 0; s -= 1) {
      if (shown[s] && (matrix[s][row] ?? 0) > 0) return s;
    }
    return -1;
  });
  return matrix.map((values, s) =>
    values.map((value, row) =>
      value > 0 && lastOfRow[row] === s
        ? { value, itemStyle: { borderRadius: STACK_END_RADIUS } }
        : value,
    ),
  );
}

type TooltipParam = {
  axisValueLabel?: string;
  color?: unknown;
  dataIndex?: number;
  name?: string;
  percent?: number;
  seriesName?: string;
  value?: unknown;
};

const TOOLTIP_TEXT_COLOR = '#1D2129';
/**
 * tooltip 里紧跟数值的单位/百分比。原来沿用调色板灰 #86909C，但它落在
 * tooltip 的白底行上只有 3.24:1；#6B7280 对白底 ≈4.87:1，既过线又比主文字浅。
 */
const TOOLTIP_META_COLOR = '#6B7280';

function escapeTooltipText(value: unknown): string {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (char) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[char] ?? char,
  );
}

function tooltipValue(value: unknown): string {
  const scalar = Array.isArray(value) ? value[value.length - 1] : value;
  return typeof scalar === 'number'
    ? scalar.toLocaleString('zh-CN', { maximumFractionDigits: 2 })
    : String(scalar ?? '—');
}

function tooltipSwatchColor(value: unknown): string {
  if (typeof value !== 'string') return CHART.bar;
  return /^(#[\da-f]{3,8}|rgba?\([\d\s.,%]+\)|[a-z]+)$/i.test(value)
    ? value
    : CHART.bar;
}

/** 与设计稿一致的玻璃质感 Tooltip：标题 + 独立数据行 + 右侧单位。 */
function chartTooltip(opts: {
  trigger: 'axis' | 'item';
  axisPointer?: 'line' | 'shadow';
  fallbackLabel?: string;
  ratioDetails?: boolean;
  marker?: 'line' | 'circle';
  suffix: string | ((param: TooltipParam) => string);
  /**
   * 自定义标题。分桶后的趋势图要用它：轴上的类目名只是桶的起始日，
   * 而「周 / 月」该写成区间（08-31 ~ 09-06），否则看不出这根点覆盖了多久。
   */
  titleOf?: (params: TooltipParam[]) => string | undefined;
}) {
  return {
    trigger: opts.trigger,
    // 只认鼠标移动：ECharts 默认是 'mousemove|click'，点一下图表会把提示框「钉住」，
    // 指针离开后它还挂在图上（实测点过五个图就同时挂着五个提示框）。看板里读数靠扫视，
    // 不需要「点住不放」这个语义。
    triggerOn: 'mousemove' as const,
    confine: true,
    renderMode: 'html' as const,
    padding: 9.6,
    backgroundColor: 'transparent',
    borderWidth: 0,
    textStyle: { color: TOOLTIP_TEXT_COLOR, fontSize: 12.8 },
    transitionDuration: 0,
    // showDelay 必须保持 0：ECharts 里它包住的是「每一次」显示与移动，不只是首次出现——
    // 非 0 时提示框会永远比指针慢一拍，快速移动还会不断清掉定时器重排，手感就是卡。
    // 实测 showDelay:100 时从第一行跳到第五行，瞬间采样仍是第一行的内容，+200ms 才更新。
    showDelay: 0,
    extraCssText:
      /**
       * 玻璃质感：底色压到 60–68% 半透 + backdrop 模糊。
       *
       * 模糊不是装饰——底色降下来之后没有它，背后的柱子会直接穿过文字，读数会糊；
       * 有了它，透过来的颜色被抹平，文字仍然干净。代价是每帧要重绘一小块模糊区域，
       * 提示框面积只有一两百像素、又是跟着指针动的唯一元素，这点开销可以接受
       * （早先为了省它把底色写到 92% 不透明，结果和设计稿对不上，就是这次修的）。
       */
      'box-sizing:border-box;min-width:96px;border-radius:9.6px;' +
      'background:linear-gradient(135deg,rgba(255,255,255,.68),rgba(255,255,255,.6));' +
      'backdrop-filter:blur(12px) saturate(1.08);-webkit-backdrop-filter:blur(12px) saturate(1.08);' +
      'box-shadow:0 1.6px 3.2px rgba(29,33,41,.04),0 4.8px 12.8px rgba(29,33,41,.08),inset 0 0 0 .8px rgba(255,255,255,.95);' +
      'pointer-events:none;',
    ...(opts.trigger === 'axis'
      ? {
          axisPointer: {
            type: opts.axisPointer ?? 'shadow',
            shadowStyle: { color: CHART.hoverBand },
          },
        }
      : {}),
    formatter: (input: TooltipParam | TooltipParam[]) => {
      const items = Array.isArray(input) ? input : [input];
      const params = (
        opts.ratioDetails
          ? items.flatMap((param) => [
              { ...param, seriesName: '占比', value: param.percent },
              { ...param, seriesName: '数量' },
            ])
          : items
      ).filter((param) => param.value !== null && param.value !== undefined);
      if (params.length === 0) return '';

      const title =
        opts.titleOf?.(params) ??
        params[0].axisValueLabel ??
        params[0].name ??
        opts.fallbackLabel ??
        '';
      const rows = params
        .map((param) => {
          const seriesName = /^series\d+$/.test(param.seriesName ?? '')
            ? ''
            : param.seriesName;
          const label = (
            seriesName ||
            opts.fallbackLabel ||
            param.name ||
            ''
          ).replace(/[（(](?:次|分钟|起|人)[）)]$/, '');
          const suffix =
            typeof opts.suffix === 'function'
              ? opts.suffix(param)
              : opts.suffix;
          const color = tooltipSwatchColor(param.color);
          // 用 flex 而不是 grid + subgrid：这段 HTML 每次提示框更新都会重建，
          // subgrid 会让每个数据行都参与父网格的布局计算，是这块最贵的一笔开销。
          return `<div style="display:flex;align-items:center;gap:6.4px;min-height:35.2px;margin:0 -12.8px;padding:0 12.8px;border-radius:9.6px;background:#fff;box-shadow:4.8px 0 16px rgba(34,87,188,.1);">
            <span style="width:${opts.marker === 'line' ? '12.8px' : '8px'};height:${opts.marker === 'line' ? '2.4px' : '8px'};border-radius:${opts.marker === 'line' ? '0' : '50%'};background:${color};"></span>
            <span style="color:${TOOLTIP_TEXT_COLOR};">${escapeTooltipText(label)}</span>
            <span style="flex:1 1 auto;min-width:6.4px;"></span>
            <span style="text-align:right;font-weight:600;color:${TOOLTIP_TEXT_COLOR};font-variant-numeric:tabular-nums;">${escapeTooltipText(tooltipValue(param.value))}</span>
            <span style="padding-left:3.2px;color:${TOOLTIP_META_COLOR};">${escapeTooltipText(suffix)}</span>
          </div>`;
        })
        .join('');

      return `<div style="font-family:inherit;font-size:12.8px;font-weight:400;line-height:19.2px;white-space:nowrap;">
        <div style="height:19.2px;margin:3.2px 0 9.6px;padding-left:8px;font-weight:600;color:${TOOLTIP_TEXT_COLOR};">${escapeTooltipText(title)}</div>
        <div style="display:flex;flex-direction:column;gap:6.4px;padding:0 12.8px;">${rows}</div>
      </div>`;
    },
  };
}

/** 把最大值向上取到一个「整」刻度，用于底轨长度与右侧数值列的定位 */
function niceCeil(max: number): number {
  if (max <= 0) return 10;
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

/**
 * 间隔只允许取 1/2/5×10ⁿ（含 25、250 这类），保证刻度线和标签都是「整数好读」的。
 * 按数量级生成到百万级，避免写死的列表到大数据量时被截断、退回几十段。
 */
const AXIS_INTERVALS = (() => {
  const out: number[] = [];
  for (let exp = 0; exp <= 6; exp++) {
    out.push(10 ** exp, 2 * 10 ** exp, 5 * 10 ** exp, 2.5 * 10 ** exp);
  }
  return out.filter(Number.isInteger).sort((a, b) => a - b);
})();

/**
 * 轴刻度：**间隔一定整除最大值**。
 *
 * 不这么做会怎样：以前只给 `max`（niceCeil 把 225 抬到 250），间隔交给 ECharts
 * 自己挑，它挑了 30 —— 有标签的刻度停在 240，240 到轴末端 250 不够一格，
 * ECharts 就在轴末端补了最后一条 splitLine。那条线离 240 只有 10 个单位（≈11px）
 * 而且没有刻度标签，看上去就是「最右侧两根线贴在一起」。数据一变（最大值正好是
 * 间隔整数倍）它又会自己消失，典型的时有时无。
 *
 * 现在先定 max（沿用 niceCeil，条形长度和数值列位置都不变），再从固定档位里挑一个
 * **能整除它**的间隔，尽量落在 5 段上下（4~9 段）；挑不到才退回「先定间隔再抬 max」，
 * 无论如何都保证画出来的格子等距。
 */
function axisTicks(dataMax: number): { max: number; interval: number } {
  const top = Math.max(dataMax, 1);
  const max = niceCeil(top);
  const fits = AXIS_INTERVALS.filter(
    (interval) =>
      max % interval === 0 && max / interval >= 4 && max / interval <= 9,
  );
  if (fits.length) {
    // 段数最接近 5 的优先（同段数取更细的间隔）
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
 * 横向条形图的右侧预留宽度：数值列（每行的合计）就长在这条留白里。
 *
 * 只是 grid 的声明值——ECharts 的 containLabel 会按值轴刻度文字宽度把绘图区往里收，
 * 实际绘图区比它窄十几像素。所以数值列上方的**单位**不按这个数定位，
 * 而是由 Chart 用 `convertToPixel` 量出来（见 chart.tsx 的 columnUnit）。
 */
const RIGHT_COLUMN_WIDTH = 62;

/**
 * 满量程的浅灰底轨：**独立系列**，不进图例、也不跟着图例隐藏。
 *
 * 它原来是数据系列的 `showBackground: true`，于是图例把系列全部关掉时底轨也一起没了
 * （实测「高频报警分析」27 条 → 0 条、「聚集区域分析」21 条 → 0 条）。可底轨是这把
 * 尺子的刻度底——跟哪条系列开着没关系；而且「图例全关」本身也是一种空态，
 * 这个看板的空态口径是**图还在、只是没有数据**（见文件顶部注释），底轨留着才对。
 *
 * 两个细节：
 *   · `barGap: '-100%'` 让它压在柱子上，不额外占一个槽位——柱子的粗细与位置保持原样；
 *   · `z: -1` 画在柱子下面；**故意不 silent**：点条形之外那段底轨，下钻结果与点条形相同。
 */
function trackSeries(opts: { count: number; axisMax: number }) {
  return {
    type: 'bar',
    barWidth: 16,
    barGap: '-100%',
    z: -1,
    tooltip: { show: false },
    itemStyle: { color: TRACK_COLOR, borderRadius: 3 },
    data: Array.from({ length: opts.count }, () => opts.axisMax),
  };
}

/**
 * 右侧固定数值列：零尺寸散点 + 标签。
 * 用散点而不是条形自身的 label，是为了让数值落在同一列上——
 * 否则短条形的数字会贴着条形末端，各行参差不齐。
 *
 * 这是**数据**（每行一个合计），所以按行给点、跟着行一起滚：窗口一挪，数字跟着自己的行走。
 *
 * 两条走不通的路都试过，别再回去：① 单独开一条表头带（grid.top 提到 26），
 * 图上白空一块，一眼看出是硬塞的；② 把点放到类目带之外（y = -0.75），
 * 散点落在轴范围外会被直接裁掉，一个字都不画。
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
        // 调用方传的是 token.colorText（≈16:1）；这里原先硬写 PRESET.gray（3.24:1），
        // 把右侧数值列压成了全页最淡的一批字。色值由调用方决定，helper 不覆盖。
        color: opts.color,
        formatter: (p: { dataIndex: number }) => opts.labels[p.dataIndex] ?? '',
      },
    },
  ];
}

/**
 * 面板标题栏用的**相对周期**标签。
 * 原先 7 个面板各印一遍完整绝对区间（与筛选条重复 7 次），
 * 改成「当日 / 本周 / 本月 / 本年 / 近 N 天」这种相对说法：既有上下文，又不冗余。
 *
 * 自然周期的判定靠**起点相等于哪个自然边界**：本月 1 日、本年 1 月 1 日、本周一
 * （周一起算）。先判年再判月——1 月 1 日同时满足两个条件，写反了会把本年说成本月。
 *
 * 用 UTC 零点构造再比较，跟图里其它日期计算一致：本地时区会把 '2026-09-22'
 * 解析成前一天 16:00，差一天就会把「本周」判成「近 N 天」。
 */
const periodText = (range: [string, string]) => {
  const [from, to] = range;
  if (from === to) return '当日';
  const end = new Date(`${to}T00:00:00Z`);
  const startOfYear = `${to.slice(0, 4)}-01-01`;
  const startOfMonth = `${to.slice(0, 7)}-01`;
  // 周一起算：getUTCDay() 周日是 0，(day + 6) % 7 才是「距本周一几天」
  const startOfWeek = new Date(
    end.getTime() - ((end.getUTCDay() + 6) % 7) * 86_400_000,
  )
    .toISOString()
    .slice(0, 10);
  if (from === startOfYear) return '本年';
  if (from === startOfMonth) return '本月';
  if (from === startOfWeek) return '本周';
  const days =
    Math.round(
      (end.getTime() - new Date(`${from}T00:00:00Z`).getTime()) / 86_400_000,
    ) + 1;
  return `近 ${days} 天`;
};

/**
 * 卡面的时间显示到分。数据里的时间戳带秒（2026-09-22 14:28:36），
 * 但「数据更新时间」只需要到分——秒既没人读，又让这行看起来像机器日志。
 */
const toMinute = (value: string) => value.replace('T', ' ').slice(0, 16);

/**
 * 趋势轴上的类目文案。
 *
 *   天 / 周桶 → 日期（'09-21'）：一根点代表一天或一周，报起始日最省字；
 *   月桶 → '9月'：跨年区间里两个「9月」会分不清，这时带上年份（'2026-09'）。
 *
 * 类目名只用于显示；下钻用的真实区间由 `drillRanges` 另带（见 chart.tsx）。
 */
const trendAxisLabels = (
  data: { date: string }[],
  bucket: TrendBucket,
): string[] => {
  if (bucket !== 'month') return data.map((p) => p.date.slice(5));
  const years = new Set(data.map((p) => p.date.slice(0, 4)));
  return data.map((p) =>
    years.size > 1 ? p.date.slice(0, 7) : `${Number(p.date.slice(5, 7))}月`,
  );
};

/** 分桶后的时间文案：天桶是单日，周/月桶是区间（08-31 ~ 09-06） */
const bucketRangeText = (from: string, to: string) =>
  from === to ? from : `${from} ~ ${to}`;

/**
 * 空态的统一口径：**照常画，只是值为 0**，不换成「无数据」占位图。
 *
 * 之前两套策略并存：趋势图（日期轴永远有点）画成一条贴 0 的平线，其余卡片在
 * 「总数 == 0」时换成占位图。同一屏里一半卡片是空图、一半是占位图，看起来像坏了，
 * 用户也看不出那张图本来在比什么。现在统一成：
 *   · 有固定域的图（日期 / 报警类型 / 区域 / 闭环 5 片）→ 域照旧给全，值都是 0；
 *   · 饼图这类画不出 0 片的 → 图还在，只是不画扇区、不标 0%。
 * 这样筛选一变也不会整块塌成插画，卡片的尺寸与结构始终一致。
 * KPI 卡片不适用这一条：那里的 0 本身就是结论。
 */
/**
 * 图表坐标轴 / 图例 / 右侧数值列的统一文字色。
 * 用 colorTextSecondary（α=0.65，对白底 ≈7:1）而不是 colorTextTertiary
 * （α=0.45，只有 3.5:1）——轴标签是 11-12px 小字，需要 4.5:1。
 */
const useChartAxis = () => {
  const { token } = theme.useToken();
  return {
    labelColor: token.colorTextSecondary,
    axisLineColor: token.colorSplit,
    splitLineColor: token.colorSplit,
  };
};

/**
 * 卡片头部图例的显隐状态。
 *
 * 图例已经搬到卡片头部（DOM），但「点一下隐藏某条系列」仍然交给 ECharts：
 * option.legend 用 `show: false` 关掉画布里的那一条，只保留 selected 状态，
 * 于是点击行为、堆叠重算、tooltip 联动都和原来的画布图例一致。
 */
function useSeriesVisibility(names: string[]) {
  const [hidden, setHidden] = useState<string[]>([]);
  const toggle = (name: string) =>
    setHidden((prev) =>
      prev.includes(name)
        ? prev.filter((item) => item !== name)
        : [...prev, name],
    );
  return {
    hiddenSeries: hidden,
    toggleSeries: toggle,
    legendOption: {
      show: false,
      selected: Object.fromEntries(
        names.map((name) => [name, !hidden.includes(name)]),
      ),
    },
  };
}

/**
 * y 轴类目名前的「1 2 3」名次徽标（与 DOM 侧 RankBadge 同款：同色淡底 + 同色深字）。
 *
 * 用 ECharts 的 rich 文本画，不在图表外叠一层 DOM：叠 DOM 得自己算每个类目带的中心 y，
 * 轴标签宽度或行数一变就对不齐；rich 文本本身就是轴标签的一部分，天然对齐。
 * 徽标底色用 mixOn 在 JS 里混好——zrender 的颜色解析不认 CSS 的 color-mix()。
 *
 * 注意：徽标会给轴标签额外占约 22px，`containLabel: true` 会把这部分从绘图区扣掉。
 *
 * 名称段要给定宽：ECharts 的 y 轴标签是**整块右对齐**的，名称宽度不一，
 * 徽标就会左右错开（生产区 vs 公用设施区 差 28px），和 DOM 侧 RankList 的对齐对不上。
 * 定宽后整块宽度恒定，徽标自然排成一列。
 *
 * 两段的 `align` 都必须是 `left`。zrender 的富文本按「行」分组排布：
 * 从左往右先吃掉所有 align 为 left 的段，再从右往左吃掉 align 为 right 的段，
 * 剩下的段一律**按居中**摆放。徽标原本写 `align: 'center'`，于是整行都掉进中间组，
 * 名称的 left 永远不生效（实测名称跟着字数左右漂移）。改成 left 后徽标进左侧组，
 * 名称才能真的左对齐；徽标数字靠 padding 在 17px 底框里视觉居中
 * （`width` 是文字盒宽，`padding` 会加进 `token.width`，所以 12 + 5 = 17）。
 *
 * 名次按**类目名**查，不用 formatter 的 index：开启数据窗口后 ECharts 只把「当前可见的
 * 类目」交给 formatter，index 会从 0 重新开始——实测把高频报警的滑块往下拖，行变成
 * 办公区/装卸区/…，徽标却仍是 1/2/3。传全量有序名单进来查表，名次与前三名配色
 * 都锁在全局名次上。
 */
// 名称段固定四个汉字宽（14px 字号），更长的名字由 truncateCategoryLabel 截断
const RANK_AXIS_NAME_WIDTH = 56;
// 徽标底框 17px，数字约 7px 宽，左侧留 5px 让数字落在框中间
const RANK_BADGE_TEXT_WIDTH = 12;
const RANK_BADGE_TEXT_PAD_LEFT = 5;

function rankAxisLabel(
  labelColor: string,
  bgContainer: string,
  names: string[],
) {
  const rankOf = new Map(names.map((name, index) => [name, index + 1]));
  const rich: Record<string, Record<string, unknown>> = {
    n: {
      fontSize: 14,
      fontWeight: 400,
      color: labelColor,
      padding: [0, 0, 0, 5],
      width: RANK_AXIS_NAME_WIDTH,
      align: 'left',
    },
  };
  for (let i = 0; i < names.length; i += 1) {
    const isTop = i < RANK_BADGE.length;
    rich[`b${i}`] = {
      width: RANK_BADGE_TEXT_WIDTH,
      height: 17,
      lineHeight: 17,
      align: 'left',
      padding: [0, 0, 0, RANK_BADGE_TEXT_PAD_LEFT],
      borderRadius: 4,
      fontSize: 11,
      fontWeight: 600,
      // 名次徽标同理：原色当字色在 14% 同色底上只有 ~1.7:1，压到 55% 才读得出来
      color: isTop ? tagTextColor(RANK_BADGE[i]) : labelColor,
      backgroundColor: isTop
        ? mixOn(bgContainer, RANK_BADGE[i], 0.14)
        : mixOn(bgContainer, '#000000', 0.04),
    };
  }
  return {
    color: labelColor,
    formatter: (name: string) => {
      const rank = rankOf.get(name);
      return rank
        ? `{b${rank - 1}|${rank}}{n|${truncateCategoryLabel(name, 14)}}`
        : name;
    },
    rich,
  };
}

// ---------------------------------------------------------------------------
// 模块 1：厂区在线人数（指标卡片组）
// ---------------------------------------------------------------------------

/**
 * 人员类型图标。
 *
 * 键是 config.identities 的 `code`——这份数据里 code 就是中文名（见 data/dashboard-config.json），
 * **不是** internal / contractor 这类英文键：按英文键取会全部落到兜底分支，
 * 三张卡就都是一个图标（之前就是这个毛病）。
 * 换数据时如果身份编码变了，同步改这张表；认不出来的身份退回通用「人员」图标。
 */
const IDENTITY_ICONS: Record<string, ReactNode> = {
  内部员工: <IdcardFilled />,
  承包商人员: <SafetyCertificateFilled />,
  '访客/物流司机': <TruckFilled />,
};

export const OnlinePanel: FC<{
  online: OnlineStats;
}> = ({ online }) => {
  const total = online.total.value;
  const drilldown = useDrilldown();

  return (
    <PanelCard
      title="当前在线人数"
      icon={<ContactsFilled />}
      iconColor={PANEL_ICON.online}
      hint={HINTS.online}
      extra={
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          数据更新时间 · {toMinute(online.snapshotTime)}
        </Typography.Text>
      }
    >
      <div
        style={{
          display: 'grid',
          // 与「报警指标」用同一套列宽与间距，八张卡宽度才会一致
          gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
          gap: 12,
        }}
      >
        <MetricStat
          title="总厂区人数"
          value={total}
          color={PRESET.blue}
          icon={<ContactsFilled />}
          onClick={() =>
            drilldown?.open({
              source: 'positions',
              from: '当前在线人数 · 总厂区人数',
              patch: {},
            })
          }
        />
        {online.byIdentity.map((t) => (
          <MetricStat
            key={t.code}
            title={t.name}
            value={t.value}
            color={t.color}
            icon={IDENTITY_ICONS[t.code] ?? <ContactsFilled />}
            onClick={() =>
              drilldown?.open({
                source: 'positions',
                from: `当前在线人数 · ${t.name}`,
                patch: { identities: [t.code] },
              })
            }
          />
        ))}
      </div>
    </PanelCard>
  );
};

// ---------------------------------------------------------------------------
// 模块 2：报警指标卡组
// ---------------------------------------------------------------------------

export const AlarmMetricPanel: FC<{
  metrics: AlarmMetrics;
  range: [string, string];
  /** 服务器当天（= 数据最后一天）；「今日新增」按它下钻，与 KPI 口径一致 */
  today: string;
  config: DashboardConfig;
}> = ({ metrics, range, today, config }) => {
  const { token } = theme.useToken();
  const drilldown = useDrilldown();

  /** 暂时不展示的指标：卡片定义与聚合都留着，去掉 key 就能恢复 */
  const HIDDEN_METRIC_KEYS = new Set<string>(['lowBattery']);

  const cards = [
    {
      key: 'total',
      title: '报警总数',
      value: metrics.total.value,
      color: token.colorError,
      icon: <AlertFilled />,
      patch: {},
    },
    {
      key: 'todayNew',
      title: '今日新增',
      value: metrics.todayNew,
      color: PRESET.red,
      icon: <PlusCircleFilled />,
      // 今日新增只数服务器当天，不随区间走，所以下钻要把区间改写成那一天
      patch: { range: [today, today] as [string, string] },
    },
    {
      key: 'pending',
      title: '待处理数',
      value: metrics.pending.value,
      color: token.colorWarning,
      icon: <ClockCircleFilled />,
      // 与占比图同源：闭环 5 片里的「待确认未消警 + 待处理未消警」（见 PENDING_STATES）
      patch: { closedLoop: PENDING_STATES },
    },
    {
      key: 'toClose',
      title: '未消警数',
      value: metrics.toClose.value,
      color: token.colorPrimary,
      icon: <BellFilled />,
      /**
       * 未消警 = 报警状态里除「已消警」之外的几片（见 aggregate.notClearedStates）。
       * 下钻直接把这几片勾进「报警状态」筛选——条件在弹窗里看得见、也改得动，
       * 不再用那个没有控件的原始消警状态字段。
       */
      patch: { closedLoop: notClearedStates(config) },
    },
  ];

  return (
    <PanelCard
      title="报警指标"
      icon={<BellFilled />}
      iconColor={PANEL_ICON.alarmMetric}
      hint={HINTS.alarmMetric}
      extra={
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {/* 组里四张卡不是同一个尺度：三张按区间累计，「今日新增」只数服务器当天。
              不写清楚的话，65 会被读成「近 7 天新增」。 */}
          {periodText(range)} · 今日新增为当天
        </Typography.Text>
      }
    >
      <div
        style={{
          display: 'grid',
          // 固定四列，让四张可见指标等宽，并与左侧在线人数卡片对齐。
          gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
          gap: 12,
          alignItems: 'stretch',
        }}
      >
        {cards
          // 低电量报警暂时下线：聚合与数据都保留，确认上报规则后把这个 key 从集合里删掉即可
          .filter((c) => !HIDDEN_METRIC_KEYS.has(c.key))
          .map((c) => (
            <MetricStat
              key={c.key}
              title={c.title}
              value={c.value}
              color={c.color}
              icon={c.icon}
              onClick={() =>
                drilldown?.open({
                  source: 'alarms',
                  from: `报警指标 · ${c.title}`,
                  patch: c.patch,
                })
              }
            />
          ))}
      </div>
    </PanelCard>
  );
};

// ---------------------------------------------------------------------------
// 模块 3：报警类型分析（横向条形，统一蓝 + 灰底轨）
// ---------------------------------------------------------------------------

export const AlarmTypePanel: FC<{
  data: RatioItem[];
  config: DashboardConfig;
}> = ({ data, config }) => {
  const axis = useChartAxis();
  const { token } = theme.useToken();
  /**
   * 一条都没有时，轴照旧给全 7 类、值都是 0（空态统一口径见 emptyNode 上方注释）。
   * 聚合层会把 0 条的类型滤掉，所以这里要自己补回域，图表才不会塌成占位图。
   */
  const rows: RatioItem[] =
    data.length > 0
      ? data
      : config.alarmTypes.map((t) => ({
          key: t.code,
          name: t.name,
          value: 0,
          percent: 0,
          color: t.color,
        }));
  const { max: axisMax, interval: axisInterval } = axisTicks(
    Math.max(...rows.map((d) => d.value), 1),
  );

  const option: EChartsCoreOption = {
    // 四张横向条形图共用一套边距：上下各 12px，绘图区 224px，按 32px 一行正好 7 行。
    // 不给无 X 轴的图补等高留白——那会在图底凭空空出一条，占着位置又不承载信息。
    // top 16 而不是 26：单位用 12px 小字压在数值列上方，占的是原本就空着的上边距，
    // 不再为它单独开一条表头带（那会让图里的空间白空一块）
    grid: {
      left: 4,
      right: RIGHT_COLUMN_WIDTH,
      top: 16,
      bottom: 12,
      containLabel: true,
    },
    tooltip: chartTooltip({
      trigger: 'axis',
      axisPointer: 'shadow',
      fallbackLabel: '报警数量',
      suffix: '起',
    }),
    // 原型此图无 X 轴刻度，靠右侧数值列读数
    xAxis: { type: 'value', max: axisMax, interval: axisInterval, show: false },
    yAxis: {
      type: 'category',
      inverse: true,
      data: rows.map((d) => d.name),
      // 标签列固定按四个汉字宽截断，绘图区左边界不随最长类目名漂移
      axisLabel: {
        color: axis.labelColor,
        fontSize: 12,
        formatter: (name: string) => truncateCategoryLabel(name, 12),
      },
      axisLine: { show: false },
      axisTick: { show: false },
    },
    series: [
      {
        name: '报警数量',
        type: 'bar',
        barWidth: 16,
        itemStyle: { color: CHART.bar, borderRadius: [0, 3, 3, 0] },
        data: rows.map((d) => d.value),
      },
      // 浅灰底轨：所有行等长，长度即坐标轴满量程（独立系列，见 trackSeries）
      trackSeries({ count: rows.length, axisMax }),
      ...rightColumnSeries({
        axisMax,
        labels: rows.map((d) => String(d.value)),
        color: token.colorText,
      }),
    ],
  };

  return (
    <PanelCard
      title="报警类型分析"
      icon={<BellFilled />}
      iconColor={PANEL_ICON.alarmType}
      scope="alarmType"
      hint={HINTS.alarmType}
      // 口径与别的图不一样（只看未消警），必须写在卡面上——否则没人能从图上看出这件事
      extra={
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          仅统计未消警
        </Typography.Text>
      }
    >
      <Chart
        option={option}
        height={CHART_HEIGHT}
        categoryHover
        columnUnit={{ text: '起', color: token.colorText }}
      />
    </PanelCard>
  );
};

// ---------------------------------------------------------------------------
// 模块 4：报警新增趋势（多系列折线）
// ---------------------------------------------------------------------------

export const AlarmTrendPanel: FC<{
  data: TrendPoint[];
  config: DashboardConfig;
  /** 时间桶：天 / 周 / 月（由筛选区的统计区间自动推，或卡片头上的下拉手动指定） */
  bucket: TrendBucket;
  /** 卡片标题左侧的粒度下拉 */
  bucketControl?: ReactNode;
}> = ({ data, config, bucket, bucketControl }) => {
  const axis = useChartAxis();
  const dates = trendAxisLabels(data, bucket);

  /**
   * 三条线 = 三类报警主体（区域类 / 人员类 / 设备类）。
   * 名字和颜色都取 config，跟「高频报警分析」的堆叠段是同一套词汇、同一组颜色。
   * 主体由报警类型决定，所以三条线之和就是当天的新增报警总数——
   * 「待处理数 / 未消警数」的逐日走势不再画在这里，它们仍有指标卡和闭环饼图。
   */
  const series = config.alarmSubjects.map((s) => ({
    name: s.name,
    color: s.color,
    values: data.map((p) => p.bySubject[s.code] ?? 0),
  }));

  const { hiddenSeries, toggleSeries, legendOption } = useSeriesVisibility(
    series.map((s) => s.name),
  );
  const option: EChartsCoreOption = {
    // 图例已移到卡片头部，画布顶部不再为它留高度
    grid: { left: 4, right: 16, top: 12, bottom: 4, containLabel: true },
    tooltip: chartTooltip({
      trigger: 'axis',
      suffix: '起',
      marker: 'line',
      // 分桶后一根点代表一段时间：悬浮要读得出区间，不能只给起始日
      titleOf: (params) => {
        const point = data[params[0]?.dataIndex ?? -1];
        return point ? bucketRangeText(point.from, point.to) : undefined;
      },
    }),
    legend: legendOption,
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: dates,
      axisLabel: { color: axis.labelColor, fontSize: 11, interval: 0 },
      axisLine: { lineStyle: { color: axis.axisLineColor } },
      axisTick: { show: false, alignWithLabel: true },
    },
    yAxis: {
      type: 'value',
      /** 单位挂在可见的值轴上（横排图的值轴是隐藏的，那里挂不住，见各卡片标题） */
      name: '起',
      nameTextStyle: { color: axis.labelColor },
      // 全 0 时 max 会退到 1，ECharts 默认切 5 段 → 出现 0.2/0.4 这种刻度；
      // 报警条数是整数，「0.2 起」讲不通，钉死最小间隔为 1
      minInterval: 1,
      axisLabel: { color: axis.labelColor, fontSize: 11 },
      splitLine: { lineStyle: { type: 'dashed', color: axis.splitLineColor } },
    },
    series: series.map((s) => ({
      name: s.name,
      type: 'line',
      // 统一走直线段：与「聚集风险趋势」一致，折点的位置一眼可读，
      // 平滑曲线会把相邻两天的读数抹成一段弧，峰值看起来比实际低
      smooth: false,
      symbolSize: 5,
      data: s.values,
      itemStyle: { color: s.color },
      lineStyle: { width: 2, color: s.color },
    })),
    // 非 ECharts 键：点击下钻时按类目下标取真实区间（见 chart.tsx 的 onClick）
    drillRanges: data.map((p) => [p.from, p.to]),
  };

  return (
    <PanelCard
      title="报警新增趋势"
      icon={<FundFilled />}
      iconColor={PANEL_ICON.alarmTrend}
      scope="alarmTrend"
      hint={HINTS.alarmTrend}
      titlePrefix={bucketControl}
      extra={
        <ChartLegend
          items={series.map((s) => ({ name: s.name, color: s.color }))}
          icon="line"
          hidden={hiddenSeries}
          onToggle={toggleSeries}
        />
      }
    >
      {/* 日期轴永远有 7 个点：一条报警都没有就是贴着 0 的三条平线（空态统一口径） */}
      <Chart option={option} height={CHART_HEIGHT} categoryHover />
    </PanelCard>
  );
};

// ---------------------------------------------------------------------------
// 模块 5：区域人数统计（堆积横向条形 + 段内数字 + 右侧数值列）
// ---------------------------------------------------------------------------

export const AreaPopulationPanel: FC<{
  data: StackBreakdown[];
  config: DashboardConfig;
}> = ({ data, config }) => {
  const axis = useChartAxis();
  const { token } = theme.useToken();
  const personTypes = config.identities;
  /**
   * 没人（总数 0）的区域不画——聚合层已经把它们滤掉了（见 computeAreaPopulation）。
   * 一个人都没有时（快照不在区间内、或条件筛空了）再把分区补回域，值都是 0：
   * 空态照旧是「一排 0 长条」而不是占位图，与「高频报警分析」同一套处理。
   */
  const rows: StackBreakdown[] =
    data.length > 0
      ? data
      : config.areas.map((a) => ({
          areaId: a.code,
          areaName: a.name,
          total: 0,
          byType: [],
        }));
  const { max: axisMax, interval: axisInterval } = axisTicks(
    Math.max(...rows.map((a) => a.total), 1),
  );
  const { hiddenSeries, toggleSeries, legendOption } = useSeriesVisibility(
    personTypes.map((t) => t.name),
  );
  // 堆叠条的最外端加圆角：整摞的右侧收成圆头，和「报警类型分析」的单条一致
  const stackedData = stackedBarData(
    personTypes.map((t) =>
      rows.map(
        (area) => area.byType.find((x) => x.code === t.code)?.value ?? 0,
      ),
    ),
    personTypes.map((t) => t.name),
    hiddenSeries,
  );
  const option: EChartsCoreOption = {
    // 图例已移到卡片头部；与另外三张横向条形同边距（含 X 轴刻度也按 12px 收）
    grid: {
      left: 4,
      right: RIGHT_COLUMN_WIDTH,
      top: 16,
      bottom: 12,
      containLabel: true,
    },
    tooltip: chartTooltip({
      trigger: 'axis',
      axisPointer: 'shadow',
      suffix: '人',
    }),
    legend: legendOption,
    xAxis: {
      type: 'value',
      max: axisMax,
      // 间隔必须整除 max，否则轴末端会多出一条贴着最后一格的网格线
      interval: axisInterval,
      /**
       * 底部那排刻度数字不画：右侧数值列已经在报每一行的合计，横轴再排一遍
       * 0/50/100… 只是重复，还把绘图区压掉约 24px。
       *
       * 只关刻度文字，**保留虚线网格**（网格是读长度的基准，不能一起关）。
       * 关掉之后 `chartPresentation` 的 hasBottomAxis 会跟着变成 false，
       * 底部不再为文字留空间——绘图区自己变高，这就是「高度自适应」。
       */
      axisLabel: { show: false },
      axisLine: { show: false },
      axisTick: { show: false },
      splitLine: { lineStyle: { type: 'dashed', color: axis.splitLineColor } },
    },
    yAxis: {
      type: 'category',
      inverse: true,
      data: rows.map((a) => a.areaName),
      axisLabel: {
        color: axis.labelColor,
        fontSize: 12,
        formatter: (name: string) => truncateCategoryLabel(name, 12),
      },
      axisLine: { show: false },
      axisTick: { show: false },
    },
    series: [
      ...personTypes.map((t, index) => ({
        name: t.name,
        type: 'bar',
        stack: 'total',
        // 与另外三张横向条形统一：条厚 16px
        barWidth: 16,
        itemStyle: { color: t.color },
        data: stackedData[index],
      })),
      ...rightColumnSeries({
        axisMax,
        labels: rows.map((a) =>
          visibleTotal(a.byType, personTypes, hiddenSeries).toLocaleString(
            'en-US',
          ),
        ),
        color: token.colorText,
      }),
    ],
  };

  return (
    <PanelCard
      /**
       * 标题里不再挂「数据更新时间」。
       *
       * 同一份快照时间，「当前在线人数」卡头已经写过一次；同一排两张卡各写一遍
       * 反而让人以为是两个不同的时间。实时性诉求由那张卡承载就够了。
       * 卡头右侧继续留给图例（三格），保持同一排三张图的绘图区基线对齐。
       */
      title="区域人数统计"
      icon={<EnvironmentFilled />}
      iconColor={PANEL_ICON.areaPopulation}
      scope="areaPopulation"
      hint={HINTS.areaPopulation}
      extra={
        <ChartLegend
          items={personTypes.map((t) => ({ name: t.name, color: t.color }))}
          hidden={hiddenSeries}
          onToggle={toggleSeries}
        />
      }
    >
      {/* 区域列表本来就是全量给的：没人就是一排 0 长条（空态统一口径） */}
      <Chart
        option={option}
        height={CHART_HEIGHT}
        categoryHover
        columnUnit={{ text: '人', color: token.colorText }}
      />
    </PanelCard>
  );
};

// ---------------------------------------------------------------------------
// 模块 5b：部门电量分布（部门 × 电量档的堆叠横向条形）
//
//   与「区域人数统计」共用一副骨架（段内数字、右侧数值列、图例在卡头），
//   只有两处不同：维度换成「所属部门/单位」、堆叠段换成电量三档。
//   为什么要这张图：低电量人数指标只在顶部给了一个总数，看不出「该催哪个部门」，
//   按部门摊开之后，「谁的人快没电了」直接读条形的红段长度。
// ---------------------------------------------------------------------------

export const BatteryPanel: FC<{ data: BatteryBreakdown[] }> = ({ data }) => {
  const axis = useChartAxis();
  const { token } = theme.useToken();
  const levels = BATTERY_LEVELS;
  const { max: axisMax, interval: axisInterval } = axisTicks(
    Math.max(...data.map((a) => a.total), 1),
  );
  const { hiddenSeries, toggleSeries, legendOption } = useSeriesVisibility(
    levels.map((level) => level.name),
  );
  const stackedData = stackedBarData(
    levels.map((level) =>
      data.map(
        (row) => row.byLevel.find((x) => x.code === level.code)?.value ?? 0,
      ),
    ),
    levels.map((level) => level.name),
    hiddenSeries,
  );
  const option: EChartsCoreOption = {
    // 与「区域人数统计」同边距（含 X 轴刻度也按 12px 收），两张图的绘图区逐像素对齐
    grid: {
      left: 4,
      right: RIGHT_COLUMN_WIDTH,
      top: 16,
      bottom: 12,
      containLabel: true,
    },
    tooltip: chartTooltip({
      trigger: 'axis',
      axisPointer: 'shadow',
      suffix: '人',
    }),
    legend: legendOption,
    xAxis: {
      type: 'value',
      max: axisMax,
      interval: axisInterval,
      // 与「区域人数统计」同一处理：底部刻度数字不要，保留虚线网格（见那边的注释）
      axisLabel: { show: false },
      axisLine: { show: false },
      axisTick: { show: false },
      splitLine: { lineStyle: { type: 'dashed', color: axis.splitLineColor } },
    },
    yAxis: {
      type: 'category',
      inverse: true,
      data: data.map((row) => row.org),
      axisLabel: {
        color: axis.labelColor,
        fontSize: 12,
        // 部门名最长 12 个字（浙江镇洋发展股份有限公司），标签列统一按四字宽截断，
        // 与另外三张横向条形图的左边界对齐
        formatter: (name: string) => truncateCategoryLabel(name, 12),
      },
      axisLine: { show: false },
      axisTick: { show: false },
    },
    series: [
      ...levels.map((level, index) => ({
        name: level.name,
        type: 'bar',
        stack: 'total',
        barWidth: 16,
        itemStyle: { color: level.color },
        data: stackedData[index],
      })),
      ...rightColumnSeries({
        axisMax,
        labels: data.map((row) =>
          visibleTotal(row.byLevel, levels, hiddenSeries).toLocaleString(
            'en-US',
          ),
        ),
        color: token.colorText,
      }),
    ],
  };

  return (
    <PanelCard
      title="部门电量分布"
      icon={<ThunderboltFilled />}
      iconColor={PANEL_ICON.battery}
      scope="battery"
      hint={HINTS.battery}
      extra={
        <ChartLegend
          items={levels.map((level) => ({
            name: level.name,
            color: level.color,
          }))}
          hidden={hiddenSeries}
          onToggle={toggleSeries}
        />
      }
    >
      {/* 部门是固定列全的：筛选后这个部门没人，就是一排 0 长条（空态统一口径） */}
      <Chart
        option={option}
        height={CHART_HEIGHT}
        categoryHover
        columnUnit={{ text: '人', color: token.colorText }}
      />
    </PanelCard>
  );
};

// ---------------------------------------------------------------------------
// 模块 6：高频报警分析（以区域为维度、人员身份为堆叠段的柱状图）
//   不再单独提供「按区域」排名列表：右侧数值列就是各区域报警总数，
//   同一份数字在一张图里已经读得到，切成两个视图反而要用户自己对齐。
// ---------------------------------------------------------------------------

export const HotspotPanel: FC<{
  byAreaType: StackBreakdown[];
  config: DashboardConfig;
}> = ({ byAreaType, config }) => {
  const axis = useChartAxis();
  const { token } = theme.useToken();
  // 堆叠段 = 报警主体（区域类 / 人员类 / 设备类）：新报警表没有人员身份字段
  const personTypes = config.alarmSubjects;
  /**
   * 一条报警都没有时，区域轴照旧给全（值都是 0）——聚合层会把「总量为 0 的区域」滤掉，
   * 这里补回域，空态才不会塌成占位图（统一口径见文件上方注释）。
   */
  const rows: StackBreakdown[] =
    byAreaType.length > 0
      ? byAreaType
      : config.areas.map((a) => ({
          areaId: a.code,
          areaName: a.name,
          total: 0,
          byType: [],
        }));
  const { max: axisMax, interval: axisInterval } = axisTicks(
    Math.max(...rows.map((a) => a.total), 1),
  );
  const { hiddenSeries, toggleSeries, legendOption } = useSeriesVisibility(
    personTypes.map((t) => t.name),
  );
  // 堆叠条的最外端加圆角：整摞的右侧收成圆头，和「报警类型分析」的单条一致
  const stackedData = stackedBarData(
    personTypes.map((t) =>
      rows.map(
        (area) => area.byType.find((x) => x.code === t.code)?.value ?? 0,
      ),
    ),
    personTypes.map((t) => t.name),
    hiddenSeries,
  );

  const option: EChartsCoreOption = {
    // 与「区域人数统计 / 聚集区域分析 / 报警类型分析」同一套边距，四张绘图区等高
    grid: {
      left: 4,
      right: RIGHT_COLUMN_WIDTH,
      top: 16,
      bottom: 12,
      containLabel: true,
    },
    tooltip: chartTooltip({
      trigger: 'axis',
      axisPointer: 'shadow',
      suffix: '起',
    }),
    legend: legendOption,
    xAxis: { type: 'value', max: axisMax, interval: axisInterval, show: false },
    yAxis: {
      type: 'category',
      inverse: true,
      data: rows.map((a) => a.areaName),
      // 名次徽标：区域按报警数降序
      axisLabel: rankAxisLabel(
        axis.labelColor,
        token.colorBgContainer,
        rows.map((a) => a.areaName),
      ),
      axisLine: { show: false },
      axisTick: { show: false },
    },
    series: [
      ...personTypes.map((t, index) => ({
        name: t.name,
        type: 'bar',
        stack: 'total',
        barWidth: 16,
        itemStyle: { color: t.color },
        data: stackedData[index],
      })),
      // 灰色底轨：与「聚集区域分析 / 报警类型分析」一致，让不等的条形有同一条视觉基准
      trackSeries({ count: rows.length, axisMax }),
      ...rightColumnSeries({
        axisMax,
        labels: rows.map((a) =>
          visibleTotal(a.byType, personTypes, hiddenSeries).toLocaleString(
            'en-US',
          ),
        ),
        color: token.colorText,
      }),
    ],
  };

  return (
    <PanelCard
      title="高频报警分析"
      icon={<FireFilled />}
      iconColor={PANEL_ICON.hotspot}
      scope="hotspot"
      hint={HINTS.hotspot}
      extra={
        <ChartLegend
          items={personTypes.map((t) => ({ name: t.name, color: t.color }))}
          hidden={hiddenSeries}
          onToggle={toggleSeries}
        />
      }
    >
      <Chart
        option={option}
        height={CHART_HEIGHT}
        categoryHover
        columnUnit={{ text: '起', color: token.colorText }}
      />
    </PanelCard>
  );
};

// ---------------------------------------------------------------------------
// 模块 7：聚集风险趋势（人员聚集等级三折线：红 / 橙 / 黄）
// ---------------------------------------------------------------------------

export const GatherTrendPanel: FC<{
  data: GatherTrendPoint[];
  config: DashboardConfig;
  /** 时间桶：天 / 周 / 月；与「报警新增趋势」同一套规则，但下拉各自独立 */
  bucket: TrendBucket;
  bucketControl?: ReactNode;
}> = ({ data, bucket, bucketControl }) => {
  const axis = useChartAxis();
  const dates = trendAxisLabels(data, bucket);
  /**
   * 三条线的名字就是等级名（红色预警 / 橙色预警 / 黄色预警）。这张图本身就只画人员聚集，
   * 图例里不再重复「人员聚集/」前缀（明细里才拼接，见 detail.alarmColumns）。
   * 不写单位——单位由 tooltip 后缀承担。三处必须同名：图例显隐、下钻取等级都按名字
   * 匹配，写岔一个字就既点不动、也带不上条件。
   */
  const series = GATHER_LEVELS.map((level) => ({
    name: level.name,
    color: level.color,
    values: data.map((p) => p.byLevel[level.code] ?? 0),
  }));
  const { hiddenSeries, toggleSeries, legendOption } = useSeriesVisibility(
    series.map((s) => s.name),
  );

  const option: EChartsCoreOption = {
    // 图例已移到卡片头部，顶部不再为它留高度；只留一条 Y 轴，也就没有轴名要避让
    grid: { left: 4, right: 12, top: 12, bottom: 6, containLabel: true },
    tooltip: chartTooltip({
      trigger: 'axis',
      suffix: '起',
      marker: 'line',
      // 同「报警新增趋势」：分桶后要显示区间
      titleOf: (params) => {
        const point = data[params[0]?.dataIndex ?? -1];
        return point ? bucketRangeText(point.from, point.to) : undefined;
      },
    }),
    legend: legendOption,
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: dates,
      axisLabel: { color: axis.labelColor, fontSize: 11, interval: 0 },
      axisLine: { lineStyle: { color: axis.axisLineColor } },
      axisTick: { show: false, alignWithLabel: true },
    },
    yAxis: {
      type: 'value',
      /** 单位压在可见的值轴上；图例在卡片头部，presentation 会按「轴上有 name」多留 24px */
      name: '起',
      nameTextStyle: { color: axis.labelColor },
      minInterval: 1,
      axisLabel: { color: axis.labelColor, fontSize: 11 },
      splitLine: {
        lineStyle: { type: 'dashed', color: axis.splitLineColor },
      },
    },
    // 折线节点与「报警新增趋势」统一：默认 circle、5px、线宽 2；没有数据的档走 0
    series: series.map((s) => ({
      name: s.name,
      type: 'line',
      symbolSize: 5,
      data: s.values,
      itemStyle: { color: s.color },
      lineStyle: { width: 2, color: s.color },
    })),
    // 同「报警新增趋势」：非 ECharts 键，供点击下钻取真实区间
    drillRanges: data.map((p) => [p.from, p.to]),
  };

  return (
    <PanelCard
      title="聚集风险趋势"
      icon={<AppstoreFilled />}
      iconColor={PANEL_ICON.gatherTrend}
      scope="gatherTrend"
      hint={HINTS.gatherTrend}
      titlePrefix={bucketControl}
      extra={
        <ChartLegend
          items={series.map((s) => ({
            name: s.name,
            color: s.color,
          }))}
          icon="line"
          hidden={hiddenSeries}
          onToggle={toggleSeries}
        />
      }
    >
      {/* 日期轴永远有 7 个点：没有聚集报警就是三条贴着 0 的平线（空态统一口径） */}
      <Chart option={option} height={CHART_HEIGHT} categoryHover />
    </PanelCard>
  );
};

// ---------------------------------------------------------------------------
// 模块 8：聚集区域分析（区域 × 预警等级的堆叠横向条形）
// ---------------------------------------------------------------------------

export const GatherAreaPanel: FC<{
  data: GatherAreaItem[];
  config: DashboardConfig;
}> = ({ data, config }) => {
  const axis = useChartAxis();
  const { token } = theme.useToken();
  /** 一条聚集报警都没有时，区域轴照旧给全（值都是 0），空态不换成占位图 */
  const rows: GatherAreaItem[] =
    data.length > 0
      ? data
      : config.areas.map((a) => ({
          areaId: a.code,
          areaName: a.name,
          count: 0,
          byLevel: {},
        }));
  const { max: axisMax, interval: axisInterval } = axisTicks(
    Math.max(...rows.map((d) => d.count), 1),
  );
  const { hiddenSeries, toggleSeries, legendOption } = useSeriesVisibility(
    GATHER_LEVELS.map((level) => level.name),
  );
  // 堆叠段最外端加圆角（只给每行最后一段），与另外两张堆叠条一致
  const stackedData = stackedBarData(
    GATHER_LEVELS.map((level) =>
      rows.map((area) => area.byLevel[level.code] ?? 0),
    ),
    GATHER_LEVELS.map((level) => level.name),
    hiddenSeries,
  );
  /** 右侧数值列的合计：只统计图例里还开着的等级（与条形长度同源） */
  const visibleCount = (area: GatherAreaItem) =>
    GATHER_LEVELS.reduce(
      (sum, level) =>
        hiddenSeries.includes(level.name)
          ? sum
          : sum + (area.byLevel[level.code] ?? 0),
      0,
    );

  const option: EChartsCoreOption = {
    // 与另外三张横向条形同边距
    grid: {
      left: 4,
      right: RIGHT_COLUMN_WIDTH,
      top: 16,
      bottom: 12,
      containLabel: true,
    },
    tooltip: chartTooltip({
      trigger: 'axis',
      axisPointer: 'shadow',
      fallbackLabel: '聚集次数',
      // 单位与轴名一致：聚集报警按「起」计（原先 tooltip 写「次」，与轴名会对不上）
      suffix: '起',
    }),
    legend: legendOption,
    // 与「报警类型分析」一致：无 X 轴刻度，靠右侧数值列读数
    xAxis: { type: 'value', max: axisMax, interval: axisInterval, show: false },
    yAxis: {
      type: 'category',
      inverse: true,
      data: rows.map((d) => d.areaName),
      // 名次徽标：区域按聚集报警数降序，1/2/3 用红/橙/金
      axisLabel: rankAxisLabel(
        axis.labelColor,
        token.colorBgContainer,
        rows.map((d) => d.areaName),
      ),
      axisLine: { show: false },
      axisTick: { show: false },
    },
    series: [
      ...GATHER_LEVELS.map((level, index) => ({
        name: level.name,
        type: 'bar',
        stack: 'total',
        barWidth: 16,
        itemStyle: { color: level.color },
        data: stackedData[index],
      })),
      // 灰色底轨：条形总长不等，给它们一条共同的视觉基准（独立系列，见 trackSeries）
      trackSeries({ count: rows.length, axisMax }),
      ...rightColumnSeries({
        axisMax,
        labels: rows.map((d) => visibleCount(d).toLocaleString('en-US')),
        color: token.colorText,
      }),
    ],
  };

  return (
    <PanelCard
      title="聚集区域分析"
      icon={<BoxPlotFilled />}
      iconColor={PANEL_ICON.gatherArea}
      scope="gatherArea"
      hint={HINTS.gatherArea}
      extra={
        <ChartLegend
          items={GATHER_LEVELS.map((level) => ({
            name: level.name,
            color: level.color,
          }))}
          hidden={hiddenSeries}
          onToggle={toggleSeries}
        />
      }
    >
      <Chart
        option={option}
        height={CHART_HEIGHT}
        categoryHover
        columnUnit={{ text: '起', color: token.colorText }}
      />
    </PanelCard>
  );
};

// ---------------------------------------------------------------------------
// 模块 9：报警状态（闭环 5 片，饼图）
// ---------------------------------------------------------------------------

export const ClosedLoopPanel: FC<{
  data: RatioItem[];
  total: number;
}> = ({ data, total }) => {
  const { token } = theme.useToken();
  // 手写图例可点击，隐藏的切片从饼图上移除。
  const [hidden, setHidden] = useState<string[]>([]);
  const visible = data.filter((d) => !hidden.includes(d.key));

  const toggle = (key: string) =>
    setHidden((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );

  const option: EChartsCoreOption = {
    tooltip: chartTooltip({
      trigger: 'item',
      ratioDetails: true,
      suffix: (param) => (param.seriesName === '占比' ? '%' : '起'),
    }),
    series: [
      {
        name: '报警数量',
        type: 'pie',
        // 全为 0 时不要「等分扇区」也不要空占位圆盘：ECharts 默认 stillShowZeroSum=true，
        // 会把 0 数据画成五等分，看起来像五个状态各占两成，比占位图更误导
        stillShowZeroSum: false,
        radius: '82%',
        emphasis: { focus: 'self', scale: false },
        blur: {
          itemStyle: { opacity: 0.4 },
          label: { opacity: 1 },
          labelLine: { opacity: 1 },
        },
        center: ['50%', '50%'],
        avoidLabelOverlap: true,
        label: {
          // 全为 0 时画不出扇区，标签也就没意义（会挤在圆心）——留着图例和空环就行
          show: total > 0,
          position: 'outside',
          formatter: '{b} {d}%',
          fontSize: 12,
          color: token.colorTextSecondary,
          bleedMargin: 4,
        },
        labelLine: { show: total > 0, length: 10, length2: 14 },
        // 分隔缝必须跟卡片底色一致，暗色主题下才是深色缝而不是刺眼白线
        itemStyle: { borderColor: token.colorBgContainer, borderWidth: 2 },
        data: visible.map((d) => ({
          name: d.name,
          value: d.value,
          itemStyle: { color: d.color },
        })),
      },
    ],
  };

  return (
    <PanelCard
      title="报警状态"
      icon={<CheckCircleFilled />}
      iconColor={PANEL_ICON.closedLoop}
      scope="closedLoop"
      hint={HINTS.closedLoop}
    >
      {/* 一条报警都没有：环里不画扇区、不标 0%，但图例（5 片）照旧列出来 */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'column',
          gap: 8,
          height: CHART_HEIGHT,
        }}
      >
        <div
          style={{
            position: 'relative',
            flex: '1 1 auto',
            width: '100%',
            minWidth: 0,
            height: CHART_HEIGHT - 52,
          }}
        >
          <Chart option={option} height={CHART_HEIGHT - 52} />
        </div>
        <div
          style={{
            flex: '0 0 auto',
            minWidth: 0,
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: '4px 12px',
          }}
        >
          {data.map((item) => {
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
                <span
                  style={{
                    flex: 1,
                    minWidth: 0,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {item.name}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </PanelCard>
  );
};

// ---------------------------------------------------------------------------
// 模块 10：响应效率分析（分组柱：消警 / 处理·忽略 / 确认 三个阶段）
// ---------------------------------------------------------------------------

/**
 * 三个阶段按「由近及远」排：消警时长 / 处理·忽略时长 / 确认时长，
 * 和排序的优先级同序（越靠近消警的环节越靠前）。
 * 配色仍按环节绑定（见 STAGE_RAMP：蓝 / 青 / 黄），不跟着显示位置走——
 * 颜色是阶段的标识，换了位置不该换颜色。
 */
const RESPONSE_STAGES = [
  { key: 'close', name: '消警时长', color: STAGE_RAMP[2] },
  { key: 'handle', name: '处理/忽略时长', color: STAGE_RAMP[1] },
  { key: 'confirm', name: '确认时长', color: STAGE_RAMP[0] },
] as const;

export const ResponseEfficiencyPanel: FC<{
  data: ResponseEfficiencyItem[];
}> = ({ data }) => {
  const axis = useChartAxis();
  // 三个阶段都没样本的类型不画：整组空白只会被读成「响应极快」，语义正好相反。
  // 次序不用在这里排——数据层已经按「三项均值之和降序」定好了（见
  // computeResponseEfficiency），卡片和导出的「响应效率分析」共用同一份次序。
  // filter 保序，所以这里过滤不会打乱它。
  const shown = data.filter(
    (d) => d.confirm.samples > 0 || d.handle.samples > 0 || d.close.samples > 0,
  );
  const stages = RESPONSE_STAGES.filter((stage) =>
    shown.some((item) => item[stage.key].samples > 0),
  );
  const { hiddenSeries, toggleSeries, legendOption } = useSeriesVisibility(
    stages.map((s) => s.name),
  );

  const option: EChartsCoreOption = {
    /**
     * 图例移到卡片头部后顶部只留 12。
     *
     * 底部从 26 收到 18：滑块是画在**容器底边**上的（slider 的 bottom 相对容器），
     * 不占 grid 的下边距，26px 里真正用掉的只有 X 轴那几个类目标签（约 16px），
     * 多留的 10px 全成了绘图区下面的空白——实测这张图底部留白 51px，同排别的图只有
     * 28~32px，绘图区因此矮了 20px（165 vs 183~189）。收到 18 之后仍比标签需要的多几像素，
     * 标签与滑块之间也还有一段安全间距。
     */
    grid: { left: 4, right: 8, top: 12, bottom: 18, containLabel: true },
    tooltip: chartTooltip({
      trigger: 'axis',
      axisPointer: 'shadow',
      suffix: '分钟',
    }),
    legend: legendOption,
    xAxis: {
      type: 'category',
      axisPointer: { type: 'shadow', shadowStyle: { color: CHART.hoverBand } },
      // 按数据层给好的次序画：三项之和降序，同分依次看消警 / 处理·忽略 / 确认。
      // 全都没样本时把 7 个类型原样列出来（柱子不画）——空态统一口径，不换成占位图
      data: (shown.length > 0 ? shown : data).map((d) => d.typeName),
      axisLabel: {
        color: axis.labelColor,
        fontSize: 11,
        interval: 0,
        // 与条形图同一套规则：最多四个汉字宽，超出用省略号。
        // 原先按「报警/求救/围栏」后缀折成两行，「危险源接近」这类没有后缀的
        // 名字照样会溢出格子，所以改成统一截断。
        formatter: (name: string) => truncateCategoryLabel(name, 11),
      },
      axisLine: { show: false },
      axisTick: { show: false },
    },
    yAxis: {
      type: 'value',
      /**
       * 单位必须出现在卡面上：三条系列全是时长，只给一条 0–100 的轴，
       * 不 hover 根本读不出是分钟还是次数（截图、投屏、打印都会丢 tooltip）。
       *
       * 挂在轴名上而不是卡片标题栏：轴名默认落在绘图区左上角，本来会跟图例
       * 撞，但这里的图例已经搬到卡片头部（ECharts 侧 show:false，不占画布），
       * chartPresentation 也会按「轴上有 name」多留 24px、nameGap 给到 12，
       * 与顶部刻度「100」留出约 6px 空隙。
       */
      name: '分钟',
      nameTextStyle: { color: axis.labelColor },
      // 三个阶段全都没样本时（筛选到 0 条）系列全是 null，轴推不出量程会一根刻度都不画，
      // 整块图看着像坏了；给个 1 分钟的下限，至少留着坐标轴和刻度
      ...(shown.length > 0 ? {} : { min: 0, max: 1, interval: 1 }),
      minInterval: 1,
      axisLabel: { color: axis.labelColor, fontSize: 11 },
      splitLine: { lineStyle: { type: 'dashed', color: axis.splitLineColor } },
    },
    // 某个类型缺某阶段样本时该柱为 null，ECharts 直接不画，不会落成 0
    series: stages.map((stage) => ({
      name: stage.name,
      type: 'bar',
      barMaxWidth: 20,
      barGap: '25%',
      itemStyle: { color: stage.color, borderRadius: [2, 2, 0, 0] },
      emphasis: { disabled: true },
      data: (shown.length > 0 ? shown : data).map((d) => d[stage.key].minutes),
    })),
  };

  return (
    <PanelCard
      title="响应效率分析"
      icon={<ClockCircleFilled />}
      iconColor={PANEL_ICON.response}
      scope="response"
      hint={HINTS.response}
      extra={
        <ChartLegend
          items={stages.map((s) => ({ name: s.name, color: s.color }))}
          hidden={hiddenSeries}
          onToggle={toggleSeries}
        />
      }
    >
      <Chart option={option} height={CHART_HEIGHT} categoryHover />
    </PanelCard>
  );
};
