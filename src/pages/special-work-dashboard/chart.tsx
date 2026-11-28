/**
 * ECharts 按需引入 + 统一封装
 *
 * 只注册本项目真正用到的图表与组件，避免把完整 echarts（约 1MB）打进包：
 *   图表：Bar / Line / Pie / Scatter
 *   组件：Grid（直角坐标系）、Tooltip、Legend、MarkArea
 *   特性：LabelLayout（标签避让）
 *   渲染器：SVG
 *
 * 渲染器选 SVG 而不是 Canvas：Canvas 的位图密度在页面加载时就固定了
 * （zrender 在模块加载时读一次 window.devicePixelRatio，resize 不会重读），
 * 浏览器缩放后画布仍按旧密度绘制再被整体拉伸，坐标轴文字和 1px 细线会发虚。
 * SVG 是矢量输出，不依赖 devicePixelRatio；本页每个系列最多三十来个点，性能足够。
 *
 * 这里刻意**不用 echarts-for-react**。它的初始化流程是：
 *   先 init 一个临时实例 → 等图表的 'finished' 事件 → dispose →
 *   用测得的宽高再 init 一个正式实例。
 * 也就是每个图表都要建两次实例、画两次 canvas，第二次 init 会把入场动画从头播一遍。
 * 实测 7 个图表产生 11 个 canvas，其中 4 个在首屏约 1 秒后被销毁重建——
 * 用户看到的就是「刷新时图表加载了两遍」。自己封装后每图只有一个实例、一块 canvas。
 */

import type {
  DataZoomComponentOption,
  GridComponentOption,
  XAXisComponentOption,
  YAXisComponentOption,
} from 'echarts';
import { BarChart, LineChart, PieChart, ScatterChart } from 'echarts/charts';
import {
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  MarkAreaComponent,
  TooltipComponent,
} from 'echarts/components';
import type { ECElementEvent, EChartsCoreOption } from 'echarts/core';
import * as echarts from 'echarts/core';
import { LabelLayout } from 'echarts/features';
import { SVGRenderer } from 'echarts/renderers';
import { type FC, useEffect, useRef, useState } from 'react';
import { useChartScope } from './components';
import { type DrilldownScope, useDrilldown } from './drilldown';

echarts.use([
  BarChart,
  LineChart,
  PieChart,
  // 右侧固定数值列用「零尺寸散点 + 标签」实现，需要注册散点系列
  ScatterChart,
  GridComponent,
  DataZoomComponent,
  // 画布里的图例不显示（show: false），但它的 selected 状态仍然负责隐藏/显示系列，
  // 卡片头部的 DOM 图例就是靠它驱动点击的
  LegendComponent,
  TooltipComponent,
  // 聚集风险趋势里的「作业时段」底色竖条依赖 markArea
  MarkAreaComponent,
  LabelLayout,
  SVGRenderer,
]);

export type { EChartsCoreOption };
export { echarts };

type ChartInstance = ReturnType<typeof echarts.init>;

/**
 * 数据窗口（dataZoom）变化的统一动画：直接操作不加补间。
 *
 * 滚轮、拖滑块、在轨道上拖出选区、点轨道跳转、在绘图区里拖拽平移——五种操作
 * 改的是同一个东西（当前看哪一段），手感必须是同一种。任何大于 0 的补间都会
 * 出现「新进入的那一行已经贴到终点、其余几行还在滑」的自相矛盾画面，
 * 所以统一取 0，让内容跟着手走。
 */
const DATA_ZOOM_ANIMATION = { duration: 0 } as const;

/** 滚动条底轨 / 窗口段的填充色，圆角补丁按这两个色值定位元素 */
const SLIDER_TRACK_COLOR = 'rgba(134,144,156,0.12)';
const SLIDER_FILLER_COLOR = 'rgba(134,144,156,0.4)';
/**
 * 滑块轨道上「有数据」那段的颜色。
 *
 * 透明度踩过一次坑：第一版按「提示档」给到 0.2，实测在 6px 轨道 + 62.5% 带宽
 * （ECharts 给数据上下各留 30% nice extent，改不了）的双重削弱下几乎看不出颜色。
 * 第二版给到 0.35 / 窗口内 0.65 仍然偏淡，落到 0.45 / 0.75——
 * 接近主蓝但还留一档差距，轨道那么细，不实一点读不出来。
 */
const SLIDER_BAND_COLOR = '#165DFF';
const SLIDER_BAND_OPACITY = 0.45;
/** 同一段色带落在选中窗口里的透明度：更深一档，用来指示窗口位置 */
const SLIDER_BAND_OPACITY_SELECTED = 0.75;

/**
 * 「覆盖度」辅助系列的 id。
 *
 * 这条系列不画在主图上（全透明、silent、不进提示框、没有名字所以不进图例），
 * 唯一用途是给滑块当数据阴影的数据源：阴影高度 = 值 ÷ 最大值 × 轨道高，
 * 喂 0/1 就得到一段齐平的色带——「轨道里有蓝色＝这一段有数据」。
 *
 * 必须是 series[0]：SliderZoomView 只取目标轴上第一条 line/bar 类型系列画阴影，
 * 排在后面就会被真实系列抢走。因此凡是按下标操作 series 的地方都要跳过它。
 */
const COVERAGE_SERIES_ID = 'coverage';
/** 滚动条圆角：与条形、堆叠段的 3px 同一档 */
const SLIDER_RADIUS = 3;

/**
 * 给滚动条的底轨和窗口段补圆角。
 *
 * ECharts 的 `borderRadius` 只作用于滑块那圈描边边框（SliderZoomView.js:428），
 * 底轨和窗口段都是直角 Rect，配置里没有开关。这里在渲染后直接补上：
 * zrender 的 `setShape` 是 extend 语义（Path.js:280），补一次之后 ECharts 后续
 * 更新位置时会带着 r，不会丢；只在值真的变化时写，避免 dirtyShape 触发渲染循环。
 */
function roundSliderBars(chart: ChartInstance) {
  const list = (
    chart.getZr() as unknown as {
      storage?: {
        getDisplayList: () => {
          type?: string;
          style?: { fill?: unknown };
          shape?: { r?: number };
          setShape?: (shape: object) => void;
        }[];
      };
    }
  ).storage?.getDisplayList();
  for (const el of list ?? []) {
    if (el.type !== 'rect') continue;
    // zrender 可能把 rgba 存成 rgb + fillOpacity，两种写法都认
    const fill = String(el.style?.fill ?? '').replace('rgba(', 'rgb(');
    if (!fill.startsWith('rgb(134,144,156')) continue;
    if (!el.shape || el.shape.r === SLIDER_RADIUS) continue;
    el.setShape?.({ r: SLIDER_RADIUS });
  }
}

type ExtensionApi = {
  dispatchAction: (payload: { type?: string; animation?: unknown }) => void;
};

/**
 * 把实例上所有 dataZoom 派发的动画统一到 DATA_ZOOM_ANIMATION。
 *
 * 为什么必须在这一层：拖滑块的补间是 ECharts 写在派发语句里的
 * （SliderZoomView 的 REALTIME_ANIMATION_CONFIG，固定 100ms/cubicOut），
 * 而 payload.animation 的优先级高于 option（basicTransition.getAnimationConfig），
 * 从图表配置改不掉。各 view 拿的就是实例上的 `_api` 对象，
 * 在这里包一层即可覆盖全部内部路径，且不影响入场动画与图例反选后的重新堆叠
 * ——那两条走的是 option 里的 animationDuration，不是 dataZoom 派发。
 *
 * 这是唯一一处依赖非公开字段（`_api`）的地方；字段缺失时安静跳过，退回 ECharts 默认。
 */
