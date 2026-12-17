# 接入方案：低代码台账的「流程与审批配置」（R4 产出二）

> 依据：`docs/lowcode-engine-demo/research/workflow-existing.md`（现有平台调研，下称「现有调研」）、PRD v1.19（1.3、2.6、2.7、3.2、3.5、5.1）、`contracts/types.ts` 与 `contracts/service.ts`（v1.2）、demo 现有实现（`src/pages/lowcode-engine/**`）。
> 本文给出 **2 个方案** 比较后推荐 1 个；只列建议，不改代码、不写任务规格。数据结构由用户确认后再写规格。

## 0. 结论摘要

- **推荐方案 A：流程配置并入 `ConfigSnapshot`，随台账草稿保存、随台账版本发布；流程设计器用已有依赖自绘「节点列表 + 右侧属性面板 + 连线条件弹窗」，**不新增依赖**。
- 方案 B：引入 `bpmn-js`（同现有平台 16.4.0）做独立流程模型，流程配置与台账版本分离、单独发布；形态最贴近现有平台，但依赖重、两套版本体系与 PRD「一套配置一起发布」冲突、demo 工作量大。
- demo 需要新增的核心对象只有 4 个：流程图定义（配置）、流程实例、流程任务、审批记录（含抄送）；运行端三个系统字段 `状态 / 当前任务节点名称 / 当前任务节点办理人` 落到 `LedgerRecord.sys` 上，由流程动作写入。
- 建议把本次范围收敛到 demo 能演示闭环的 6 类能力：**提交发起、审批（同意/驳回/退回指定节点）、审批记录与流程进度、节点字段权限、办理人规则（指定人/角色/部门负责人/发起人/表单字段）、我的待办**；区域审批层级、子票联动、会签比例、转办/加签/减签、超时自动审批、人脸签字等作为可选项或明确不做。

---

## 方案对比

| 维度 | 方案 A（推荐）：配置随台账，自绘节点列表式流程 | 方案 B：独立流程模型 + bpmn-js 设计器 |
|---|---|---|
| 新增 npm 依赖 | **无**（画布与属性面板用 antd + 已有 `@dnd-kit/core`、`@dnd-kit/sortable`（T04 已引入，见 README D8）） | `bpmn-js@16.4.0`（现有平台同版本，含 CSS/字体资源）；若复用属性面板还需大量自定义或在 `bpmn-js-properties-panel`、`moddle` 上二次开发 |
| 配置形态 | 工作台第 4 页签「流程与审批」：左节点类型列表、中节点流程画布、右属性面板；节点是卡片，连线条件用表格弹窗 | 全屏 bpmn-js 画布 + 右侧属性面板；需处理 XML 与 demo 配置对象的双向转换 |
| 版本与发布 | 流程配置在 `ConfigSnapshot.workflow` 内，**与菜单/表单/列表共用草稿、共用 V1..Vn、共用发布校验与冲突检测**；改版规则天然延伸到流程 | 流程模型独立保存/部署（对应现有 `ACT_RE_PROCDEF` 版本），台账另需存 `flowModelKey` 引用；台账发布与流程发布分离，两套版本号、两套发布入口、两套回滚/冲突逻辑 |
| 改版与老实例 | 老实例按启动时绑定的 `definitionVersion`（Vn 的 `snapshot.workflow`）继续执行；新提交用当前正式版；无迁移概念 | 同现有平台：老实例绑旧 ProcessDefinition 版本，新实例用最新部署版本；若要迁移需额外做实例迁移工具 |
| 与 PRD 一致性 | 与 2.3（三个页签共用草稿、整套发布）、3.5（发布确认一次发布）、5.1（停用/删除字段发布校验）一致，只需把「页签」改成四个 | 与 2.3/3.5 冲突：需要改写 PRD 的草稿/发布模型（两套发布） |
| 演示价值 | 能完整演示「配置流程 → 发布 → 提交 → 审批 → 回写状态/节点/办理人 → 改版后老实例继续」；不支持 BPMN 级任意网关/子流程/监听器 | 画布更像现有平台；但多人网关、服务任务、事件子流程等在 demo 里无真实业务语义，容易变成静态演示 |
| 实现风险 | 流程引擎要自己写模拟（实例/任务推进/条件求值/回退），需纯函数 + 单测覆盖 | bpmn-js 在 Ant Design Pro/Umi + webpack 下的样式、字体、SSR 与 bundle 体积风险；还要写 XML→规则对象解析层 |
| 工作量（按本项目任务粒度） | 约 7 个任务（见第 6 节） | 约 11-13 个任务（设计器接入、XML 解析、独立模型与版本、双发布、字段引用跨模型校验、迁移工具等） |

**推荐方案 A**，理由：
1. **PRD 的主线是「一份配置、一起发布」**（2.3「菜单、表单、列表共用草稿」、3.5「发布前先保存尚未提交的改动」、5.1 改版校验）。流程配置里最关键的「节点字段权限」「条件分支引用表单字段」都与表单字段强耦合，放在同一个 `ConfigSnapshot` 与同一套发布校验里，删除/停用字段时的联动校验最自然；拆成独立模型后，跨模型的字段引用校验与发布一致性会成为额外复杂度。
2. **demo 的保真目标是「配置端改的东西真的驱动运行端」**（README 1.1），不是复刻 BPMN 编辑器。现有设计器里真正用到的审批能力可以抽象为「节点 + 连线条件 + 办理人 + 字段权限 + 流转方式」，用 antd 的列表/卡片/弹窗就能表达清楚，无需 bpmn-js。
3. 不引入新依赖符合 README D8（新依赖逐个批准），减少构建与多工作区并行风险。

下面按规格第 2 节要求，以方案 A 为主写出完整设计；方案 B 的差异点在各小节末尾与第 6 节单独列出。

---

## 1. 数据结构

### 1.1 配置侧：台账功能 → ConfigSnapshot.workflow

```
LedgerFunction
└─ draft / versions[].snapshot: ConfigSnapshot
   ├─ menu   : MenuConfig
   ├─ form   : FormConfig
   ├─ list   : ListConfig
   └─ workflow : WorkflowConfig            ← 新增（随草稿保存、随版本发布）
        ├─ enabled: boolean               ← 未启用/未配置时运行端保持现状（提交即保存）
        ├─ nodes: WorkflowNode[]          ← 有向图的节点集合（保存顺序即画布顺序）
        │    ├─ start      : 开始（固定 1 个）
        │    ├─ approval   : 审批节点
        │    ├─ condition  : 条件分支（可选；用节点表达，出线带条件）
        │    ├─ cc         : 抄送节点
        │    └─ end        : 结束（可多个，用于不同终止状态）
        ├─ edges: WorkflowEdge[]          ← sourceId → targetId；出线条件
        └─ (派生校验) 必须恰好一个 start、至少一个 end、所有节点从 start 可达
```

节点与规则类型（建议命名，最终以用户确认的契约 v1.3 为准）：

