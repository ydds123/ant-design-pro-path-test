jest.mock('echarts/core', () => ({ use: jest.fn() }));
jest.mock('echarts/charts', () => ({}));
jest.mock('echarts/components', () => ({}));
jest.mock('echarts/features', () => ({}));
jest.mock('echarts/renderers', () => ({}));

import { chartPresentation, truncateCategoryLabel } from './chart';

// 类目标签列固定四个汉字宽：四个字的名称原样保留，更长的截到「三个字 + …」，
// 省略号本身也占一个汉字宽，所以列宽不会被超长名称撑开。
test('category labels are capped at four Han characters', () => {
  expect(truncateCategoryLabel('越界报警', 12)).toBe('越界报警');
  expect(truncateCategoryLabel('其他区域', 14)).toBe('其他区域');
  // 数字/字母按 0.58em 计，SOS求救 不到四个汉字宽，不该被截
  expect(truncateCategoryLabel('SOS求救', 12)).toBe('SOS求救');
  expect(truncateCategoryLabel('公用设施区', 12)).toBe('公用设…');
  expect(truncateCategoryLabel('低电量报警', 12)).toBe('低电量…');
  expect(truncateCategoryLabel('危险源接近', 12)).toBe('危险源…');
});

test('横向条形图类目标签使用固定四字宽并在其中左对齐', () => {
  const option = chartPresentation(
    {
      xAxis: { type: 'value' },
      yAxis: { type: 'category', data: ['作业区域气体报警'] },
      grid: {},
    },
    487,
    248,
  );
  const axis = (
    option.yAxis as Array<{
      axisLabel?: {
        formatter?: (value: string) => string;
        rich?: { category?: { width?: number; align?: string } };
      };
    }>
  )[0];
  expect(axis.axisLabel?.formatter?.('作业区域气体报警')).toBe(
    '{category|作业区…}',
  );
  expect(axis.axisLabel?.rich?.category).toEqual(
    expect.objectContaining({ width: 56, align: 'left' }),
  );
});

test('weekly dates fit without scrolling and axis text is consistent', () => {
  const option = chartPresentation(
    {
      xAxis: {
        type: 'category',
        data: Array.from({ length: 7 }, (_, i) => String(i)),
        // 面板传进来的达标文字色必须原样留着：这里曾经被硬写的 PRESET.gray
        // （#86909C，对白底 3.24:1）覆盖，七八十段轴标签全都不达标
        axisLabel: { color: 'rgba(0, 0, 0, 0.65)' },
      },
      yAxis: { type: 'value' },
      grid: {},
      legend: {},
    },
    487,
    248,
  );
  expect(option.dataZoom).toEqual([]);
  expect(option.xAxis).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        axisLabel: expect.objectContaining({
          fontSize: 14,
          fontWeight: 400,
          color: 'rgba(0, 0, 0, 0.65)',
        }),
      }),
    ]),
  );
});

test('轴文字不写死色值：面板没给色时也不注入低对比灰', () => {
  const option = chartPresentation(
    {
      xAxis: { type: 'category', data: ['a'] },
      yAxis: { type: 'value' },
      grid: {},
    },
    487,
    248,
  );
  const axis = (option.xAxis as { axisLabel?: { color?: string } }[])[0];
  expect(axis.axisLabel?.color).toBeUndefined();
});