function unifyDataZoomAnimation(chart: ChartInstance) {
  const api = (chart as unknown as { _api?: ExtensionApi })._api;
  if (!api) return;
  const dispatch = api.dispatchAction;
  api.dispatchAction = (payload) => {
    dispatch(
      payload?.type === 'dataZoom'
        ? { ...payload, animation: DATA_ZOOM_ANIMATION }
        : payload,
    );
  };
}

// 用函数声明而不是泛型箭头函数：.tsx 里 `<T>(...)` 会被当成 JSX 元素起始
function toAxisArray<T>(value?: T | T[]): T[] {
  return value ? (Array.isArray(value) ? value : [value]) : [];
}

/** 单字符在给定字号下的近似宽度：CJK 按 1em，数字/字母 0.58em，其余 0.34em */
const charWidth = (char: string, fontSize: number) =>
  /[\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]/.test(char)
    ? fontSize
    : /[0-9a-zA-Z]/.test(char)
      ? fontSize * 0.58
      : fontSize * 0.34;

const textWidth = (text: string, fontSize: number) =>
  [...text].reduce((sum, char) => sum + charWidth(char, fontSize), 0);

/**
 * 类目标签最多占四个汉字宽，超出部分连同省略号一起压进这个宽度。
 * 名称超过四字的只有「公用设施区」「危险源接近」这类后缀，截断后仍可辨认；
 * 不截断则各图的标签列宽随最长类目名漂移，绘图区左边界对不齐。
 */
export function truncateCategoryLabel(name: string, fontSize: number): string {
  const limit = 4 * fontSize;
  if (textWidth(name, fontSize) <= limit) return name;
  let kept = '';
  let width = 0;
  for (const char of name) {
    const next = width + charWidth(char, fontSize);
    // 省略号按一个汉字宽预留，保证「内容 + …」不超出四字宽
    if (next + fontSize > limit) break;
    kept += char;
    width = next;
  }
  return `${kept}…`;
}

/**
 * 类目数超过这个值才开拖动窗口。
 * 再往下标签能靠 hideOverlap 自动抽稀，不值得为了标签牺牲数据点——
 * 7 天趋势图被截成 3 天窗口是读不出趋势的。
 */
const WINDOW_THRESHOLD = 12;

/**
 * 类目轴窗口的下限：至少 3 个类目。
 * 两个作用：算「一屏能放几个」时的地板，以及折线窗口可自由拉伸时的跨度下限。
 * 1~2 个点之间读不出趋势，而折线是 filterMode: 'none'（保留全量数据、守住数值轴），
 * 窗口塌到 0 时所有点会重叠在同一条 x 上。
 */
const MIN_WINDOW_CATEGORIES = 3;

/**
 * 折线整段展示时，每个类目点最少占的横向像素。
 * 趋势图的 symbolSize 是 5，再留 2px 间隙——比这更密就该靠缩放去看，
 * 而不是让默认视图把点挤成一条实线。
 */
const MIN_PX_PER_POINT = 7;

/**
 * 右侧数值列的数字与值轴末端之间的距离（见 panels.rightColumnSeries 的 label.distance）。
 *
 * 单位（人 / 起）要跟数字左对齐，所以这个距离在**两处**用到：canvas 里画数字的标签，
 * 以及 Chart 给单位做定位时加的偏移。写两个数会出现「单位比数字多挪几像素」的错位，
 * 所以常量放在这里，由两边共用。
 */
export const RIGHT_COLUMN_LABEL_GAP = 8;

/**
 * 单位表头（张 / 人 / 条）在 inline 模式下的自身高度：12px 行高 + 2px 与首行的间隙。
 *
 * inline 模式要把单位算进**画布内容块**（见下面 columnUnitInline 的说明），
 * 所以定位时要连它的高度一起让出来，否则文字会压在第一行的柱子上。
 */
export const COLUMN_UNIT_BLOCK_HEIGHT = 14;

/**
 * 类目行距的兜底值，与全站条形图的 BAR_ROW_HEIGHT 一致。
 *
 * 正常路径是拿相邻两条类目的像素距离现算（画布拉伸、行距改了都跟得上），
 * 只有「类目不足两条」时才用这个值。
 */
const CATEGORY_ROW_HEIGHT_FALLBACK = 32;

/**
 * 类目轴上第 `index` 条类目的像素 y（问图表自己，不猜）。
 * 类目轴用**下标**取坐标：ECharts 对 ordinal 轴会把数字当下标解释，
 * 拿不到（图还没渲染完）时返回 null，等下一次 `rendered` 再量。
 */
function categoryPixelY(chart: ChartInstance, index: number): number | null {
  const y = chart.convertToPixel({ yAxisIndex: 0 }, index);
  return typeof y === 'number' && Number.isFinite(y) ? y : null;
}

/**
 * 类目行距：拿相邻两条类目的像素距离现算，画布被拉伸、行距被改都跟得上。
 * 只有「类目不足两条」时才退回 BAR_ROW_HEIGHT 那一档。
 */
function categoryRowHeight(chart: ChartInstance, count: number): number {
  if (count > 1) {
    const first = categoryPixelY(chart, 0);
    const second = categoryPixelY(chart, 1);
    if (first !== null && second !== null) {
      const gap = Math.abs(second - first);
      if (gap > 0) return gap;
    }
  }
  return CATEGORY_ROW_HEIGHT_FALLBACK;
}

/**
 * 类目轴上「真的有数据」的那一段，返回首尾下标（无数据返回 null）。
 *
 * 存在的原因：统计区间开大（年 / 长自定义区间）时，日期轴会铺满整段区间，
 * 而数据只覆盖其中几天到几十天。默认窗口若照旧从 0 开始，用户第一眼看到的
 * 就是一片空白——「选了一年，图上啥也没有」。
 *
 * 取并集而不是只看第一条系列：某条系列在开头几天没值、另一条有值时，
 * 那几天依然属于「有数据」。
 *
 * 0 也算「没有数据」：趋势图是按区间补零画出来的（`data/` 只覆盖 03-01~04-26，
 * 年区间里其余 300 多天的计数全是 0），把 0 当有数据，等于整段区间都有数据，
 * 窗口就又停回空白处。区段中间的 0 不会把区段切断——这里取的是首尾，不是连续段。
 */
function dataRegion(seriesList: { data?: unknown }[]): {
  first: number;
  last: number;
} | null {
  let first = Number.POSITIVE_INFINITY;
  let last = -1;
  const isEmpty = (value: unknown) => {
    const raw =
      value && typeof value === 'object' && 'value' in (value as object)
        ? (value as { value?: unknown }).value
        : value;
    return (
      raw === null ||
      raw === undefined ||
      raw === '' ||
      raw === 0 ||
      (typeof raw === 'number' && Number.isNaN(raw))
    );
  };
  for (const entry of seriesList) {
    const data = Array.isArray(entry.data) ? entry.data : [];
    data.forEach((value, index) => {
      if (isEmpty(value)) return;
      if (index < first) first = index;
      if (index > last) last = index;
    });
  }
  return last >= 0 ? { first, last } : null;
}

