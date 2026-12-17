# 执行者（Worker）协议

> 适用于在 Orca 工作区里执行 `tasks/Txx-*.md` 的 agent。一个任务一个工作区、一个分支。
> 本文件由 Claude 维护，执行方只读。

## 0. 确认环境

你在一个 Orca 工作区（git worktree）里，只负责**一个任务 Txx**。工作区名为 `lowcode-Txx`；分支名以 `lowcode-Txx` 结尾即可（Orca 可能自动加账号前缀，如 `ydds123/lowcode-Txx`），从集成分支 `feat/lowcode-engine` 拉出。下文的「任务分支」都指你的实际分支名。其他任务可能正在别的工作区并行进行，不要去碰。

开工前运行：

```
git branch --show-current
git fetch origin feat/lowcode-engine
git merge-base --is-ancestor origin/feat/lowcode-engine HEAD && echo BASE_OK
git status --short
```

| 结果 | 处理 |
|---|---|
| 分支名不以 `lowcode-Txx` 结尾 | 停下，报告 |
| 没有输出 BASE_OK | 停下，说明分支不是从最新集成分支拉出的。不要自己 rebase 或 merge |
| 工作区不干净 | 停下，列出未提交的改动 |

**被 Orca 编排派发时**：你的提示里会带 Task ID 和 Dispatch ID。先运行 `orca skills get orchestration`，按其中对 dispatched worker 的要求执行。要点：有问题用 `orca orchestration ask` 提问后结束本轮；完成后发 `worker_done`。

## 1. 读什么（只读这些）

1. `docs/lowcode-engine-demo/README.md` 第 3～8 节；
2. `src/pages/lowcode-engine/AGENTS.md`：编码约定，必须遵守；涉及界面时再读同目录的 `DESIGN.md`（界面约定）；
3. `docs/lowcode-engine-demo/contracts/types.ts`、`contracts/service.ts`；
4. 你的任务规格 `docs/lowcode-engine-demo/tasks/Txx-*.md`，全文阅读；
5. 规格「先读」中点名的 PRD 章节（`docs/lowcode-engine-demo/prd/`）。按章节标题搜索定位，不要通读整份 PRD。
6. 需要时查本机 `E:\HSE` 下 `welleyao-hse` 开头的现有系统项目（只读），规则见 `AGENTS.md`「参考现有系统代码」一节。

规格提到的原型图在 `prd/images/`。你能看图就对照着看；看不了也没关系，规格里已经用文字写清了布局。**原型与文字冲突时，以文字规格为准。**

## 2. 先出计划（编排派发时省略，直接开始实现）

用户在对话里让你「先出计划」时，只输出计划，不写代码。计划包括：

- 要新建或修改的文件清单；
- 关键数据流（页面 → service → store）；
- 打算写哪些单元测试；
- 规格中不清楚、或与 PRD、契约冲突的地方，每条附上你倾向的处理方式。

用户确认后再开始实现。

## 3. 实现

- 只改规格「交付物」列出的文件，以及 `reports/Txx.md`、`reports/Txx/`。
- service 只改本任务负责的领域文件（README 第 5 节）。
- 规格「自动验收」的每一条，都写成 Jest 测试，放在 `src/pages/lowcode-engine/**/__tests__/*.test.ts(x)`。
- 写 antd 代码前，先用 `npx antd info <组件> --format json` 查 v6 的 API。
- 规格不清、与 PRD 冲突、需要改契约或改别的任务的文件时，不要猜：
  - 编排派发 → 用 `orca orchestration ask` 提问；
  - 否则 → 写进报告「待 Claude 确认」，先把能做的做完。
- 小步提交，提交信息 `feat(lowcode): <中文摘要>（Txx）`。冒号后不要以英文大写字母开头（仓库 commitlint 的 subject-case 规则会拒绝 `feat(lowcode): T01 …` 这种写法），任务号放在末尾括号里。多行信息先写进文件，再 `git commit -F <文件>`。**不要用 heredoc（`<<`）**，在 Orca 终端里可能卡住。

## 4. 校验（不通过不许结束）