test('折线的数据窗口可拉伸、按坐标轴对齐，且不丢数据', () => {
  const data = Array.from({ length: 31 }, (_, i) => String(i));
  const option = chartPresentation(
    { xAxis: { type: 'category', data }, yAxis: { type: 'value' }, grid: {} },
    320,
    248,
  );
  expect(option.dataZoom).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        type: 'inside',
        xAxisIndex: 0,
        filterMode: 'none',
        // 滚轮不交给 ECharts：它不会阻止页面滚动，改由 Chart 组件用 dispatchAction 平移
        moveOnMouseWheel: false,
        moveOnMouseMove: true,
      }),
      // 31 天在 320px 卡片里每点还有约 9px（> MIN_PX_PER_POINT），装得下就整段显示，
      // 不再默认切成 12 天；窗口宽度本身不锁，手柄仍可拉伸。
      expect.objectContaining({ type: 'slider', endValue: 30 }),
    ]),
  );
  // 拖动条不写死 left/right/width：交给 SliderZoomView 按坐标系的 rect 定位，
  // 这样它和上面那条轴线左右对齐。
  const slider = (option.dataZoom as Record<string, unknown>[])[1];
  expect(slider.left).toBeUndefined();
  expect(slider.right).toBeUndefined();
  expect(slider.width).toBeUndefined();
  expect(
    (option.dataZoom as Record<string, unknown>[]).some(
      (item) => item.zoomLock === true,
    ),
  ).toBe(false);
  // 折线不锁跨度上限：日期轴上「多看几天」是有效操作，手柄要能拉
  expect(
    (option.dataZoom as Record<string, unknown>[]).some(
      (item) => item.maxValueSpan != null,
    ),
  ).toBe(false);
  // 但下限要有：窗口塌到 1 天时，filterMode: 'none' 会让全部数据点重叠成一根竖线
  // （实测 30 天区间被刷成 1 天后，趋势图变成一列圆点、提示框列了 26 行）
  expect(option.dataZoom).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ type: 'slider', minValueSpan: 2 }),
    ]),
  );
  expect((option.xAxis as { data: string[] }[])[0].data).toHaveLength(31);
});

test('年区间下折线默认窗口落在数据上，并罩住整段数据', () => {
  const total = 366;
  const dates = Array.from({ length: total }, (_, i) => `d${i}`);
  // 真实数据只覆盖 03-01~04-26（下标 60~116），其余天由 dateRangeList 补成 0
  const values = Array.from({ length: total }, (_, i) =>
    i >= 60 && i <= 89 ? 5 : 0,
  );
  const option = chartPresentation(
    {
      xAxis: { type: 'category', data: dates },
      yAxis: { type: 'value' },
      grid: {},
      series: [{ type: 'line', data: values }],
    },
    485,
    248,
  );
  const slider = (
    option.dataZoom as { type: string; startValue: number; endValue: number }[]
  ).find((item) => item.type === 'slider');
  // 起点对到数据首格，不再从 0 开始铺一片空白
  expect(slider?.startValue).toBe(60);
  // 窗口必须把整段数据罩住（30 天的数据落在 ~62 格的窗口里）
  expect(slider?.startValue).toBeLessThanOrEqual(60);
  expect(slider?.endValue).toBeGreaterThanOrEqual(89);
  // 但不是整条轴：366 个点不能一次全画出来
  expect((slider?.endValue ?? 0) - (slider?.startValue ?? 0) + 1).toBeLessThan(
    total / 2,
  );
  // 窗口是视图，不是数据：整条轴的数据必须原样保留
  expect((option.xAxis as { data: string[] }[])[0].data).toHaveLength(total);
});

test('月区间这种短区间下折线不再切窗口，整段显示', () => {
  const total = 30;
  const option = chartPresentation(
    {
      xAxis: {
        type: 'category',
        data: Array.from({ length: total }, (_, i) => `04-${i + 1}`),
      },
      yAxis: { type: 'value' },
      grid: {},
      series: [
        {
          type: 'line',
          data: Array.from({ length: total }, (_, i) => (i < 26 ? 5 : 0)),
        },
      ],
    },
    485,
    248,
  );
  const slider = (
    option.dataZoom as { type: string; startValue: number; endValue: number }[]
  ).find((item) => item.type === 'slider');
  // 30 天在 485px 下每点还有 16px，没必要再切成半截
  expect(slider?.startValue).toBe(0);
  expect(slider?.endValue).toBe(total - 1);
});