| 类型 | 字段 | 说明 / 与现有平台映射 |
|---|---|---|
| `WorkflowNodeBase` | `id: ID`、`name: string` | 节点 ID 稳定（不随改名变，供字段权限/连线/任务引用）；对应现有 BPMN `taskDefinitionKey` |
| `start` | — | 对应现有开始事件；固定唯一、不可删除 |
| `approval` | `assigneeRules: AssigneeRule[]`、`mode: 'any' \| 'all' \| 'ratio'`、`ratio?: number`(1-100)、`fieldPermissions: NodeFieldPermission[]`、`allowBack: boolean`、`allowTransfer: boolean`、`allowAddSign: boolean`、`timeoutHours: number \| null`、`commentDefault: string` | 对应现有 `bpmn:UserTask` + 办理人扩展属性 + `isShowFlagKey/isEditKey/isRequiredKey` + 多实例 `completionCondition` + `dueDate`/`taskComment`；`any`=或签（任一办理人通过，现有默认无多实例）、`all`=会签（全部通过，现有并行多实例无完成条件）、`ratio`=比例通过（现有「指定比例人数审批通过」） |
| `condition` | `{ kind:'condition' }`（分支条件写在 `WorkflowEdge.condition`） | 对应现有互斥网关；demo 只做互斥（选第一条命中出线，否则走默认出线） |
| `cc` | `recipients: AssigneeRule[]` | 现有平台抄送是审批提交时临时选人（`wfCopyList`）；demo 简化为节点上预配抄送对象（更利于配置驱动演示），同时保留审批时临时加抄送可作 P1 |
| `end` | `result: 'approved' \| 'rejected' \| 'terminated'`、`statusLabel?: string` | 对应现有结束节点 + `flowable:WorkTicketStatus`（现有把状态配在节点上；demo 简化成结束结果枚举，运行端映射到状态值） |
| `WorkflowEdge` | `{ id, sourceId, targetId, condition?: WorkflowCondition, isDefault?: boolean }` | 对应 `bpmn:SequenceFlow` + `conditionExpression`；一个审批节点多条出线时必填条件 |
| `WorkflowCondition` | `{ match: 'all' \| 'any', rules: Array<{ ref: FieldRef, op: 'eq' \| 'ne', value: FieldValue }> }` | 对应现有「逻辑流程」弹窗：表单字段 `==` 值，行间并且/或者；demo 扩展一个 `ne` 即可，不求完整表达式 |
| `AssigneeRule` | 见下表 | 对应现有「审批人员」四类来源 + 引用表单字段 + 区域/部门配置 |
| `NodeFieldPermission` | `{ ref: FieldRef, visible: boolean, editable: boolean, required: boolean }` | 对应现有弹窗「是否显示/是否编辑/是否必填」；`ref` 用 `FieldRef`（支持系统字段 `sys:status` 等 + 自定义字段 `f:<fieldId>`）；未出现在数组中的字段视为不可见（不进表单），保持与现有平台「三集合之外不可见」一致；默认建议：启用流程时所有字段先给「可见+可编辑（沿用表单原必填）」，避免存量配置空白 |

`AssigneeRule` 的可选来源（对齐现有调研 3.2.2，做 demo 收敛）：

| 规则 kind | 界面配置 | 运行端解析 | 现有平台对应 |
|---|---|---|---|
| `users` | 人员多选 | 指定用户 id 列表 | 按人员 → 指定人员（`candidateUsers`） |
| `roles` | 角色多选 | 角色下全部启用用户 | 按角色（`flowable:extCandidateRole`） |
| `deptLeader` | 部门来自「发起人所在部门 / 表单部门字段」二选一 | 该部门负责人（demo 约定：部门记录增加 `leaderId`，或取该部门下第一个启用用户；需在契约/种子中明确） | 按部门 + 部门审批人配置（`candidateDept` + `wt_dept_approver_config`，现有要另配部门审批人矩阵，demo 简化为部门负责人） |
| `initiatorSelect` | 是否允许多人 | 发起提交时由发起人选择（`mode:'any'` 时即「发起人自选」，PRD 下期/现有平台「指定或引用」外的第三种，现有平台也有「表单字段取人」；demo 保留此项能覆盖「提交时选审批人」演示） | 现有平台无直接对应（现有是发起人节点本身，审批人由表单字段或配置决定）；这是 demo 为可演示性做的扩展，若用户要求严格对齐现有平台可去掉 |
| `formField` | 选择一个 `Ref`：选择器字段（人员/部门来源，`selectMode` 对应单选/多选）或人员/部门类字段 | 取提交时该字段值解析出用户 id（部门取部门负责人/成员，见 `deptLeader` 规则）；空值启动时阻止提交并定位字段 | 引用表单字段（`flowable:formquotpersonList` / `formquotdeptList`） |
| `initiator` | 无 | 发起人本人（仅首节点/或用于「本人待办」） | 首节点固定发起人（现有 `applyUserTask`）；demo 可只允许在首审批节点使用 |

**照搬 vs 简化**（与现有调研对照）：

| 现有平台能力 | 方案 A 处理 |
|---|---|
| 流程定义 = BPMN XML（Flowable）+ 模型管理/分类/表单管理/定义绑定 | **简化**：流程定义 = `WorkflowConfig` JSON；不建独立模型管理/分类/表单管理页；不引入 BPMN XML |
| 票据配置三个发布按钮（基础配置/表单/流程各自发布） | **照搬 PRD 的整套发布**：随台账草稿保存、随 Vn 发布，不单独发布（这是与现有平台最大的差异，需用户确认） |
| 节点：开始/审批/会签/条件/抄送/结束 | **照搬概念**，简化实现：不做子流程、并行/包容/事件网关、服务/脚本/规则任务、边界定时事件 |
| 办理人：人员/部门/岗位/角色、指定/引用表单字段、区域审批层级 | **保留**：人员/角色/部门负责人/发起人/表单字段；**简化掉**：岗位、区域审批矩阵、部门审批人单独配置页、签字人配置 |
| 节点字段权限：显示/编辑/必填；子票分票种权限 | **照搬节点级三维权限**；**简化掉**子票分票种前缀，只保留一套（按 `fieldId`） |
| 条件分支：字段==值、并且/或者、最多 10 条 | **照搬**交互与上限（`enterprise` 10 条），存在 `WorkflowCondition`；**简化掉**部门/承包商特殊取值渲染，只支持选择器/文本/数值/布尔等已有规则可求值的字段 |
| 会签比例：`${nrOfCompletedInstances/nrOfInstances >= x}` | **照搬** `mode:'ratio'` + `ratio` 0-100；另补 `all` 全票通过；演示计算由纯函数完成 |
| 到期时间/超时自动审批 | **简化**：可保留 `timeoutHours` 存值与显示，但**不做**自动定时审批（demo 无真实时钟调度；若要演示可由演示面板触发，或直接列为 P1 不做） |
| 退回/转办/委托/加签/减签/认领/人工选路/终止审批流程 | **按优先级取舍**：必做「同意/驳回（退回）、撤回、终止、退回指定节点」；转办、审批时加抄送、加签/减签作为 P1 可选项；委托、认领/归还、人工选路、独立终止审批流程不做 |
| 审批记录：Flowable 历史任务 + Comment（意见）+ Attachment + 签字照片 + 流程图高亮 + 操作日志 | **照搬信息结构**：审批记录含节点名/办理人/动作/意见/附件/时间/时长；**简化掉** 流程图高亮（用节点进度时间线替代）、人脸签字照片、独立操作日志表（转办/退回等动作直接进审批记录） |
| 业务状态：`work_status`/`hazard_status` 回写 + 隐患 `next_task_assigne` | 由 `LedgerRecord.sys.status/taskNodeName/taskAssignee` 承接（见 1.2），不新建业务状态字段 |
| 流程表单节点读写配置（`wf_form_node_launch_config`） | 不做 |

### 1.2 运行侧：记录 → 流程实例 → 任务 → 审批记录

```
DemoState（schemaVersion 2 → 3）
├─ records: LedgerRecord[]
│    └─ sys 新增流程回写字段：
│         status: WorkflowStatusKey | null          ← 「状态」系统字段，覆盖 PRD 2.6 的「留空」
│         taskNodeName: string | null                ← 「当前任务节点名称」
│         taskAssignee: ID[] | null                  ← 「当前任务节点办理人」（人员多选，保存用户 ID）
│         workflowInstanceId?: ID | null             ← 当前/最近一次流程实例（可不入契约，由实例反查也行；建议入，便于列表筛选与跳转）
├─ workflowInstances: WorkflowInstance[]
│    { id, ledgerId, recordId, definitionVersion: number, definitionCode: string,
│      status: 'running'|'approved'|'rejected'|'withdrawn'|'terminated',
│      currentNodeId: ID|null, startedBy: ID, startedAt, endedAt?: DateTimeStr,
│      variables: Record<ID, FieldValue>  // 提交时的字段值快照，用于后续条件求值与审批表单回显（可选：直接读 record.values）
│    }
├─ workflowTasks: WorkflowTask[]
│    { id, instanceId, nodeId, nodeName, status: 'pending'|'completed'|'cancelled'|'skipped',
│      assigneeIds: ID[],       // 规则解析后的候选/办理人（或签/会签共用）
│      mode: 'any'|'all'|'ratio', ratio?: number,
│      approvedByIds: ID[],     // 已同意的人（会签/比例用）
│      completedBy?: ID, completedAt?: DateTimeStr,
│      createdAt: DateTimeStr }
└─ workflowActions: WorkflowAction[]   ← 审批记录（时间线），一次办理动作一条
     { id, instanceId, recordId, taskId?, nodeId, nodeName,
       action: 'submit'|'approve'|'reject'|'back'|'transfer'|'withdraw'|'terminate'|'cc'|'auto',
       operatorId: ID, comment: string, attachments: AttachmentValue[],
       targetNodeId?: ID, targetNodeName?: string, createdAt: DateTimeStr }
```

