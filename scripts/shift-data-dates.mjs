/**
 * 把看板数据里的日期整体平移到指定日期（默认挪到"数据最后一天 = 目标日"）。
 *
 * 为什么需要它：页面里的「今天」= 数据最后一天（`TODAY = DATA_MAX_DATE`），
 * 这样锚点稳定、不随系统时钟漂。但 demo 数据是按某一份真实文件的跨度生成的，
 * 放几天就会"过期"。这个脚本把**所有日期串**统一平移，数字一个不动：
 *
 *   node scripts/shift-data-dates.mjs              # 同步到今天（本地时区）
 *   node scripts/shift-data-dates.mjs --to=2026-09-20   # 或者指定日期
 *
 * 幂等：脚本按「数据最后一天 → 目标日」算平移量，同一天跑几次都是 0 天，
 * 所以定时任务放在每天 4 点跑是安全的。每天的定时执行会让整段数据整体前移，
 * 数字结构与条数完全不变。
 *
 * 平移范围：alarm_time / confirm_time / handle_time / auto_clear_time /
 * snapshot_date / updated_at / periodDates / snapshotDates / snapshotTime，
 * 以及报警内容里嵌入的时间（「…于 2026-09-10 23:00:47 进入…」）——
 * 后者不跟着挪就会出现"报警时间 09-16、正文写 09-10"的自相矛盾。
 * `generatedAt` 是生成时间戳，不动。
 */
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(
  __dirname,
  '..',
  'src',
  'pages',
  'personnel-positioning-dashboard',
  'data',
);

/** 定时任务没有终端，把每次执行的结果追加到日志里，方便回头查 */
const LOG_FILE = join(__dirname, 'sync-data-dates.log');
const logLine = (message) => {
  const stamp = new Date().toLocaleString('sv-SE'); // YYYY-MM-DD HH:mm:ss
  appendFileSync(LOG_FILE, `[${stamp}] ${message}\n`, 'utf8');
};

const toArg = process.argv.find((a) => a.startsWith('--to='));
const toValue = toArg ? toArg.slice('--to='.length) : 'today';

/** 本地时区的今天（不能用 toISOString：凌晨跑会算成 UTC 的昨天） */
const localToday = () => {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

const TARGET = toValue === 'today' ? localToday() : toValue;
if (!/^\d{4}-\d{2}-\d{2}$/.test(TARGET)) {
  console.error('用法：node scripts/shift-data-dates.mjs [--to=YYYY-MM-DD]');
  console.error('      不传参数 = 同步到今天（本地时区）');
  process.exit(1);
}

const DATE_RE = /\d{4}-\d{2}-\d{2}/g;
const MS_PER_DAY = 86_400_000;

/**
 * **安全边界：只有这里列出的字段允许被改写**，其余字段（包括以后新增的）一律原样返回。
 *
 * 两类字段：
 *   · 整串就是日期的：alarm_time / confirm_time / handle_time / auto_clear_time /
 *     snapshot_date / updated_at / snapshotTime / periodDates / snapshotDates
 *   · 日期嵌在正文里的：alarm_content（「…于 2026-07-08 09:33:30 进入…」），
 *     不跟着挪就会出现「报警时间 09-17、正文写 09-16」的自相矛盾
 *
 * 刻意不在名单里的：generatedAt（文件生成时间戳）、recordCount / seed 等数字、
 * person_id / card_no / employee_no 这类编号（万一将来编号里带日期也不该动）。
 */
const DATE_FIELDS = new Set([
  'alarm_time',
  'confirm_time',
  'handle_time',
  'auto_clear_time',
  'snapshot_date',
  'updated_at',
  'snapshotTime',
  'periodDates',
  'snapshotDates',
  'alarm_content',
]);

/** 字符串里的日期替换成平移后的写法；非日期串原样返回 */
const shiftText = (value, deltaDays) =>
  value.replace(DATE_RE, (day) =>
    new Date(new Date(`${day}T00:00:00Z`).getTime() + deltaDays * MS_PER_DAY)
      .toISOString()
      .slice(0, 10),
  );

/** 报告用的路径：把下标抹掉，records[0].alarm_time → records[].alarm_time */
const fieldPath = (path) => path.replace(/\[\d+\]/g, '[]');

/**
 * 递归平移。只有 DATE_FIELDS 里的字段会被改写，并记下「哪条路径改了多少处」，
 * 供 dry-run 报告和日志对账。
 */
const shiftValue = (value, deltaDays, key, path, report) => {
  if (typeof value === 'string') {
    if (!DATE_FIELDS.has(key)) return value;
    const hits = value.match(DATE_RE)?.length ?? 0;
    const next = shiftText(value, deltaDays);
    if (next !== value && hits > 0) {
      const at = fieldPath(path);
      report.set(at, (report.get(at) ?? 0) + hits);
    }
    return next;
  }
  if (Array.isArray(value)) {
    return value.map((v, i) =>
      shiftValue(v, deltaDays, key, `${path}[${i}]`, report),
    );
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [
        k,
        shiftValue(v, deltaDays, k, path ? `${path}.${k}` : k, report),
      ]),
    );
  }
  return value;
};

const config = JSON.parse(
  readFileSync(join(DATA_DIR, 'dashboard-config.json'), 'utf8'),
);
// 用数据自身的最后一天算平移量，脚本跑几次都不会重复挪
const currentMax = config.periodDates[config.periodDates.length - 1];
const deltaDays = Math.round(
  (new Date(`${TARGET}T00:00:00Z`).getTime() -
    new Date(`${currentMax}T00:00:00Z`).getTime()) /
    MS_PER_DAY,
);

console.log(`数据最后一天 ${currentMax} → ${TARGET}（平移 ${deltaDays} 天）`);

// 同一天重复跑（定时任务 + 手动跑）不该白写三个大文件，也不该触发无谓的热更新
if (deltaDays === 0) {
  console.log('已经对齐，跳过写入');
  logLine(`已对齐 ${TARGET}，无需平移`);
  process.exit(0);
}

const DRY_RUN = process.argv.includes('--dry-run');
const FILES = [
  'alarm-records.json',
  'person-positions.json',
  'dashboard-config.json',
];
const allTouched = new Map();

for (const name of FILES) {
  const path = join(DATA_DIR, name);
  const payload = JSON.parse(readFileSync(path, 'utf8'));
  const report = new Map();
  const shifted = shiftValue(payload, deltaDays, '', '', report);
  for (const [at, count] of report) {
    const key = `${name} → ${at}`;
    allTouched.set(key, (allTouched.get(key) ?? 0) + count);
  }
  if (DRY_RUN) {
    console.log(`（dry-run）${name} 会改写 ${report.size} 个字段路径`);
    continue;
  }
  writeFileSync(path, `${JSON.stringify(shifted, null, 2)}\n`, 'utf8');
  console.log(`已写入 ${name}`);
}

console.log('\n白名单内被改写的字段（其余字段一律不动）：');
for (const [at, count] of [...allTouched].sort()) {
  console.log(`  ${at.padEnd(44)} ${count} 处`);
}
console.log(`\n只写入这 ${FILES.length} 个文件，且都在 ${DATA_DIR} 下：`);
for (const name of FILES) console.log(`  ${join(DATA_DIR, name)}`);

logLine(
  DRY_RUN
    ? `dry-run：${currentMax} → ${TARGET}（平移 ${deltaDays} 天），涉及 ${allTouched.size} 个字段路径`
    : `已同步：${currentMax} → ${TARGET}（平移 ${deltaDays} 天），改写 ${allTouched.size} 个字段路径`,
);