test('同样长度但数据分布不同的两张折线，窗口必须一致', () => {
  // 并排的两张折线图共用同一条日期轴，窗口宽度只许看区间长度，
  // 不许因为「这张图的数据只落在前半段」就切成半截——否则两张图会显示不同的日期段
  const build = (values: number[]) =>
    (
      chartPresentation(
        {
          xAxis: {
            type: 'category',
            data: Array.from({ length: values.length }, (_, i) => `d${i}`),
          },
          yAxis: { type: 'value' },
          grid: {},
          series: [{ type: 'line', data: values }],
        },
        485,
        248,
      ).dataZoom as { type: string; startValue: number; endValue: number }[]
    ).find((item) => item.type === 'slider');
  const full = build(Array.from({ length: 60 }, () => 3));
  const half = build(Array.from({ length: 60 }, (_, i) => (i < 30 ? 3 : 0)));
  expect(half?.startValue).toBe(full?.startValue);
  expect(half?.endValue).toBe(full?.endValue);
});

test('数据几乎铺满长区间时折线窗口仍收在上限内', () => {
  const total = 366;
  const option = chartPresentation(
    {
      xAxis: {
        type: 'category',
        data: Array.from({ length: total }, (_, i) => `d${i}`),
      },
      yAxis: { type: 'value' },
      grid: {},
      series: [{ type: 'line', data: Array.from({ length: total }, () => 7) }],
    },
    485,
    248,
  );
  const slider = (
    option.dataZoom as { type: string; startValue: number; endValue: number }[]
  ).find((item) => item.type === 'slider');
  const span = (slider?.endValue ?? 0) - (slider?.startValue ?? 0) + 1;
  expect(slider?.startValue).toBe(0);
  // 点几乎铺满整条轴 → 仍按「每点至少 MIN_PX_PER_POINT」收在上限内
  expect(span).toBeGreaterThan(20);
  expect(span).toBeLessThan(total / 2);
});

test('数据贴着末尾时窗口不越界', () => {
  const total = 366;
  const values = Array.from({ length: total }, (_, i) =>
    i >= total - 10 ? 3 : 0,
  );
  const option = chartPresentation(
    {
      xAxis: {
        type: 'category',
        data: Array.from({ length: total }, (_, i) => `d${i}`),
      },
      yAxis: { type: 'value' },
      grid: {},
      series: [{ type: 'line', data: values }],
    },
    485,
    248,
  );
  const slider = (
    option.dataZoom as { type: string; startValue: number; endValue: number }[]
  ).find((item) => item.type === 'slider');
  expect(slider?.endValue).toBe(total - 1);
  // 末尾顶住不越界，同时整段数据仍在窗口里
  expect(slider?.startValue).toBeLessThanOrEqual(total - 10);
  expect(slider?.startValue).toBeGreaterThanOrEqual(0);
});

test('整段无数据时折线窗口保持原样，不乱跳', () => {
  const option = chartPresentation(
    {
      xAxis: {
        type: 'category',
        data: Array.from({ length: 60 }, (_, i) => `d${i}`),
      },
      yAxis: { type: 'value' },
      grid: {},
      series: [{ type: 'line', data: Array.from({ length: 60 }, () => 0) }],
    },
    485,
    248,
  );
  const slider = (
    option.dataZoom as { type: string; startValue: number }[]
  ).find((item) => item.type === 'slider');
  expect(slider?.startValue).toBe(0);
});