- `WorkflowStatusKey`（状态筛选与显示用的可读枚举，对齐现有 `BusinessStatusEnum`，见现有调研 4.5）：建议 `draft` 草稿、`waiting` 审批中、`finish` 已完成、`back` 已退回、`cancel` 已撤销、`termination` 已终止（可加 `invalid` 已作废）。界面文案：中文标签；未启用流程的台账 `status` 保持 `null` 显示「—」，或统一写 `finish`（建议保持 null，避免改变现有记录/测试）。
- **改版与老实例**：`WorkflowInstance.definitionVersion` 存启动时的台账正式版本号；运行/回显/审批字段权限一律从该版本的 `snapshot.workflow` 求值，而不是当前正式版（与 Flowable 实例固定 `processDefinitionId` 同构）。新提交使用当前正式版，并在实例上记录启动版本。这样 PRD 5.1「旧记录查看按当前正式配置、编辑按当前正式配置」与流程规则的关系需要写清（见第 5 节 PRD 影响）。
- **字段权限引用**：`WorkflowNode.fieldPermissions` 用 `FieldRef`；发布时字段被删除/停用/改型，需在发布校验里检查（第 3、5 节）。
- 关联关系：`LedgerRecord` 1 : N `WorkflowInstance`（同一记录可撤回/退回后重新提交，历史实例保留，`workflowActions` 保留历次审批）；`WorkflowInstance` 1 : N `WorkflowTask`；`WorkflowInstance` 1 : N `WorkflowAction`。记录上的 `sys.status/taskNodeName/taskAssignee` 始终反映「最近一个 running 实例」；无运行实例时：`finish` 留空节点名/办理人，`back` 保留退回目标节点（或清空，见第 2 节写值表）。
- 是否需要审批附件：现有审批弹窗有「附件」字段（`submitVerify.vue:11-13`），demo 可复用 `AttachmentValue` 类型存 `WorkflowAction.attachments`，文件本身就是本地元数据（PRD 附件已是本地上传校验），成本低，建议保留。

**方案 B 的数据结构差异**：除上述外需增加独立 `WorkflowModel { id, key, name, version, xml, svg, publishedDefinitionVersion }`、`LedgerFunction.workflowBinding { flowModelKey }`，`DemoState` 另存 `workflowModels` 与 `workflowDefinitions`（版本），并把流程字段权限/条件解析从 XML 读取（需要 XML→内存对象解析器）。记录侧字段基本一致。

### 1.3 页面只调 service 的数据流

```
配置端（第 4 页签）
  WorkflowTab(配置) → useWorkbench().updateSnapshot(draft => draft.workflow = ...)
  → saveDraft/saveWith（现有 service/workbench.ts，无需新增保存接口）
  → 发布 preparePublish / publish（现有 service/publish.ts + rules/publishValidation.ts 扩展）

运行端（Web / APP）
  列表/详情 → getRuntimeMeta（返回正式版 snapshot，含 workflow）→ queryRecords（records.sys.* 可筛）
  提交/审批/退回/转办/撤回/终止 → service/workflow.ts（新增）
       ├─ 纯函数 rules/workflow*.ts：规则解析办理人、条件求值、下一步节点、会签判定、字段权限裁剪、状态回写
       └─ 写 DemoState：workflowInstances / workflowTasks / workflowActions / records[].sys
  审批记录/流程进度 → getWorkflowInstance(ledgerId, recordId)（或 listWorkflowActions）
  我的待办 → listMyWorkflowTasks({ ledgerId?, terminal })（复用 query / 数据范围规则）
```

---

## 2. 配置端

### 2.1 入口：工作台第 4 个页签「流程与审批」

- 在 `WorkbenchTab`（`workbench/WorkbenchContext.tsx:30`）新增 `'workflow'`，`TAB_KEYS` / `TAB_LIST`（`workbench/index.tsx:32-37`）新增 `{ key:'workflow', tab:'流程与审批' }`，URL `&tab=workflow`。工作台布局不用改（沿用 `workbench/layout.ts` 的左右栏宽度；右侧属性面板沿用 340px 与 1360 断点）。
- 与控制台/发布的关系：与现有三页签共用同一份 `draft`、`draftRev`、保存与发布按钮；在菜单/表单/列表任一页签点「保存草稿」「发布」时，第 4 页签未提交的本地状态同样通过 `WorkbenchProvider` 的 `snapshot` 一起保存（与现有页签一致：页签内「确定」提交到 snapshot）。
- 建表前状态：其他页签在建表前不可编辑（`workbench/index.tsx` 的 `tableReady` 规则）。流程配置需要引用表单字段与系统字段，建议**同表单/列表页签：建表后可编辑**；建表前显示同样的提示「请先在菜单配置中补齐菜单名称、状态和已启用端的图标并保存」。
- 未启用流程：页签顶部开关「启用审批流程」（默认关）。关闭时运行端行为保持现状（编辑保存即生效，状态/节点/办理人显示「—」），现有测试与种子台账不受影响；开启后才做流程发布校验。

### 2.2 流程设计器形态（参照现有设计器，不新增依赖）

三栏布局与现有表单设计器一致（左：节点类型/组件；中：画布；右：属性面板）：

| 区块 | 内容 | 交互与组件 |
|---|---|---|
| 顶部提示条 | 启用开关「启用审批流程」+ 一句说明（当前节点/分支逻辑由配置驱动，发布后生效）+ 流程完整性校验问题列表（复用 `PublishIssues` 样式） | antd `Switch`、`Alert` |
| 左栏（240px） | 「节点类型」列表：开始节点（固定 1 个，拖入禁用/隐藏）、审批节点、条件分支、抄送节点、结束节点；每个卡片带图标与简短说明 | 参照现有 `form-designer/ComponentLibrary.tsx`；用 `@dnd-kit` 拖入画布或点击「添加」 |
| 中栏画布 | 纵向流程图：按 `nodes[]` 顺序渲染节点卡片（开始 → 审批 → … → 结束），每条出线画在卡片下方；支持拖拽排序（同一线性主干）、点击节点选中、选中后右栏显示属性；卡片上显示：节点名、办理人规则摘要（如「角色：安全管理员」）、办理方式标签（或签/会签/比例通过，现有中文用「任意一人审批通过」「指定比例人数审批通过」）、字段权限摘要（`可见 N · 可编辑 M · 必填 K`）、出线条件摘要（如「紧急程度 == 特级」） | 现有 `form-designer/Canvas.tsx` 的列表面板样式；节点卡片用 antd `Card` + `Tag`；连线不画 SVG 曲线，改为「从本节点出发」的分支区（每条出线一行：条件摘要 + 目标节点），降低复杂度且与现有「逻辑流程」配置习惯一致 |
| 右栏属性面板（340px） | 按选中节点类型渲染：<br>· 开始：节点名称（只读「开始」）+ 说明<br>· 审批：节点名称（必填，≤20 字）、办理方式（单选：任意一人审批通过 / 全部审批通过 / 指定比例人数审批通过 + 比例 1-100%）、「办理人」规则列表（新增规则：指定人员 / 角色 / 部门负责人 / 发起人选择 / 表单字段，按类型渲染对应选择器；支持多条规则取并集（与现有平台人员按类取并集一致））、「表单字段权限」入口（弹窗，见 2.3）、可选项：允许退回/允许转办/允许加签（开关）、默认审批意见（文本）、超时（小时，可选；仅存值展示）、「出线」配置（条件分支后跳转到哪个节点/结束）<br>· 条件分支：名称 + 出线列表（每条：条件规则编辑器 + 目标节点；可指定一条默认出线）<br>· 抄送：名称 + 抄送对象规则（同办理人规则，不含「发起人选择」）<br>· 结束：名称 + 结束结果（通过/驳回/终止） | antd `Form` + `Modal + ProForm`；规则列表参照现有 `ConditionalDefaultsEditor` 的行编辑模式；出线条件弹窗参照现有 `LogicRulesModal`（字段下拉、判断方式 `==`/`!=`、值控件按字段类型渲染、行间「并且/或者」、最多 10 条） |
| 底部/头部操作 | 复用工作台「保存草稿 / 发布」；页签内不再单独放第二个发布按钮（与现有 PRD 3.2 共用草稿/发布一致） | 现有按钮 |
| 校验 | 保存草稿时做结构合法性校验（可带着未完成的流程存草稿，发布时拦截）：见 2.4 与 PRD 影响 | 纯函数 `rules/workflowValidation.ts` |

