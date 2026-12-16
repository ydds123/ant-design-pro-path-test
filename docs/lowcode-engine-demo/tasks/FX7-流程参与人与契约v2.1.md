# FX7 流程参与人、契约 v2.1 与 Q1～Q3 裁定落地

> 单任务。执行流程：`docs/lowcode-engine-demo/WORKER.md`。工作区名 `lowcode-FX7`，报告 `reports/FX7.md`。
> 基于已推送的 Q04 合并。先读 `tasks/Q-通用说明.md`、`reviews/Q1-Q3-review.md`。
> 契约 v2.1：Claude 已更新 `contracts/`，本任务同步到 `engine/types.ts`、`engine/serviceContract.ts`。结构版本仍为 5。只有第 2 节的系统字段补齐需要在迁移里补一步，做成幂等的。

## 1. 流程参与人（`engine/rules/workflow*.ts`、`engine/service/workflow*.ts`）

- 新增纯函数 `workflowParticipants(recordId, instances, tasks, actions)`，返回用户 id 集合。参与人包括：
  - 最近任一实例的发起人；
  - 任一任务里实际处理过的人，以及当前 pending 任务的办理人（`openToAll` 的任务不把所有人算进来）；
  - 转办接收人；
  - 被抄送人。
- `docOps`：
  - 查看、进度：数据范围内且有对应按钮权限，**或**当前用户是参与人。
  - 审批：只看办理人身份（含 `openToAll`）和「审批」按钮权限，不看数据范围（Q03-3）。
  - 编辑、提交、删除、撤回：规则不变。
- `listWorkflowDocs` 的「全部」页签：原来的范围，加上我参与的记录，去重。
- `getWorkflowDetail`：参与人可以直接通过。
- 新增 `getWorkflowRecordView`，权限按契约注释。
- `WorkflowDocRow` 的 `ledgerCode`、`instanceId`、`taskId` 按契约实现。把 Q04 在 `workflowDocs.ts` 里加的附加属性改成契约字段。

## 2. 系统字段记录常驻（Q01-3、Q02-3）

- 新增 `ensureSystemFieldRecords(form)`：保证表单里有「创建人」「创建部门」「最近编辑人」「最近编辑部门」「单据编号」五个系统字段记录。缺的补上，补上的记录 `removedFromCanvas` 为真；已有的不动。
- 在三处调用：
  - 种子：全部台账；
  - 迁移：v5 数据加载时，幂等补齐，每个台账的草稿和版本快照都要处理；
  - 草稿规范化：`workbench/normalizeSnapshot.ts`，或引擎里对应的规范化入口。
- 审批人员维度的「引用表单字段」候选里就能出现这五个字段；Q02 的面板不需要再特殊处理。

## 3. 其他裁定

- **`listPosts`**：实现 `listPosts`，返回 `platform.posts` 按 `order` 排序。删掉 Q02 里回退到 `createSeedPosts()` 的写法，改为调用服务。
- **状态字典改名**：种子 `os-wf-status` 的名称改为「流程状态（通用）」；迁移时如果它仍叫「流程状态」，就改名。
- **节点名称必填**：`validateWorkflowGraph` 扩展为所有节点都校验名称必填，问题 target 为节点 id。
- **不可编辑字段的值**：`saveTaskDraft`、`approveTask` 遇到不可编辑字段的值，静默忽略，不报错（Q03-4）。
- **筛选项排序**：`listWorkflowDocFilters` 的状态按字典顺序排列。
- **可新增的台账**：实现 `listAddableWorkflowLedgers`。集中页「+ 新增」改用它，0 条记录的台账也要列出来。

## 4. 可改文件

- `engine/types.ts`、`engine/serviceContract.ts`（只照抄契约）
- `engine/rules/workflow*.ts`、`engine/service/**`
- `engine/migrations.ts`、`engine/seed.ts`、`engine/seedHazard.ts`
- `workbench/normalizeSnapshot.ts`
- `workbench/workflow/**`（只为删除 `listPosts` 的回退写法）
- `workflow-center/**`（只为改接 `listAddableWorkflowLedgers` 和契约字段）
- 对应测试

不新增依赖。

## 5. 验收

### 5.1 Jest

1. `workflowParticipants` 覆盖发起人、处理人、转办接收人、被抄送人；`openToAll` 的任务不把所有人算作参与人。
2. 赵六（没有 L4 任何权限）被抄送后：「全部」页签里有这条记录，`ops` 只有查看和进度；`getWorkflowDetail`、`getWorkflowRecordView` 成功。不是参与人时，返回 `FORBIDDEN`。
3. 数据范围外的 `openToAll` 待办行有「审批」操作。
4. 每个台账的表单都有五个常驻系统字段记录；对同一份数据迁移两次，结果不变。
5. `listAddableWorkflowLedgers` 能列出 0 条记录的审批台账；没有新增权限的台账不列出。
6. `approveTask` 传入不可编辑字段的值时，成功且这些值没有写入。
7. 开始、条件、抄送、结束节点的名称为空时，校验报问题。

### 5.2 界面（📸，先在工作区开发服务器上重置演示数据）

1. 走一遍 Q04 界面验收第 3 条：重大检修走完后切到赵六，「全部」里能看到这条记录；点「查看」只读打开，点「进度」看到抄送记录。
2. 集中页「+ 新增」的台账列表正确。
3. `verify --full` 通过；antd lint 改动文件无 deprecated；控制台无运行时异常。
