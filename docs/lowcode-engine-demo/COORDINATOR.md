# 协调者（Coordinator）协议

> 适用于在 Orca 里负责「派发一个波次、收集结果、按指令合并」的 agent。
> 协调者只做调度，不写业务代码。本文件由 Claude 维护，执行方只读。

## 0. 环境

- 你所在的工作区必须在集成分支 `feat/lowcode-engine` 上。先运行：
  ```
  git branch --show-current
  git pull --ff-only
  ```
  分支不对或拉取失败，就停下来告诉用户。
- 运行 `orca skills get orchestration`，读完再执行任何 orchestration 命令。下面的命令写法以那份指南为准；两者有出入时，按指南来，并把出入之处告诉用户。
- `orca status --json` 必须成功。失败时告诉用户：需要在 Settings → Experimental 打开 Orchestration。

## 1. 派发一个波次

用户给你的派发消息里有：波次号 Wn、任务清单（Txx + 规格文件）、任务间依赖、worker 使用的 agent id。

1. 创建 Run：
   ```
   orca orchestration run-create --environment local --objective "低代码引擎 demo Wn：<任务清单>"
   ```
2. 为每个任务写一个 spec 文件，放在系统临时目录，**不要**写进仓库。内容固定为下面这段，把 Txx 和规格文件名替换掉：
   ```
   你是低代码引擎 demo 任务 Txx 的执行者（worker）。
   严格按仓库中 docs/lowcode-engine-demo/WORKER.md 执行，任务规格为 docs/lowcode-engine-demo/tasks/<规格文件>。
   你的工作区名是 lowcode-Txx，分支名以 lowcode-Txx 结尾。只做 Txx，完成后按 WORKER.md 第 6 节发 worker_done。
   ```
   然后创建 Task。有依赖的用 `--deps` 传 JSON 数组：
   ```
   orca orchestration task-create --environment local --spec-file <文件> --task-title "Txx <名称>" [--deps '["<依赖的 taskId>"]']
   ```
3. 启动所有就绪的 Task，每个任务一个新的子工作区，并执行 setup：
   ```
   orca orchestration worker-start --environment local --task <taskId> --worktree new-child --name lowcode-Txx --agent <agent id> --setup run
   ```
   - 同时启动的不超过 4 个；
   - 按指南「parallel start」的写法，在一条 shell 命令里启动一组；
   - 启动后**结束本轮**，不要轮询，Orca 会在 worker 报告、提问或停止时唤醒你。
4. 被唤醒后：
   - **`question`**：答案能从任务规格、README、WORKER.md 直接得出时，用 `orca orchestration reply` 回答；否则原样转述给用户，由用户问 Claude 后再回复。**不要替 Claude 做产品决定。**
   - **`worker_done`**：记下 outcome、实际分支名（可能带账号前缀，以报告里写的为准）、报告路径。若有新的就绪 Task（`task-list --ready`），启动它。
   - **`escalation`**：按指南处理；拿不准时告诉用户，不要自行重试。
5. 本波全部结束后，向用户汇报一张表：任务、outcome、分支、报告路径、报告里的「待 Claude 确认」条数。然后提醒用户把汇报转给 Claude 审查。

## 2. 转发返工

用户会给你一条返工消息，含 Txx 和审查文件 `reviews/Txx-rN.md`（已提交在该任务分支上）。

把下面这段写进临时文件，用 `orca orchestration send --to dispatch:<该任务的 dispatch id> --subject "Txx 返工 rN" --body-file <文件>` 发给原 worker，然后结束本轮：

```
请按 docs/lowcode-engine-demo/WORKER.md 第 7 节返工：先 git pull --ff-only，再处理 docs/lowcode-engine-demo/reviews/Txx-rN.md 的全部「必改」项。完成后重新发 worker_done。
```

原 worker 已关闭时，`send` 会重新打开它；如果收件失败，按指南处理并告诉用户。

## 3. 合并（只在用户转达 Claude 的批准后执行）

用户会给你一条合并消息，列出已批准的分支和合并顺序。对每个分支依次执行：

1. 合并：
   ```
   git fetch origin
   git merge --no-ff --no-edit origin/<合并消息里给出的分支名>
   ```
   用 git 默认的合并说明（Merge remote-tracking branch …），commitlint 会自动忽略这类合并提交；不要自拟 `merge(...)` 前缀，`merge` 不是允许的提交类型。
   - 出现冲突 → `git merge --abort`，停下来把冲突文件列表告诉用户，**不要**自己解决冲突。