**关于是否必须引入依赖**：
- 自绘方案需要的能力是「有序节点卡片 + 拖拽排序 + 属性表单 + 条件弹窗」，仓库已有 `@dnd-kit/core`、`@dnd-kit/sortable`（README D8，T04 已安装），antd `Card/Form/Modal/Select/Switch` 足够，**无需新依赖**。
- 如果产品坚持要 BPMN 画布（方案 B），唯一必须引入的包是 **`bpmn-js@16.4.0`**（与现有平台 `web:package.json` 一致；含 `bpmn-js/dist/assets` 的 CSS/字体资源）。理由：现有平台设计器即 bpmn-js + 自定义 flowable moddle/面板；没有它无法还原「拖拽连线、网关、子流程」。但 demo 的 `WorkflowConfig` 仍需 XML 双向转换层，不推荐在本期引入。

### 2.3 节点表单字段权限编辑

- 复用现有 `workbench/form-designer/relationsContext`、`visibleFormLayout` 展示字段清单（系统默认字段 + 自定义字段，含停用字段标记），弹窗表格列：字段名称、类型、是否显示、是否可编辑、是否必填（checkbox）。
- 联动规则照搬现有平台（现有调研 3.2.3）：勾必填→自动勾显示+可编辑；取消显示→清可编辑/必填；取消可编辑→清必填。初始值（新节点）：全部字段「显示」；非系统字段沿用表单配置的 `required`（避免流程一开启就改变原校验），系统字段只读（不可编辑/必填）。
- 存储：`NodeFieldPermission[]`（只存需要显式控制的字段或全量存；建议全量存快照，字段改名/删除时由发布校验处理引用；未出现在数组中按「不可见」处理，与现有平台一致，但配置端打开弹窗时若为空则按默认规则回填一次，避免新增节点后字段全隐藏）。
- 系统字段：`sys:status`、`sys:taskNodeName`、`sys:taskAssignee` 在审批表单中始终只读展示（PRD 2.6：系统字段只读），不参与「可编辑/必填」联动；建议在弹窗中置灰并标注「系统写值」。

### 2.4 与发布、改版的关系（PRD 5.1 延伸到流程）

1. **保存草稿**：流程配置随 `ConfigSnapshot` 一起保存；结构错误（如节点重名/无结束节点/办理人规则为空/出线目标不存在）保存时可用 `warnings` 提示或直接校验（建议：与现有 3.4 类似，「可存草稿、发布拦截」的项放 warnings；明显结构错误直接指出位置并拦截保存，具体在规格中定）。`saveDraft` 的 `ValidationIssue.tab` 增加 `'workflow'`。
2. **发布校验**（在现有 `rules/publishValidation.ts` 管线中新增 `validateWorkflowForPublish`）：
   - 若 `workflow.enabled=false`：跳过流程校验（未启用流程不阻塞发布）。
   - 图结构：恰好 1 个开始、至少 1 个结束；每个节点名称非空且不重名；连线两端节点存在；非结束节点必须至少 1 条出线；条件分支/多出线节点的出线条件完整、默认出线唯一；无环（除退回逻辑外不允许回边；退回由动作处理，不在图上配回边）。
   - 办理人规则：每条规则参数字段完整（指定人员/角色非空；`formField` 引用的字段存在、启用、且为人员/部门类选择器或系统人员/部门字段；`deptLeader` 选择来源合法）；规则并集解析后可能为空时是否拦截（建议校验规则配置完整，运行时空集在提交时报错并定位）。
   - 节点字段权限引用：权限里引用的自定义字段必须存在、启用、未 `pendingDelete`（否则提示「{节点名称}的字段权限引用了{字段名称}，该字段已不可用，请重新选择或移除」）；条件规则引用的字段同样检查（提示「{节点名称}的分支条件引用了{字段名称}，该字段已不可用，请重新选择」）；与现有 5.1 发布校验文案风格一致。
   - 节点类型/结果与状态：结束结果合法；启用流程时至少能走到一个 `end`。
   - 关联字段删除/停用（PRD 5.1 延伸）：发布成功后 `applyPublish` 的 `clearPendingDeleteFields` 需要同时清理 `workflow` 中引用待删除字段的条件规则与字段权限（与现有「逻辑表单/条件默认」裁剪逻辑一致，`rules/publishApply.ts`）；若删除字段被流程引用且不自动裁剪，则发布前拦截并列出影响（建议与逻辑表单一致：发布校验先拦截引用待删除/停用字段，`applyPublish` 仍做兜底裁剪，测试覆盖两条路径）。
   - 发布确认框（3.5）：新增流程变更摘要（如「本次流程配置有变更，发布后新提交的记录按新流程审批，审批中的记录仍按原流程完成」），是否展示由规格定。
3. **改版与老实例**（PRD 5.1 延伸到流程）：
   - 发布 Vn+1 后，新提交使用 Vn+1 的 `snapshot.workflow`；已有 `running` 实例继续按其 `definitionVersion`（Vn）的流程定义与节点字段权限推进/回显，不因新版删除/停用字段而中断（读取该版本的 `snapshot` 快照；若新版删除了字段，旧版本快照里字段仍存在，记录值仍在，可正常显示与编辑；发布新版时 `clearPendingDeleteFields` 会删除记录 `values[fieldId]`，因此旧实例中该字段会显示为空/不可编辑——需在 PRD 中明确：**删除字段随发布清除历史值，审批中的旧实例按旧定义继续，涉及已删除字段时按当前记录值（空）显示且不再必填**；建议在运行时对「旧定义快照引用已删除字段」做兜底：字段不存在则视为不可见、非必填）。
   - 「历史版本」标记：记录 `sys.version` 继续由现有保存逻辑写入（`runtime.ts:417`、`:454`）；流程动作写回 `sys.status/taskNodeName/taskAssignee` 不改变 `sys.version`。
   - 未发布草稿改动不影响运行端（现有机制）。
4. **撤回再提交**：同一记录多次提交产生多个实例；`sys.status` 以最新实例为准；`definitionVersion` 每次提交取当前正式版。

---

## 3. 运行端

### 3.1 Web 台账入口

| 入口 | 位置 | 说明 |
|---|---|---|
| 提交审批 | Web 台账列表行操作 / 记录详情页按钮（`records.sys.status` 为 `null`/`draft`/`back`/`cancel` 且启用流程、用户有操作权限时显示）；新增/编辑抽屉保存后也可直接「提交审批」 | 提交时按首节点 `initiatorSelect`/`formField` 规则解析办理人；若规则需要发起人选择，弹窗选择；成功后写状态/节点/办理人并生成首任务；提示「已提交，等待{X}审批」 |
| 审批 | 列表行操作（当前用户是 pending 任务办理人且记录 `sys.status='waiting'` 时显示）或记录详情页按钮；打开审批弹窗（复用记录表单，切换为审批模式） | 审批模式表单按当前节点 `fieldPermissions` 渲染：不可见字段不显示、可编辑字段可改、必填按节点必填校验；底部按钮：同意（带审批意见、附件）、退回（选择目标节点 + 意见，目标节点来自该实例已完成节点 `workflowActions` 去重）、终止（意见）；可选项：转办、加抄送 |
| 审批记录/流程进度 | 行操作与详情页按钮（有查看权限即可）；详情页顶部显示状态标签（审批中/已通过/已退回/已撤回/已终止）与当前节点名称/办理人 | 抽屉或弹窗：上半部节点进度时间线（节点名、状态：未开始/进行中/已通过/已退回/已终止、办理人、完成时间）；下半部审批记录表格（时间、节点、办理人、动作、意见、附件），复用现有 `approvalRecord.vue` 的信息结构但用 antd `Timeline` + `Table` |
| 我的待办 | Web 台账页顶部按钮「我的待办（N）」（抽屉内列当前用户在本台账或全部台账的 pending 任务：台账名、记录摘要、当前节点、发起人、提交时间；点击直达记录审批）；同时提供路由 `/lowcode-engine/workflow/todo` 可选（若产品要独立菜单） | 待办筛选规则照搬现有平台（现有调研 4.2）：任务 `assigneeIds` 含当前用户（规则解析后已展开到用户）且实例 `running`。**注意**：PRD 1.3 下期边界明确排除了「按个人与单据关系划分的审批列表视图（如本人发起或待办）」——若要做独立「我的待办」菜单，需要用户确认修改 1.3；建议先做成台账页内按钮/抽屉，把 PRD 影响列进第 5 节 |
| 批量修改/删除 | 现有工具栏「表单批量操作」、行「删除」 | 审批中（`sys.status='waiting'`）记录不进入批量白名单可选集/不可批量修改，也不可普通删除（行操作置灰并提示「记录正在审批中，不可删除/批量修改」）；删除审批中记录按「撤回」处理或拦截（建议拦截，提示先撤回） |
| 列表与筛选 | 现有 `ListConfig` + `recordQuery` | 状态列显示中文标签（`waiting` 显示「审批中」等），空显示「—」；筛选项：状态 = 枚举多选（等待/通过/退回/撤回/终止…）、当前任务节点名称 = 文本包含、当前任务节点办理人 = 人员多选（按姓名搜索、按用户 ID 匹配任一）。2.7 已规定这三个系统字段的筛选控件，运行时替换现有 `matchSystem` 对这三个字段恒返回 false 的实现（`rules/recordQuery.ts:174-178`）与 `fieldDisplay.ts:185-189` 的「—」 |
| 排序 | 现有默认排序/列排序 | 状态字段按固定枚举顺序排序（或按字典序，规格定），任务节点名称按文本、办理人按姓名；排序字段语义沿用现有 `recordQuery` |
| 编辑权限矩阵 | 见 3.3 | |