/** 超出可读容量才开启分类轴窗口，保留完整源数据与固定数值轴。 */
export function chartPresentation(
  option: EChartsCoreOption,
  width: number,
  height: number,
): EChartsCoreOption {
  const rawX = toAxisArray(
    option.xAxis as XAXisComponentOption | XAXisComponentOption[],
  );
  const rawY = toAxisArray(
    option.yAxis as YAXisComponentOption | YAXisComponentOption[],
  );
  if (!rawX.length && !rawY.length) return option;

  const vertical = rawY.some((axis) => axis.type === 'category');
  const categoryAxis = (vertical ? rawY : rawX).find(
    (axis) => axis.type === 'category',
  );
  const count =
    categoryAxis && 'data' in categoryAxis
      ? (categoryAxis.data?.length ?? 0)
      : 0;

  const grid = (option.grid ?? {}) as GridComponentOption;
  const gridLeft = typeof grid.left === 'number' ? grid.left : 0;
  const gridRight = typeof grid.right === 'number' ? grid.right : 12;
  // 真正能分给类目标签的横向宽度。
  // 旧实现写死 `width - 100`，偏保守，1280px 下把 7 天压成了 3 天窗口。
  const plotWidth = Math.max(
    60,
    width - gridLeft - gridRight - (vertical ? 0 : 34),
  );

  // 字号跟着「每个类目能分到多少宽度」走：宽卡片 14px，窄卡片收到 11px。
  // 设计基准宽度 487px 仍算出 14px。
  const perLabel =
    count > 0 && !vertical ? plotWidth / count : Number.POSITIVE_INFINITY;
  const axisFontSize =
    vertical || perLabel >= 56
      ? 14
      : perLabel >= 44
        ? 13
        : perLabel >= 34
          ? 12
          : 11;

  // 图例已移到卡片头部：`show: false` 的 legend 只承载 selected 状态，不占画布高度
  const legendOption = option.legend as { show?: boolean } | undefined;
  const hasLegend = Boolean(legendOption) && legendOption?.show !== false;
  const hasAxisName = rawY.some((axis) => Boolean(axis.name));
  // 图例固定在 top:0，轴名贴绘图区上沿，两者会撞在一起
  // （实测聚集风险趋势的两行图例把右轴「处理时长」压住了）。
  // 这里按图例的**实际行数**估算它占的高度：图例会在容器宽度内自动换行，
  // 只按 1 行算的话，两行图例的图表就会被轴名压住。
  const legendCfg = (option.legend ?? {}) as {
    itemWidth?: number;
    itemGap?: number;
    textStyle?: { fontSize?: number };
  };
  const legendNames = toAxisArray(
    option.series as { name?: string }[] | undefined,
  )
    .map((series) => series.name)
    .filter((name): name is string => Boolean(name));
  const legendFont = legendCfg.textStyle?.fontSize ?? 12;
  const legendWidth = legendNames.reduce(
    (total, name) =>
      total +
      (legendCfg.itemWidth ?? 25) +
      5 +
      textWidth(name, legendFont) +
      (legendCfg.itemGap ?? 10),
    0,
  );
  const legendRows = legendNames.length
    ? Math.max(1, Math.ceil(legendWidth / Math.max(80, width)))
    : 1;
  const legendHeight = legendRows * (legendFont + 8);
  const minTop = hasLegend
    ? legendHeight + (hasAxisName ? 26 : 8)
    : hasAxisName
      ? 24
      : 4;

  /**
   * 类目标签斜着排时，真正占的横向宽度只有 `cos(角度)` 那么多。
   * 不折算这一项会把「8 个作业类型」判成只装得下 4 个，于是自动开一个数据窗口——
   * 看的人只看到一半类目，还以为另一半没有数据。
   */
  const labelTilt = Math.abs(categoryAxis?.axisLabel?.rotate ?? 0);
  const labelWidthFactor = Math.cos((labelTilt * Math.PI) / 180);
  const longest =
    count > 0 && categoryAxis && 'data' in categoryAxis
      ? (categoryAxis.data ?? []).reduce<number>(
          (max, value) =>
            Math.max(
              max,
              textWidth(String(value), axisFontSize) * labelWidthFactor,
            ),
          0,
        )
      : 0;
  // 横向条形图底部若还压着一条带刻度的数值轴（区域人数统计），它会吃掉约 24px，
  // 行数要按「扣掉这条轴之后」的高度算；否则带轴的图会被压到 28px 一行、比另外三张紧。
  const hasBottomAxis = toAxisArray(
    option.xAxis as XAXisComponentOption | XAXisComponentOption[],
  ).some((axis) => axis.show !== false && axis.axisLabel?.show !== false);
  const readable = Math.max(
    MIN_WINDOW_CATEGORIES,
    vertical
      ? // 上下各留 12px 边距，其余按 32px 一行排。这个数决定数据窗口装几行——
        // 以前靠给无 X 轴的图补 36px 等高留白来对齐行距，代价是图底部空出一条，
        // 现在改成不补留白、让行自然铺满。
        Math.floor((height - 24 - (hasBottomAxis ? 24 : 0)) / 32)
      : Math.floor(plotWidth / (longest + 10)),
  );
  // 「带类目轴的非占比图」——横向条形、以及类目在 X 轴的柱状图——只要装不下就开窗口。
  // 压缩行距的代价实测很重：11 个区域会被挤到 19px 一行，ECharts 的 hideOverlap 还会
  // 把放不下的轴标签直接抹掉，区域人数统计只剩 6 个区域有名字，罐区 60 人、公用设施区
  // 114 人、污水处理区 30 人、地磅房 15 人全成了无名条。
  //
  // 折线例外：它的类目是日期，7 天在窄卡片上也必须完整显示（写死 width - 100 曾把
  // 7 天压成 3 天窗口），所以保留 WINDOW_THRESHOLD 这道闸。
  const hasBarSeries = toAxisArray(
    option.series as { type?: string }[] | undefined,
  ).some((s) => s.type === 'bar');
  const overflow =
    vertical || hasBarSeries
      ? count > readable
      : count > WINDOW_THRESHOLD && count > readable;
  /**
   * 底部至少要留的高度。
   *
   * 类目在 X 轴、又开了数据窗口的图（目前只有「响应效率分析」，以及区间拉长后的两张
   * 趋势图）底部还压着一条滑块，所以要给滑块 + 轴标签留位置。
   *
   * 26 → 16 是量出来的：滑块本身画在**容器底边**上（slider 的 bottom 是相对容器的），
   * 不占 grid 的下边距，26px 里真正被用掉的只有轴标签那 ~16px。多留的 10px 全变成
   * 绘图区下面的空白——实测「响应效率分析」底部留白 51px，而同排别的图只有 28~32px，
   * 绘图区因此矮了 20px（165 vs 183~189）。
   */
  const minBottom = overflow && !vertical ? 16 : 4;

  // 折线（boundaryGap: false）的首尾类目点是贴着轴线两端的，而类目标签居中在点上，
  // 于是两头各向外溢出**半个标签宽**：实测 485px 宽的卡片里「04-20」左缘比轴线起点
  // 还靠左 19px，压到 Y 轴的「0」上，右端同样探出卡片。
  // 把 category 轴的 boundaryGap 打开（ECharts 会给每个类目分一条带宽、点落在带中心），
  // 两端各内缩半个带宽，首尾日期就落回轴线之内。
  //
  // 注意：这里传百分比数组没有意义——`isAxisOnBand()` 只看 boundaryGap 是否为真值，
  // 传 `['4%','4%']` 与传 `true` 的排版完全一致（实测两次渲染像素级相同），
  // 所以直接写 true，把留白交回给 ECharts 的带宽计算。

  // 数值轴刻度：按各自方向的可用长度限制数量。
  // 旧实现只管分类轴，数值轴被全局改成 14px 后「0 100 200 … 600」直接叠成一团。
  const plotHeight = Math.max(60, height - 70);
  const splitNumberFor = (horizontal: boolean) =>
    Math.max(
      2,
      Math.min(
        10,
        Math.floor(
          (horizontal ? plotWidth : plotHeight) / (horizontal ? 46 : 30),
        ),
      ),
    );

  function styleAxis<T extends XAXisComponentOption | YAXisComponentOption>(
    axis: T,
    horizontal: boolean,
  ): T {
    return {
      ...axis,
      // 轴名要比刻度最高点再高出一截：11px 的刻度文字会向上探出轴端约 5.5px，
      // 之前 nameGap 取 4，轴名底边反而压在刻度上（实测「处理时长」和右侧顶格
      // 的 25 叠在一起）。取 12 后轴名与刻度留出约 6px 空隙，顶部的留白也用上了。
      ...(axis.name ? { nameGap: 12 } : {}),
      ...(axis.type === 'value'
        ? { splitNumber: splitNumberFor(horizontal) }
        : {}),
      /**
       * 文字色**故意不在这里写**：统一由各面板的 `useChartAxis().labelColor`
       * （= token.colorTextSecondary，对白底 ≈7:1）决定。
       *
       * 这里曾经硬写 `PRESET.gray`（#86909C，对白底只有 3.24:1），把面板里
       * 已经选好的达标色覆盖掉——轴标签是多达七八十段的小字，是全页对比度
       * 失分最多的地方。加色值前先确认它 ≥4.5:1。
       */
      axisLabel: {
        ...axis.axisLabel,
        fontSize: axisFontSize,
        fontWeight: 400,
        lineHeight: axisFontSize + 4,
        ...(vertical && axis.type === 'category'
          ? {
              formatter: (value: string) =>
                `{category|${truncateCategoryLabel(String(value), axisFontSize)}}`,
              rich: {
                ...axis.axisLabel?.rich,
                category: {
                  width: axisFontSize * 4,
                  align: 'left',
                },
              },
            }
          : {}),
        // 放不下时宁可少画几个标签，也不要把数字叠成一团。
        // 分类轴也要开：数据窗口可以被拖动条拉大，拉大后标签必然重叠。
        ...(axis.type === 'value' || (axis.type === 'category' && !vertical)
          ? { hideOverlap: true }
          : {}),
      },
      ...(horizontal && axis.type === 'category' && axis.boundaryGap === false
        ? { boundaryGap: true }
        : {}),
      nameTextStyle: {
        ...axis.nameTextStyle,
        fontSize: 12,
        fontWeight: 400,
      },
    } as T;
  }

  const xAxis = rawX.map((axis) => styleAxis(axis, true));
  const yAxis = rawY.map((axis) => styleAxis(axis, false));

  const finalTop = Math.max(
    typeof grid.top === 'number' ? grid.top : 0,
    minTop,
  );
  // 右轴名默认居中在轴线上，而 containLabel 只给刻度标签留位置、不给轴名留，
  // 于是轴名会探出容器右边缘被裁。实测「聚集风险趋势」隐藏右轴上的系列后，
  // 刻度消失、绘图区右推 27px，「处理时长」被裁成「处理时」。
  // 这里按右轴名的半宽补足右边距——和上面 minTop 给轴名留高度是同一类处理。
  const rightNameHalf = rawY.reduce((max, axis, index) => {
    const onRight =
      axis.position === 'right' || (axis.position == null && index > 0);
    return onRight && axis.name
      ? Math.max(max, textWidth(axis.name, 12) / 2)
      : max;
  }, 0);
  // 条形图的滑块只做平移：拉长窗口只会把行距压回去，反而要靠 hideOverlap 抹掉类目名。
  // 折线不锁上限——日期轴上「多看几天」是有意义的操作。
  const panOnly = vertical || hasBarSeries;

  /**
   * 折线的初始窗口：位置对到数据起点，宽度只由「区间有多长」决定。
   *
   * 区间开到年，日期轴就是 366 格，数据只占其中 3~4 月那几十格——窗口停在 0 时
   * 第一屏全是空白，所以起点对到数据区段的首格。
   *
   * 宽度：在「每点至少 MIN_PX_PER_POINT」的前提下尽量装，装得下整条轴就一整条
   * （周/月这种短区间不该再切一刀），装不下取上限（年区间 ≈62 格，正好把 3~4 月
   * 那段数据整段罩住）。
   *
   * 宽度只看 count，不看各图自己的数据分布——同一个统计区间下并排放着的几张折线图
   * 必须显示同一段日期，否则「上面那张是整月、下面那张只到 11 号」会互相打架。
   *
   * 条形图不受影响：它们的类目是区域/类型，区间开大也不会凭空多出空格子，
   * 而且窗口跨度被 min/maxValueSpan 钉死，不能跟着数据伸缩。
   */
  const region = panOnly
    ? null
    : dataRegion(
        toAxisArray(option.series as { data?: unknown }[] | undefined),
      );
  const denseSpan = Math.max(
    readable,
    Math.floor(plotWidth / MIN_PX_PER_POINT),
  );
  const span = panOnly
    ? readable
    : Math.max(MIN_WINDOW_CATEGORIES, Math.min(count, denseSpan));
  // 窗口右端够不到 count-1 时往前顶，保证不越界（数据贴着末尾时会出现）
  const startValue = Math.max(0, Math.min(count - span, region?.first ?? 0));

  /**
   * 覆盖度数组：数据区段内喂 1、其余喂 0，交给滑块的数据阴影画成一条蓝带。
   * 只有折线需要——条形图的类目是区域/类型，区间开大也不会凭空多出空格子。
   */
  const coverage =
    !panOnly && region && count > 0
      ? Array.from({ length: count }, (_, i) =>
          i >= region.first && i <= region.last ? 1 : 0,
        )
      : null;
  const coverageSeries = coverage
    ? [
        {
          id: COVERAGE_SERIES_ID,
          type: 'line',
          // silent：不参与命中，点击下钻不会打到它
          silent: true,
          showSymbol: false,
          symbol: 'none',
          // axis 触发时提示框会把每条系列都列出来，这条必须自己闭嘴
          tooltip: { show: false },
          lineStyle: { opacity: 0 },
          itemStyle: { opacity: 0 },
          data: coverage,
        },
      ]
    : [];
  // resize / 重渲染时可能把已经带上覆盖度系列的 option 再送进来一次，
  // 这里挡一下，避免轨道上插出第二条同样的带子
  const hasCoverageSeries = toAxisArray(
    option.series as { id?: string }[] | undefined,
  ).some((item) => item.id === COVERAGE_SERIES_ID);

  const zoom: DataZoomComponentOption = {
    ...(vertical ? { yAxisIndex: 0 } : { xAxisIndex: 0 }),
    startValue,
    endValue: startValue + span - 1,
    filterMode: 'none',
    ...(panOnly
      ? {
          zoomLock: true,
          // 光有 zoomLock 挡不住「在轨道空白处按住拖拽重新框选区间」——实测能把
          // 报警类型分析的窗口从 7 行改成 4 行（zoomLock 只管两端手柄）。
          // minValueSpan == maxValueSpan 把跨度钉死成 readable-1 个类目索引，
          // 任何改跨度的尝试都被夹回原值，而平移不受影响——这条约束只管跨度、不管位置。
          minValueSpan: readable - 1,
          maxValueSpan: readable - 1,
        }
      : {
          // 折线的窗口可以自由拉伸，但必须有下限：在轨道空白处拖拽是「按刷出的宽度
          // 定窗口」（实测拖 52px = 5 天），没有下限就能一路刷到 1 天。
          // 一旦跨度塌到 1，因为 filterMode 是 none（保留全量数据、守住数值轴刻度），
          // 全部 26 个点会挤在同一条 x 上——趋势图变成一根竖直的点列，提示框把每一天
          // 都列出来。下限与 readable 的地板一致：三个点之间才读得出趋势。
          minValueSpan: MIN_WINDOW_CATEGORIES - 1,
        }),
  };
  // 滑块按网页滚动条的样子做：轨道极淡，选中段用低透明度主蓝，两端手柄透明
  // （仍然可拖，只是不画出来）。默认样式在深色轨道上是一块不透明的亮蓝，太抢眼。
  const zoomSliderStyle = {
    // 轨道与窗口用同一个灰的两个明度档，深浅只表示「当前看到的是哪一段」。
    // 窗口原先用品牌蓝，在灰底轨上会读成一条独立的高亮条，抢走数据本身的注意力。
    backgroundColor: SLIDER_TRACK_COLOR,
    borderColor: 'transparent',
    fillerColor: SLIDER_FILLER_COLOR,
    handleStyle: { color: 'transparent', borderColor: 'transparent' },
    moveHandleStyle: { color: 'transparent' },
  } as const;
  // 动画参数显式钉住，不吃 ECharts 默认值（入场 1000ms、更新 500ms 都明显偏长）：
  // 入场 200ms、更新 260ms，都用强 ease-out，落在「UI 动画 300ms 以内」。
  // 系统开启「减少动态效果」时直接关掉——这条是无障碍地板，不是可选项。
  const reduceMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    ...option,
    // 覆盖度系列插在最前（SliderZoomView 只认第一条 line/bar 系列），
    // 真实系列的相对顺序不变，提示框/图例/下钻拿到的 seriesName 也不受影响。
    ...(coverageSeries.length && !hasCoverageSeries
      ? {
          series: [
            ...coverageSeries,
            ...toAxisArray(
              option.series as { type?: string; data?: unknown }[] | undefined,
            ),
          ],
        }
      : {}),
    xAxis,
    yAxis,
    animation: !reduceMotion,
    animationDuration: 200,
    animationDurationUpdate: 260,
    animationEasing: 'cubicOut',
    animationEasingUpdate: 'cubicOut',
    grid: {
      ...grid,
      top: finalTop,
      // 只在真有右轴名时才补，避免动到其余图表的右边距
      ...(rightNameHalf > 0
        ? {
            right: Math.max(
              typeof grid.right === 'number' ? grid.right : 0,
              rightNameHalf + 4,
            ),
          }
        : {}),
      bottom: Math.max(
        typeof grid.bottom === 'number' ? grid.bottom : 0,
        minBottom,
      ),
    },
    dataZoom: overflow
      ? [
          {
            ...zoom,
            type: 'inside',
            zoomOnMouseWheel: false,
            // 滚轮由 Chart 组件自己接管（见下面的 wheel 监听）：ECharts 内置的滚轮平移
            // 在 SVG 渲染 + 无「滚轮通吃」配置时不会阻止页面滚动，实测滚轮滚的是页面。
            moveOnMouseWheel: false,
            moveOnMouseMove: true,
          },
          {
            ...zoom,
            type: 'slider',
            showDetail: false,
            // 折线打开数据阴影，把「覆盖度」系列画成轨道上的蓝带；
            // 条形图仍然关掉——它们的窗口尺寸锁死，轨道上也没有空白段要标。
            showDataShadow: coverageSeries.length > 0,
            ...zoomSliderStyle,
            ...(coverageSeries.length
              ? {
                  // 阴影默认是「代表系列」的轮廓（一条起伏的细线），这里把轮廓线抹掉、
                  // 只留面积——0/1 数据下面积正好是一段齐平的色带。
                  dataBackground: {
                    lineStyle: { opacity: 0 },
                    areaStyle: {
                      color: SLIDER_BAND_COLOR,
                      opacity: SLIDER_BAND_OPACITY,
                    },
                  },
                  // 落进选中窗口的那一段换深一档：窗口位置改由它来表达，
                  // 因为下面的 filler 已经压到很淡，不再靠蒙版指示窗口。
                  selectedDataBackground: {
                    lineStyle: { opacity: 0 },
                    areaStyle: {
                      color: SLIDER_BAND_COLOR,
                      opacity: SLIDER_BAND_OPACITY_SELECTED,
                    },
                  },
                  // 窗口蒙版保持 40%：压到 15% 时窗口落在「没有数据」的段落上会
                  // 跟轨道几乎同色，窗口在哪都看不出来。代价是窗口内那截色带被
                  // 蒙住一层，靠 selectedDataBackground 的深一档把位置补回来。
                  fillerColor: SLIDER_FILLER_COLOR,
                }
              : {}),
            // 不写 left/right/width：SliderZoomView 默认按坐标系的 rect 定位，
            // 也就是「跟上面那条轴线左右对齐」，containLabel 撑开左边距时也自动跟随。
            // zoomLock 也不开——手柄要能拉伸窗口，用户在卡片宽度内自行决定看多少天。
            //
            // bottom 留 12px：ECharts 的 slider 实际绘制位置比布局矩形再低约 6.5px，
            // 贴底（bottom: 0）会把轨道画到 254.5px 处、被 248px 的容器裁掉，
            // 只剩 3.5px 露出，鼠标根本抓不到手柄（实测拖动无效）。
            // 高度取 6，与竖滑块同宽——粗细统一按「网页滚动条」的规格来。
            // 轨道只有 6px，但 ECharts 的命中区另有 16px 高的透明块，不影响拖拽。
            // 竖滑块同理只写 right/width：top 与 height 交给坐标系 rect 自动对齐绘图区；
            // 宽度必须显式给 8，缺省会被填成 DEFAULT_FILLER_SIZE(30)。
            // 条形图：只允许平移。handleSize 设 0 后两端手柄不存在——既不能拉伸，
            // 也不会把光标变成 row-resize/col-resize（zoomLock 只挡行为，不挡命中和光标）。
            ...(panOnly ? { handleSize: 0 } : {}),
            ...(vertical
              ? {
                  // 细一点，像右侧滚动条；默认 30px 宽会占掉一列数值列的空间
                  right: 6,
                  width: 6,
                }
              : { bottom: 12, height: 6 }),
          },
        ]
      : [],
  };
}

