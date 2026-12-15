# FX5 「是否涉及审批」开关与 P2 裁定落地

> 单任务。执行流程：`docs/lowcode-engine-demo/WORKER.md`。工作区名 `lowcode-FX5`，报告 `reports/FX5.md`。
> 依赖 FX4（迁移框架 `engine/migrations.ts`）。
> 来源：`reviews/P2-review.md` 第 1 节 U2、第 2 节标注 FX5 的各条、第 3 节。先读 `tasks/P-通用说明.md`（已按 v1.4 更新）。
> 契约 v1.4：`contracts/types.ts` 和 `service.ts` 已由 Claude 更新，本任务同步到 `engine/types.ts`、`engine/serviceContract.ts`。

## 1. 契约 v1.4 落地

- 同步契约。`schemaVersion` 改为 4，`store.ts` 的 `SCHEMA_VERSION` 改为 4。
- `migrations.ts` 追加 v3→v4：
  - 每个草稿和版本快照：`menu.involveApproval = workflow.enabled === true`，然后删除 `workflow.enabled`。
  - 不改其他内容。
  - 这一步跑完后照常执行 `ensureDemoBundles`。
- 种子：
  - 去掉所有 `workflow.enabled`。
  - L4 的 `menu.involveApproval: true`，其余台账为 `false`。
  - FX4 补入的流程演示包也一并改成 v4 结构。
- 新增纯函数 `isApprovalInvolved(snapshot: ConfigSnapshot): boolean`（放在 `engine/rules/workflow.ts`）。原来读 `workflow.enabled` 的地方全部改用它，包括：
  - `rules/dataScope.ts`、`draftValidation.workflow.ts`、`publishApply.ts`、`publishPreview.ts`
  - `service/runtime.ts`、`service/workflow.ts`
  - `rules/workflow.ts` 本身、`workbench/workflow/index.tsx`
  - 相关测试
- 完成后用 `grep -rn "workflow.enabled\|enabled: true, nodes\|enabled: false, nodes" src/pages/lowcode-engine` 检查，结果应为 0。

## 2. 菜单配置：「是否涉及审批」（`workbench/menu/**`）

- 基础信息里，「支持 APP」后面新增一项「是否涉及审批」，用单选「是／否」，默认「否」。
- 字段旁的信息图标提示：「选『是』后在『流程与审批』页签配置流程，发布后新增的记录需要提交审批」。
- 改成「是」时，如果 `workflow.nodes` 为空，用 `defaultWorkflow` 生成默认流程。
- 改成「否」时节点和连线原样保留。
- 发布校验，归在 `menu` 页签，target 为 `involveApproval`：正式版是「是」、草稿改成「否」，并且本台账还有实例状态为 `running` 或 `back` 时，拦截，文案「还有 N 条记录在审批中或已退回，请处理完成后再关闭审批」。问题清单里的「定位」要能跳到这一项。

## 3. 流程与审批页签（`workbench/workflow/**`）

- 去掉顶部的「启用审批流程」开关和关闭提示。
- 「否」时页签只显示空状态，不渲染设计器：
  - 标题「当前台账不涉及审批」；
  - 说明「如需审批，请在菜单配置中把『是否涉及审批』改为『是』」；
  - 按钮「去菜单配置」：切到菜单配置页签，并定位到这一项。
- 「是」时显示设计器，其他和 P02 一致。
- P02-6：「添加节点」一律插到最后一个结束节点之前。原来指向该结束节点的连线改接到新节点，再补一条「新节点 → 结束」。不再提供在结束节点之后添加的入口。
- P02-5：字段权限写入系统字段时用 `{ kind: 'system', key }`。读取时兼容旧写法：`{ kind: 'field', fieldId }` 指向的是系统字段记录时，保存时改写成 system 写法。
- P03-5：问题清单「定位」到流程页签时，target 是 `node.id` 就选中对应节点并打开属性面板；target 是 `edge.id` 就打开对应连线的条件弹窗。

## 4. 发布（`engine/rules/publishPreview.ts`、`publishApply.ts`、`workbench/publish/**`）

- P03-2：`PublishPreview.workflowChanged` 改为契约字段。删除子类型 `PublishPreviewWithWorkflow` 和辅助函数 `publishPreviewWorkflowChanged`，`PublishModal` 直接读这个字段。
- P03-4：`workflowChanged` 的判定按契约注释（见 `P2-review.md`）。确认框文案分两种：
  - 「是 → 否」：「本次发布关闭审批，发布后新增的记录无需审批」；
  - 其余为真的情况：保持原文「本次流程配置有变更，发布后新提交的记录按新流程审批，审批中的记录仍按原流程完成」。