2. 合并完一个就运行一次 `node scripts/lowcode/verify.mjs --full`：
   - 失败 → `git reset --merge ORIG_HEAD` 撤销这次合并，停下来把失败输出告诉用户。
3. 全部合并成功后 `git push`。向用户汇报合并后集成分支的最新提交号。

你不能：

- 合并没有被批准的分支；
- 改业务代码；
- 向 `master` 合并或开 PR；
- 使用 `--force` 推送。

## 4. 自动推进（2026-12-09 起，W5～W9）

用户发出「自动推进」指令后，你按下面的循环把剩余波次一口气做完，中途**不需要**等 Claude 审查和用户转达。Claude 在合并后从 git 读报告做审查，发现问题会另开修复任务。

### 4.1 波次与任务

| 波次 | 任务（工作区名 → 规格文件 → 报告文件） |
|---|---|
| W5 | lowcode-T06 → tasks/T06-表单渲染器与桌面预览.md → reports/T06.md；lowcode-T09 → tasks/T09-发布.md → reports/T09.md |
| W6 | lowcode-T10 → tasks/T10-Web台账与改版兼容.md → reports/T10.md |
| W7 | lowcode-T12 → tasks/T12-T14-录入规则.md → reports/T12.md；lowcode-T13 → tasks/T13-唯一性与重复清理.md → reports/T13.md；lowcode-T15 → tasks/T15-自定义表格明细.md → reports/T15.md；lowcode-T17 → tasks/T17-富文本地图附件完善.md → reports/T17.md |
| W8 | lowcode-T16 → tasks/T16-批量操作.md → reports/T16.md；lowcode-T20 → tasks/T20-权限与异常全覆盖.md → reports/T20.md |
| W9 | lowcode-T18 → tasks/T18-T19-APP台账与扫码预览.md → reports/T18.md |

合并顺序：同一波内按表中顺序。

### 4.2 每一波的循环

1. **派发**：在集成分支工作区 `git pull --ff-only`，然后对本波每个任务执行
   ```
   orca worktree create --repo id:<repoId> --name <工作区名> --no-parent --base-branch origin/feat/lowcode-engine --setup run --agent dsh --json --prompt "你是低代码引擎 demo 任务 <任务> 的执行者（worker）。严格按仓库中 docs/lowcode-engine-demo/WORKER.md 执行，任务规格为 docs/lowcode-engine-demo/<规格文件>。你的工作区名是 <工作区名>，分支名以 <工作区名> 结尾，报告写 docs/lowcode-engine-demo/<报告文件>。收尾前按 src/pages/lowcode-engine/AGENTS.md 运行 npx antd lint，完成后按 WORKER.md 写报告并推送。"
   ```
   确认每个工作区 HEAD 等于集成分支最新提交。
2. **等待**：worker 不会通知你，用 git 轮询。每 5 分钟执行一次 `git fetch origin`，检查本波每个分支 `origin/ydds123/<工作区名>` 是否已包含报告文件（`git cat-file -e origin/ydds123/<工作区名>:docs/lowcode-engine-demo/<报告文件>`）。全部存在才进入下一步。如果你的终端不能长时间运行，就每次轮询不超过 10 分钟，结束后再开始下一轮。某个分支超过 3 小时没有报告，去它的工作区看状态，卡住就停下来汇报。
3. **读报告**：逐份看「完成情况」。有任何 ❌ 未做，或报告里的 verify 没有通过 → 停下来汇报，不要合并这一波。「待 Claude 确认」的条目不阻塞，照常合并。
4. **合并**：按 4.1 的顺序，每个分支 `git merge --no-ff --no-edit origin/ydds123/<工作区名>`，合并后若 `package.json` 有变化先 `npm install`，再 `node scripts/lowcode/verify.mjs --full`。冲突 → `git merge --abort` 并停下来汇报；verify 失败 → `git reset --merge ORIG_HEAD` 并停下来汇报。**不要自己解决冲突或改代码。**
5. **冒烟**：启动开发服务器，admin / ant.design 登录，先用演示面板重置演示数据，按 4.3 执行本波冒烟，并检查浏览器控制台无运行时异常、`npx antd lint src/pages/lowcode-engine --format json` 的 deprecated 为 0（`[React Intl] Missing message` 不计）。任一项不通过 → 不推送，停下来汇报现象和截图。截图放本机临时目录，不提交。**合并前还要打开 worker 报告里的 📸 截图，逐张看一遍（2026-12-17 起）**：图上明显不符合验收描述的（标签压字、重复筛选、连线交叉等）按「不通过」处理，打回 worker，不能只核对数量和状态。
6. **推送**：`git fetch origin`，确认远端集成分支没有你以外的新提交后 `git push`（不要 `--force`）。远端有 Claude 的新提交（只会是 docs）时，先 `git pull --no-rebase --no-edit` 再推送（**不要 rebase**，会拆掉合并提交），然后重跑一次 `verify --full`。
7. **记录**：在 `docs/lowcode-engine-demo/progress.md` 末尾追加本波一节（没有这个文件就新建）：合并提交号、每次 verify 的套件数和用例数、冒烟逐项结果、antd lint 结果、各报告「待 Claude 确认」的条数。提交信息 `docs(lowcode): W<n> 合并记录`，推送。
8. **清理**：停掉本波开发服务器和工作区里的进程，`orca worktree rm` 移除本波工作区，远程分支保留。
9. 进入下一波。W9 完成后向用户汇报一张总表（波次、合并提交、用例数、冒烟结论），然后结束。

