// Orca 新建工作区时执行（见仓库根目录 orca.yaml 的 scripts.setup）。
// 只用 Node 内置模块，Windows / macOS / Linux 通用。
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const cwd = process.env.ORCA_WORKTREE_PATH || process.cwd();
const name = process.env.ORCA_WORKSPACE_NAME || '(unknown)';

console.log(`[lowcode-setup] 工作区：${name}`);
console.log(`[lowcode-setup] 路径：${cwd}`);

const branch = spawnSync('git', ['branch', '--show-current'], { cwd, encoding: 'utf8' });
console.log(`[lowcode-setup] 分支：${(branch.stdout || '').trim() || '(detached)'}`);

if (existsSync(join(cwd, 'node_modules', '@umijs', 'max'))) {
  console.log('[lowcode-setup] 已有 node_modules，跳过安装。');
} else {
  console.log('[lowcode-setup] 安装依赖：npm ci（首次可能需要几分钟）…');
  const r = spawnSync('npm', ['ci', '--prefer-offline', '--no-audit', '--no-fund'], {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (r.status !== 0) {
    console.error('[lowcode-setup] npm ci 失败，请在该工作区手动执行 npm ci 后再让 agent 开始。');
    process.exit(r.status ?? 1);
  }
}

console.log('[lowcode-setup] 完成。任务说明见 docs/lowcode-engine-demo/WORKER.md');