### 3.2 APP 台账入口

| 入口 | 位置 | 说明 |
|---|---|---|
| 待办 | APP 首页新增「我的待办（N）」入口（`runtime/app/AppHome.tsx` 列表组上方或固定入口按钮），进入待办列表页（手机外框内路由 `/lowcode-engine/app/workflow/todo` 或状态页） | 列表卡片：台账名、记录摘要（复用 `recordLabel`）、当前节点、发起人、提交时间；点击进入记录详情（审批模式） |
| 提交审批 | APP 记录详情/新增保存后按钮「提交审批」（`AppRecordDetail.tsx`/`AppRecordForm.tsx`） | 同 Web 提交；首节点需发起人选择时弹出人员选择 |
| 审批 | 记录详情页底部按钮「审批」（当前用户是办理人时），打开审批表单（按当前节点字段权限）→ 同意/退回（选目标节点）/终止 | 复用 `FormRenderer` 与 `fields/*`；提交中禁用并显示「处理中…」（PRD 2.5） |
| 审批记录/流程进度 | 记录详情页「审批记录」按钮 → 抽屉/页面（时间线 + 记录列表 + 附件） | 与 Web 共用组件与规则 |
| 状态展示 | APP 卡片副标题/详情显示状态标签与当前节点/办理人（沿用 2.6 系统字段展示规则；主标题仍不可选「版本」） | 现有 `appCard.ts` 与 `fieldDisplay` |
| 列表筛选 | `AppFilterDrawer` 增加状态（枚举多选）/当前任务节点名称（文本）/当前任务节点办理人（人员多选） | 与 Web 共用 `filterSpec` |
| 我的发起/已办 | 可选的顶部页签「我的待办 / 我发起的 / 我已办」（与现有平台 APP 审批列表一致，`ApprovalFrg` 的 `approvalType` 0/1）；建议 P1 先做待办 + 我发起的 | 规则同 Web |

### 3.3 三个系统字段的写值（PRD 2.6 接上）

| 场景 | `sys.status` | `sys.taskNodeName` | `sys.taskAssignee` |
|---|---|---|---|
| 未启用流程（或历史/种子记录） | 保持 `null`（显示「—」） | 保持 `null`（「—」） | 保持 `null`（「—」） |
| 新增/编辑保存（未提交审批） | 若启用流程：置 `draft`（草稿）或保持 `null`（建议启用流程后新增保存置 `draft`，便于筛选；未启用保持 `null`） | `null` | `null` |
| 提交审批（提交成功） | `waiting` | 首个审批节点名称（若提交后直接到结束，置 `finish` 并清空节点/办理人） | 首节点解析后的办理人用户 ID（去重；多人时全部写入） |
| 同意且流转到下一节点 | `waiting` | 下一节点名称 | 下一节点解析后的办理人（或签/会签均为全部候选人） |
| 会签部分通过 | `waiting` | 当前节点名称保持不变 | 仍为当前节点办理人集合（可含已完成的人，是否排除已完成由规格定；建议保持节点办理人全集，审批记录里体现各自进度） |
| 会签/比例全部/达到比例通过 | `waiting`（若还有下一节点）或 `finish` | 下一节点名称 / 清空 | 下一节点办理人 / 清空 |
| 驳回（结束流程，走 reject 结束节点） | `back`（退回发起人）或 `termination`（终止）——建议「退回」统一落到 `back`，走「驳回」结束节点时 `back`；由用户确认 | 退回目标节点名称（退回发起人时可写「发起人」或清空） | 退回目标节点办理人（退回发起人时为发起人 ID） |
| 退回指定节点 | `back`（或保持 `waiting`？现有平台退到中间节点不置 `back`，见现有调研 4.5；demo 建议统一 `back` 并在重新提交后回到 `waiting`，简化筛选语义；需用户确认） | 目标节点名称 | 目标节点办理人 |
| 撤回（发起人撤销） | `cancel` | 清空 | 清空 |
| 终止 | `termination` | 清空 | 清空 |
| 流程办结（到「通过」结束节点） | `finish` | 清空（显示「—」） | 清空（显示「—」） |
| 审批中仅保存自定义表格明细（不审批） | 流程字段不变（沿用现有「只存明细不改主记录系统字段」规则） | 不变 | 不变 |
| 普通编辑保存（非审批上下文） | 不变（流程动作负责；普通编辑不重置流程字段） | 不变 | 不变 |

- 写值时机：与流程推进同一 service 调用内原子完成（`updateState` 一次提交），失败则整体回滚（对应现有平台「状态回写与流程推进同一事务」，现有调研 4.5）。
- 显示：`fieldDisplay.ts` 的 `formatSystemValue`：
  - `status`：`WorkflowStatusKey → 中文标签`，空显示「—」；
  - `taskNodeName`：直接显示字符串，空「—」；
  - `taskAssignee`：`sys.taskAssignee` 用户 ID 数组 → 按 `users` 映射姓名，多人用「、」连接，空「—」；用户停用/不存在仍显示 `—` 或原 ID（沿用现有 `userName` 逻辑显示「—」）。
- 筛选（PRD 2.7）：`filterSpec` 已有 `status → enum`、`taskNodeName → containsText`、`taskAssignee → user`（`shared/filters/filterSpec.ts:31-67`）；需要新增「状态枚举选项」来源（固定枚举列表或平台字典），并在 `recordQuery.matchSystem` 实现三种匹配：状态精确命中选中枚举；节点名按清理后关键词包含；办理人任一 ID 命中选中人员 ID。空值记录在填写条件时不匹配（2.7 规则）。
- 表单/详情（2.6）：系统字段只读展示，新增/编辑/审批中不写入；导入到列表/卡片/筛选沿用现有配置。

### 3.4 编辑权限与流程状态的关系

| 记录流程状态 | 普通「编辑」（列表/详情） | 审批模式「审批」（仅当前办理人） | 删除 | 批量修改 |
|---|---|---|---|---|
| 未启用流程 / 无实例 | 按角色 + `edit` 操作权限（现状） | 无 | 按现状 | 按现状 |
| 草稿/已退回/已撤回（`draft`/`back`/`cancel`） | 允许（按当前正式版表单校验） | 无（可再次提交） | 允许（有 `delete` 权限） | 允许（有 `batchEdit` 权限） |
| 审批中（`waiting`） | **禁止**（列表/详情按钮隐藏或置灰，提示「记录正在审批中，请先撤回」）；服务层 `saveRecord` 对非审批上下文返回 `FORBIDDEN`/`VALIDATION` | 允许，但仅限当前任务办理人，且仅当前节点 `fieldPermissions` 中 `visible && editable` 的字段可改；保存后校验按当前节点 `required` 与节点定义版本；提交动作随审批一起完成 | 禁止 | 禁止（`batchUpdateRecords` 过滤/拒绝审批中记录，`BatchResultItem` 给原因） |
| 已完成（`finish`） | 按角色 `edit` 权限（沿用现有，改版后按当前正式版校验） | 无 | 按现状 | 按现状（是否允许改已完成单据由产品定，建议沿用现状可编辑；如需锁定在 PRD 写明） |
| 已终止（`termination`） | 建议只读（按钮隐藏，服务层拒绝普通编辑）；可另起新流程需用户确认 | 无 | 按现状或禁止（规格定） | 禁止 |