test('折线的滑块轨道带出「有数据」色带，且不给条形图加', () => {
  const total = 366;
  const values = Array.from({ length: total }, (_, i) =>
    i >= 60 && i <= 116 ? 4 : 0,
  );
  const line = chartPresentation(
    {
      xAxis: {
        type: 'category',
        data: Array.from({ length: total }, (_, i) => `d${i}`),
      },
      yAxis: { type: 'value' },
      grid: {},
      series: [{ type: 'line', data: values }],
    },
    485,
    248,
  );
  const series = line.series as {
    id?: string;
    type?: string;
    silent?: boolean;
    tooltip?: { show?: boolean };
    data?: number[];
  }[];
  // 必须排在最前：SliderZoomView 只拿目标轴上第一条 line/bar 画数据阴影
  expect(series[0].id).toBe('coverage');
  expect(series[0].silent).toBe(true);
  expect(series[0].tooltip).toEqual({ show: false });
  // 真实系列顺序不变，不能被打乱（提示框/下钻都按 seriesName 认人）
  expect(series[1]).toBe((line.series as unknown[])[1]);
  expect(
    (line.series as { type?: string }[]).filter((s) => s.type === 'line'),
  ).toHaveLength(2);
  // 有数据段 1、空白段 0 —— 阴影高度 = 值 ÷ 最大值 × 轨道高，于是画成一条齐平的带
  const coverage = series[0].data ?? [];
  expect(coverage).toHaveLength(total);
  expect(coverage[59]).toBe(0);
  expect(coverage[60]).toBe(1);
  expect(coverage[116]).toBe(1);
  expect(coverage[117]).toBe(0);
  expect(coverage.filter((v) => v === 1)).toHaveLength(57);

  const slider = (
    line.dataZoom as {
      type: string;
      showDataShadow?: boolean;
      dataBackground?: unknown;
      selectedDataBackground?: unknown;
      fillerColor?: string;
    }[]
  ).find((item) => item.type === 'slider');
  expect(slider?.showDataShadow).toBe(true);
  // 色带透明度：窗口外实一点、窗口内更深，用来区分「有数据」和「窗口在哪」。
  // 给到 0.2 时实测几乎看不出颜色（6px 轨道 + 带宽只有 62.5%），所以钉住现在的值。
  expect(slider?.dataBackground).toEqual({
    lineStyle: { opacity: 0 },
    areaStyle: { color: '#165DFF', opacity: 0.45 },
  });
  expect(slider?.selectedDataBackground).toEqual({
    lineStyle: { opacity: 0 },
    areaStyle: { color: '#165DFF', opacity: 0.75 },
  });
  // 窗口蒙版保持 40%（与条形图一致）：压淡到 15% 时窗口落在无数据段上
  // 跟轨道几乎同色，「窗口在哪」就看不出来了
  expect(slider?.fillerColor).toBe('rgba(134,144,156,0.4)');

  // 条形图的轨道没有空白段要标，保持原样：不开阴影、蒙版仍是 40%
  const bar = chartPresentation(
    {
      xAxis: { type: 'value' },
      yAxis: {
        type: 'category',
        data: Array.from({ length: 20 }, (_, i) => `区域${i}`),
      },
      grid: {},
      series: [{ type: 'bar', data: Array.from({ length: 20 }, () => 3) }],
    },
    485,
    248,
  );
  expect(
    (bar.series as { id?: string }[]).some((s) => s.id === 'coverage'),
  ).toBe(false);
  const barSlider = (
    bar.dataZoom as {
      type: string;
      showDataShadow?: boolean;
      fillerColor?: string;
    }[]
  ).find((item) => item.type === 'slider');
  expect(barSlider?.showDataShadow).toBe(false);
  expect(barSlider?.fillerColor).toBe('rgba(134,144,156,0.4)');
});

test('覆盖度系列不会重复叠加，也不污染原 option', () => {
  const original = {
    xAxis: {
      type: 'category',
      data: Array.from({ length: 40 }, (_, i) => `d${i}`),
    },
    yAxis: { type: 'value' },
    grid: {},
    series: [
      {
        type: 'line',
        data: Array.from({ length: 40 }, (_, i) => (i < 20 ? 2 : 0)),
      },
    ],
  };
  const first = chartPresentation(original, 485, 248);
  const second = chartPresentation(first, 485, 248);
  const countOf = (o: object) =>
    (o as { series: { id?: string }[] }).series.filter(
      (s) => s.id === 'coverage',
    ).length;
  // 传入已经带覆盖度系列的 option（resize 时会走这条路径）也不该再插一条
  expect(countOf(first)).toBe(1);
  expect(countOf(second)).toBe(1);
  // 原 option 不能被就地改写：面板每次渲染都复用它
  expect((original.series as unknown[]).length).toBe(1);
});

