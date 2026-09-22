#!/usr/bin/env node
/**
 * 看板数据源切换 —— 按真实字段口径生成明细数据
 *
 * 契约来源：`alarmRecord_1789538639840.xlsx`
 *   · 报警记录（16 列）：报警时间 / 报警类型 / 报警对象 / 报警内容 / 报警优先级 /
 *     责任部门 / 确认状态 / 确认人 / 确认时间 / 处理状态 / 处理人 / 处理时间 /
 *     处理说明 / 处理时长 / 消警状态 / 自动消警时间
 *   · 人数统计（10 列）：工号 / 人员 / 身份 / 所属部门·单位 / 岗位 / 在线状态 /
 *     定位卡号 / 定位卡电量 / 当前区域 / 数据更新时间
 *
 * 范围（用户确认）：只保留「人员定位」这一类报警，报警类型保持平铺不拆域。
 * 真实文件里人员定位共 3 种：聚集报警 2817 / 静止报警 514 / 一键报警 65。
 *
 * 沿用原生成脚本的三条原则：只产明细不产聚合、边际分布按真实数据锁定、
 * 确定性种子可复现。默认输出到 `data/preview/`，**不覆盖**现有数据文件。
 *
 * 用法：
 *   node scripts/generate-alarm-record-data.mjs [--seed=42] [--out=绝对路径]
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outArg = process.argv.find((a) => a.startsWith('--out='));
const OUT_DIR = outArg
  ? outArg.slice('--out='.length)
  : join(
      __dirname,
      '..',
      'src',
      'pages',
      'personnel-positioning-dashboard',
      'data',
      'preview',
    );

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const seedArg = process.argv.find((a) => a.startsWith('--seed='));
const SEED = seedArg ? Number.parseInt(seedArg.split('=')[1], 10) : 20260702;
const rng = mulberry32(SEED);
const randInt = (min, max) => min + Math.floor(rng() * (max - min + 1));
const pick = (arr) => arr[Math.floor(rng() * arr.length)];

/**
 * 定位卡电量分档线，**与看板常量一一对应**（src/pages/.../aggregate.ts 的
 * LOW_BATTERY_THRESHOLD）。电量分布、低电量报警的取值与文案、汇总行都读它，
 * 改一处即可全局生效——两边写的数必须一样。
 */
const LOW_BATTERY_THRESHOLD = 30;

/**
 * 低电量持续时长 —— 电量跌破分档线之后，已经持续了多久。
 *
 * 为什么要有这个字段：低电量本身只说明「现在电量不足」，说不清是刚掉下来的还是已经
 * 掉了大半天。现场关心的是后者（卡快没电又一直没人换），所以按人补一条持续时长，
 * 明细里可以据此筛「不足 1 小时 / 1~4 小时 / 4 小时以上」。
 *
 * 取值规则：**电量越低持续越久**（3% 的卡不可能刚刚才掉下来），再叠一层抖动，
 * 免得同一档电量的人时长整齐划一。分钟数封顶 96 小时（4 天），不会出现「低电量 20 天」。
 *
 * 随机数取自**独立子流**（按人员序号派生），不动主随机流——否则整份数据的
 * 姓名/部门/区域都会跟着漂，每次改这个字段都等于重掷一遍骰子。
 */
const LOW_BATTERY_DURATION_SEED = 20260922;
function lowBatteryMinutes(battery, seq) {
  // 电量每低 1% 持续时长上一个台阶（差 20% 就差约 4 倍），再叠 0.55~1.45 的抖动
  const jitter = mulberry32(LOW_BATTERY_DURATION_SEED + seq * 7919)();
  const raw = 30 * (LOW_BATTERY_THRESHOLD - battery) ** 1.2 * (0.55 + 0.9 * jitter);
  return Math.min(Math.max(Math.round(raw), 5), 96 * 60);
}

/**
 * 低电量时的电量取值：**偏向分档线**，不是 3~29 均匀分布。
 *
 * 两个理由：① 真实情况里多数低电量卡是「刚跌破」，不是「掉到个位数」；
 * ② 持续时长是「电量越低越久」的单调映射，电量若均匀分布，「4 小时以上」会吃掉
 * 八成样本、「不足 1 小时」只剩十几个——明细里的时长筛选项就形同虚设。
 * pow(rng, 1.8) 把取值压向 29：约 16% 落在 29、8% 落在 28。
 */
