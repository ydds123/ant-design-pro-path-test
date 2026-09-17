#!/usr/bin/env node
/**
 * 人员定位数据看板 —— 数据生成脚本
 *
 * 用途：生成看板 10 个模块所依赖的明细数据（3 份 JSON），供页面直接 import。
 *
 * 设计原则：
 *   1. 只产出「明细」，不产出任何聚合结果。所有图表数字一律由前端聚合函数从明细算出，
 *      这样 A 图说 128、B 图说 130 这类不自洽不可能发生。
 *   2. 每个统计周期内，各维度的边际分布都在生成时被精确锁定（见 PERIODS），因此
 *         Σ 报警类型 == Σ 报警状态 == Σ 报警区域 == Σ 报警人员身份 == Σ 按日 == 周期报警总数
 *         Σ 区域人数总计 == Σ 人员类型人数 == 在线总人数
 *      是全等关系，而不是「差不多」。
 *   3. 覆盖 14 天（本周 + 上周）与 3 次快照，因此「较上期 / 较昨日」也是从明细聚合出来的，
 *      而不是写死的百分比。
 *   4. 用确定性种子伪随机（mulberry32），同一种子必然产出完全相同的文件，可复现、可换数。
 *
 * 用法：
 *   node scripts/generate-personnel-positioning-data.mjs            # 默认 seed=20240426
 *   node scripts/generate-personnel-positioning-data.mjs --seed=42  # 换一套数据
 *
 * 输出：src/pages/personnel-positioning-dashboard/data/
 *   - dashboard-config.json   维度定义（区域 / 报警类型 / 报警状态 / 人员类型 / 班次 / 口径）
 *   - alarm-records.json      报警明细（14 天）
 *   - person-positions.json   人员位置快照明细（3 次快照）
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(
  __dirname,
  '..',
  'src',
  'pages',
  'personnel-positioning-dashboard',
  'data',
);

// ---------------------------------------------------------------------------
// 确定性伪随机
// ---------------------------------------------------------------------------

/** mulberry32：小而快的可播种 PRNG，保证跨平台结果一致 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const seedArg = process.argv.find((a) => a.startsWith('--seed='));
const SEED = seedArg ? Number.parseInt(seedArg.split('=')[1], 10) : 20240426;
const rng = mulberry32(SEED);

const randInt = (min, max) => min + Math.floor(rng() * (max - min));
const pick = (arr) => arr[Math.floor(rng() * arr.length)];

/** 近似正态（三次均匀求和），用于生成更自然的时长分布 */
const randNormal = (mean, sd) => {
  const u = (rng() + rng() + rng()) / 3;
  return Math.max(1, Math.round(mean + (u - 0.5) * 2 * sd * 1.732));
};

/** Fisher-Yates 洗牌（就地） */
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * 把「各取值的条数」展开成待洗牌数组。
 * 这是本脚本保证边际分布精确的核心手法：展开 → 洗牌 → 逐个 zip。
 * 因为每个维度的多重集合完全不变，所以各维度合计必然相等，无需任何"修补"逻辑。
 */
const expand = (counts) =>
  Object.entries(counts).flatMap(([value, n]) => Array(n).fill(value));

const sum = (counts) => Object.values(counts).reduce((a, b) => a + b, 0);

