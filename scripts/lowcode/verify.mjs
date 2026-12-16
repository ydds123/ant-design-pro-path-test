#!/usr/bin/env node
/**
 * 低代码引擎 demo 校验脚本（由 Claude 维护，执行方不得修改）
 *
 * 用法：
 *   node scripts/lowcode/verify.mjs          快速校验：类型 + lint + 单元测试
 *   node scripts/lowcode/verify.mjs --full   完整校验：再加一次生产构建（任务收尾时必跑）
 *
 * 只统计低代码引擎相关目录的问题，仓库其他目录的存量错误不计入。
 * 退出码：0 = 全部通过；1 = 有检查失败。
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const FULL = process.argv.includes('--full');
const SCOPES = ['src/pages/lowcode-engine/', 'docs/lowcode-engine-demo/contracts/'];
const LINT_TARGETS = ['src/pages/lowcode-engine'];
const isWin = process.platform === 'win32';
const npx = isWin ? 'npx.cmd' : 'npx';

const results = [];

// 每个工作区用自己的临时目录（.temp/ 已在 .gitignore 中）。
// Windows 上多个工作区同时跑 Jest 时，esbuild 在系统 %TEMP% 下的临时文件会互相占用，
// 删除时报 Access is denied，导致整批测试「Test suite failed to run」。
const LOCAL_TMP = join(process.cwd(), '.temp', 'lowcode-tmp');
mkdirSync(LOCAL_TMP, { recursive: true });

function exec(cmd, args) {
  const r = spawnSync(cmd, args, {
    encoding: 'utf-8',
    shell: isWin,
    maxBuffer: 64 * 1024 * 1024,
    env: {
      ...process.env,
      FORCE_COLOR: '0',
      CI: 'true',
      LOWCODE_BUNDLER: 'webpack',
      TEMP: LOCAL_TMP,
      TMP: LOCAL_TMP,
      TMPDIR: LOCAL_TMP,
    },
  });
  return { code: r.status ?? 1, out: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

function record(name, ok, detail) {
  results.push({ name, ok, detail: detail.trim() });
  console.log(`\n${ok ? '✅' : '❌'} ${name}`);
  if (detail.trim()) console.log(detail.trim());
}

const inScope = (line) => SCOPES.some((s) => line.replaceAll('\\', '/').includes(s));

// 0. umi 生成的类型（src/.umi）缺失时先生成，否则 @umijs/max 的导出没有类型
if (!existsSync('src/.umi/exports.ts')) {
  const r = exec(npx, ['max', 'setup']);
  record('生成 umi 类型（max setup）', r.code === 0, r.code === 0 ? '' : r.out.slice(-3000));
}

// 0.5 模块目录必须存在
if (!existsSync('src/pages/lowcode-engine')) {
  record('目录检查', false, '未找到 src/pages/lowcode-engine');
}

// 1. TypeScript：全量编译，只统计本模块的错误
{
  const r = exec(npx, ['tsc', '--noEmit', '-p', 'tsconfig.json']);
  const errs = r.out.split(/\r?\n/).filter((l) => /error TS\d+/.test(l) && inScope(l));
  record(
    `TypeScript（本模块错误 ${errs.length} 个）`,
    errs.length === 0,
    errs.slice(0, 80).join('\n') + (errs.length > 80 ? `\n…另有 ${errs.length - 80} 个` : ''),
  );
}

// 2. Biome lint
if (existsSync('src/pages/lowcode-engine')) {
  const r = exec(npx, ['biome', 'lint', '--max-diagnostics=100', ...LINT_TARGETS]);
  record('Biome lint', r.code === 0, r.code === 0 ? '' : r.out.slice(-8000));
}

// 2.5 界面约定检查（DESIGN.md「自动检查」）：raw-color 新违规计入失败；其余规则只告警
if (existsSync('scripts/lowcode/taste-check.mjs')) {
  const r = exec('node', ['scripts/lowcode/taste-check.mjs']);
  if (r.code !== 0) {
    record('界面约定检查（新增写死颜色）', false, r.out);
  } else {
    const fresh = /新违规/.test(r.out);
    console.log(`\n${fresh ? '⚠️' : '✅'} 界面约定检查（宽度、抽屉只告警）`);
    console.log(r.out.trim());
  }
}

// 3. Jest：只跑本模块测试；没有测试文件时算失败（每个任务至少要有规则层单元测试）
{
  const r = exec(npx, ['jest', 'src/pages/lowcode-engine', '--ci', '--silent']);
  const noTests = /No tests found/i.test(r.out);
  record(
    noTests ? 'Jest（未找到本模块测试）' : 'Jest 单元测试',
    r.code === 0 && !noTests,
    r.code === 0 && !noTests ? r.out.split(/\r?\n/).filter((l) => /^Tests?:|^Test Suites:/.test(l)).join('\n') : r.out.slice(-8000),
  );
}

// 4. 生产构建（--full）：能发现路由路径写错、运行时导入错误等 tsc 发现不了的问题
if (FULL) {
  const r = exec(npx, ['max', 'build']);
  record('生产构建（max build）', r.code === 0, r.code === 0 ? '' : r.out.slice(-8000));
}

const failed = results.filter((x) => !x.ok);
console.log('\n================ 汇总 ================');
for (const x of results) console.log(`${x.ok ? '✅' : '❌'} ${x.name}`);
console.log(failed.length === 0 ? '\n全部通过' : `\n${failed.length} 项未通过`);
process.exit(failed.length === 0 ? 0 : 1);
