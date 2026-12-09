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