/** 日期加减（'YYYY-MM-DD'，按 UTC 计算，避免时区把日期推偏一天） */
function addDays(date, n) {
  const t = new Date(`${date}T00:00:00Z`).getTime() + n * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// 维度定义（写进 dashboard-config.json，页面与聚合函数都从这里取值）
//
// 色值统一取自项目参考的可视化色板，与前端 palette.ts 同一套来源：
//   - 人员类型、报警类型 = 分类色板成员
//   - 报警状态 = 语义递进（红=待确认 → 橙=待处理 → 蓝=处理中 → 绿=已处理 → 淡蓝=已关闭）
// 不要在这里临时挑色，否则同一个实体在两个模块里会不同色。
// ---------------------------------------------------------------------------

const PERSON_TYPES = [
  { code: 'internal', name: '内部员工', color: '#165DFF' },
  { code: 'contractor', name: '承包商人员', color: '#14C9C9' },
  { code: 'visitor', name: '访客/物流司机', color: '#F7BA1E' },
];

const AREAS = [
  { code: 'AREA_PROD', name: '生产区' },
  { code: 'AREA_WAREHOUSE', name: '仓储区' },
  { code: 'AREA_OFFICE', name: '办公区' },
  { code: 'AREA_UTILITY', name: '公用设施区' },
  { code: 'AREA_LOGISTICS', name: '物流通道' },
  { code: 'AREA_OTHER', name: '其他区域' },
  { code: 'AREA_TANK', name: '罐区' },
  { code: 'AREA_LOADING', name: '装卸区' },
  { code: 'AREA_WWT', name: '污水处理区' },
  { code: 'AREA_MAINT', name: '检修车间' },
  { code: 'AREA_WEIGH', name: '地磅房' },
];

const ALARM_TYPES = [
  { code: 'out_of_bounds', name: '越界报警', color: '#F53F3F' },
  { code: 'collect', name: '聚集报警', color: '#FF7D00' },
  { code: 'delay', name: '滞留报警', color: '#F7BA1E' },
  { code: 'one_key', name: 'SOS求救', color: '#722ED1' },
  { code: 'fence', name: '电子围栏', color: '#14C9C9' },
  { code: 'low_battery', name: '低电量报警', color: '#3491FA' },
  { code: 'other', name: '其他报警', color: '#86909C' },
  { code: 'offline', name: '设备离线', color: '#D91AD9' },
  { code: 'static', name: '静止超时', color: '#9FDB1D' },
  { code: 'intrusion', name: '违规闯入', color: '#0E42D2' },
  { code: 'overcrowd', name: '超员报警', color: '#00B42A' },
  { code: 'approach', name: '危险源接近', color: '#165DFF' },
];

const ALARM_STATUSES = [
  { code: 'to_confirm', name: '待确认', color: '#F53F3F' },
  { code: 'to_handle', name: '待处理', color: '#FF7D00' },
  { code: 'handling', name: '处理中', color: '#165DFF' },
  { code: 'handled_not_closed', name: '已处理未消警', color: '#00B42A' },
  // 消警是生命周期的最后一态；有了它 duration_sec（报警→消警）才有值，
  // 「响应效率分析」的第三根柱子才有口径可言
  { code: 'closed', name: '已消警', color: '#0FC6C2' },
];

/**
 * 班次时段。夜班跨零点，聚合函数按「小时」判定，不按日期区间。
 * 判定顺序：先白班 → 再交接班 → 剩下都算夜班。
 */
const SHIFTS = [
  { code: 'day', name: '白班', startHour: 8, endHour: 16 },
  { code: 'swing', name: '交接班', startHour: 16, endHour: 18 },
  { code: 'night', name: '夜班', startHour: 18, endHour: 8 },
];

/** 快照时刻（页面上「实时数据」显示的时间） */
const SNAPSHOT_TIME = '2024-04-26 14:28:36';

// ---------------------------------------------------------------------------
// 生成目标（各周期的边际分布，精确锁定；脚本启动时会先自检）
// ---------------------------------------------------------------------------

/**
 * 最大余额法：把 total 按 weights 的比例拆成整数，且**合计精确等于 total**。
 * 有了它，历史区间就不用手写几百个数字，边际合计仍然严格自洽。
 */
function largestRemainder(total, weights) {
  const entries = Object.entries(weights);
  const sumW = entries.reduce((a, [, w]) => a + w, 0);
  const raw = entries.map(([k, w]) => [k, (w / sumW) * total]);
  const floors = raw.map(([k, v]) => [k, Math.floor(v)]);
  const assigned = floors.reduce((a, [, v]) => a + v, 0);
  if (assigned === total) return Object.fromEntries(floors);

  // 余数从大到小依次补 1，保证补满到 total
  const remainders = raw
    .map(([k, v], i) => [k, v - floors[i][1]])
    .sort((a, b) => b[1] - a[1]);
  const result = Object.fromEntries(floors);
  let need = total - assigned;
  let idx = 0;
  while (need > 0) {
    result[remainders[idx % remainders.length][0]] += 1;
    need -= 1;
    idx += 1;
  }
  return result;
}

/**
 * 各维度在「未指定精确分布」的区间里按这些权重折算。
 * 权重取自本项目周期（04-20~04-26）的实际比例，保证历史区间与当前区间
 * 的类型/状态/区域/人员身份结构一致，跨期对比才有意义。
 */
const MARGINAL_WEIGHTS = {
  byType: {
    out_of_bounds: 0.26,
    collect: 0.17,
    delay: 0.12,
    one_key: 0.09,
    fence: 0.07,
    // 「其他报警」里析出低电量报警：终端电量告警本就是独立类型，不该混在兜底桶里
    low_battery: 0.04,
    other: 0.03,
    offline: 0.07,
    static: 0.06,
    intrusion: 0.04,
    overcrowd: 0.03,
    approach: 0.02,
  },
  byStatus: {
    to_confirm: 0.06,
    to_handle: 0.14,
    handling: 0.2,
    handled_not_closed: 0.18,
    closed: 0.42,
  },
  byArea: {
    AREA_PROD: 0.3,
    AREA_WAREHOUSE: 0.16,
    AREA_OFFICE: 0.09,
    AREA_UTILITY: 0.06,
    AREA_LOGISTICS: 0.05,
    AREA_OTHER: 0.04,
    AREA_TANK: 0.1,
    AREA_LOADING: 0.07,
    AREA_WWT: 0.05,
    AREA_MAINT: 0.05,
    AREA_WEIGH: 0.03,
  },
  byPersonType: { internal: 0.6, contractor: 0.29, visitor: 0.11 },
};

/** 周末略低的周节奏，下标 = getUTCDay()（0=周日） */
const WEEKDAY_BASE = [11, 15, 16, 18, 17, 16, 12];

/** 按周节奏 + 确定性扰动，生成一段区间的逐日条数 */
function buildDailyCounts(from, to) {
  const out = {};
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const wd = new Date(`${d}T00:00:00Z`).getUTCDay();
    out[d] = WEEKDAY_BASE[wd] + randInt(-2, 3);
  }
  return out;
}