/**
 * 图表容器。option 完全由调用方传入，这里不做任何取数或换算——
 * 与项目里「数据只来自 aggregate.ts」的约定保持一致。
 */
/**
 * 图例里还开着的系列名。
 *
 * 直接从图表实例读 `legend.selected`，而不是把各面板的图例 state 一路传下来：
 * 那正是画图时用的那份状态，读它不会跟图面不一致，也免得每个面板都接一根线。
 * 没有 name 的辅助系列（覆盖度带）天然被过滤掉。
 */
function readVisibleSeries(chart: ChartInstance): string[] {
  const option = chart.getOption() as {
    legend?: { selected?: Record<string, boolean> }[];
    series?: { name?: string }[];
  };
  const selected = option.legend?.[0]?.selected ?? {};
  return (option.series ?? [])
    .map((item) => item.name)
    .filter(
      (seriesName): seriesName is string => typeof seriesName === 'string',
    )
    .filter((seriesName) => selected[seriesName] !== false);
}

export const Chart: FC<{
  /**
   * 图表配置。传**函数**时按容器的实际高度现算：卡片被同一行其它卡片撑高之后，
   * 图表要跟着长高，而网格上下留白得按新高度重新配平（行距、条宽不变）。
   */
  option: EChartsCoreOption | ((containerHeight: number) => EChartsCoreOption);
  /** 画布高度（px）。开 stretch 时它同时是「基准高度 / 最小高度」 */
  height?: number;
  /** 跟随父容器长高（父级得是 flex 列容器，并且自己有确定高度） */
  stretch?: boolean;
  categoryHover?: boolean;
  /** 业务看板自定义的图元点击回调；不传时保持原有下钻行为。 */
  onElementClick?: (params: {
    name?: string;
    seriesName?: string;
    dataIndex?: number;
  }) => void;
  /** 声明这张图是「哪张图」，点击后由下钻上下文统一翻译成明细条件 */
  scope?: DrilldownScope;
  /**
   * 右侧数值列上方的「单位」（人 / 起）。
   *
   * 它是**表头家具**，不是数据，必须钉在像素位置上。两次做成数据都失败：
   *   ① 挂在类目轴上（y = 类目 0）：类目 0 的像素位置随数据窗口平移，
   *      拖动滚动条时单位被拖着走，滚两格就飞出容器；
   *   ② 挂在另开的一条隐藏数值轴上：位置稳了，但第二条轴会**污染 axis tooltip**
   *      ——ECharts 把那条轴上「最近的点」也塞进浮窗参数，于是每次浮窗都多出一行
   *      别的行的数字（实测悬停任意一行都会多出「承包商人员 79 人」）。
   * 所以与「图例搬到卡头」同一条：**家具放 DOM，数据放 canvas**。
   *
   * 水平位置由图表自己的坐标换算得到（见下面 placeColumnUnit），不按 grid.right 硬算：
   * containLabel 会按值轴刻度文字宽度把绘图区往里收，硬算实测差 15.3px。
   */
  columnUnit?: { text: string; color: string };
  /**
   * 把单位表头算进**画布内容块**：贴在第一条（最上面那行）上方，
   * 而不是钉在画布顶边。这样「表头 + 各行」是一整块，画布长高时整块一起居中，
   * 不会出现「表头贴顶、下面空一截」。
   */
  columnUnitInline?: boolean;
}> = ({
  option: optionProp,
  height = 248,
  stretch = false,
  categoryHover = false,
  onElementClick,
  scope,
  columnUnit,
  columnUnitInline = false,
}) => {
  const holder = useRef<HTMLDivElement>(null);
  const instance = useRef<ChartInstance | null>(null);
  /** 容器实际高度：stretch 时用它现算配置，量到之前先按 height 兜底 */
  const [boxHeight, setBoxHeight] = useState(0);
  const option =
    typeof optionProp === 'function'
      ? optionProp(boxHeight || height)
      : optionProp;
  /** 单位左边缘（像素，相对容器）；量出来之前不渲染，避免先闪一下再对齐 */
  const [unitLeft, setUnitLeft] = useState<number | null>(null);
  /** 单位顶边（像素，相对容器）；只有 columnUnitInline 用得上，见下面 placeColumnUnit */
  const [unitTop, setUnitTop] = useState<number | null>(null);
  const openDrilldown = useDrilldown();
  // 作用域通常由外层 PanelCard 声明，也允许直接传给 Chart（优先级更高）
  const scopeFromCard = useChartScope();
  const drillScope = (scope ?? scopeFromCard) as DrilldownScope | null;

  // 只挂载一次：ResizeObserver 首次观察时就会回调一次，
  // 因此容器即使首帧宽度为 0，也会在拿到真实尺寸后立刻 resize，不需要额外的定时器兜底。
  useEffect(() => {
    const el = holder.current;
    if (!el) return;
    const chart = echarts.init(el, undefined, { renderer: 'svg' });
    unifyDataZoomAnimation(chart);
    chart.on('rendered', () => roundSliderBars(chart));
    instance.current = chart;
    const observer = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      // 记下真实高度：option 传的是函数时要用它重算网格；resize 再把画布铺满
      if (box) setBoxHeight(box.height);
      chart.resize();
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      chart.dispose();
      instance.current = null;
    };
  }, []);

  /**
   * 点击下钻。
   * 翻译规则由调用方给（只有面板知道自己的类目/系列是什么含义），这里只负责
   * 「拿到请求就开弹窗」。tooltip 走的是 mousemove，点击是空闲事件，不会打架。
   */
  useEffect(() => {
    const chart = instance.current;
    if (!chart || (!onElementClick && (!drillScope || !openDrilldown))) return;
    const onClick = (params: ECElementEvent) => {
      onElementClick?.({
        name: typeof params.name === 'string' ? params.name : undefined,
        seriesName:
          typeof params.seriesName === 'string' ? params.seriesName : undefined,
        dataIndex:
          typeof params.dataIndex === 'number' ? params.dataIndex : undefined,
      });
      if (!drillScope || !openDrilldown) return;
      /**
       * 趋势图的类目可能是「桶」（周 / 月）：类目名只是桶的起始日，
       * 真正要筛的区间由面板挂在 option.drillRanges 上（按下标对齐）。
       * 不带这个区间的话，点一个「周」的点只会筛出第一天，图上条数和明细对不上。
       */
      const ranges = (option as { drillRanges?: [from: string, to: string][] })
        .drillRanges;
      const range =
        ranges && typeof params.dataIndex === 'number'
          ? ranges[params.dataIndex]
          : undefined;
      openDrilldown.byScope(drillScope, {
        name: typeof params.name === 'string' ? params.name : undefined,
        seriesName:
          typeof params.seriesName === 'string' ? params.seriesName : undefined,
        // 图例关掉的系列不该出现在明细里：把「还开着的」一并交给翻译层
        visibleSeries: readVisibleSeries(chart),
        from: range?.[0],
        to: range?.[1],
      });
    };
    chart.on('click', onClick);
    return () => {
      chart.off('click', onClick);
    };
  }, [drillScope, onElementClick, openDrilldown, option]);

  useEffect(() => {
    // 整份 option 替换，不做合并，避免上一份配置的残留
    const chart = instance.current;
    const el = holder.current;
    if (!chart || !el) return;
    let previousWidth = -1;
    const categoryCount = (candidate: unknown) => {
      // 首次 apply 时 chart 还没有 option，getOption() 会是 undefined
      if (!candidate || typeof candidate !== 'object') return 0;
      const opt = candidate as EChartsCoreOption;
      const axes = [
        ...toAxisArray(
          opt.xAxis as XAXisComponentOption | XAXisComponentOption[],
        ),
        ...toAxisArray(
          opt.yAxis as YAXisComponentOption | YAXisComponentOption[],
        ),
      ];
      const axis = axes.find((item) => item.type === 'category');
      return axis && 'data' in axis ? (axis.data?.length ?? 0) : 0;
    };
    const apply = () => {
      if (previousWidth === el.clientWidth) return;
      previousWidth = el.clientWidth;
      const presented = chartPresentation(option, el.clientWidth, height);
      /**
       * 可下钻的图，图元上给手型：不然「点一下能看明细」纯靠猜（轴上、空白处不变，
       * 只有真的压在系列图元上才变，不做过度承诺）。
       */
      const next = drillScope
        ? {
            ...presented,
            series: toAxisArray(
              presented.series as { [key: string]: unknown }[] | undefined,
            ).map((series) => ({ cursor: 'pointer', ...series })),
          }
        : presented;
      // 类目数不变时（例如点图例隐藏某条系列）保留当前的数据窗口，
      // 否则 notMerge 会把用户滚到的位置弹回第一屏；换了区间就让它重算。
      const keepWindow =
        categoryCount(next) === categoryCount(chart.getOption());
      const previousOption = chart.getOption() as
        | { dataZoom?: { startValue?: number; endValue?: number }[] }
        | undefined;
      const zoomState = previousOption?.dataZoom?.[0];
      chart.setOption(
        {
          ...next,
          /**
           * 类目数变了 = 换了一批点（切粒度 / 换统计区间）。折线的更新补间是「按下标
           * 把旧的点搬到新的点」，点数一变，补间就把旧折线拉扯成断成两截、其中一段还
           * 飞出绘图区被裁掉的中间态——实测「周 → 月」是 2 点变 4 点，切换途中蓝线在
           * 09-07 处向上冲过轴顶，09-14 之后另起一段，看着像图坏了。
           * 这种切换本来就不是连续变化（整条轴都换了），不做补间才对：直接跳到新状态。
           * 只掐「更新」这一档，入场动画仍是 animationDuration 的 200ms。
           */
          ...(keepWindow ? {} : { animationDurationUpdate: 0 }),
        },
        {
          notMerge: true,
          lazyUpdate: true,
        },
      );
      if (
        keepWindow &&
        zoomState?.startValue != null &&
        zoomState?.endValue != null
      ) {
        // 这里刻意不吃 DATA_ZOOM_ANIMATION（0 补间）：它不是直接操作，而是重渲染之后
        // 把数据窗口恢复原位。setOption({lazyUpdate:true}) 会把这次重渲染挂起，
        // 紧接着的 dispatchAction 会用自己的 payload 把它执行掉——payload 里带着
        // duration 0，就等同于让「图例反选后的重新堆叠」也以 0 时长跑完，
        // 动画直接消失（实测：隐藏/显示图例时条形不再过渡）。
        // 交给 option 的 animationDurationUpdate，和重排本身用同一档时长。
        chart.dispatchAction({
          type: 'dataZoom',
          startValue: zoomState.startValue,
          endValue: zoomState.endValue,
        });
      }
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(el);
    return () => observer.disconnect();
  }, [option, height, drillScope]);

  /**
   * 图表内的滚轮滑动。
   *
   * 有数据窗口的图（dataZoom）用滚轮一行/一格地平移，但**只在指针落到滚动条上时**才接管：
   * 绘图区里滚的是页面。更早的版本是「指针在图表里就全归图表」，代价是想滚页面必须先把
   * 指针移出卡片，而卡片又几乎占满屏幕，滚页面变得很别扭。判定范围见 SLIDER_HIT_PAD。
   *
   * 接管时一路 preventDefault（包括已经滚到两端的时候），否则到边界后整页会突然跟着
   * 滚起来，鼠标明明还压在滚动条上，视觉上像是页面「抢」了操作。
   *
   * 动画：与其余四种窗口操作共用 DATA_ZOOM_ANIMATION（取 0），策略集中在那里说明。
   *
   * 顺带记一条约束：类目轴只能整行跳。AxisProxy 对 ordinal/time scale 取 precision = 0，
   * 小数索引会被取整，逐帧插值推不动（rAF 方案试过，已放弃），startValue 只能落在整数行上。
   * 所以「惯性滚动」这类连续位移在这个坐标系里做不出来，只能整行跳。
   */
  useEffect(() => {
    const el = holder.current;
    const chart = instance.current;
    if (!el || !chart) return;
    const rawX = toAxisArray(
      option.xAxis as XAXisComponentOption | XAXisComponentOption[],
    );
    const rawY = toAxisArray(
      option.yAxis as YAXisComponentOption | YAXisComponentOption[],
    );
    const vertical = rawY.some((axis) => axis.type === 'category');
    const categoryAxis = (vertical ? rawY : rawX).find(
      (axis) => axis.type === 'category',
    );
    const total =
      categoryAxis && 'data' in categoryAxis
        ? (categoryAxis.data?.length ?? 0)
        : 0;
    if (!total) return;

    /** 多少像素滚动距离算一行；鼠标滚轮一格通常是 100（deltaMode=0） */
    const PX_PER_ROW = 100;
    /** 连发间隔超过它就把目标重新对齐到当前窗口（用户可能刚拖过滑块） */
    const BURST_IDLE_MS = 320;
    /**
     * 滚动条两侧各放宽多少像素算「指针在滚动条上」。
     * 轨道本身只有 6px，按实际图形判定等于要求像素级瞄准；放宽 12px 后是约 30px 的带，
     * 和浏览器原生滚动条的悬停区相当。
     */
    const SLIDER_HIT_PAD = 12;

    const readWindow = () => {
      const dataZoom = (
        chart.getOption() as
          | {
              dataZoom?: {
                startValue?: number;
                endValue?: number;
                zoomLock?: boolean;
                // 滚动条离容器边的距离；没配的维度 getOption() 会补成 'auto'，取值时按数字判
                right?: unknown;
                bottom?: unknown;
              }[];
            }
          | undefined
      )?.dataZoom;
      const current = dataZoom?.[0];
      if (current?.startValue == null || current?.endValue == null) return null;
      return {
        start: current.startValue,
        size: current.endValue - current.startValue,
        // 跨度锁死的图（条形图）不参与缩放，Ctrl/⌘ + 滚轮要留给浏览器
        locked: current.zoomLock === true,
        edge: dataZoom?.[1],
      };
    };
    /**
     * 滚轮只接管滚动条附近那一条带，不再「指针在图里就归图表」。
     * 之前在图表任意位置滚轮都被吃掉，想滚页面必须先把指针移出卡片；
     * 现在指针在绘图区滚的是页面，落在滚动条上才操作数据窗口。
     */
    const onSlider = (
      event: WheelEvent,
      edge?: { right?: unknown; bottom?: unknown },
    ) => {
      const rect = el.getBoundingClientRect();
      const num = (value: unknown) => (typeof value === 'number' ? value : 0);
      // 方向按类目轴判：类目在 Y 轴 → 竖向滚动条贴右边，否则横向滚动条贴底。
      // 一开始是看滑块配了 width 还是 height 判的，但 getOption() 会把没配的维度
      // 补成 'auto'，横向滑块也带着 width，结果被判成竖向、算出来是 NaN，永远不接管。
      return vertical
        ? event.clientX - rect.left >=
            el.clientWidth - num(edge?.right) - SLIDER_HIT_PAD
        : event.clientY - rect.top >=
            el.clientHeight - num(edge?.bottom) - SLIDER_HIT_PAD;
    };
    const clampStart = (value: number, size: number) =>
      Math.max(0, Math.min(total - 1 - size, value));

    let target: number | null = null;
    let lastWheelAt = 0;
    // 累积未满一行的滚动距离：触控板的小步进也能攒成整行，鼠标大格一次走多行
    let pendingPx = 0;

    /**
     * Ctrl/⌘ + 滚轮：按「一格一天」缩放窗口跨度，锚点取光标下的那一天——
     * 缩放时它停在原地，符合「盯着哪儿就放大哪儿」的直觉（地图/图表缩放的通行做法）。
     * 跨度被夹在 [MIN_WINDOW_CATEGORIES - 1, total - 1] 之间。
     */
    const zoomByWheel = (
      event: WheelEvent,
      current: { start: number; size: number },
      rows: number,
    ) => {
      const rect = el.getBoundingClientRect();
      const at = chart.convertFromPixel(
        { xAxisIndex: 0 },
        event.clientX - rect.left,
      );
      const raw = Array.isArray(at) ? at[0] : at;
      const anchor =
        typeof raw === 'number' && Number.isFinite(raw)
          ? raw
          : current.start + current.size / 2;
      const size = Math.min(
        Math.max(current.size + rows, MIN_WINDOW_CATEGORIES - 1),
        total - 1,
      );
      const ratio = current.size
        ? (anchor - current.start) / current.size
        : 0.5;
      // 缩放后把平移的累积目标对齐到新窗口，否则紧接着滚滚轮会跳回旧位置
      target = clampStart(Math.round(anchor - ratio * size), size);
      lastWheelAt = Date.now();
      chart.dispatchAction({
        type: 'dataZoom',
        startValue: target,
        endValue: target + size,
        animation: DATA_ZOOM_ANIMATION,
      });
    };

    const onWheel = (event: WheelEvent) => {
      const current = readWindow();
      // 没有数据窗口（非滚动图）就不拦，滚轮照常滚页面
      if (!current) return;
      // 指针不在滚动条上也不拦：绘图区里滚的是页面，不是数据窗口
      if (!onSlider(event, current.edge)) return;
      // 锁了跨度的图上，Ctrl/⌘ + 滚轮不是我们的手势：不拦，交给浏览器缩放页面
      const zooming = event.ctrlKey || event.metaKey;
      if (zooming && current.locked) return;
      event.preventDefault();
      // deltaMode：0=像素、1=行、2=页，统一折算成像素
      const px =
        event.deltaMode === 1
          ? event.deltaY * 16
          : event.deltaMode === 2
            ? event.deltaY * 400
            : event.deltaY;
      pendingPx += px;
      const rows = Math.trunc(pendingPx / PX_PER_ROW);
      if (rows === 0) return;
      pendingPx -= rows * PX_PER_ROW;
      if (zooming) {
        zoomByWheel(event, current, rows);
        return;
      }
      const now = Date.now();
      const base =
        target !== null && now - lastWheelAt < BURST_IDLE_MS
          ? target
          : current.start;
      lastWheelAt = now;
      target = clampStart(base + rows, current.size);
      chart.dispatchAction({
        type: 'dataZoom',
        startValue: target,
        endValue: target + current.size,
        // 与滑块拖拽等内部路径共用同一条动画策略
        animation: DATA_ZOOM_ANIMATION,
      });
    };

    el.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      el.removeEventListener('wheel', onWheel);
    };
  }, [option]);

  useEffect(() => {
    const chart = instance.current;
    const el = holder.current;
    if (!chart || !el || !categoryHover) return;
    let activeIndex: number | undefined;
    /**
     * 系列清单从**运行时 option** 取，而不是从 option prop 取：
     * chartPresentation 会在最前面插一条「覆盖度」辅助系列，按下标写回去会整体错位
     * 一格——高亮打到辅助系列上、真实系列反而不变。覆盖度那条原样透传（传 {} 即
     * 表示不改），它本来就是全透明的。
     */
    const runtimeSeries = () =>
      ((chart.getOption() as { series?: unknown }).series ?? []) as {
        id?: string;
        type: string;
        data: unknown[];
      }[];
    const setOpacity = (index?: number) => {
      chart.setOption(
        {
          series: runtimeSeries().map((entry) => {
            if (entry.id === COVERAGE_SERIES_ID) return {};
            if (entry.type !== 'bar' && entry.type !== 'line') return {};
            return {
              emphasis: { disabled: true },
              data: entry.data.map((value, dataIndex) => {
                const item: {
                  value?: unknown;
                  itemStyle?: Record<string, unknown>;
                  label?: Record<string, unknown>;
                } =
                  value !== null &&
                  typeof value === 'object' &&
                  !Array.isArray(value)
                    ? (value as {
                        itemStyle?: Record<string, unknown>;
                        label?: Record<string, unknown>;
                      })
                    : { value };
                return {
                  ...item,
                  label: { ...item.label, opacity: 1 },
                  itemStyle: {
                    ...item.itemStyle,
                    opacity:
                      index === undefined || dataIndex === index ? 1 : 0.4,
                  },
                };
              }),
            };
          }),
        },
        // silent：不要让这次「只改透明度」的 setOption 反过来派发 axisPointer 事件——
        // 那会让 ECharts 按上一次的位置重新弹一次提示框，指针明明已经离开了。
        { silent: true },
      );
    };
    const reset = () => {
      if (activeIndex !== undefined) setOpacity();
      activeIndex = undefined;
      // 复位用的 setOption 会让 ECharts 按上一次的位置重放一次 axisPointer 负载，
      // 把提示框带回来。showDelay 保持 0 时这次重放发生在隐藏之前，随后的隐藏会盖住它；
      // 这里再显式收一次，双保险。
      chart.dispatchAction({ type: 'hideTip' });
    };
    const highlightCategory = (event: unknown) => {
      const axes = (event as { axesInfo?: { value: number }[] }).axesInfo;
      const index = axes?.[0]?.value;
      if (index === undefined) {
        reset();
        return;
      }
      if (index === activeIndex) return;
      activeIndex = index;
      setOpacity(index);
    };
    chart.on('updateAxisPointer', highlightCategory);
    const renderer = chart.getZr();
    renderer.on('globalout', reset);
    // zrender 的 globalout 之外再挂一层原生 mouseleave 兜底（合成指针事件偶尔不触发 globalout）
    el.addEventListener('mouseleave', reset);
    return () => {
      el.removeEventListener('mouseleave', reset);
      chart.off('updateAxisPointer', highlightCategory);
      renderer.off('globalout', reset);
    };
  }, [categoryHover, option]);

  /**
   * 单位的定位：**问图表自己的坐标**，别猜。
   *
   * 数值列的数字是由散点系列的标签画的，锚点在值轴末端、再往右 `RIGHT_COLUMN_LABEL_GAP`；
   * 值轴末端的像素位置用 `convertToPixel` 直接换算得到——这样无论 ECharts 因为
   * containLabel 把绘图区收了多少、刻度文字多宽，单位都落在数字的左边缘上。
   *
   * 每次 rendered 都量一次、只在真的变化时 setState（ECharts 的 rendered 事件在
   * 拖动窗口、resize、切粒度时都会触发），所以窗口怎么拖都不会漂。
   */
  const unitText = columnUnit?.text;
  const unitColor = columnUnit?.color;
  useEffect(() => {
    const chart = instance.current;
    if (!chart || !unitText) return;
    const placeColumnUnit = () => {
      const option = chart.getOption() as
        | { xAxis?: { max?: number }[]; yAxis?: { data?: unknown[] }[] }
        | undefined;
      const max = option?.xAxis?.[0]?.max;
      if (typeof max !== 'number') return;
      const px = chart.convertToPixel({ xAxisIndex: 0 }, max);
      if (typeof px !== 'number' || !Number.isFinite(px)) return;
      const next = px + RIGHT_COLUMN_LABEL_GAP;
      // 抖动阈值 0.5px：避免每帧都 setState（rendered 在动画期间会连续触发）
      setUnitLeft((prev) =>
        prev !== null && Math.abs(prev - next) < 0.5 ? prev : next,
      );
      /*
        inline：把单位算进画布内容块——贴在**第一条类目**上方，而不是钉在画布顶边。
        这样「单位 + 各行」是一整块，画布长高时整块一起居中，不会「单位贴顶、下面空一截」。
        行距、首行位置都问图表自己的坐标，不写死像素。
      */
      if (!columnUnitInline) return;
      const firstY = categoryPixelY(chart, 0);
      if (firstY === null) return;
      const rowHeight = categoryRowHeight(
        chart,
        option?.yAxis?.[0]?.data?.length ?? 0,
      );
      const top = firstY - rowHeight / 2 - COLUMN_UNIT_BLOCK_HEIGHT;
      setUnitTop((prev) =>
        prev !== null && Math.abs(prev - top) < 0.5 ? prev : top,
      );
    };
    placeColumnUnit();
    chart.on('rendered', placeColumnUnit);
    return () => {
      chart.off('rendered', placeColumnUnit);
    };
  }, [unitText, columnUnitInline]);

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height,
        /*
          stretch：卡片被同一行撑高时，这块画布跟着长高（flex 子项），
          minHeight 保证卡片没有被撑高时仍是「按行数算出来的」那个高度。
        */
        ...(stretch ? { flex: '1 1 auto', minHeight: height } : {}),
      }}
    >
      <div
        ref={holder}
        style={{ width: '100%', height: stretch ? '100%' : height }}
      />
      {unitText &&
      unitLeft !== null &&
      (!columnUnitInline || unitTop !== null) ? (
        <span
          style={{
            position: 'absolute',
            /*
              默认钉在画布顶边（那一行落在 grid.top 那块本来就空着的上边距里）；
              inline 时贴在第一条类目上方，跟着行区域一起居中。
            */
            top: columnUnitInline ? (unitTop ?? 0) : 0,
            left: unitLeft,
            fontSize: 12,
            lineHeight: '12px',
            color: unitColor,
            // 家具不接鼠标：悬停、点击下钻照旧归图表
            pointerEvents: 'none',
          }}
        >
          {unitText}
        </span>
      ) : null}
    </div>
  );
};