- 权限校验要落在 service（`engine/service/runtime.ts`、`engine/service/workflow.ts`），页面只做展示：`allowedOps` 继续按角色/按钮权限，流程状态限制作为记录级规则叠加。
- 审批中记录「审批记录/流程进度」对能看见记录的用户可见（沿用 `canSeeRecord` 数据范围）；审批按钮只看当前用户是否办理人 + 按钮权限。
- 新增的按钮权限项（如「提交」「审批」「审批记录」）是否随发布注册到 `platform.menus`（`kind='button'`，`permKey` 如 `ledger:LDG0001:submit` / `ledger:LDG0001:approve` / `ledger:LDG0001:workflowLog`），沿用现有发布注册按钮机制（`rules/publishApply.ts` `registerButtons`）。建议至少注册「审批」「审批记录」两项，与角色授权页现有树结构无缝；「提交」可归入现有 `edit`/新增操作或单独成项，由用户确认（第 5 节 PRD 2.4 影响）。

---

## 4. 契约改动清单（只列，不改）

> 以 `docs/lowcode-engine-demo/contracts/types.ts`、`contracts/service.ts`（v1.2）为基准；落地时由 Claude 统一修订后同步到 `src/pages/lowcode-engine/engine/types.ts`、`serviceContract.ts`。另注意：现有 `engine/types.ts`、`engine/serviceContract.ts` 相对 `contracts/` 已有 R3 留下的局部差异（如 `CategoryTreeField.logicRules?`、`ConsoleRow.hasUnpublishedDraft?`、`checkConsoleOp`、`publish` 入参是否带 `ledgerId` 等），建议 v1.3 一并收敛。

### 4.1 `engine/types.ts`（`contracts/types.ts`）

1. **新增流程配置类型**
   - `WorkflowConfig { enabled: boolean; nodes: WorkflowNode[]; edges: WorkflowEdge[] }`
   - `WorkflowNode` 联合：`WorkflowStartNode | WorkflowApprovalNode | WorkflowConditionNode | WorkflowCcNode | WorkflowEndNode`
   - `WorkflowApprovalNode`：`id, kind:'approval', name, assigneeRules: AssigneeRule[], mode: 'any'|'all'|'ratio', ratio?: number, fieldPermissions: NodeFieldPermission[], allowBack, allowTransfer, allowAddSign, timeoutHours: number|null, commentDefault: string`
   - `WorkflowConditionNode { id, kind:'condition', name }`；`WorkflowCcNode { id, kind:'cc', name, recipients: AssigneeRule[] }`；`WorkflowEndNode { id, kind:'end', name, result: 'approved'|'rejected'|'terminated' }`；`WorkflowStartNode { id, kind:'start', name }`
   - `AssigneeRule` 联合：`{kind:'users', userIds: ID[]} | {kind:'roles', roleIds: ID[]} | {kind:'deptLeader', deptFrom:'initiator'|'field', fieldId?: ID} | {kind:'initiatorSelect', allowMulti: boolean} | {kind:'formField', ref: FieldRef} | {kind:'initiator'}`
   - `NodeFieldPermission { ref: FieldRef; visible: boolean; editable: boolean; required: boolean }`
   - `WorkflowCondition { match: 'all'|'any'; rules: Array<{ ref: FieldRef; op: 'eq'|'ne'; value: FieldValue }> }`；`WorkflowEdge { id: ID; sourceId: ID; targetId: ID; condition?: WorkflowCondition; isDefault?: boolean }`
2. **修改 `ConfigSnapshot`**（现 224-228 行）：新增 `workflow: WorkflowConfig`（与 `menu/form/list` 并列）。
3. **新增流程运行类型**
   - `WorkflowStatusKey = 'draft' | 'waiting' | 'finish' | 'back' | 'cancel' | 'termination'`（可加 `invalid`）
   - `WorkflowInstance { id, ledgerId, recordId, definitionVersion: number, status: 'running'|'approved'|'rejected'|'withdrawn'|'terminated', currentNodeId: ID|null, startedBy: ID, startedAt: DateTimeStr, endedAt?: DateTimeStr }`
   - `WorkflowTask { id, instanceId, nodeId, nodeName, status: 'pending'|'completed'|'cancelled'|'skipped', assigneeIds: ID[], mode: 'any'|'all'|'ratio', ratio?: number, approvedByIds: ID[], completedBy?: ID, completedAt?: DateTimeStr, createdAt: DateTimeStr }`
   - `WorkflowAction { id, instanceId, recordId, taskId?: ID, nodeId: ID, nodeName: string, action: 'submit'|'approve'|'reject'|'back'|'transfer'|'withdraw'|'terminate'|'cc'|'auto', operatorId: ID, comment: string, attachments: AttachmentValue[], targetNodeId?: ID, targetNodeName?: string, createdAt: DateTimeStr }`
4. **修改 `LedgerRecord['sys']`**（现 538-557 行）：新增
   - `status: WorkflowStatusKey | null`
   - `taskNodeName: string | null`
   - `taskAssignee: ID[] | null`
   - （可选）`workflowInstanceId: ID | null`；若不加，则通过 `workflowInstances` 按 `recordId` 反查当前实例（导出/列表查询会多一次遍历，建议加）
5. **修改 `DemoState`**（现 585-610 行）：新增 `workflowInstances: WorkflowInstance[]`、`workflowTasks: WorkflowTask[]`、`workflowActions: WorkflowAction[]`；`schemaVersion: 2` → `3`（store 迁移按现有机制：版本不匹配时用新种子重置）。
6. **按钮权限/操作枚举**：`LedgerOpKey`（现 159 行）当前为 `'add'|'batchEdit'|'view'|'edit'|'delete'`。二选一（建议 a）：
   - a) 新增 `WorkflowOpKey = 'submit'|'approve'|'workflowLog'` 并在 `LedgerFunction.registeredButtons` 与 `PlatformMenu.permKey` 约定（`ledger:<code>:<op>` / `ledger:<code>:app:<op>`）中沿用；按钮注册逻辑与角色授权树复用现有能力；
   - b) 复用现有 `LedgerOpKey`，把提交并入 `edit`/`add`、审批并入 `edit`、审批记录并入 `view`（改动小但权限粒度粗，不推荐）。
7. **平台底座**：若 `deptLeader` 规则需要部门负责人，`Dept` 可增加 `leaderId?: ID`（种子同步）；若不改 `Dept`，则实现时约定取部门下启用用户或新增单独映射（建议契约显式加 `leaderId`，避免隐式约定）。
8. **`OptionSource`/`SystemFieldKey`**：`SystemFieldKey` 已含 `status`/`taskNodeName`/`taskAssignee`（现 257-269 行），无需改；`SYSTEM_FIELDS` 元数据在 `engine/constants.ts`（不在契约）需把 `status` 的 `widget` 从 `'text'` 改为 `'enum'`（筛选控件），`taskAssignee` 保持 `'user'`。

### 4.2 `engine/serviceContract.ts`（`contracts/service.ts`）

