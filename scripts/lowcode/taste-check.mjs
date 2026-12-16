#!/usr/bin/env node
/**
 * 低代码引擎 · 界面约定检查（由 Claude 维护，执行方不得修改）
 * 规则来源：src/pages/lowcode-engine/DESIGN.md「自动检查」
 *
 * 用法：
 *   node scripts/lowcode/taste-check.mjs                    报告超出基线的新违规；阻断规则有新违规时退出码 1
 *   node scripts/lowcode/taste-check.mjs --strict           有新违规时退出码 1
 *   node scripts/lowcode/taste-check.mjs --update-baseline  把当前违规写成基线（只由规划方运行）
 *
 * 基线按「文件 + 规则 + 违规原文」计数，不按行号；同一文件里同样的违规多一处也算新增。
 */
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = 'src/pages/lowcode-engine';
const BASELINE = 'scripts/lowcode/taste-baseline.json';
const STRICT = process.argv.includes('--strict');
/** 默认阻断的规则：新增违规时退出码 1（2026-12-16 起 raw-color 阻断；UX1 合并后三项全部阻断） */
const BLOCKING = new Set(['raw-color', 'modal-width', 'drawer-web']);
const UPDATE = process.argv.includes('--update-baseline');

/** 允许使用 Drawer 的 Web 端文件：边看列表边编辑的场景，以及演示面板（DESIGN.md「表面」） */
const DRAWER_ALLOW = new Set([
  'src/pages/lowcode-engine/runtime/web/RecordFormDrawer.tsx',
  'src/pages/lowcode-engine/shell/DemoPanel.tsx',
]);

const MODAL_OK_NUM = new Set(['560', '720']);
const MODAL_OK_STR = /^['"`]min\(1080px,\s*92vw\)['"`]$/;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (name === '__tests__' || name === 'node_modules') continue;
      walk(p, out);
    } else if (/\.(tsx?|css|less)$/.test(name) && !/\.test\./.test(name)) {
      out.push(p);
    }
  }
  return out;
}

const norm = (p) => p.replaceAll('\\', '/');

function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
}

function check(file) {
  const rel = norm(relative('.', file));
  const src = stripComments(readFileSync(file, 'utf-8'));
  const found = [];
  // raw-color：十六进制和 rgb(a)
  for (const m of src.matchAll(/#[0-9a-fA-F]{3,8}\b|rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+(?:\s*,\s*[\d.]+)?\s*\)/g)) {
    if (/^#[0-9a-fA-F]+$/.test(m[0]) && ![3, 4, 6, 8].includes(m[0].length - 1)) continue;
    found.push({ rule: 'raw-color', text: m[0].replace(/\s+/g, '') });
  }
  if (/\.tsx$/.test(file)) {
    // modal-width：<Modal ...> 开标签里的 width
    for (const m of src.matchAll(/<Modal\b([\s\S]*?)(?:\/>|\n\s*>)/g)) {
      const w = m[1].match(/\bwidth=\{([^}]+)\}/);
      if (!w) continue;
      const v = w[1].trim();
      const ok = MODAL_OK_NUM.has(v) || MODAL_OK_STR.test(v) || !/^['"`\d]/.test(v);
      if (!ok) found.push({ rule: 'modal-width', text: `width=${v}` });
    }
    // drawer-web：APP 目录以外的 Drawer
    if (!rel.includes('/runtime/app/') && !DRAWER_ALLOW.has(rel)) {
      for (const _ of src.matchAll(/<Drawer\b/g)) found.push({ rule: 'drawer-web', text: '<Drawer' });
    }
  }
  return found.map((f) => ({ file: rel, ...f }));
}

const keyOf = (f) => `${f.file}|${f.rule}|${f.text}`;
const all = walk(ROOT).flatMap(check);
const counts = {};
for (const f of all) counts[keyOf(f)] = (counts[keyOf(f)] ?? 0) + 1;

if (UPDATE) {
  const sorted = Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(BASELINE, `${JSON.stringify(sorted, null, 2)}\n`);
  console.log(`已写入基线 ${BASELINE}：${Object.keys(sorted).length} 项，共 ${all.length} 处`);
  process.exit(0);
}

const base = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf-8')) : {};
const fresh = [];
for (const [k, n] of Object.entries(counts)) {
  const extra = n - (base[k] ?? 0);
  if (extra > 0) fresh.push({ k, extra });
}
const byRule = (rule) => all.filter((f) => f.rule === rule).length;
console.log(
  `界面约定检查：raw-color ${byRule('raw-color')}，modal-width ${byRule('modal-width')}，drawer-web ${byRule('drawer-web')}（含基线）`,
);
if (fresh.length === 0) {
  console.log('没有超出基线的新违规');
  process.exit(0);
}
const HINT = {
  'raw-color': '改用 antd token（theme.useToken 或 CSS 变量），见 DESIGN.md「颜色」',
  'modal-width': 'Modal 宽度只用 560、720、min(1080px, 92vw)，见 DESIGN.md「表面」',
  'drawer-web': '二级配置和查看用居中 Modal，见 DESIGN.md「表面」',
};
console.log(`新违规 ${fresh.reduce((s, x) => s + x.extra, 0)} 处：`);
for (const { k, extra } of fresh) {
  const [file, rule, text] = k.split('|');
  console.log(`${file} ${rule} ${text}${extra > 1 ? ` ×${extra}` : ''} —— ${HINT[rule]}`);
}
const blocking = fresh.some(({ k }) => BLOCKING.has(k.split('|')[1]));
if (blocking) console.log('有超出基线的新违规，校验判为失败');
process.exit(STRICT || blocking ? 1 : 0);