test('条形图的数据窗口锁尺寸只允许平移，且放不下就开窗', () => {
  const areas = Array.from({ length: 9 }, (_, i) => `区域${i}`);
  const barOption = chartPresentation(
    {
      xAxis: { type: 'value' },
      yAxis: { type: 'category', data: areas },
      grid: {},
      series: [{ type: 'bar', data: areas.map((_, i) => i + 1) }],
    },
    485,
    248,
  );
  // 9 行 > 一屏可读的 6 行 → 开窗口；zoomLock 锁住尺寸，两端手柄不参与拖拽
  expect(barOption.dataZoom).toHaveLength(2);
  expect(
    (barOption.dataZoom as Record<string, unknown>[]).every(
      (item) => item.zoomLock === true,
    ),
  ).toBe(true);
  // 只锁 zoomLock 挡不住「在轨道空白处按住拖拽重新框选区间」（实测能把 7 行的窗口
  // 改成 4 行），所以跨度也钉死成 readable-1 = 5 个类目索引；平移不受影响。
  expect(barOption.dataZoom).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        type: 'slider',
        endValue: 5,
        minValueSpan: 5,
        maxValueSpan: 5,
        handleSize: 0,
      }),
    ]),
  );
});

test('weekly dates fit at the real card width without a window', () => {
  // 1680px 视口下卡片内容区就是 405px；7 天必须全部可见，
  // 早期按 `width - 100` 估算可读容量，1280/1680 下都把 7 天截成了 3~5 天窗口
  const option = chartPresentation(
    {
      xAxis: {
        type: 'category',
        data: ['04-20', '04-21', '04-22', '04-23', '04-24', '04-25', '04-26'],
      },
      yAxis: { type: 'value' },
      grid: { right: 16 },
      legend: {},
    },
    405,
    248,
  );
  expect(option.dataZoom).toEqual([]);
});

test('value axes cap their tick count so numbers cannot overlap', () => {
  const option = chartPresentation(
    {
      xAxis: { type: 'value', max: 600 },
      yAxis: { type: 'category', data: ['a', 'b', 'c', 'd', 'e', 'f'] },
      grid: { right: 62 },
    },
    272,
    248,
  );
  const xAxis = (
    option.xAxis as { splitNumber?: number; axisLabel?: object }[]
  )[0];
  expect(xAxis.splitNumber).toBeGreaterThanOrEqual(2);
  // 272px 卡片下 7 个刻度（0 100 … 600）放不下，必须收敛
  expect(xAxis.splitNumber).toBeLessThanOrEqual(4);
  expect(xAxis.axisLabel).toEqual(
    expect.objectContaining({ hideOverlap: true }),
  );
});

test('右轴名不会探出容器右边缘', () => {
  const option = chartPresentation(
    {
      xAxis: { type: 'category', data: ['a', 'b', 'c', 'd', 'e', 'f'] },
      yAxis: [
        { type: 'value' },
        // 「处理时长」按 12px 算宽 48，半个字宽 24
        { type: 'value', name: '处理时长' },
      ],
      grid: { right: 12 },
    },
    485,
    248,
  );
  // 隐藏右轴上的系列后刻度消失、绘图区会右推，轴名居中在轴线上就会超出容器被裁
  // （实测被切成「处理时」），所以右边距至少要留出半个名字宽
  expect((option.grid as { right: number }).right).toBeGreaterThanOrEqual(28);
});