1. **`ValidationIssue.tab`**（现 42-47 行）：`'menu' | 'form' | 'list'` → 增加 `'workflow'`；定位 `target` 约定如 `workflow.nodes.<nodeId>`、`workflow.edges.<edgeId>`、`workflow.conditions`。
2. **新增入参/出参类型**（按最终范围裁剪）：
   - `StartWorkflowInput { ledgerId: ID; recordId: ID; terminal: Terminal; selections?: Record<ID, ID[]> }`（`selections` 用于 `initiatorSelect` 节点选人）
   - `WorkflowTaskQuery { ledgerId?: ID; terminal: Terminal; scope: 'todo' | 'done' | 'initiated' | 'cc'; page: number; pageSize: number }`
   - `WorkflowTaskView { task: WorkflowTask; record: LedgerRecord; ledgerName: string; nodeName: string; instance: WorkflowInstance }`
   - `WorkflowActionInput { taskId?: ID; recordId?: ID; comment?: string; attachments?: AttachmentValue[] }`
   - `ApproveInput extends WorkflowActionInput { taskId: ID; values?: Record<ID, FieldValue>; baseRev?: number }`（审批模式可同时修改可编辑字段，需带 `baseRev` 做并发校验）
   - `RejectInput extends WorkflowActionInput { taskId: ID; targetNodeId?: ID }`（`targetNodeId` 为空=驳回结束；非空=退回指定节点）
   - `TransferInput extends WorkflowActionInput { taskId: ID; targetUserId: ID }`（若做转办）
   - `WorkflowDetail { instance: WorkflowInstance | null; tasks: WorkflowTask[]; actions: WorkflowAction[]; currentNode: { nodeId: ID; nodeName: string; assigneeIds: ID[]; mode: 'any'|'all'|'ratio' } | null; permissions: NodeFieldPermission[] }`
   - `RecordWorkflowState { status: WorkflowStatusKey | null; hasRunningInstance: boolean; canSubmit: boolean; canApprove: boolean; pendingTaskId?: ID }`（详情页/列表行判断按钮，避免页面自己推导）
3. **`LedgerService` 新增方法**（按范围可裁剪）：
   - `submitRecord(input: StartWorkflowInput): Promise<LedgerRecord>`
   - `approveWorkflowTask(input: ApproveInput): Promise<LedgerRecord>`
   - `rejectWorkflowTask(input: RejectInput): Promise<LedgerRecord>`
   - `withdrawWorkflow(input: { ledgerId: ID; recordId: ID; comment?: string }): Promise<LedgerRecord>`
   - `terminateWorkflow(input: { ledgerId: ID; recordId: ID; comment?: string }): Promise<LedgerRecord>`
   - （可选）`transferWorkflowTask(input: TransferInput): Promise<WorkflowTask>`
   - `getWorkflowDetail(ledgerId: ID, recordId: ID): Promise<WorkflowDetail>`
   - `listWorkflowTasks(query: WorkflowTaskQuery): Promise<{ rows: WorkflowTaskView[]; total: number }>`
   - `getRecordWorkflowState(ledgerId: ID, recordId: ID, terminal: Terminal): Promise<RecordWorkflowState>`
4. **修改现有方法语义**：
   - `saveRecord`（现 244 行）：审批中记录被普通保存时按 3.4 规则拒绝（`FORBIDDEN` 或 `VALIDATION`，message 明确「记录正在审批中，请先撤回」）；编辑保存时不得改写 `sys.status/taskNodeName/taskAssignee`；其余不变。
   - `batchUpdateRecords`（现 248-253 行）：跳过或拒绝审批中记录；`BatchResultItem.message` 给原因；`rules/batch.ts` 调整候选过滤。
   - `deleteRecord`：审批中记录拒绝（提示先撤回或终止）；`deleteRunAndHisInstance` 等无。
   - `getRuntimeMeta`：`RuntimeMeta` 可增加 `workflowEnabled: boolean`（或页面直接看 `meta.version.snapshot.workflow.enabled`，无需改契约）。
   - `preparePublish` / `PublishPreview`（现 106-112 行）：可选新增 `workflowChanged: boolean`（发布确认文案提示用）；不强制。
   - `RuntimeMeta.allowedOps`：仍表示角色/按钮级可用操作；流程状态限制通过 `getRecordWorkflowState` + service 校验叠加，不把流程临时状态塞进 `allowedOps`。
   - `RecordQuery.filters` 无需改（已有 `text`/`options`/`dateRange` 等；状态枚举复用 `options` 的 `ids` 或 `exact`，`FilterValue` 无需新增类型；`filterSpec` 用 `options` 传枚举值即可）。
5. **`engine/constants.ts`（连带改动）**：`SERVICE_OPS`（展示全部 `LedgerService` 方法名，编译期强制覆盖）需补新增方法；`SYSTEM_FIELDS` 的 `status` widget 改 `'enum'`；可能新增状态枚举选项常量（或放 `engine/rules/workflow.ts`）。

---

## 5. 对 PRD 的影响（需要新增或改写的章节）

| 章节 | 现状 | 建议改动 |
|---|---|---|
| 1.3 本期范围 | 「流程与审批配置及两端审批均排至下期」；下期边界还排除「按个人与单据关系划分的审批列表视图（如本人发起或待办）」 | 把「流程与审批配置及两端审批」移入本期范围表（Web 配置引擎：新增流程与审批配置页签；Web/APP 正式台账：提交、审批、审批记录/流程进度、我的待办）；重写「下期与范围边界」：删除「流程与审批配置及两端审批均排至下期」；明确「按个人与单据关系划分的审批列表视图」是否解除（若做独立待办页需解除，若只做台账内待办抽屉需写清边界）；明确不做项（BPMN 复杂网关/子流程/监听器、子票联动、区域审批矩阵、人脸签字、会同审批外的复杂场景、流程实例迁移） |
| 1.4 现状与本期改动 | 无流程行 | 新增行：流程定义/实例/任务/审批记录/字段权限（引用现有调研表）+ 本期处理（配置并入台账草稿与版本、套餐发布、节点/办理人/字段权限、运行端接入） |
| 1.5 设备台账走一遍 | 无审批 | 可增加一段「给设备管理开启流程与审批（如提交→设备管理员审批→通过）走一遍」，或另设验收场景（建议新增「隐患登记」或新台账的审批场景，避免与现有验收冲突） |
| 2.2 对象、关系与状态 | 只有台账、草稿、记录、明细 | 新增：流程配置、流程实例、流程任务、审批记录/抄送；说明记录与实例 1:N、实例与任务/记录 1:N、老实例按启动版本执行 |
| 2.3 草稿、发布与版本 | 菜单/表单/列表三页签共用草稿 | 改为四页签（新增「流程与审批」）；「发布校验」新增流程配置校验项（节点/连线/条件/办理人/字段权限引用/字段删除联动）；「改版」新增流程配置随版本切换、旧实例按旧版本完成、字段停用/删除对流程配置的影响 |
| 2.4 权限模型 | 按钮权限项为新增/查看/编辑/删除/表单批量操作等 | 新增流程按钮权限项（提交、审批、审批记录/流程进度，是否含转办/撤回/终止由范围定）；说明审批数据权限：待办只看本人为办理人的任务、数据范围在列表/详情仍生效、审批记录按记录可见范围；补「配置流程配置」的权限（沿用配置人员/发布权限） |
| 2.5 通用输入、反馈与冲突 | 无流程提交/审批反馈 | 新增：提交/审批/退回/撤回/终止的提交中（「处理中…」）、成功刷新、失败保留输入；重复提交只产生一次结果；审批表单并发（`baseRev` 冲突「记录已更新，请刷新并核对后再保存」，沿用现有记录冲突）；任务已被他人处理/权限失效提示 |
| 2.6 系统字段与写值 | 「本期无审批流程，状态/当前任务节点名称/当前任务节点办理人恒为空」 | 改写该段与表中三行：给出写值时机（提交/流转/通过/退回/撤回/终止/办结）、清空规则、多办理人展示、审批中只读、筛选/排序/导出口径；说明未启用流程的台账三字段保持空显示「—」；说明「当前任务节点办理人」多人的展示与筛选匹配任一 |
| 2.7 筛选控件通用规则 | 「状态、当前任务节点名称、当前任务节点办理人在本期为空，填写任一条件均无匹配记录」；表内已定义状态枚举、人员、文本包含 | 删除「本期为空」段；写明状态枚举的具体取值与展示文案（与 2.6 一致）；当前任务节点办理人按人员选择器多选、匹配任一办理人；当前任务节点名称文本包含；空值不匹配；对未启用流程的台账填这些条件无匹配（可保留说明） |
| 3.2 工作台与页签 | 「新建默认打开菜单配置。菜单配置、表单与字段配置、页面与列表配置共用一份草稿」 | 增加第 4 个页签「流程与审批」，说明进入、切换保留输入、建表前后是否可编辑、离开保存规则 |
| 3.x 新章节（建议 3.6「流程与审批配置」） | 无 | 新增：启用开关；节点类型（开始/审批/条件分支/抄送/结束）；流程图结构约束（唯一开始、可达、无环、结束结果）；办理人规则（指定人员/角色/部门负责人/发起人选择/表单字段，取并集）；节点字段权限（显示/编辑/必填联动、只读系统字段）；分支条件（字段==/!=值、并且/或者、最多 10 条、默认出线）；节点可选项（默认意见、超时、允许退回/转办/加签）；发布校验与提示文案；异常表（缺开始/缺结束/不可达/重名/规则为空/引用失效字段） |
| 3.5 发布确认 | 检查菜单/表单/列表/改版兼容/权限与草稿版本 | 发布校验项新增流程配置；确认框文案可加流程变更提示；失败定位到「流程与审批」页签 |
| 4.1 Web 台账 | 列表/查询/新增/查看/编辑/删除/批量/明细 | 新增入口：提交审批、审批、审批记录/流程进度、我的待办；列出审批模式表单（按节点字段权限）、按钮按状态显示、审批弹窗字段（意见/附件/退回节点）；列表状态/当前节点/办理人列展示与筛选；编辑/删除/批量与状态的关系表（放入 4.1 或 5.10） |
| 4.2 APP 台账 | 卡片/筛选/新增/查看/编辑/删除/批量/明细 | 新增待办入口、提交审批、审批（同意/退回/终止）、审批记录/流程进度、状态展示与筛选 |
| 5.1 字段停用、删除与改版兼容 | 覆盖表单/列表/分类/批量/排序/条件默认/逻辑表单 | 新增流程配置的字段引用规则：条件分支/节点字段权限引用字段停用或删除时的发布校验与提示、发布成功后裁剪、审批中旧实例兜底（字段不存在视为不可见、非必填）；明确流程配置随版本切换与老实例按启动版本执行 |
| 5.x 新章节（建议 5.10「流程与审批」） | 无 | 专题：流程状态机与流转规则（或签/会签/比例通过、条件求值顺序、退回指定节点、撤回/终止、再次提交）；三个系统字段写值表；审批记录与流程进度内容；编辑权限与流程状态关系；审批记录附件；与 PRD 其他专题交互（单据编号、唯一性、条件默认、逻辑表单、明细在审批模式下的校验沿用当前正式版还是定义版本——建议写入规则：**审批模式按实例定义版本的表单配置校验，普通编辑按当前正式版校验**）；异常表 |
| 5.9 人员签字（本期不做） | 保留 | 本次不做人脸签字，仍需在 1.3/5.10 说明与审批的关系（审批不需要签字照片） |
| 附录 D 默认假设 | 菜单/图标/附件/表格/时区/APP 加载 | 新增默认值：流程节点数量上限、节点名称长度、分支条件条数上限（沿用现有 10）、审批意见长度、审批附件数量/大小、会签比例精度、状态枚举文案等 |