停下来汇报时，说明停在哪一波哪一步、原因、已经完成到哪里；用户转给 Claude 处理后，会给你继续的指令。

### 4.3 各波冒烟清单

- **W5**：T06 规格 7.2 第 1、2、4 条；T09 规格 7.2 第 1、2、3、4 条。
- **W6**：T10 规格 9.2 第 1、4、5、8、9 条，以及 9.3 的 1.5 全流程走查（全部 4 步）。
- **W7**：T12 规格 6.2 第 2、3、4 条；T13 规格 6.2 第 3、4 条；T15 规格 6.2 第 1、2、3 条；T17 规格 5.2 第 1、3 条。
- **W8**：T16 规格 7.2 第 1、2 条；T20 规格第 3 节授权页在赵六身份下保存一次授权，并按第 4.2 节做一次功能停用与恢复。
- **FX1**（与 W9 同波）：FX1 规格 3.2 第 1、3 条。
- **W9**：T18 规格 9.2 第 1、2、3、6、9 条。最后再从 Web 端走一遍 T10 规格 9.3 的第 2 步，确认 Web 端没有被 APP 改动影响。

### 4.4 流程与审批（P1～P5，2026-12-15）

| 波次 | 任务（工作区名 → 规格文件 → 报告文件） | 冒烟 |
|---|---|---|
| P1 | lowcode-P01 → tasks/P01-契约与流程规则.md → reports/P01.md | 重置演示数据后，原有台账（L1～L3）的 Web 列表、表单设计器、APP 首页能正常打开；L4 出现在「设备管理」下 |
| P2 | lowcode-P02 → tasks/P02-流程设计页签.md；lowcode-P03 → tasks/P03-流程发布校验与改版.md；lowcode-P04 → tasks/P04-审批引擎.md（报告同名） | 合并顺序 P04 → P03 → P02；冒烟：P02 界面验收、P03 第 5 条 |
| FX-a | lowcode-FX4 → tasks/FX4-数据迁移与隐患治理保留.md → reports/FX4.md | FX4 界面验收全部（第 1 条要先把本地数据写成 v2 夹具，不能先重置） |
| FX-b | lowcode-FX5 → tasks/FX5-是否涉及审批与P2裁定.md → reports/FX5.md | 重置后做 FX5 界面验收全部（已包含 P2 原冒烟项）；P2 冒烟以此为准 |
| P3 | lowcode-P05 → tasks/P05-Web审批.md → reports/P05.md | P05 界面验收全部 |
| P4 | lowcode-P06 → tasks/P06-APP审批.md → reports/P06.md | P06 界面验收全部 |
| P5 | lowcode-P07 → tasks/P07-流程权限异常与走查.md → reports/P07.md | 走查第 1、2、4 条 |
| FX-c | lowcode-FX6 → tasks/FX6-流程审批收尾.md → reports/FX6.md | 重置后做 FX6 界面验收全部，再复走 P07 走查第 2 条（Web→APP→Web 全流程） |