function lowBatteryValue() {
  return LOW_BATTERY_THRESHOLD - 1 - Math.floor(rng() ** 1.8 * 26);
}

/** 持续时长的展示文本：`X时XX分`（与「处理时长」一样的「几时几分」写法） */
function formatLowBatteryDuration(minutes) {
  return `${Math.floor(minutes / 60)}时${pad(minutes % 60, 2)}分`;
}

/** 最大余数法：把 total 按权重精确拆成整数，保证边际分布完全可控 */
function largestRemainder(total, weights) {
  const keys = Object.keys(weights);
  const weightSum = keys.reduce((a, k) => a + weights[k], 0);
  const raw = keys.map((k) => (weights[k] / weightSum) * total);
  const out = {};
  let rest = total;
  keys.forEach((k, i) => {
    out[k] = Math.floor(raw[i]);
    rest -= out[k];
  });
  const order = raw
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac);
  for (const { i } of order) {
    if (rest <= 0) break;
    out[keys[i]] += 1;
    rest -= 1;
  }
  return out;
}

const expand = (counts) =>
  Object.entries(counts).flatMap(([k, n]) => Array.from({ length: n }, () => k));
const shuffle = (arr) => {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
};

const pad = (n, len = 2) => String(n).padStart(len, '0');
const fmtDate = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fmtTime = (d) =>
  `${fmtDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const fmtDuration = (s) =>
  `${Math.floor(s / 3600)}小时${Math.floor((s % 3600) / 60)}分钟${s % 60}秒`;

// ---------------------------------------------------------------------------
// 词表（取自真实文件的取值域，见 docs/alarm-schema-switch-2026-09-16/findings.md）
// ---------------------------------------------------------------------------

/**
 * 人员定位的报警类型与**报警主体**（2026-09-16 与用户约定的权威清单，7 类）。
 *
 * 主体按「报警判定针对的对象是谁」划分：
 *   区域类 = 区域内的人-数 / 空间容量 → 疏散、限流、属地负责
 *   人员类 = 某个具体的人            → 找人、联系监护人
 *   设备类 = 定位终端本身            → 换卡、充电
 * 这个维度同时是「高频报警分析」的堆叠维度（新报警表没有人员身份字段）。
 */
const ALARM_TYPES = {
  人员聚集: { subject: '区域类', total: 1500, priority: { 三级一般报警: 1488, 二级重要报警: 6, 一级紧急报警: 6 } },
  超员: { subject: '区域类', total: 420, priority: { 三级一般报警: 410, 二级重要报警: 10 } },
  缺员: { subject: '区域类', total: 260, priority: { 三级一般报警: 255, 二级重要报警: 5 } },
  闯入: { subject: '人员类', total: 300, priority: { 二级重要报警: 295, 一级紧急报警: 5 } },
  SOS: { subject: '人员类', total: 240, priority: { 二级重要报警: 240 } },
  静默报警: { subject: '人员类', total: 500, priority: { 三级一般报警: 500 } },
  低电量报警: { subject: '设备类', total: 176, priority: { 三级一般报警: 176 } },
};

/** 区域类报警的对象是装置单元，人员类/设备类挂在人（或他的卡）身上 */
const SUBJECT_BY_TYPE = Object.fromEntries(
  Object.entries(ALARM_TYPES).map(([type, cfg]) => [type, cfg.subject]),
);

const DEPARTMENTS = [
  '氯车间', 'VCM车间', 'ECH车间', 'PVC车间', '无机装置部', '碱车间',
  'MIBK车间', '氯蜡车间', '领导层', '宁波中天工程有限公司', '宁波禹全搬运有限公司',
];

/** 内部部门（用于人数统计里「员工」的所属单位，不能挂到外部公司名下） */
const INTERNAL_DEPARTMENTS = [
  '氯车间', 'VCM车间', 'ECH车间', 'PVC车间', '无机装置部', '碱车间',
  'MIBK车间', '氯蜡车间', '领导层',
];

/**
 * 装置单元 → 区域（功能分区）。
 *
 * 真实文件里没有「区域」这一列，只有报警对象/内容里的装置单元；
 * 按用户要求补一列**区域**，把 16 个装置单元收成 6 个功能分区，再补 5 个新分区
 * （见 NEW_AREAS：它们暂不对应装置单元，靠下面的随机搬迁先有数据），
 * 报警表与人数统计表共用同一份词表——否则两张图的「区域」对不上。
 *
 * 接真实接口时，若对方仍不给区域，这张映射表就是数据入口要用的转换规则。
 */
const AREA_BY_UNIT = {
  '530氯处理': '氯处理区',
  '三期氯处理': '氯处理区',
  '氯压缩（大透平）': '氯处理区',
  '一期液氯储槽': '液氯罐区',
  '一期液氯冷冻': '液氯罐区',
  '液氯充装站': '液氯罐区',
  '液氯钢瓶包装': '液氯罐区',
  '环氧氯丙烷生产装置单元': '环氧装置区',
  '环氧氯丙烷罐区单元': '环氧装置区',
  '300S单元（EDC精制）': 'PVC/EDC装置区',
  '400S（EDC裂解）': 'PVC/EDC装置区',
  '聚氯乙烯装置单元': 'PVC/EDC装置区',
  '汽提及氯乙烯回收单元': 'PVC/EDC装置区',
  '850S单元（焚烧）': '公用工程区',
  '540氢处理': '公用工程区',
  '中控楼': '中控办公区',
};

/**
 * 新增的 5 个功能分区：**没有对应装置单元**，所以初始是空的——
 * 靠 spreadToNewAreas() 把已有的 100 条报警搬过去，每个新分区 20 条，
 * 这样区域筛选、区域人数外的按区域图表都能看到它们。
 */
const NEW_AREAS = ['储运罐区', '污水处理区', '检维修区', '成品包装区', '消防应急区'];
const AREAS = [...new Set([...Object.values(AREA_BY_UNIT), ...NEW_AREAS])];

/**
 * 有装置单元的 6 个分区 —— **人员所在的区域只能是这 6 个**。
 *
 * 5 个新分区是先有分区、后补数据（没有对应装置单元，也没有人常驻），
 * 由 spreadToNewAreas() 搬报警进去；人员快照一直在原有 6 个分区里分布，
 * 「区域人数统计」也一直是这 6 条。生成人员时若直接 `pick(AREAS)`，
 * 人会被摊到 11 个分区、每区只剩一百来人，和看板上已有的那张图对不上。
 */
const AREAS_WITH_UNITS = [...new Set(Object.values(AREA_BY_UNIT))];

const UNITS = [
  '530氯处理', '环氧氯丙烷生产装置单元', '三期氯处理', '一期液氯冷冻',
  '850S单元（焚烧）', '汽提及氯乙烯回收单元', '液氯钢瓶包装', '氯压缩（大透平）',
  '540氢处理', '300S单元（EDC精制）', '400S（EDC裂解）', '一期液氯储槽',
  '聚氯乙烯装置单元', '环氧氯丙烷罐区单元', '液氯充装站', '中控楼',
];

const PERSON_NAMES = [
  '张建虎', '王传富', '秦成杰', '姜伟', '潘雄伟', '周镇波', '冯学忠', '巩增锋',
  '王伟明', '崔喜林', '李天强', '杨海行', '范宇光', '梅新华', '胡云', '蒋伟方',
  '罗延康', '张朝彬', '余坚强', '杨金辉', '温雪芳', '高永波', '沈凯宏', '胡子安',
  '梁玉春', '顾锦标', '张依群', '胡啟坤', '赵卫', '刘凯', '夏泽', '沈鑫',
];

const CONTRACTORS = [
  '浙江坦晟建设有限公司',
  '宁波中天工程有限公司',
  '宁波禹全搬运有限公司',
  '杭州华新检修有限公司',
];

const HANDLE_NOTES = {
  已处理: { 检修: 864, 已通知相关人员: 425, 已处理: 378, 设备检修: 328, 现场检修: 280, 停车检修: 147, 已处置: 127, 已离开: 109, 已巡检: 90, 网络异常: 63 },
  已忽略: { 误报: 30, 重复报警: 15, 无需处理: 8 },
};

/** 处理时长：真实分布 p50=7 秒、p90=21 秒，长尾到 30 万秒级 */
function handleSeconds() {
  const r = rng();
  if (r < 0.7) return randInt(1, 15);
  if (r < 0.93) return randInt(16, 60);
  if (r < 0.995) return randInt(61, 3600);
  return randInt(3601, 300000);
}

const phone = () => `1${randInt(3, 8)}${randInt(100000000, 999999999)}`;

// ---------------------------------------------------------------------------
// 报警明细
// 目标边际取自真实文件的「人员定位子集」（3396 条 / 70 天 / 约 48.5 条一天）
// ---------------------------------------------------------------------------

const START = new Date(2026, 6, 8); // 2026-07-08
/**
 * 区间必须覆盖到最后一次快照日，否则「今日新增」「较昨日」会取到更早的快照。
 * 看板里的「今天」= **数据最后一天**（不跟系统时钟走），所以这份 demo 数据
 * 固定在 2026-07-08 ~ 2026-09-16；要挪到别的日期用
 * `node scripts/shift-data-dates.mjs --to=YYYY-MM-DD`（只平移日期，数字不动），
 * 比重新生成更稳——重生成会按新的星期权重重新分配每天的量，数字会变。
 */
const DAYS = 71; // 2026-07-08 ~ 2026-09-16
const TOTAL = 3396;

/** 类型 ↔ 优先级 ↔ 主体 是强约束，必须成对生成，不能各自洗牌 */
const TYPE_PRIORITY_POOL = shuffle(
  Object.entries(ALARM_TYPES).flatMap(([type, cfg]) =>
    Object.entries(cfg.priority).flatMap(([priority, n]) =>
      Array.from({ length: n }, () => ({
        type,
        priority,
        subject: cfg.subject,
      })),
    ),
  ),
);

/**
 * 确认与处理不是彼此独立的：真实数据里「待确认」的 96 条**就是**「待处理」的 96 条
 * （没确认自然也没处理）。生成时若把两个池子各自洗牌，会造出现实中不存在的组合
 * （已确认但待处理、待确认却已处理），闭环状态也就跟着失真。
 * 所以这里只洗一个 96 的位置池，两个维度共用。
 */
const PENDING_POOL = shuffle([
  ...Array.from({ length: 96 }, () => 'pending'),
  ...Array.from({ length: 3248 }, () => '已处理'),
  ...Array.from({ length: 52 }, () => '已忽略'),
]);
const CLEAR_POOL = shuffle(expand({ 未消警: 2899, 已消警: 497 }));
const DEPT_POOL = shuffle(
  expand({
    氯车间: 1434,
    VCM车间: 636,
    ECH车间: 403,
    PVC车间: 199,
    宁波中天工程有限公司: 155,
    宁波禹全搬运有限公司: 140,
    碱车间: 93,
    MIBK车间: 47,
    '': 47,
    领导层: 44,
    浙江坦晟建设有限公司: 40,
    浙江镇洋发展股份有限公司: 39,
  }),
);

function buildAlarms() {
  // 日分布：工作日多、周末少，总量精确回落到 3396
  const weights = {};
  for (let i = 0; i < DAYS; i += 1) {
    const d = new Date(START);
    d.setDate(d.getDate() + i);
    const wd = d.getDay();
    weights[i] = wd === 0 || wd === 6 ? 26 : 54 + randInt(-8, 10);
  }
  const dailyCounts = largestRemainder(TOTAL, weights);

  const records = [];
  let cursor = 0;
  for (let day = 0; day < DAYS; day += 1) {
    for (let k = 0; k < dailyCounts[day]; k += 1) {
      const { type, priority, subject } = TYPE_PRIORITY_POOL[cursor];
      const unit = pick(UNITS);
      const department = DEPT_POOL[cursor] || pick(DEPARTMENTS);
      const person = pick(PERSON_NAMES);

      const at = new Date(START);
      at.setDate(at.getDate() + day);
      at.setHours(randInt(0, 23), randInt(0, 59), randInt(0, 59));

      // 确认 / 处理 / 消警：时间只许往后走（真实数据 5121 条里倒挂 0 条）
      const pending = PENDING_POOL[cursor] === 'pending';
      const confirmed = !pending;
      const handleState = pending ? '待处理' : PENDING_POOL[cursor];
      const handled = !pending;
      const cleared = CLEAR_POOL[cursor] === '已消警';

      const confirmAt = confirmed
        ? new Date(at.getTime() + randInt(5, 300) * 1000)
        : null;
      const handleAt = handled
        ? new Date((confirmAt ?? at).getTime() + handleSeconds() * 1000)
        : null;
      const autoClearAt = cleared
        ? new Date((handleAt ?? at).getTime() + randInt(60, 7200) * 1000)
        : null;
      const seconds = handleAt
        ? Math.max(1, Math.round((handleAt.getTime() - at.getTime()) / 1000))
        : null;

      records.push({
        record_id: `AL${pad(cursor + 1, 6)}`,
        alarm_time: fmtTime(at),
        // 类型名直接用约定清单里的名字（超员/缺员/闯入/SOS/静默报警/人员聚集/低电量报警）
        alarm_type: type,
        alarm_target: buildTarget(subject, unit, person, at),
        alarm_content: buildContent(type, unit, person, department, seconds, at),
        priority,
        // 报警主体：区域类 / 人员类 / 设备类
        subject,
        // 新增列：区域（6 个功能分区），与人数统计表的「当前区域」同一词表
        area: AREA_BY_UNIT[unit],
        department: department || null,
        unit,
        confirm_status: confirmed ? '已确认' : '待确认',
        confirmer: confirmed ? pick(PERSON_NAMES) : null,
        confirm_time: confirmAt ? fmtTime(confirmAt) : null,
        handle_status: handleState,
        handler: handled ? pick(PERSON_NAMES) : null,
        handle_time: handleAt ? fmtTime(handleAt) : null,
        handle_note: handled
          ? pick(Object.keys(HANDLE_NOTES[handleState] ?? HANDLE_NOTES.已处理))
          : null,
        handle_duration_sec: seconds,
        handle_duration_text: seconds === null ? null : fmtDuration(seconds),
        clear_status: cleared ? '已消警' : '未消警',
        auto_clear_time: autoClearAt ? fmtTime(autoClearAt) : null,
      });
      cursor += 1;
    }
  }
  return records;
}

/**
 * 报警对象：区域类挂在装置单元上，人员类挂在人身上，设备类挂在他的定位卡上。
 */
function buildTarget(subject, unit, person, at) {
  if (subject === '区域类') {
    return rng() < 0.75 ? unit : `${unit}${randInt(1, 3)}号点`;
  }
  if (subject === '设备类') {
    void at;
    return `CARD-${pad(randInt(1, 999), 5)}`;
  }
  return `${person}${phone()}(${pick([...CONTRACTORS, ...DEPARTMENTS])})`;
}

/** 各类报警的内容模板（照真实文件的行文习惯写） */
function buildContent(type, unit, person, department, seconds, at) {
  const mins = Math.max(1, Math.round((seconds ?? randInt(60, 1800)) / 60));
  switch (type) {
    case '人员聚集': {
      const count = randInt(3, 9);
      /**
       * 正文里的颜色词必须等于这条报警的等级，阈值按 AQ 3064.3-2025：
       * 3 人黄 / 4~6 人橙（≤6 人）/ 红色 ＞6 人（7 人及以上）。
       * 与看板的 `src/pages/.../aggregate.ts` 的 GATHER_LEVELS 一一对应。
       * 两边写岔就会出现「正文说黄色、看板按人数算成红色」的自相矛盾。
       * 注意：颜色只由 count 算出来，**不能再抽一次随机数**，否则整份数据的随机流会错位。
       */
      const level = count >= 7 ? '红色' : count >= 4 ? '橙色' : '黄色';
      return `在${unit}的15米内，人数为${count}，超过规定的人数：${count}人触发聚集${level}报警。，已持续${mins}分钟,请疏散相关聚集人员。`;
    }
    case '超员': {
      const count = randInt(6, 12);
      return `${unit}当前人数${count}人，超过规定人数${count - randInt(1, 3)}人，触发超员报警，请限流并疏散。`;
    }
    case '缺员': {
      const count = randInt(0, 2);
      return `${unit}当前人数${count}人，低于规定人数${count + randInt(1, 3)}人，触发缺员报警，请核实人员去向。`;
    }
    case '闯入': {
      const restricted = pick(['受限空间', '高压配电室', '危化品仓库', '检修隔离区']);
      return `${department}${person}于${fmtTime(at)}进入${unit}（${restricted}），未授权，触发闯入报警。`;
    }
    case '静默报警':
      return `${unit}${person}承包商人员${pick(CONTRACTORS)}${mins}分钟无位移，触发静默报警。`;
    case '低电量报警': {
      const battery = randInt(3, LOW_BATTERY_THRESHOLD - 1);
      return `${person}的定位卡电量${battery}%，低于${LOW_BATTERY_THRESHOLD}%，触发低电量报警，请提醒更换电池。`;
    }
    default:
      return `${department}${person}员工${department}`;
  }
}

// ---------------------------------------------------------------------------
// 人数统计：4 次快照，每次一份完整名单（含离线人员）
// ---------------------------------------------------------------------------

const SNAPSHOTS = [
  '2026-08-19 14:28:36',
  '2026-09-02 14:28:36',
  '2026-09-09 14:28:36',
  '2026-09-16 14:28:36',
];
/**
 * 身份：用户确认的 3 类（与现有看板的人员类型完全一致——
 * 「访客/物流司机」是一类，不是两类，所以 4 张指标卡不用改）。
 */
const IDENTITIES = { 内部员工: 800, 承包商人员: 480, '访客/物流司机': 180 };

function buildPositions() {
  const roster = [];
  let seq = 0;
  for (const [identity, count] of Object.entries(IDENTITIES)) {
    for (let i = 0; i < count; i += 1) {
      seq += 1;
      /**
       * 属性顺序 = 主随机流的取数顺序，**不能改**：在中间插一次 `rng()`，
       * 后面所有人的姓名、部门、岗位、区域都会跟着漂。低电量持续时长因此放在
       * 对象建好之后再补（走独立子流，不占主随机流）。
       */
      const person = {
        seq,
        identity,
        name: pick(PERSON_NAMES),
        org:
          identity === '内部员工'
            ? pick(INTERNAL_DEPARTMENTS)
            : identity === '承包商人员'
              ? pick(CONTRACTORS)
              : pick(['访客登记', '物流通道']),
        post: pick(
          identity === '内部员工'
            ? ['外操', '内操', '班长', '中控', '安全员']
            : identity === '承包商人员'
              ? ['检修工', '电焊工', '架子工', '监护员']
              : ['访客', '危化品司机', '危化品押运员'],
        ),
        card: `CARD-${pad(seq, 5)}`,
        // 电量：多数在分档线以上，约 8% 低于分档线（低电量口径有数据可用）
        battery:
          rng() < 0.08
            ? lowBatteryValue()
            : randInt(LOW_BATTERY_THRESHOLD, 100),
        // 当前区域按用户要求用功能分区，不用装置单元；人员只在有装置单元的 6 个分区里
        area: pick(AREAS_WITH_UNITS),
        seed: rng(),
      };
      // 只有低于分档线的人才有持续时长；正常电量写 null（没这个数据 ≠ 持续 0 小时）
      person.lowMinutes =
        person.battery < LOW_BATTERY_THRESHOLD
          ? lowBatteryMinutes(person.battery, seq)
          : null;
      roster.push(person);
    }
  }

  const records = [];
  SNAPSHOTS.forEach((snap, index) => {
    const at = new Date(snap.replace(' ', 'T'));
    for (const p of roster) {
      // 在线率约 85%；用固定随机值 + 快照序号错开，各快照人数不同但有相关性
      const online = (p.seed + index * 0.11) % 1 < 0.85;
      records.push({
        snapshot_date: fmtDate(at),
        snapshot_time: snap,
        person_id: `${p.identity}-${pad(p.seq, 5)}-${index}`,
        employee_no:
          p.identity === '内部员工' ? `HY${pad(p.seq, 5)}` : `W${pad(p.seq, 6)}`,
        person_name: p.name,
        identity: p.identity,
        org: p.org,
        post: p.post,
        online,
        card_no: p.card,
        card_battery: p.battery,
        /**
         * 低电量持续时长：分钟数给筛选 / Excel 用，文本给人读（`X时XX分`）。
         * 非低电量为 null——「没这个数据」和「持续 0 分钟」是两件事，
         * 落成 0 会让「不足 1 小时」这个筛选项把正常电量的人一起捞进来。
         */
        low_battery_duration_min: p.lowMinutes,
        low_battery_duration_text:
          p.lowMinutes === null ? null : formatLowBatteryDuration(p.lowMinutes),
        area: p.area,
        area_name: p.area,
        updated_at: snap,
      });
    }
  });
  return records;
}

// ---------------------------------------------------------------------------
// 输出 + 自检
// ---------------------------------------------------------------------------

const alarms = buildAlarms();
const positions = buildPositions();

/**
 * 把 100 条报警的区域搬到新增的 5 个分区（每个 20 条）。
 *
 * 用**固定子种子**、不接主随机流，而且必须等 buildAlarms / buildPositions 都跑完再动——
 * 提前抽随机数会把整份数据的随机流顶偏，所有已有字段都会跟着变。
 * 只改 area：装置单元、责任部门、报警内容里的现场描述都保持原样（真实系统里区域是后归并的）。
 */
function spreadToNewAreas(records) {
  const shuffleRng = mulberry32(20260918);
  const order = records.map((_, index) => index);
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(shuffleRng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const moved = NEW_AREAS.length * 20;
  order.slice(0, moved).forEach((index, n) => {
    records[index].area = NEW_AREAS[n % NEW_AREAS.length];
  });
  return moved;
}
const movedToNewAreas = spreadToNewAreas(alarms);

const periodDates = Array.from({ length: DAYS }, (_, i) => {
  const d = new Date(START);
  d.setDate(d.getDate() + i);
  return fmtDate(d);
});
const uniq = (arr) => [...new Set(arr)];

/** 维度配色：看板图表直接读，避免前端再各写一套 */
const PALETTE = {
  identities: ['#165DFF', '#14C9C9', '#F7BA1E'],
  subjects: ['#165DFF', '#14C9C9', '#F7BA1E'],
  /** 11 个功能分区：前 6 个原有分区，后 5 个是新增的（见 NEW_AREAS） */
  areas: [
    '#165DFF',
    '#14C9C9',
    '#F7BA1E',
    '#722ED1',
    '#00B42A',
    '#FF7D00',
    '#3491FA',
    '#D91AD9',
    '#9FDB1D',
    '#0E42D2',
    '#86909C',
  ],
  types: ['#165DFF', '#14C9C9', '#F7BA1E', '#722ED1', '#00B42A', '#FF7D00', '#86909C'],
  priorities: ['#F53F3F', '#FF7D00', '#86909C'],
  /**
   * 闭环 5 片，顺序=图例顺序：待确认 → 待处理 → 已处理未消警 → 已忽略未消警 → 已消警。
   * 颜色按名字跟着走（已消警=绿、已处理未消警=蓝），不跟着位置换。
   */
  closedLoop: ['#F53F3F', '#FF7D00', '#165DFF', '#86909C', '#00B42A'],
  statuses: ['#165DFF', '#14C9C9', '#F7BA1E'],
};
const withColor = (names, palette) =>
  names.map((name, i) => ({
    code: name,
    name,
    color: palette[i % palette.length],
  }));

/**
 * 闭环饼图的 5 片，顺序=图例顺序（详见 findings 第五节）。
 *
 * 片名的后缀是口径的一部分：**除了「已消警」，另外 4 片都只在未消警里取**
 * （判定见 aggregate.closedLoopStateOf，已消警优先）。
 * 名字里必须带上「未消警」，否则「待确认」会让人以为无论消没消警都算。
 */
const CLOSED_LOOP_STATES = [
  '待确认未消警',
  '待处理未消警',
  '已处理未消警',
  '已忽略未消警',
  '已消警',
];

const config = {
  generatedAt: new Date().toISOString(),
  seed: SEED,
  source: 'alarmRecord_1789538639840.xlsx',
  scope: '人员定位相关报警（聚集 / 静止 / 一键）',
  periodDates,
  snapshotDates: SNAPSHOTS.map((s) => s.slice(0, 10)),
  snapshotTime: SNAPSHOTS[SNAPSHOTS.length - 1],
  defaultDateRange: 2,
  identities: withColor(Object.keys(IDENTITIES), PALETTE.identities),
  areas: withColor(AREAS, PALETTE.areas),
  /** 报警主体：区域类 / 人员类 / 设备类（高频报警分析的堆叠维度） */
  alarmSubjects: withColor([...new Set(Object.values(SUBJECT_BY_TYPE))], PALETTE.subjects),
  alarmTypes: withColor(uniq(alarms.map((a) => a.alarm_type)), PALETTE.types).map((t) => ({
    ...t,
    subject: SUBJECT_BY_TYPE[t.code],
  })),
  /** 类型 → 主体（看板按主体分组时用这张表） */
  alarmTypeSubject: SUBJECT_BY_TYPE,
  priorities: withColor(['一级紧急报警', '二级重要报警', '三级一般报警'], PALETTE.priorities),
  units: uniq(alarms.map((a) => a.unit)).map((name) => ({ code: name, name })),
  departments: uniq(alarms.map((a) => a.department).filter(Boolean)).map((name) => ({
    code: name,
    name,
  })),
  confirmStatuses: withColor(['待确认', '已确认'], PALETTE.statuses),
  handleStatuses: withColor(['待处理', '已处理', '已忽略'], PALETTE.statuses),
  clearStatuses: withColor(['未消警', '已消警'], PALETTE.statuses),
  closedLoopStates: withColor(CLOSED_LOOP_STATES, PALETTE.closedLoop),
};

mkdirSync(OUT_DIR, { recursive: true });
const write = (name, payload) => {
  writeFileSync(
    join(OUT_DIR, name),
    `${JSON.stringify(payload, null, 2)}\n`,
    'utf8',
  );
};

write('alarm-records.json', {
  source: config.source,
  description: '报警明细（字段与真实系统一致，范围限人员定位相关报警）',
  recordCount: alarms.length,
  records: alarms,
});
write('person-positions.json', {
  source: `${config.source} · 人数统计`,
  description: '人员定位快照（每次快照一份完整名单，含离线人员）',
  recordCount: positions.length,
  records: positions,
});
write('dashboard-config.json', config);

const countBy = (arr, key) =>
  arr.reduce((acc, r) => {
    const k = r[key] ?? '(空)';
    acc[k] = (acc[k] ?? 0) + 1;
    return acc;
  }, {});

const inversions = alarms.filter(
  (a) =>
    (a.confirm_time && a.confirm_time < a.alarm_time) ||
    (a.handle_time && a.handle_time < a.alarm_time) ||
    (a.confirm_time && a.handle_time && a.handle_time < a.confirm_time),
).length;

console.log(`输出目录：${OUT_DIR}`);
console.log(`报警明细 ${alarms.length} 条 / 人员快照 ${positions.length} 条`);
console.log(`搬到新区域 ${movedToNewAreas} 条，新区域共 ${NEW_AREAS.length} 个`);
console.log('报警类型：', countBy(alarms, 'alarm_type'));
console.log('报警主体：', countBy(alarms, 'subject'));
console.log('优先级：', countBy(alarms, 'priority'));
console.log('区域：', countBy(alarms, 'area'));
console.log('确认/处理/消警：', countBy(alarms, 'confirm_status'), countBy(alarms, 'handle_status'), countBy(alarms, 'clear_status'));
console.log('时间倒挂：', inversions);
console.log(
  '快照在线数：',
  Object.fromEntries(
    config.snapshotDates.map((d) => [
      d,
      positions.filter((p) => p.snapshot_date === d && p.online).length,
    ]),
  ),
);
console.log(
  `低电量（<${LOW_BATTERY_THRESHOLD}%）在线人数：`,
  positions.filter((p) => p.online && p.card_battery < LOW_BATTERY_THRESHOLD)
    .length,
);
// 持续时长三档：明细筛选项就是这三档，生成完先自检一遍有没有数据可筛
console.log('低电量持续时长分档（全部快照、含离线）：', {
  '不足1小时': positions.filter(
    (p) => p.low_battery_duration_min !== null && p.low_battery_duration_min < 60,
  ).length,
  '1~4小时': positions.filter(
    (p) =>
      p.low_battery_duration_min !== null &&
      p.low_battery_duration_min >= 60 &&
      p.low_battery_duration_min <= 240,
  ).length,
  '4小时以上': positions.filter(
    (p) => p.low_battery_duration_min !== null && p.low_battery_duration_min > 240,
  ).length,
});