- 按钮注册：P03 原来按 `enabled` 判断，改为按 `isApprovalInvolved`。「是」时注册并授权三个流程按钮；「否」时把这三个按钮置为停用，id 保留，改回「是」时复用。

## 5. 运行端规则（`engine/service/workflow.ts`、`service/detail.ts`、`rules/dataScope.ts`）

- 「否 → 是」之后，`sys.status` 为 `null` 的记录按草稿处理：可编辑、可删除、可以 `submitRecord`。列表照旧显示「—」。
- P04-1：`saveDetailRows` 遇到审批中、已通过、已终止的记录，返回 `FORBIDDEN`，文案用 `recordWorkflowBlockMessage`；`batchUpdateDetailRows` 对这些记录逐行返回失败，原因相同。
- P04-3：
  - 任务已经不是 pending：返回 `CONFLICT`「该任务已处理，请刷新后查看」；
  - 任务是 pending 但当前用户不是办理人：返回 `FORBIDDEN`「你不是当前办理人，无法处理该任务」。

  `approveTask`、`backTask`、`terminateTask` 都按这个规则处理。
- P04-5：`getWorkflowDetail` 需要两个条件都满足：记录在当前用户的数据范围内，并且任一端有「审批记录」按钮权限。否则返回 `FORBIDDEN`「当前无权查看该记录的审批记录」。
- 「否」的台账调 `submitRecord` 时，文案改为「该台账不涉及审批」。

## 6. 可改文件

- `engine/types.ts`、`engine/serviceContract.ts`（只能照抄契约）
- `engine/store.ts`、`engine/migrations.ts`、`engine/seed.ts`、`engine/seedHazard.ts`
- `engine/rules/workflow.ts`、`dataScope.ts`、`draftValidation.workflow.ts`、`draftValidation.menu.ts`、`publishValidation.ts`、`publishApply.ts`、`publishPreview.ts`
- `engine/service/runtime.ts`、`workflow.ts`、`detail.ts`
- `workbench/menu/**`、`workbench/workflow/**`、`workbench/publish/**`、`workbench/index.tsx`
- 以上文件对应的测试

不新增依赖。

## 7. 验收

### 7.1 Jest

1. v3 数据迁移到 v4：L4 的 `involveApproval` 为真，其他台账为假，快照里不再有 `workflow.enabled`。FX4 的 v2 夹具能一路迁移到 v4，隐患治理台账照旧保留。
2. 草稿改成「否」后发布：三个流程按钮停用；`allowedOps` 不含流程三项；新增记录 `status` 为 `null`。再改回「是」：复用原按钮 id，节点和连线还在。
3. L4 有一条审批中的记录时，草稿改成「否」，发布被拦截，文案与 target 符合第 2 节。
4. 「否 → 是」后，原有 `status` 为 `null` 的记录可以编辑、删除、提交。
5. `workflowChanged` 判定的四种情况：首发且「是」；「是 → 否」；前后都「是」且流程有差异；前后都「否」时编辑了流程（应为假）。
6. 明细保存和明细批改对审批中的记录被拦截；同一条记录在草稿状态时可以保存。
7. 非办理人对 pending 任务操作返回 `FORBIDDEN`；对已处理的任务操作返回 `CONFLICT`。
8. `getWorkflowDetail`：超出数据范围时返回 `FORBIDDEN`，即使有按钮权限也一样。
9. 添加节点插在结束节点之前，连线正确；系统字段权限按 system 写法保存。

### 7.2 界面（📸，先在工作区开发服务器上重置演示数据）

1. L4 菜单配置显示「是否涉及审批：是」；流程页签显示设计器，修改流程后保存草稿，刷新后仍在（P02 原冒烟项）。
2. L1 菜单配置为「否」，流程页签显示空状态；点「去菜单配置」能定位到该项；改成「是」后出现默认流程。
3. L4 停用「检修等级」后发布：问题清单出现 3 条流程问题；点「定位」切到流程页签，并选中对应节点或打开对应连线条件（P03 第 5 条）。
4. L4 有审批中的记录时把「是否涉及审批」改成「否」，发布被拦截；点「定位」回到菜单配置这一项。
5. `verify --full` 通过；antd lint 改动文件无 deprecated；控制台无运行时异常。