每个 worker 先读 `tasks/P-通用说明.md`。P01 含契约 v1.3 与 `schemaVersion` 3，**每波冒烟前都先重置演示数据**。

**2026-12-15 调整（`reviews/P2-review.md`）**：P2 之后先跑 FX-a、FX-b，再跑 P3～P5。「重置演示数据」只在协调者工作区自己的开发服务器上做，**不在用户日常使用的浏览器上做**；FX4 合并后结构升级会自动迁移，不再整份重置。

### 4.5 流程与审批 v2（Q1～Q5，2026-12-16）

> 依据 `tasks/Q-通用说明.md`。FX-c（FX6）**取消**，内容已并入本轮。每个 worker 先读 `tasks/Q-通用说明.md` 和 `mockups/workflow-v2/`。重置演示数据只在协调者工作区自己的开发服务器上做。
>
> **交互以现有系统为准**（Q-通用说明第 0 节）：Q02、Q04、Q05 的派发提示里写明「交互逻辑复用 E:\HSE\welleyao-hse-web 的现有做法，第一个提交是交互对照表」。合并前检查：
> - 报告附了 `research/interaction-Q0x.md`；
> - 对照表里每条「有差异」都有原因；
> - worker 是否读到了 `E:\HSE`（读不到就是未完成的验收项，按第 4.2 节停下）。

| 波次 | 任务（工作区名 → 规格文件 → 报告文件） | 冒烟 |
|---|---|---|
| Q1 | lowcode-Q01 → tasks/Q01-契约v2与流程规则.md → reports/Q01.md | Q01 界面验收全部 |
| Q2 | lowcode-Q02 → tasks/Q02-拖拽画布设计器.md；lowcode-Q03 → tasks/Q03-流程服务与集中页数据.md（报告同名） | 合并顺序 Q03 → Q02；冒烟：Q02 界面验收第 1、2、5 条 |
| Q3 | lowcode-Q04 → tasks/Q04-Web流程审批.md → reports/Q04.md | Q04 界面验收全部 |
| FX-d | lowcode-FX7 → tasks/FX7-流程参与人与契约v2.1.md → reports/FX7.md | FX7 界面验收全部，然后补做 Q04 界面验收第 3～7 条（第 5 条按更正后的文字） |
| Q4 | lowcode-Q05 → tasks/Q05-APP流程审批.md → reports/Q05.md | Q05 界面验收全部 |
| Q5 | lowcode-Q06 → tasks/Q06-流程v2走查.md → reports/Q06.md | 走查第 1、4、5 条现场复核 |
| UX-a | lowcode-UX1 → tasks/UX1-流程审批界面对齐DESIGN.md → reports/UX1.md | UX1 界面验收第 1～3 条，对照改动前截图；`verify` 输出里范围内文件的「界面约定检查」没有新违规 |
| FX-e | lowcode-FX8 → tasks/FX8-UX1收尾.md → reports/FX8.md | FX8 界面验收全部；界面约定检查三项全部阻断，不能有新违规 |
| FX-f | lowcode-FX9 → tasks/FX9-去重复实现.md → reports/FX9.md | FX9 验收第 3 条；verify --full 通过 |

### 4.6 隐患治理配置验证（2026-12-16 起）

> 用户要用低代码引擎把现有系统的隐患治理配置出来，在 Web 和 APP 上走一遍。先做只读调研，由用户确认主线流程和业务联动，确认后再派配置任务。

| 波次 | 任务（工作区名 → 规格文件 → 报告文件） | 冒烟 |
|---|---|---|
| H1 | lowcode-R5 → tasks/R5-隐患治理现状调研.md → reports/R5.md | 无（只读调研）；合并前检查只改了 research 下的两份文档和报告 |
| H2 | lowcode-H01 → tasks/H01-取值来源节点默认值与隐藏选项.md → reports/H01.md | H01 界面验收第 2、3、4、6 条；刷新协调者开发服务器上的旧数据，确认迁移到 v6 |
| H3 | lowcode-H02 → tasks/H02-隐患治理验证配置与走查.md → reports/H02.md | 在协调者开发服务器「导入演示数据」`fixtures/hazard-verify.json`，重走 W1、W5（W5 用 APP）；合并前检查：除 fixtures 和报告外的代码改动都在报告「引擎 bug 及修复」里有对应条目 |