/** 把一个区间补齐成完整的边际分布（显式指定的原样返回） */
function resolveBlock(block) {
  if (!block.weights) return block;
  const total = sum(block.byDate);
  return {
    ...block,
    byType: largestRemainder(total, block.weights.byType),
    byStatus: largestRemainder(total, block.weights.byStatus),
    byArea: largestRemainder(total, block.weights.byArea),
    byPersonType: largestRemainder(total, block.weights.byPersonType),
  };
}

const PERIODS = [
  {
    name: 'history',
    label: '历史区间 2024-03-01 ~ 2024-04-12（支撑月粒度环比）',
    byDate: buildDailyCounts('2024-03-01', '2024-04-12'),
    weights: MARGINAL_WEIGHTS,
  },
  {
    name: 'previous',
    label: '上一周期 2024-04-13 ~ 2024-04-19',
    byDate: {
      '2024-04-13': 12,
      '2024-04-14': 13,
      '2024-04-15': 15,
      '2024-04-16': 14,
      '2024-04-17': 16,
      '2024-04-18': 13,
      '2024-04-19': 12,
    },
    byType: {
      out_of_bounds: 24,
      collect: 16,
      delay: 11,
      one_key: 8,
      fence: 7,
      low_battery: 4,
      other: 3,
      offline: 6,
      static: 5,
      intrusion: 4,
      overcrowd: 3,
      approach: 4,
    },
    byStatus: {
      to_confirm: 7,
      to_handle: 13,
      handling: 19,
      handled_not_closed: 17,
      closed: 39,
    },
    byArea: {
      AREA_PROD: 28,
      AREA_WAREHOUSE: 15,
      AREA_OFFICE: 9,
      AREA_UTILITY: 6,
      AREA_LOGISTICS: 5,
      AREA_OTHER: 3,
      AREA_TANK: 11,
      AREA_LOADING: 7,
      AREA_WWT: 5,
      AREA_MAINT: 4,
      AREA_WEIGH: 2,
    },
    byPersonType: { internal: 57, contractor: 28, visitor: 10 },
  },
  {
    name: 'current',
    label: '本周期 2024-04-20 ~ 2024-04-26',
    byDate: {
      '2024-04-20': 14,
      '2024-04-21': 16,
      '2024-04-22': 19,
      '2024-04-23': 22,
      '2024-04-24': 18,
      '2024-04-25': 21,
      '2024-04-26': 18,
    },
    byType: {
      out_of_bounds: 34,
      collect: 22,
      delay: 15,
      one_key: 12,
      fence: 9,
      low_battery: 5,
      other: 4,
      offline: 8,
      static: 7,
      intrusion: 5,
      overcrowd: 4,
      approach: 3,
    },
    byStatus: {
      to_confirm: 8,
      to_handle: 18,
      handling: 26,
      handled_not_closed: 24,
      closed: 52,
    },
    byArea: {
      AREA_PROD: 38,
      AREA_WAREHOUSE: 20,
      AREA_OFFICE: 12,
      AREA_UTILITY: 8,
      AREA_LOGISTICS: 6,
      AREA_OTHER: 5,
      AREA_TANK: 15,
      AREA_LOADING: 9,
      AREA_WWT: 6,
      AREA_MAINT: 6,
      AREA_WEIGH: 3,
    },
    byPersonType: { internal: 76, contractor: 38, visitor: 14 },
  },
];

