/**
 * 人员定位数据看板 —— 色值单一来源
 *
 * 规则（对齐可视化体系）：
 *   1. 语义色（成功 / 危险 / 警告 / 信息）使用可视化规范的固定色。
 *   2. 分类色板按固定顺序分配给「分类数据」（人员类型、报警类型等），
 *      同一维度在整个看板里始终同色，避免同一实体在两个模块里换颜色。
 *   3. 顺序色板（蓝色由浅到深）只用于表达数值大小 / 梯度，不用于分类。
 *
 * 色值取自项目参考的可视化色板，图表暂不使用渐变。
 */

/** 可视化基础色 */
export const PRESET = {
  blue: '#165DFF',
  cyan: '#14C9C9',
  gold: '#F7BA1E',
  purple: '#722ED1',
  lightBlue: '#3491FA',
  magenta: '#D91AD9',
  orange: '#FF7D00',
  lime: '#9FDB1D',
  green: '#00B42A',
  geekblue: '#0E42D2',
  red: '#F53F3F',
  yellow: '#F7BA1E',
  gray: '#86909C',
} as const;

/** 分类色板：按此顺序取色 */
export const CATEGORICAL = [
  PRESET.blue,
  PRESET.cyan,
  PRESET.gold,
  PRESET.purple,
  PRESET.lightBlue,
  PRESET.magenta,
  PRESET.orange,
  PRESET.lime,
];

/** 蓝色顺序色板（由浅到深），表示数值梯度 */
export const BLUE_RAMP = [
  '#BEDAFF',
  '#94BFFF',
  '#6AA1FF',
  '#4080FF',
  '#165DFF',
  '#0E42D2',
  '#072CA6',
  '#031A79',
];

/** 图表填充 / 图例色块与参考色板保持一致 */
export const FILL = {
  red: PRESET.red,
  orange: PRESET.orange,
  gold: PRESET.gold,
  green: PRESET.green,
  cyan: PRESET.cyan,
  blue: PRESET.blue,
  geekblue: PRESET.geekblue,
  purple: PRESET.purple,
  magenta: PRESET.magenta,
  gray: PRESET.gray,
} as const;

/** 解析 #rgb / #rrggbb / rgb() / rgba() 为 [r,g,b]；解析不了返回 null */
function parseRgb(input: string): [number, number, number] | null {
  const value = input.trim();
  if (value.startsWith('#')) {
    const hex = value.slice(1);
    const full =
      hex.length === 3
        ? hex
            .split('')
            .map((c) => c + c)
            .join('')
        : hex;
    if (full.length !== 6) return null;
    return [0, 2, 4].map((i) => Number.parseInt(full.slice(i, i + 2), 16)) as [
      number,
      number,
      number,
    ];
  }
  const matched = /^rgba?\(([^)]+)\)$/.exec(value);
  if (!matched) return null;
  const parts = matched[1]
    .split(/[\s,/]+/)
    .filter(Boolean)
    .map(Number);
  if (parts.length < 3 || parts.slice(0, 3).some(Number.isNaN)) return null;
  return [parts[0], parts[1], parts[2]];
}

/**
 * 把 color 按 ratio 混到 base 上，返回 rgb()。
 *
 * ECharts 的 rich 文本走 zrender 自己的颜色解析，**不认识 CSS 的 color-mix()**
 * （传进去会被当成非法颜色丢弃），所以图表里的淡色底必须在 JS 里算成具体色值。
 * DOM 侧仍用 CSS color-mix，两边视觉一致。
 */
export function mixOn(base: string, color: string, ratio: number): string {
  const b = parseRgb(base) ?? [255, 255, 255];
  const c = parseRgb(color) ?? [0, 0, 0];
  const out = b.map((v, i) => Math.round(v + (c[i] - v) * ratio));
  return `rgb(${out[0]}, ${out[1]}, ${out[2]})`;
}

/**
 * 标签文字色：把分类色压到 55% 深度（同色相、更暗）当文字色。
 *
 * 直接用分类色写字不行：金 / 青 / 青柠这些本来就亮，压在 10% 同色底上实测只有
 * 1.6~2.9:1，12px 小字根本读不出来（WCAG AA 要 4.5:1）。压到 55% 后实测 4.8~9.8:1，
 * 色相还认得出，颜色身份交给底色和描边承担。
 */
export const tagTextColor = (color: string): string =>
  mixOn('#000000', color, 0.55);

/** 图表通用色 */
export const CHART = {
  hoverBand: 'rgba(134,144,156,0.06)',
  /** 条形底轨的亮色兜底值；渲染时应优先用 token.colorFillTertiary 以适配暗色 */
  track: '#f0f0f0',
  /** 单系列条形使用分类色板主蓝，不使用渐变 */
  bar: PRESET.blue,
  /** 作业时段底色：与标注文字同色系的低透明度版本 */
  annotationBlue: 'rgba(22,93,255,0.08)',
  annotationOrange: 'rgba(255,125,0,0.10)',
} as const;

/**
 * 响应阶段为分类比较，使用蓝 / 青 / 黄区分三个环节。
 */
export const STAGE_RAMP = [PRESET.blue, PRESET.cyan, PRESET.gold];

/** 名次徽标：前三名 红 / 橙 / 金（均取达标填充色），其余走中性灰 */
export const RANK_BADGE = [FILL.red, FILL.orange, FILL.gold];

/** 普通排名条统一主蓝，不用颜色暗示异常。 */
export const RANK_BAR = [
  PRESET.blue,
  PRESET.blue,
  PRESET.blue,
  PRESET.blue,
  PRESET.blue,
  PRESET.blue,
];

/**
 * 面板标题图标色。
 * 单一蓝为主，只在语义明确的地方破例（区域=青、高频=橙、响应=绿），
 * 避免十个面板十种颜色削弱整体统一感。
 */
export const PANEL_ICON = {
  online: PRESET.blue,
  alarmMetric: PRESET.red,
  alarmType: PRESET.blue,
  alarmTrend: PRESET.blue,
  areaPopulation: PRESET.cyan,
  battery: PRESET.gold,
  hotspot: PRESET.orange,
  gatherTrend: PRESET.blue,
  gatherArea: PRESET.geekblue,
  closedLoop: PRESET.blue,
  response: PRESET.green,
} as const;