---

## 6. 工作量估计（按本项目的任务粒度）

推荐方案 A 拆成 **7 个任务**（W 为波次，可并行标在依赖里）：

| 任务 | 内容 | 依赖 | 可并行 |
|---|---|---|---|
| **P01 契约 v1.3 + 迁移 + 种子 + 流程纯函数** | 按第 4 节改 `types.ts`/`serviceContract.ts`/`constants.ts`；`schemaVersion` 2→3 迁移与种子（含 1 个启用审批的演示台账、部门负责人、审批身份）；`engine/rules/workflow*.ts` 纯函数（规则解析、条件求值、下一节点、会签/比例判定、字段权限裁剪、状态写值规则）+ 单测 | 无（先确认数据结构） | 首任务，其余都依赖 |
| **P02 工作台第 4 页签「流程与审批」** | `workbench/WorkflowTab` + 节点画布 + 属性面板 + 办理人规则编辑 + 字段权限弹窗 + 分支条件弹窗 + 启用开关；`WorkbenchTab` 与 `TAB_LIST` 扩展；单测（规则编辑/校验纯函数、组件交互测试） | P01 契约与类型 | 与 P03、P04 可并行（按契约 mock） |
| **P03 草稿/发布校验与改版联动** | `workbench.ts` 保存 warnings；`publishValidation.ts` 新增 `validateWorkflowForPublish`；`publishApply.ts` 裁剪/清理引用；`publishPreview`（可选流程变更提示）；单测覆盖发布校验每条与 applyPublish；字段删除/停用联动 | P01 | 与 P02、P04 可并行（不同文件，注意 `publishValidation.ts`/`publishApply.ts` 是热点文件，建议一个任务独占） |
| **P04 假后端流程服务与审批引擎** | 新增 `engine/service/workflow.ts`（或 `service/workflow*.ts` 分文件）：提交、同意、退回/退回指定节点、撤回、终止、（可选转办）、我的待办/我发起/我已完成、审批记录/流程详情；`runtime.ts`/`batch.ts` 审批中编辑与批量拦截；记录 `sys` 写值；演示面板 `SERVICE_OPS` 与失败注入；单测覆盖发起→审批→办结/退回/撤回/终止全链路、并发/权限/已办校验 | P01 | 与 P02、P03 可并行（按契约联调） |
| **P05 Web 运行端接入** | 列表状态标签与筛选（状态枚举/节点名/办理人）、行/详情「提交」「审批」「审批记录/流程进度」「我的待办」抽屉、审批模式表单复用 `FormRenderer` + 节点字段权限、编辑/删除/批量禁用逻辑、三态与提示文案；`fieldDisplay`/`recordQuery`/`filterSpec` 实现真实字段；单测 + 界面走查 | P01、P04（可先用种子实例） | 与 P06 共享组件，建议 P05 先出共享组件（审批弹窗/时间线/字段权限表单） |
| **P06 APP 运行端接入** | APP 首页待办入口、待办列表、记录详情/卡片状态与当前节点、提交/审批（同意/退回/终止）、审批记录、筛选抽屉三项 | P05 共享组件、P04 | 与 P05 后半段可部分并行 |
| **P07 权限、异常与全量走查** | 发布注册流程按钮项（提交/审批/审批记录）、角色授权页展示与授权、演示种子与身份（配置人员发起、审批人办理、只读用户）、失败注入与异常表逐条、编辑权限矩阵验证、浏览器走查与截图、收尾 `verify --full` | P01-P06 | 最后串行 |

说明：
- **关键路径**：P01 → P04 → P05 → P06 → P07；P02、P03 可与 P04 并行，但 P02 依赖 P03 的校验规则（可共享 `rules/workflowValidation.ts` 纯函数，由 P01 一并定义接口、P03 补齐实现）来避免互相等待。
- 如把「转办/加抄送/加签减签」纳入，预计 P04/P05 各增加约 0.5 个任务；如引入方案 B（bpmn-js 独立模型 + 双发布 + XML 解析 + 迁移），在 P01 前另需 3-4 个任务（设计器接入、XML↔配置双向转换、独立模型版本与部署、跨模型字段引用校验），总计约 11-13 个任务，且需改 PRD 2.3/3.5 的发布模型。
- 最小的演示闭环（只验证「配置审批节点 → 发布 → 提交 → 审批通过 → 状态/节点/办理人回写」）也可把 P02 缩成表单式节点列表（不做画布拖拽），P05/P06 只做 Web、APP 延后，约 4 个任务；建议按本项目的「高保真」标准做完整 7 个任务。

---

## 7. 待用户/Claude 确认的关键决策（影响契约与 PRD）

1. 是否接受 **方案 A（流程配置并入台账草稿与版本，自绘设计器，不引入 bpmn-js）**，还是坚持方案 B 的 BPMN 独立模型/独立发布？
2. 「我的待办」是否需要独立菜单页？PRD 1.3 下期边界明确排除了按个人与单据关系划分的列表视图；若只做台账内待办抽屉则对 1.3 改动最小。
3. 退回/撤回后的状态取值：退回指定节点时 `sys.status` 是否统一置 `back`（简化筛选）？退回发起人是否走 `back` 而非 `rejected` 结束？
4. 审批中记录的普通编辑是否完全禁止（除当前办理人审批表单），删除是否禁止；已完成/已终止记录是否允许普通编辑？
5. 节点办理人范围：是否保留「发起人选择（提交时选人）」与「部门负责人」；岗位/区域审批矩阵/签字人/超时自动审批是否明确不做。
6. 流程按钮权限项范围：新增「提交」「审批」「审批记录」三类按钮权限项，还是复用现有 `edit`/`view` 权限。
7. 是否保留「审批时提交附件」与「节点级超时配置（只存不自动跑）」；会签/比例通过是否本期做。
8. 审批模式下的表单校验以哪个版本为准：建议按启动实例的 `definitionVersion`（与现有平台实例固定流程定义一致），普通编辑按当前正式版。