/** 人员位置快照：三月末、上周期末、本周昨日、本周今日。支撑日/周/月三档环比 */
const SNAPSHOTS = [
  {
    date: '2024-03-31',
    byType: { internal: 648, contractor: 381, visitor: 158 },
    byArea: {
      AREA_PROD: 499,
      AREA_WAREHOUSE: 203,
      AREA_OFFICE: 120,
      AREA_UTILITY: 106,
      AREA_LOGISTICS: 0,
      AREA_OTHER: 89,
      AREA_TANK: 60,
      AREA_LOADING: 40,
      AREA_WWT: 30,
      AREA_MAINT: 25,
      AREA_WEIGH: 15,
    },
  },
  {
    date: '2024-04-19',
    byType: { internal: 655, contractor: 390, visitor: 162 },
    byArea: {
      AREA_PROD: 506,
      AREA_WAREHOUSE: 208,
      AREA_OFFICE: 122,
      AREA_UTILITY: 108,
      AREA_LOGISTICS: 0,
      AREA_OTHER: 93,
      AREA_TANK: 60,
      AREA_LOADING: 40,
      AREA_WWT: 30,
      AREA_MAINT: 25,
      AREA_WEIGH: 15,
    },
  },
  {
    date: '2024-04-25',
    byType: { internal: 664, contractor: 402, visitor: 156 },
    byArea: {
      AREA_PROD: 512,
      AREA_WAREHOUSE: 213,
      AREA_OFFICE: 125,
      AREA_UTILITY: 111,
      AREA_LOGISTICS: 0,
      AREA_OTHER: 91,
      AREA_TANK: 60,
      AREA_LOADING: 40,
      AREA_WWT: 30,
      AREA_MAINT: 25,
      AREA_WEIGH: 15,
    },
  },
  {
    date: '2024-04-26',
    byType: { internal: 682, contractor: 436, visitor: 150 },
    byArea: {
      AREA_PROD: 530,
      AREA_WAREHOUSE: 221,
      AREA_OFFICE: 129,
      AREA_UTILITY: 114,
      AREA_LOGISTICS: 0,
      AREA_OTHER: 104,
      AREA_TANK: 60,
      AREA_LOADING: 40,
      AREA_WWT: 30,
      AREA_MAINT: 25,
      AREA_WEIGH: 15,
    },
  },
];

/** 默认统计周期 */
const DEFAULT_DATE_RANGE = ['2024-04-20', '2024-04-26'];

// 生成前自检：写死的目标自己必须自洽，否则立刻报错而不是产出脏数据
function assertTargetsConsistent() {
  for (const raw of PERIODS) {
    const p = resolveBlock(raw);
    const totals = {
      按日: sum(p.byDate),
      按类型: sum(p.byType),
      按状态: sum(p.byStatus),
      按区域: sum(p.byArea),
      按人员身份: sum(p.byPersonType),
    };
    if (new Set(Object.values(totals)).size !== 1) {
      throw new Error(
        `[TARGETS] 周期 ${p.name} 报警各维度合计不一致：${JSON.stringify(totals)}`,
      );
    }
  }
  for (const s of SNAPSHOTS) {
    if (sum(s.byType) !== sum(s.byArea)) {
      throw new Error(
        `[TARGETS] 快照 ${s.date} 区域合计 ${sum(s.byArea)} != 人员类型合计 ${sum(s.byType)}`,
      );
    }
  }
}

// ---------------------------------------------------------------------------
// 人名池
// ---------------------------------------------------------------------------

const SURNAMES =
  '张王李赵刘陈杨黄周吴徐孙马朱胡林郭何高罗郑梁谢宋唐许韩冯邓曹彭曾肖田董袁潘于蒋蔡余杜叶程苏魏吕丁任沈姚卢姜崔钟谭陆汪范金石廖贾夏韦付方白邹孟熊秦邱江尹薛段雷侯龙史陶黎贺顾毛郝龚邵万钱严戴莫孔向汤'.split(
    '',
  );
