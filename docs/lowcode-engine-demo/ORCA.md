# 在 Orca 中执行本 demo · 用户操作手册

> 给用户（你）看的。适用于 Orca（https://github.com/stablyai/orca）。
> 每一波的派发消息，Claude 会在对话里给成一键复制的代码块；本手册说明在哪里粘贴、怎么推进。

## 一、一次性准备

### 1. Orca 与 DeepSeek

1. 在 Orca 里添加 ant-design-pro-path-test 仓库。
2. 选定执行用的 DeepSeek agent，并在 Orca 里配好 API Key。Orca 内置两个：
   - DeepSeek Harness，agent id 为 `dsh`；
   - DeepSeek Build，agent id 为 `dsb`。

   也可以用其他接入 DeepSeek 模型的 CLI agent。把你最终用的 agent id 告诉 Claude，派发消息里会用到。
3. 打开 **Settings → Experimental → Orchestration**。在仓库的终端里运行 `orca status --json`，能成功返回即可。W1 用不到编排，从 W2 开始需要。

### 2. 拉取集成分支

规划包已由 Claude 推送到 GitHub 的 `feat/lowcode-engine` 分支（从 `master` 拉出，`master` 未改动）。分支上有：

```
orca.yaml                              Orca 工作区配置
scripts/lowcode/                       setup / dev / verify 脚本
src/pages/lowcode-engine/AGENTS.md     编码约定
docs/lowcode-engine-demo/              方案、契约、协议、任务规格、PRD 快照与原型图
```

在本机仓库执行：

```
git fetch origin
```

之后 Claude 写的新任务规格、审查意见也都通过这个分支或任务分支下发，你和 DeepSeek 只需 `git pull` / `git fetch`。

> `orca.yaml` 只存在于 `feat/lowcode-engine` 及其任务分支上，不影响你从 `master` 新建的其他工作区。

### 3. 确认环境

在 Orca 新建一个临时工作区，Branch from 选 `origin/feat/lowcode-engine`（setup 会自动装依赖），然后在它的终端执行：

```
node scripts/lowcode/verify.mjs
```

确认完可以删掉这个临时工作区。

T01 开始前，只有「Jest（未找到本模块测试）」一项失败是正常的，其余应为 ✅。

## 二、派发单个任务（W1 用这种方式）

1. 在 Orca 新建工作区（Create Worktree）：
   - 名称：`lowcode-T01`。Orca 可能把分支名自动改成 `ydds123/lowcode-T01`，这没关系，协议只要求分支名以 `lowcode-T01` 结尾；
   - **Branch from**：`origin/feat/lowcode-engine`。**不要用默认的 `origin/master`**；
   - Agent：你的 DeepSeek agent。
2. 等 setup 跑完（装依赖，首次几分钟）。agent 会在 setup 完成后才启动，同时会多开一个 `dev-server` 标签页。
3. 在 agent 对话里粘贴 Claude 给的派发消息。
   - 想先看计划：消息里带「先出计划」，把计划贴给 Claude 确认后再回复「开始」。
4. agent 推送后，告诉 Claude「T01 完成了」。Orca 手机端会在 agent 需要你输入时通知你。

## 三、派发一个波次（W2 起用这种方式）

1. 准备协调者工作区：在 Orca 里打开主检出目录（在 `feat/lowcode-engine` 上），或新建一个从 `origin/feat/lowcode-engine` 拉出的工作区 `lowcode-coordinator`。在里面启动一个 agent 作为协调者，用 DeepSeek 即可。
2. 粘贴 Claude 给的**波次派发消息**。协调者会：
   - 创建编排 Run 和各 Task；
   - 为每个任务新建子工作区 `lowcode-Txx`，启动 worker；
   - 等 worker 报告，最后给你一张汇总表。
3. 期间 worker 若提问，而协调者答不了，它会转给你。把问题贴给 Claude，再把 Claude 的回答交给协调者。
4. 把协调者的汇总表贴给 Claude 审查。

## 四、审查、返工、合并

Claude 审查后会给你下面三种消息之一：

| Claude 给你 | 你做什么 |
|---|---|
| 审查文件 `reviews/Txx-rN.md` + 返工消息 | ① 把审查文件提交到 `lowcode-Txx` 分支并推送（Claude 有推送权限时会自己推）；② 把返工消息发给协调者，或直接发到该任务工作区的 agent 对话 |
| 合并消息 | 发给协调者。它会按顺序合并、逐个校验、推送集成分支 |
| 下一波的派发消息 | 先在主检出目录 `git pull`，然后按第三节派发 |

你自己在 Orca diff 里看到的界面问题，可以直接在行上批注，然后点 **Send to agent** 发给该任务的 agent。不必等 Claude 审查。

合并后清理：在 Orca 里删除已合并任务的工作区（会同时删除目录和本地分支）。

## 五、常见情况

| 情况 | 处理 |
|---|---|
| setup 失败（`npm ci` 报错） | 在该工作区终端手动执行 `npm ci`，成功后在 agent 对话里回复「依赖已装好，继续」 |
| agent 说分支不是从集成分支拉出（没有 BASE_OK） | 删掉这个工作区，重新新建，确认 Branch from 选的是 `origin/feat/lowcode-engine` |
| agent 想改 `contracts/`、`scripts/`、其他任务的文件 | 拒绝，让它把需求写进报告「待 Claude 确认」 |
| agent 要装规格没点名的依赖 | 拒绝 |
| 协调者合并时报冲突 | 它会停下并列出冲突文件。把列表贴给 Claude |
| setup 终端第一行不是 `[lowcode-setup] 工作区：…`，也没有 `dev-server` 标签页 | 说明 Orca 没执行仓库的 `orca.yaml`（可能需要在仓库设置里允许 setup 脚本）。依赖装好就不影响任务，开发服务器由 agent 按 WORKER.md 第 5 节自行启动 |
| 两个 dev server 端口冲突 | 正常情况会自动顺延。用 `orca ports --json` 查各工作区实际端口 |
| 编排命令报 `runtime_unavailable` | Orca 正忙或在重启，等几秒再试 |