| FX-g | lowcode-FX10 → tasks/FX10-节点操作与签字配置.md → reports/FX10.md | FX10 界面验收第 1、2、6 条；导入 `fixtures/hazard-verify.json` 迁移到 v7 后重走 W1 |
| FX-h | lowcode-FX11 → tasks/FX11-节点操作运行端与审批后生效.md → reports/FX11.md | FX11 界面验收第 2、3 条（Web 一遍、APP 一遍）；L4 正常审批不进入终止审批节点 |
| UX-b | lowcode-UX2 → tasks/UX2-涉及审批台账的列表页.md → reports/UX2.md | 导入 `fixtures/hazard-verify.json`，Web、APP 隐患台账页默认「我的待办」，5 个页签数量与集中页一致；任一未涉及审批的台账列表不变；集中页不变 |
| R6 | lowcode-R6 → tasks/R6-签字交互现状调研.md → reports/R6.md | 无（只读调研，可以和其他任务并行）；合并前检查只改了 research/sign-existing.md、research/assets/sign/ 和报告 |
| UX-c | lowcode-UX3 → tasks/UX3-流程图整理与进度可读性.md → reports/UX3.md | 安装只多了 `bpmn-auto-layout@1.3.0`（核对 package.json diff）；L4 一键整理后可撤销；隐患台账一条已结束记录的 Web 进度图未走路径变淡、APP 步骤条只列走过的节点 |
| FX-i | lowcode-FX12 → tasks/FX12-引擎缺口与列表修正.md → reports/FX12.md | 刷新 v7 数据迁移到 v8；导入新导出的 `fixtures/hazard-verify.json`，APP 重走 W3、W5（条件默认自动带出）；隐患列表有「隐患编码」列和「责任部门」筛选；审批列表筛选里没有重复的状态；Web 和 APP 默认按钮为「更多 / 暂存 / 审批」 |
| FX-j | lowcode-FX13 → tasks/FX13-签字照现有APP.md → reports/FX13.md | FX13 界面验收第 1、2 条（Web、APP 各走一遍）；**逐张看截图**，核对文案是否用 APP 原文 |
| UX-d | lowcode-UX4 → tasks/UX4-流程图分层排版.md → reports/UX4.md | 核对 package.json：只加了 `elkjs@0.12.2`、删了 `bpmn-auto-layout`；隐患治理一键整理后**看图**：没有穿过节点的线，标签不压节点名；可以撤销 |
| FX-k | lowcode-FX14 → tasks/FX14-批次收尾.md → reports/FX14.md | 重置演示数据：李四的签名是能看出笔画的手写示例；L4 有「申请终止」和「终止审批」，发布校验通过，演示记录显示「申请终止中」；隐患治理一键整理后结束节点名称不被连线压住（看图）；显示名改为「当前办理人」 |

> 2026-12-17 批次复盘（`reviews/batch-2026-12-17.md`）后排队：依次跑 FX-i、FX-j、UX-d，自动推进。三个任务按顺序做，前一个合并后再派下一个：FX12 负责契约 v2.5 和迁移 v8，FX13 依赖它，UX4 依赖 FX12 新导出的 fixture。合并前按第 4.2 节第 5 步新加的规定，逐张看 worker 的截图。

> 2026-12-17 节点操作需求（`requirements/节点操作配置.md`，用户确认见 `reviews/节点操作配置-差异.md` §4）：**H3 合并后**依次派 FX-g、FX-h、UX-b、UX-c，自动推进（前一个冒烟通过后直接派下一个）。UX-b 是用户 12-17 纠正的列表页：涉及审批的台账，自己的列表页换成页签式审批列表。两个任务都要求 worker 先读需求原文。

> 2026-12-17 用户确认（`research/hazard-confirm.md` 第 7 节）后派发 H2、H3。两波**自动推进**：H2 合并、冒烟通过后直接派 H3，不用等 Claude。H3 是界面配置任务，worker 要从头到尾用同一个浏览器配置文件。H3 的报告里「配不出来」一节是这次验证的主要产出：有内容不算失败，照实写。


### 4.7 用户 12-18 体验反馈（第 0 步串行 + 第 1 批 6 个并行）

> 确认结果和**文件归属表**见 `reviews/feedback-2026-12-18.md`，原文见 `reviews/feedback-2026-12-18/`。