const GIVEN =
  '伟芳娜秀英敏静丽强磊军洋勇艳杰娟涛明超霞平刚建华文博宇轩浩然子墨欣怡梓涵雨泽思远晨曦若彤佳琪雅静志国海燕晓东春梅冬宁鹏亮凯鑫楠琳露倩菲凡旭辉'.split(
    '',
  );

const makeName = () => {
  const n = randInt(1, 3) === 1 ? 1 : 2;
  let s = pick(SURNAMES);
  for (let i = 0; i < n; i += 1) s += pick(GIVEN);
  return s;
};

/**
 * 人员主数据：报警明细与位置快照共用同一批 id，保证跨文件可关联。
 * 池容量必须大于「单次快照中人数最多的那一类」（内部员工 682），
 * 否则同一份快照内会出现重复 person_id。
 */
const PERSON_POOL_SIZE = 3600;
const personPool = Array.from({ length: PERSON_POOL_SIZE }, (_, i) => ({
  person_id: `P${String(i + 1).padStart(5, '0')}`,
  person_name: makeName(),
  person_type: PERSON_TYPES[i % PERSON_TYPES.length].code,
}));

/** 按人员类型建索引，避免每次线性查找 */
const poolByType = PERSON_TYPES.reduce((acc, t) => {
  acc[t.code] = personPool.filter((p) => p.person_type === t.code);
  return acc;
}, {});

// ---------------------------------------------------------------------------
// 报警明细
// ---------------------------------------------------------------------------

/** 各类型的时长基准（分钟）：SOS 最快、聚集最慢 */
const DURATION_BASE = {
  out_of_bounds: { mean: 28, sd: 9 },
  collect: { mean: 42, sd: 13 },
  delay: { mean: 35, sd: 11 },
  one_key: { mean: 18, sd: 6 },
  fence: { mean: 26, sd: 8 },
  low_battery: { mean: 24, sd: 7 },
  other: { mean: 32, sd: 10 },
  offline: { mean: 45, sd: 14 },
  static: { mean: 38, sd: 12 },
  intrusion: { mean: 22, sd: 7 },
  overcrowd: { mean: 30, sd: 9 },
  approach: { mean: 26, sd: 8 },
};

/** 判定班次：夜班跨零点，只看小时 */
function shiftOfHour(hour) {
  const day = SHIFTS.find((s) => s.code === 'day');
  if (hour >= day.startHour && hour < day.endHour) return 'day';
  const swing = SHIFTS.find((s) => s.code === 'swing');
  if (hour >= swing.startHour && hour < swing.endHour) return 'swing';
  return 'night';
}

const pad2 = (n) => String(n).padStart(2, '0');