test('没有右轴名时不动右边距', () => {
  const option = chartPresentation(
    {
      xAxis: { type: 'category', data: ['a', 'b', 'c', 'd', 'e', 'f'] },
      yAxis: { type: 'value' },
      grid: { right: 12 },
    },
    485,
    248,
  );
  expect((option.grid as { right: number }).right).toBe(12);
});

test('legend and axis name do not share a row', () => {
  const option = chartPresentation(
    {
      xAxis: { type: 'value', max: 600 },
      yAxis: [
        { type: 'category', data: ['a', 'b', 'c', 'd', 'e', 'f'] },
        // 「总计」这类只有轴名可见的右轴
        { type: 'value', name: '总计', min: 0, max: 1 },
      ],
      grid: { top: 34, right: 62 },
      legend: {},
      series: [{ name: '内部员工' }, { name: '承包商人员' }],
    },
    405,
    248,
  );
  const yAxis = option.yAxis as { name?: string; nameGap?: number }[];
  // nameGap 要躲开刻度的上探：11px 的刻度文字会高出轴端约 5.5px，
  // 取 4 时轴名底边正好压在顶格刻度上（实测「处理时长」和 25 叠在一起）
  expect(yAxis[1].nameGap).toBe(12);
  // 图例占一行、轴名再占一行，两者不能挤在同一行
  expect((option.grid as { top: number }).top).toBeGreaterThanOrEqual(42);
});

test('a wrapping legend pushes the axis name further down', () => {
  const wide = chartPresentation(
    {
      xAxis: { type: 'category', data: ['04-20', '04-21', '04-22'] },
      yAxis: [
        { type: 'value', name: '次数' },
        { type: 'value', name: '处理时长' },
      ],
      legend: {},
      series: [
        { name: '聚集风险次数（次）' },
        { name: '平均处理时长（分钟）' },
      ],
    },
    272,
    248,
  );
  const narrow = chartPresentation(
    {
      xAxis: { type: 'category', data: ['04-20', '04-21', '04-22'] },
      yAxis: [
        { type: 'value', name: '次数' },
        { type: 'value', name: '处理时长' },
      ],
      legend: {},
      series: [
        { name: '聚集风险次数（次）' },
        { name: '平均处理时长（分钟）' },
      ],
    },
    405,
    248,
  );
  const topOf = (o: object) => (o as { grid: { top: number } }).grid.top;
  // 272px 下两个长图例项必然换行，图例高度翻倍 → 轴名要让出更多空间
  expect(topOf(wide)).toBeGreaterThan(topOf(narrow));
});

test('overflowing rows use the vertical category axis', () => {
  const option = chartPresentation(
    {
      xAxis: { type: 'value' },
      yAxis: {
        type: 'category',
        data: Array.from({ length: 20 }, (_, i) => String(i)),
      },
      grid: {},
    },
    487,
    248,
  );
  expect(option.dataZoom).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ yAxisIndex: 0, type: 'slider' }),
    ]),
  );
});

test('pie layout is not changed by Cartesian presentation rules', () => {
  const option = { series: [{ type: 'pie', radius: '82%' }] };
  expect(chartPresentation(option, 487, 196)).toBe(option);
});

test('动画时长显式钉住，并在系统要求减少动态效果时关闭', () => {
  const cartesian = () =>
    chartPresentation(
      {
        xAxis: { type: 'category', data: ['a', 'b', 'c'] },
        yAxis: { type: 'value' },
        grid: {},
      },
      405,
      248,
    );

  const normal = cartesian();
  // 不吃 ECharts 默认值（入场 1000ms / 更新 500ms）
  expect(normal.animation).toBe(true);
  expect(normal.animationDuration).toBe(200);
  expect(normal.animationDurationUpdate).toBe(260);

  const original = window.matchMedia;
  // @ts-expect-error 测试里只关心 matches 这一个字段
  window.matchMedia = () => ({ matches: true });
  const reduced = cartesian();
  window.matchMedia = original;

  expect(reduced.animation).toBe(false);
});