1. 开发中反复运行 `node scripts/lowcode/verify.mjs`，直到全部 ✅。
2. 收尾运行 `node scripts/lowcode/verify.mjs --full`（含生产构建），退出码必须为 0。
3. 禁止用以下方式让校验通过：
   - 删除或跳过测试；
   - `@ts-ignore`、`@ts-expect-error`、`as any`；
   - biome 忽略注释；
   - 修改 `scripts/` 下任何文件。

## 5. 界面验收：用 Orca 内置浏览器走查

1. 工作区有一个 `dev-server` 标签页，会自动启动开发服务器。用 `orca ports --json` 找到本工作区的端口。没在运行时，用 `orca terminal create --command "node scripts/lowcode/dev.mjs"` 启动。**不要直接用 `npm start`**：它走仓库默认的 utoopack，在本机不稳定（见 reports/T00.md）；`dev.mjs` 会设置 `LOWCODE_BUNDLER=webpack`。
2. 页面在仓库的 Ant Design Pro 布局里，需要登录：先打开 `/user/login`，用 mock 账号 admin / ant.design 登录。开发服务器重启后要重新登录。
3. 第一次使用浏览器命令前，运行 `orca skills get orca-cli`，并按其中的说明阅读 browser 的 reference。
4. 对规格「界面验收」的**每一条**：
   - `orca goto` 打开对应路由；
   - 用 `orca snapshot` 读页面文字，用 `click`、`fill`、`select` 完成操作；
   - 核对文字、状态与规格一致；
   - 在报告里记 ✅ / ⚠️ / ❌，并写一句证据（看到的文字或状态）。
5. 标了 📸 的条目用 `orca screenshot` 截图，把打印出的 PNG 复制到 `docs/lowcode-engine-demo/reports/Txx/<条目号>-<简述>.png`。
   **截完要逐条对照验收描述「看图挑错」（2026-12-17 起）**：
   - 验收描述里的每个形容词都要在图上找到证据，例如「没有重叠和穿线」「标签可读」「不重复」「看得到」；
   - 图上能看到的问题都算：文字被遮挡、元素重复、关键列要滚动才看得到、比例失调等；
   - 有问题就写「不通过」或「部分通过」，并说明在图上哪里。不能因为功能能用，就把视觉上不达标写成通过。
6. 演示数据被走查改乱时，用演示面板「重置演示数据」恢复后再继续。

## 6. 报告、提交与结束

1. 按 README 第 9 节模板写 `docs/lowcode-engine-demo/reports/Txx.md`。
2. 只 `git add` 本任务的文件，提交，然后 `git push -u origin HEAD`。
3. 结束：
   - 编排派发 → `orca orchestration send --type worker_done ... --outcome succeeded --body-file docs/lowcode-engine-demo/reports/Txx.md --files-modified "<逗号分隔的文件>"`。只要做完了，即使报告里有 ⚠️ / ❌ 也用 succeeded；真的无法继续时才用 failed；
   - 否则 → 回复「Txx 已推送到 <实际分支名>，报告见 reports/Txx.md」。
4. **不要**合并到 `feat/lowcode-engine` 或 `master`，不要开 PR，不要开始下一个任务。

### 完成证据（四项缺一不可）

1. `node scripts/lowcode/verify.mjs --full` 最后一次运行的退出码为 0；
2. `reports/Txx.md` 已写，界面验收逐条有结论，📸 条目有截图；
3. `git status` 干净，且与远端的任务分支同步；
4. 没有修改 `docs/lowcode-engine-demo/` 下 `reports/` 以外的任何文件，也没有改 `scripts/`、`orca.yaml`。

## 7. 返工

返工意见有两种来源：

- **Claude 的审查文件**：`reviews/Txx-rN.md`，提交在你的任务分支上。先 `git pull --ff-only` 拉取，再读编号最大的那份；
- **用户在 Orca diff 上的逐行批注**。

处理规则：

- 「必改」全部处理；「建议」可以不采纳，但要在报告里写理由。
- 只改意见涉及的内容，不顺手重构无关代码。
- 每条「必改」在合理的情况下补一个防回退的测试。

然后重新走第 4～6 节。报告末尾追加「## 返工 rN」，不要覆盖原内容。提交信息用 `fix(lowcode): 返工 rN（Txx）`。