/** 为一个周期生成报警明细，四个维度各自精确展开后 zip */
function generatePeriodAlarms(period, seqStart) {
  const dates = shuffle(expand(period.byDate));
  const types = shuffle(expand(period.byType));
  const statuses = shuffle(expand(period.byStatus));
  const areas = shuffle(expand(period.byArea));
  const personTypes = shuffle(expand(period.byPersonType));

  const records = [];
  for (let i = 0; i < dates.length; i += 1) {
    const date = dates[i];
    const type = types[i];
    // 早先状态模型里没有「已关闭」，这里把 closed 摊回另外四种；现在按目标分布
    // 如实落成 5 种状态（占比见 MARGINAL_WEIGHTS.byStatus：已消警约 42%）
    const status = statuses[i];
    const area = areas[i];
    const personType = personTypes[i];

    const areaMeta = AREAS.find((a) => a.code === area);
    const typeMeta = ALARM_TYPES.find((t) => t.code === type);
    const candidates = poolByType[personType];
    const person = candidates[randInt(0, candidates.length)];

    const hour = randInt(0, 24);
    const alarmTime = `${date} ${pad2(hour)}:${pad2(randInt(0, 60))}:${pad2(randInt(0, 60))}`;

    const base = DURATION_BASE[type];
    const isClosed = status === 'closed';
    // 待确认 = 尚未确认；待处理 = 已确认但尚未处理
    const isConfirmed = status !== 'to_confirm';
    const hasResponse = status !== 'to_confirm' && status !== 'to_handle';

    // 消警时长：只有「已关闭」才有值；未消警必须是 null，否则口径就脏了
    const durationSec = isClosed ? randNormal(base.mean, base.sd) * 60 : null;

    // 确认时长：报警 → 确认。必须早于处理，也必须早于消警
    let confirmSec = null;
    if (isConfirmed) {
      confirmSec = randNormal(base.mean * 0.18, base.sd * 0.2) * 60;
      if (durationSec !== null)
        confirmSec = Math.min(confirmSec, durationSec * 0.6);
    }

    // 处理时长：报警 → 处理完成。不能早于确认，已关闭时也不能晚于消警
    let responseSec = null;
    if (hasResponse) {
      const r = randNormal(base.mean * 0.45, base.sd * 0.5) * 60;
      responseSec = Math.max(r, confirmSec * 1.15);
      if (durationSec !== null)
        responseSec = Math.min(responseSec, durationSec);
    }
    const closeMode = isClosed
      ? type === 'one_key'
        ? 'manual'
        : rng() < 0.55
          ? 'auto'
          : 'manual'
      : null;

    records.push({
      record_id: `ALM-${date.replaceAll('-', '')}-${String(seqStart + i + 1).padStart(3, '0')}`,
      alarm_time: alarmTime,
      alarm_date: date,
      alarm_type: typeMeta.name,
      type_code: type,
      area_id: area,
      area_name: areaMeta.name,
      person_id: person.person_id,
      person_name: person.person_name,
      person_type: personType,
      status,
      duration_sec: durationSec,
      confirm_sec: confirmSec,
      response_sec: responseSec,
      close_mode: closeMode,
      shift: shiftOfHour(hour),
    });
  }
  return records;
}

// ---------------------------------------------------------------------------
// 人员位置快照明细
// ---------------------------------------------------------------------------

function generateSnapshot(snapshot) {
  // 同样用 zip 锁定两个边际，于是「区域 × 人员类型」交叉表天然自洽：
  //   纵向求和 == 各区域总计，横向求和 == 各人员类型人数，总和 == 在线总人数
  const typeList = shuffle(expand(snapshot.byType));
  const areaList = shuffle(expand(snapshot.byArea));

  // 按人员类型各自独立取号，保证同一份快照内 person_id 不重复
  // （不能用全局下标 i 取模：typeList 里同类型的人散布在 0..n 各处，会撞号）
  const cursor = {};
  for (const t of PERSON_TYPES) cursor[t.code] = 0;

  const records = [];
  for (let i = 0; i < typeList.length; i += 1) {
    const personType = typeList[i];
    const area = areaList[i];
    const areaMeta = AREAS.find((a) => a.code === area);
    const candidates = poolByType[personType];
    const person = candidates[cursor[personType] % candidates.length];
    cursor[personType] += 1;

    records.push({
      person_id: person.person_id,
      person_name: person.person_name,
      person_type: personType,
      area_id: area,
      area_name: areaMeta.name,
      online: true,
      last_report_time: `${snapshot.date} ${pad2(randInt(13, 15))}:${pad2(randInt(0, 60))}:${pad2(randInt(0, 60))}`,
      snapshot_date: snapshot.date,
    });
  }
  return records;
}

// ---------------------------------------------------------------------------
// 输出
// ---------------------------------------------------------------------------

/** 记录数组一行一条，避免大文件被 pretty-print 撑爆 */
function stringifyRecords(obj) {
  const { records, ...rest } = obj;
  const body = JSON.stringify(rest, null, 2).replace(/\n\}$/, '');
  const lines = records.map((r) => `    ${JSON.stringify(r)}`);
  return `${body},\n  "records": [\n${lines.join(',\n')}\n  ]\n}\n`;
}