**第 0 步：先把用户本机已改好的三项补进 feat。** 这三项是演示身份移到右上角、审批暂存缓存、审批确认去掉附件和抄送。

1. 在用户主工作区 `E:\HSE\用户项目文件\ant-design-pro-path-test` **只读**地执行 `git status` 和 `git diff`，找出这三项涉及的文件：`shell/DemoPanel.tsx`、`shared/workflow/approvalDraftCache.ts`、`useApprovalTask.ts`、`ApprovalModal.tsx`、`ApprovalConfirm.tsx`、`runtime/app/AppApprovalPage.tsx`，以及它们的测试。
2. 导出补丁：`git diff -- <这些文件> > %TEMP%\user-fixes.patch`。新建的文件用 `git diff --no-index` 或直接复制过来。
3. 在协调者工作区打上补丁，跑 `verify --full`，提交 `feat(lowcode): 合入用户本地已处理三项（演示身份右上角、审批暂存缓存、审批确认去附件抄送）`，推送到 feat。
4. **不要动用户主工作区**：不提交、不 stash、不 reset。三项以外的其他改动，列出文件清单告诉用户，不要带进来。

**第 0 步：FX15。** 补丁推送后再派发 FX15，合并、冒烟通过后才能进入第 1 批。

**第 1 批：6 个任务并行。** 本批放宽同时启动数量的限制，6 个任务可以同时启动；如果机器吃不消，先启动 4 个，等有任务结束再补。

- **合并**：worker 先做完先合，一次只合一个。每合一个都要：
  1. 拉取最新的 feat；
  2. 跑 `verify --full`；
  3. 逐张看截图；
  4. 冒烟；
  5. 推送。
- **顺序**：FX16 和 UX6 都做完时，先合 FX16（UX6 的单元格要用到 `ImageThumbs`）。
- **冲突处理**：
  - 后合的任务和 feat 有冲突时，打回给 worker：在它的分支上合并最新的 feat，解决冲突，重跑 verify 和截图，再交回来。协调者不要自己改代码解冲突。
  - worker 报告里出现「越界改动」（改了归属表以外的文件），按 4.2 停下来，等 Claude 处理。

| 波次 | 工作区 → 规格 → 报告 | 合并后冒烟 |
|---|---|---|
| FX-l | lowcode-FX15 → tasks/FX15-契约v3同步与迁移.md → reports/FX15.md | 刷新 v8 数据迁移到 v9；隐患台账用 APP 重走 W5，节点取值能带出；L4 终止后显示「已终止」；节点面板里没有「默认值」，也没有「隐藏选项」列 |
| UX-e | lowcode-UX5 → tasks/UX5-控制台与菜单.md → reports/UX5.md | 停用 L1 后菜单隐藏，访问路由提示「该功能已停用」；先停用再删除测试台账；左侧菜单里没有「流程审批」 |
| UX-f | lowcode-UX6 → tasks/UX6-列表配置与效果页列表.md → reports/UX6.md | 隐患台账和 L4 的列表拖到最右，没有被截断的列（看图）；筛选区方案 A 和已选条件的 Tag；删除显示为文字 |
| UX-g | lowcode-UX7 → tasks/UX7-记录浮窗与纯台账详情.md → reports/UX7.md | L1 的新增、编辑、查看都是浮窗，没有流程信息；L4 的查看浮窗里有进度 |
| UX-h | lowcode-UX8 → tasks/UX8-流程画布与进度细节.md → reports/UX8.md | package.json 只新增了 `diagram-js-minimap@4.1.0`；工具栏是竖向的；节点名称拖不动；鸟瞰图可用；开始节点的标签清晰；流转记录不出多余的滚动条 |
| UX-i | lowcode-UX9 → tasks/UX9-APP走查修复.md → reports/UX9.md | 32 字的字段名不撑破卡片；FAB 不挡住其他元素；主色统一；页签显示 999+ 时可以滚动（看图） |
| FX-m | lowcode-FX16 → tasks/FX16-字段规则配置界面.md → reports/FX16.md | 导入新的 fixture 后，W1 里没有「整改有效」，W5 里有；72 小时测试台账的选择器把超出范围的日期置灰并能拦截 |

第 1 批全部合并后：
1. 在 `progress.md` 写一行总结；
2. 提醒用户把汇报转给 Claude 审查；
3. 告诉用户：界面约定检查的基线由 Claude 更新，raw-color 违规数预计会下降。
