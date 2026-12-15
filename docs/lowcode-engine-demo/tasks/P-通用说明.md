# 流程与审批（P01～P07）· 通用说明

> 来源：用户 2026-12-15 确认 R4 调研的方案 A 与 8 项决定（「都按建议」）。设计依据 `research/workflow-integration.md`（方案 A），现有实现见 `research/workflow-existing.md`。**本说明的裁定优先于这两份文档。**
> 契约 v1.3：Claude 已更新 `contracts/types.ts`、`contracts/service.ts`（新增流程类型、`ConfigSnapshot.workflow`、记录系统字段、三个流程操作、8 个 service 方法、`RecordQuery.todoOnly`）。P01 负责同步到 `engine/`。
> 参考现有系统（只读，规则见 `AGENTS.md`）：`E:\HSE\welleyao-hse-web\src\bpmnhdt\panel\TaskPanel.vue`（节点属性）、`SequenceFlowPanel.vue`（连线条件）、`src\components\Process\submitVerify.vue`（审批弹窗）、`approvalRecord.vue`（审批记录）。

## 1. 用户已确认的决定

| # | 决定 |
|---|---|
| 1 | 方案 A：流程配置是 `ConfigSnapshot.workflow`，与菜单、表单、列表共用草稿、一起发布；设计器自绘（节点列表 + 属性面板 + 连线条件弹窗），**不引入 bpmn-js 或其他新依赖** |
| 2 | 待办入口：Web 台账列表加「待我审批」筛选开关（`RecordQuery.todoOnly`）；APP 首页显示待办数量入口和待办列表。**不做**独立的「我的待办」菜单页 |
| 3 | 退回到发起人或指定节点，记录状态都显示「已退回」；发起人修改后可重新提交（新实例） |
| 4 | 审批中（`waiting`）：禁止普通编辑、删除、批量修改，只有当前办理人在审批时改本节点「可编辑」字段；已通过（`finish`）、已终止（`termination`）：只读（不能编辑、删除、批量） |
| 5 | 办理人规则：指定人员、角色、部门负责人、表单字段取人、发起人自选。不做岗位、区域审批矩阵、签字、超时 |
| 6 | 新增按钮权限项「提交」「审批」「审批记录」（`submit`、`approve`、`approvalRecord`），启用审批的台账发布时自动注册 |
| 7 | 审批时可传附件；做或签、会签、按比例通过；不做转办、加签减签、委托、认领、人工选路 |
| 8 | 审批时按**实例启动版本**的表单与节点权限校验；普通编辑按当前正式版 |

## 2. 状态与写值（契约 `WorkflowStatusKey`）

| 场景 | `sys.status` | `sys.taskNodeName` | `sys.taskAssignee` |
|---|---|---|---|
| 台账未启用审批 | `null`（显示「—」） | `null` | `null` |
| 启用审批后新增保存（未提交） | `draft` | `null` | `null` |
| 提交成功，到达审批节点 | `waiting` | 节点名 | 解析后的办理人 |
| 同意后到下一审批节点 | `waiting` | 下一节点名 | 下一节点办理人 |
| 会签／比例未达成 | 不变 | 不变 | 不变（审批记录里体现个人进度） |
| 到达「通过」结束节点 | `finish` | `null` | `null` |
| 到达「终止」结束节点，或办理人终止 | `termination` | `null` | `null` |
| 退回发起人 | `back` | `null` | `[发起人]` |
| 退回到已完成的审批节点 | `back` | 目标节点名 | 目标节点重新解析的办理人；目标节点同意后恢复 `waiting` |
| 发起人撤回 | `cancel` | `null` | `null` |

界面文字：草稿、审批中、已退回、已撤回、已通过、已终止。流程动作不改 `sys.version`。

## 3. 波次

| 波次 | 任务 | 依赖 |
|---|---|---|
| P1 | P01 契约 v1.3、迁移、种子、流程纯函数 | — |
| P2 | P02 流程设计页签；P03 草稿与发布校验、按钮注册；P04 假后端审批引擎与运行端拦截 | P01（三者并行，文件不重叠） |
| P3 | P05 Web 运行端与共享审批组件 | P2 |
| P4 | P06 APP 运行端 | P05 |
| P5 | P07 权限、异常与全流程走查 | P06 |

每个任务都要在报告里新增「参考的现有代码」一节。
