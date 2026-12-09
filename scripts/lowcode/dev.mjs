// Orca dev-server 标签页的启动命令（见 orca.yaml 的 defaultTabs）。
// 标签页可能先于 setup 脚本装完依赖就打开，所以先等 node_modules 就绪，再启动 `npm start`。
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const cwd = process.env.ORCA_WORKTREE_PATH || process.cwd();
const marker = join(cwd, 'node_modules', '@umijs', 'max');
const deadline = Date.now() + 20 * 60 * 1000;

async function main() {
  while (!existsSync(marker)) {
    if (Date.now() > deadline) {
      console.error('[lowcode-dev] 20 分钟内未等到依赖安装完成，请检查 setup 标签页。');
      process.exit(1);
    }
    console.log('[lowcode-dev] 等待依赖安装完成…');
    await new Promise((r) => setTimeout(r, 10_000));
  }
  console.log('[lowcode-dev] 启动 npm start（端口被占用时 umi 会自动顺延，用 `orca ports --json` 查看）');
  const child = spawn('npm', ['start'], {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, LOWCODE_BUNDLER: 'webpack' },
  });
  child.on('exit', (code) => process.exit(code ?? 0));
}

main();