function main() {
  assertTargetsConsistent();

  let seq = 0;
  const alarmRecords = [];
  for (const period of PERIODS) {
    const batch = generatePeriodAlarms(resolveBlock(period), seq);
    seq += batch.length;
    alarmRecords.push(...batch);
  }
  // 时间倒序，便于「最新报警」类展示
  alarmRecords.sort((a, b) => (a.alarm_time < b.alarm_time ? 1 : -1));

  const positionRecords = SNAPSHOTS.flatMap(generateSnapshot);

  const allDates = PERIODS.flatMap((p) => Object.keys(p.byDate));

  const config = {
    generatedAt: new Date().toISOString(),
    seed: SEED,
    snapshotTime: SNAPSHOT_TIME,
    /** 默认统计周期（闭区间，含首尾） */
    defaultDateRange: DEFAULT_DATE_RANGE,
    /** 数据覆盖的全部日期，趋势图的横轴候选 */
    periodDates: allDates,
    snapshotDates: SNAPSHOTS.map((s) => s.date),
    personTypes: PERSON_TYPES,
    areas: AREAS,
    alarmTypes: ALARM_TYPES,
    alarmStatuses: ALARM_STATUSES,
    shifts: SHIFTS,
    /**
     * 作业时段标注：聚集风险趋势图上用底色竖条标出这些日期区间。
     * 与 shifts 的区别：shifts 是「按小时判定班次」，这里是「日期区间标注」，
     * 前者用于每根柱子/点归属哪个班次，后者只做图面提示。
     */
    periodAnnotations: [
      {
        name: '白班开工时段',
        start: '2024-04-20',
        end: '2024-04-21',
        color: 'rgba(22,93,255,0.08)',
        labelColor: '#165DFF',
      },
      {
        name: '午间作业高峰',
        start: '2024-04-22',
        end: '2024-04-22',
        color: 'rgba(255,125,0,0.10)',
        labelColor: '#FF7D00',
      },
      {
        name: '交接班时段',
        start: '2024-04-25',
        end: '2024-04-26',
        color: 'rgba(22,93,255,0.08)',
        labelColor: '#165DFF',
      },
    ],
    /** 口径说明：页面上直接展示，避免评审时口径说不清 */
    metricDefinitions: [
      '类型占比、区域占比、状态占比的分母统一为「报警总数」',
      '一条报警只归属一个区域，因此各区域条数之和恒等于报警总数',
      '区域人数「总计」列为各区域在线人数之和，恒等于在线总人数',
      '响应效率按阶段分别统计样本：确认时长=报警→确认，处理/忽略时长=确认→处理完成，消警时长=报警→消警；缺样本的阶段不画柱，不按 0 计算',
      '聚集风险趋势的「平均处理时长」= 当日聚集报警 response_sec 的平均值（分钟），无已处理样本的日子不画点',
      '状态模型含 待确认 / 待处理 / 处理中 / 已处理未消警 / 已消警 五种；duration_sec（报警→消警）只有「已消警」有值，其余状态必须是 null',
      '待处理数 = 状态为「待处理」的条数；待消警数 = 状态为「已处理未消警」的条数',
      '低电量报警 = 报警类型为「低电量报警」的条数，是报警总数的子集，不是按状态统计',
      '今日新增 = 数据快照日（2024-04-26）当天的报警条数，不随查询区间累计',
      '本看板不展示环比：KPI 卡片只给当前值，避免与趋势图口径混淆',
    ],
  };

  const alarmFile = {
    source: 'alarm-records.json',
    description:
      '报警明细，覆盖 2024-03-01 ~ 2024-04-26（含历史区间，支撑日/周/月三档环比）。按 alarm_date 过滤后聚合',
    recordCount: alarmRecords.length,
    records: alarmRecords,
  };

  const positionFile = {
    source: 'person-positions.json',
    description:
      '人员位置快照明细，含 4 次快照（03-31 / 04-19 / 04-25 / 04-26）；按 snapshot_date 过滤后聚合',
    snapshotDates: SNAPSHOTS.map((s) => s.date),
    recordCount: positionRecords.length,
    records: positionRecords,
  };

  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(
    join(OUT_DIR, 'dashboard-config.json'),
    `${JSON.stringify(config, null, 2)}\n`,
    'utf8',
  );
  writeFileSync(
    join(OUT_DIR, 'alarm-records.json'),
    stringifyRecords(alarmFile),
    'utf8',
  );
  writeFileSync(
    join(OUT_DIR, 'person-positions.json'),
    stringifyRecords(positionFile),
    'utf8',
  );

  console.log('[generate] seed =', SEED);
  for (const p of PERIODS) {
    console.log(`[generate] ${p.label} -> ${sum(p.byDate)} 条报警`);
  }
  console.log(`[generate] 报警明细合计 ${alarmRecords.length} 条`);
  for (const s of SNAPSHOTS) {
    console.log(`[generate] 快照 ${s.date} -> ${sum(s.byType)} 人在线`);
  }
  console.log(`[generate] 位置快照合计 ${positionRecords.length} 条`);
  console.log('[generate] 输出目录:', OUT_DIR);
}

main();
