# FX5 报告

分支：`ydds123/lowcode-FX5`

## 完成情况（逐条对应验收清单：✅ / ⚠️ 部分 / ❌ 未做 + 一句证据）

### 自动验收

1. ✅ **v3 → v4 迁移与 v2 夹具一路迁移**：`engine/__tests__/migrations.test.ts`（FX4 v2 夹具迁移到 `schemaVersion 4`，用户隐患治理台账、3 条记录、L1 改动保留，补入的 L4 快照 `menu.involveApproval === true` 且无旧 `enabled` 字段，`withoutWorkflow` 比对其余内容未变）；`engine/__tests__/schemaMigration.test.ts`（v4 沿用、v2 升级提示、v1/损坏备份重置）；`engine/rules/__tests__/fx5-approval-toggle.test.ts` ›「FX5 验收 1：v3 数据迁移到 v4」›「L4 involveApproval 为真、其他台账为假，快照不再有旧 enabled 字段」（从当前种子构造 v3 数据，逐个快照断言 `menu.involveApproval` 与 `'enabled' in workflow === false`，L5 隐患治理包保留）。
2. ✅ **关闭审批发布 / 改回开启**：`fx5-approval-toggle.test.ts` ›「FX5 验收 2：草稿改成「否」后发布与改回「是」」›「关闭审批发布：三个按钮停用、allowedOps 不含流程三项、新增记录 status 为 null；改回「是」复用按钮 id 且流程保留」；`workflow-publish.test.ts` ›「按钮注册（P03 第 4 节）」›「首次启用流程并发布：两端注册三个按钮并自动授权；关闭流程停用；再开启复用 id」同步改为 `menu.involveApproval` 驱动，并补充按钮 id 唯一性与节点/连线保留断言。
3. ✅ **有审批中/已退回记录时关闭审批被拦截**：`fx5-approval-toggle.test.ts` ›「FX5 验收 3：仍有审批中/已退回记录时关闭审批被拦截」›「L4 草稿改成「否」，发布返回 VALIDATION，问题定位到菜单配置 involveApproval」断言 `tab: 'menu'`、`target: 'involveApproval'`、文案「还有 3 条记录在审批中或已退回，请处理完成后再关闭审批」。
4. ✅ **「否 → 是」后原 status=null 记录可编辑/删除/提交**：`fx5-approval-toggle.test.ts` ›「FX5 验收 4：「否 → 是」后原有 status 为 null 的记录可编辑、删除、提交」断言未涉及审批时 `submitRecord` 返回 VALIDATION「该台账不涉及审批」，开启并发布后可编辑（status 仍为 null）、可删除、`submitRecord` 后进入 `waiting` 且办理人为部门负责人孙七。
5. ✅ **workflowChanged 四种情况**：`fx5-approval-toggle.test.ts` ›「FX5 验收 5：workflowChanged 判定的四种情况」覆盖首发且「是」→ true、首发且「否」→ false、「是 → 否」→ true、前后都「是」且节点改动 → true、前后都「否」编辑流程 → false；`workflow-publish.test.ts` ›「发布确认框：流程变更提示与流程影响」同步改为直接读取 `PublishPreview.workflowChanged`，并覆盖服务层 `preparePublish`。
6. ✅ **明细保存/批改拦截**：`fx5-approval-toggle.test.ts` ›「FX5 验收 6：明细保存与批改对审批中/已办结记录被拦截」证明草稿记录 `saveDetailRows` 成功；提交为审批中后 `saveDetailRows` 返回 `FORBIDDEN`「记录正在审批中，请先撤回」，`batchUpdateDetailRows` 逐行返回同样失败；`finish`/`termination` 记录返回 `FORBIDDEN`「记录已办结，不能修改」且批改逐行失败。
7. ✅ **P04-3 任务错误码**：`fx5-approval-toggle.test.ts` ›「FX5 验收 7：P04-3 任务已处理 CONFLICT / 非办理人 FORBIDDEN」验证非办理人（李四）对 pending 任务 `approveTask`/`backTask`/`terminateTask` 均返回 `FORBIDDEN`「你不是当前办理人，无法处理该任务」，已处理任务三项操作均返回 `CONFLICT`「该任务已处理，请刷新后查看」；`workflow-service.test.ts` 原有重复同意/非办理人用例同步更新。
8. ✅ **getWorkflowDetail 双条件**：`fx5-approval-toggle.test.ts` ›「FX5 验收 8：getWorkflowDetail 需同时满足数据范围与审批记录按钮权限」验证有 `approvalRecord` 权限但 `dataScope='self'` 且记录超出范围 → `FORBIDDEN`「当前无权查看该记录的审批记录」；在数据范围内但移除 `approvalRecord` → 同样 `FORBIDDEN`；`workflow-service.test.ts` ›「getWorkflowDetail：需同时满足数据范围与 approvalRecord 按钮权限」验证仅有任务办理人身份不再放行。
9. ✅ **添加节点插在结束节点前 / 系统字段权限 system 写法**：`workbench/workflow/__tests__/ops.test.ts` ›「节点增删与自动接线」新增/改写 4 条用例验证在任何选中条件下都插到最后一个结束节点之前、原进入结束节点的连线改接到新节点、补「新节点 → 结束」，多入线全部改接；›「系统字段权限按 system 写法保存，读取时兼容旧 field 引用」验证旧 `{ kind: 'field', fieldId: 'sys-status' }` 读取后保存为 `{ kind: 'system', key: 'status' }`，默认回填同样使用 system 写法；`workflow.test.ts` 的默认字段权限断言同步改为 system ref。

### 界面验收（📸）

1. ✅ **L4 菜单显示「是否涉及审批：是」+ 流程设计器保存刷新仍在**：打开 `/lowcode-engine/workbench?mode=edit&ledgerId=L4&tab=menu` 看到「是否涉及审批」单选「是」选中（截图 `reports/FX5/1-L4菜单是否涉及审批为是.png`）；流程页签显示设计器（节点类型左栏、流程画布、节点属性右栏），页面无「启用审批流程」开关；选中「部门负责人审批」把名称改为「部门负责人审批改」后点「保存草稿」，显示「最近保存 18:53:39」，`orca reload` 后节点仍为「部门负责人审批改」（截图 `reports/FX5/1-L4流程设计器刷新后保留.png`）。
2. ✅ **L1 不涉及审批空状态与「去菜单配置」定位**：`/lowcode-engine/workbench?mode=edit&ledgerId=L1&tab=menu` 单选「否」选中；流程页签只显示空状态「当前台账不涉及审批」「如需审批，请在菜单配置中把『是否涉及审批』改为『是』」和「去菜单配置」按钮（截图 `reports/FX5/2-L1流程页签空状态.png`）；点击按钮切回菜单配置页签，`document.activeElement` 为 `#menu-involve-approval` 内 `value="no"` 的单选框；把「是否涉及审批」改为「是」后切到流程页签，画布出现默认流程「开始 / 部门负责人审批 / 结束」。
3. ✅ **L4 停用「检修等级」发布校验 3 条流程问题与定位**：在表单页签把「检修等级」状态改为「停用」，点发布→确认发布，问题清单显示「发布校验未通过，请修正后重新发布（共 3 项）」，3 条均为流程问题（部门负责人审批改/设备部审批字段权限、是否重大检修分支条件引用检修等级），页面自动切到流程页签并选中首个节点、右侧属性面板打开（截图 `reports/FX5/3-L4停用检修等级发布校验3条流程问题.png`）；点第二条「定位」右侧属性面板切换为「审批节点 · 设备部审批」；点第三条「定位」打开「配置出线条件」弹窗（截图 `reports/FX5/3-L4定位连线打开条件弹窗.png`）。
4. ✅ **L4 有审批中记录时关闭审批被拦截并定位回菜单项**：把 L4「是否涉及审批」改为「否」后点发布，确认框显示「本次发布关闭审批，发布后新增的记录无需审批」；确认发布被拦截，问题清单显示「发布校验未通过，请修正后重新发布（共 1 项）」「还有 3 条记录在审批中或已退回，请处理完成后再关闭审批」（截图 `reports/FX5/4-L4关闭审批发布被拦截.png`）；点「定位」后回到菜单配置页签并聚焦 `#menu-involve-approval` 内选中的 `value="no"` 单选框（截图 `reports/FX5/4-L4定位回菜单审批项.png`）。
5. ✅ **verify --full / antd lint / 控制台**：`node scripts/lowcode/verify.mjs --full` 退出码 0（见下）；`npx antd lint src/pages/lowcode-engine --format json` 本任务改动/新建文件无 deprecated（3 条存量 warning 均在未改动文件）；走查期间 `orca console` 只有仓库既有的 `[React Intl] Missing message: menu.*` fallback 日志与未改动组件的 antd deprecated 提示，无运行时异常。

## 自动验收（对应的测试文件与用例名）

- 新增 `engine/rules/__tests__/fx5-approval-toggle.test.ts`（10 个用例）：
  - 「FX5 验收 1：v3 数据迁移到 v4」›「L4 involveApproval 为真、其他台账为假，快照不再有旧 enabled 字段」
  - 「FX5 验收 2：草稿改成「否」后发布与改回「是」」›「关闭审批发布：三个按钮停用、allowedOps 不含流程三项、新增记录 status 为 null；改回「是」复用按钮 id 且流程保留」
  - 「FX5 验收 3：仍有审批中/已退回记录时关闭审批被拦截」›「L4 草稿改成「否」，发布返回 VALIDATION，问题定位到菜单配置 involveApproval」
  - 「FX5 验收 4：「否 → 是」后原有 status 为 null 的记录可编辑、删除、提交」›「原 status 为 null 的记录可编辑和删除，提交后进入审批中」
  - 「FX5 验收 5：workflowChanged 判定的四种情况」›「首发且是 → 真；是→否 → 真；前后都且流程有差异 → 真；前后都否编辑流程 → 假」
  - 「FX5 验收 6：明细保存与批改对审批中/已办结记录被拦截」›「草稿状态可保存明细；审批中、已通过、已终止均被拦截且文案正确」
  - 「FX5 验收 7：P04-3 任务已处理 CONFLICT / 非办理人 FORBIDDEN」›「非办理人对 pending 任务 approve/back/terminate 返回 FORBIDDEN」「任务已处理：approve/back/terminate 返回 CONFLICT「该任务已处理，请刷新后查看」」
  - 「FX5 验收 8：getWorkflowDetail 需同时满足数据范围与审批记录按钮权限」›「超出数据范围时即使有 approvalRecord 按钮权限也返回 FORBIDDEN」「在数据范围内但没有 approvalRecord 按钮权限也返回 FORBIDDEN」
  - 「FX5 验收 9（补充）：默认流程不写旧开关，isApprovalInvolved 取菜单配置」›「defaultWorkflow 返回仅含 nodes/edges 的流程配置」
- `engine/__tests__/migrations.test.ts`（更新）：v2 夹具迁移断言更新到 v4（L4 `menu.involveApproval=true`、快照无旧 `enabled`；用户台账/记录/L1 改动仍保留）；`schemaVersion` 期望 3→4。
- `engine/__tests__/schemaMigration.test.ts`（更新）：v4 沿用 / v2 / v1 / 损坏重置全部期望 `schemaVersion = 4`。
- `engine/__tests__/seedHazard.test.ts`（更新）：L5 `menu.involveApproval=false`，`workflow` 仅含 `nodes/edges`。
- `engine/rules/__tests__/workflow-publish.test.ts`（更新）：不涉及审批不阻止保存/不做引用校验；按钮注册与启停按菜单开关；发布确认框直接读 `PublishPreview.workflowChanged` 并覆盖四种情况。
- `engine/rules/__tests__/workflow-service.test.ts`（更新）：非办理人 `FORBIDDEN` 文案、已处理 `CONFLICT` 文案、`getWorkflowDetail` 需同时满足数据范围与 `approvalRecord`。
- `engine/rules/__tests__/workflow.test.ts`（更新）：结构校验不涉及审批参数、默认字段权限 system ref、L4/其他种子 `menu.involveApproval` 断言。
- `engine/rules/__tests__/workflow-runtime.test.ts`（更新）：关闭审批改为 `version.snapshot.menu.involveApproval = false`。
- `workbench/workflow/__tests__/ops.test.ts`（更新）：`addNode` 一律插到最后一个结束节点前并改接进入结束节点的连线；系统字段权限保存为 `{ kind: 'system', key }` 且兼容旧 `{ kind: 'field', fieldId }`。
- 因 `MenuConfig` 新增必填字段 `involveApproval`、`WorkflowConfig` 删除 `enabled` 同步更新的测试夹具：`engine/rules/__tests__/columns.test.ts`、`draftDefaults.test.ts`、`hazardRegister.test.ts`、`selectMigration.test.ts`、`workbench/__tests__/normalizeSnapshot.test.tsx`。

## verify --full 汇总输出（原文粘贴）

命令：`node scripts/lowcode/verify.mjs --full`（退出码 0）。

```text
✅ TypeScript（本模块错误 0 个）

✅ Biome lint

✅ Jest 单元测试
Test Suites: 83 passed, 83 total
Tests:       644 passed, 644 total

✅ 生产构建（max build）

================ 汇总 ================
✅ TypeScript（本模块错误 0 个）
✅ Biome lint
✅ Jest 单元测试
✅ 生产构建（max build）

全部通过
```

## antd lint 摘要

命令：`npx antd lint src/pages/lowcode-engine --format json`（退出码 0）。

```json
{
  "summary": {
    "total": 3,
    "deprecated": 3,
    "a11y": 0,
    "usage": 0,
    "performance": 0
  }
}
```

3 条 deprecated 均为既有未改动文件的存量 warning：`shell/LowcodeWrapper.tsx:59`（Spin `tip`）、`workbench/form-designer/properties/ConditionalDefaultsEditor.tsx:561`（Alert `message`）、`workbench/form-designer/properties/index.tsx:186`（Collapse `expandIconPosition`）。本任务改动/新建文件（`engine/rules/workflow.ts`、`engine/rules/publishPreview.ts`、`engine/rules/publishApply.ts`、`engine/rules/publishValidation.ts`、`engine/service/workflow.ts`、`engine/service/detail.ts`、`engine/service/runtime.ts`、`engine/migrations.ts`、`engine/store.ts`、`engine/seed.ts`、`engine/seedHazard.ts`、`workbench/menu/**`、`workbench/workflow/**`、`workbench/publish/**`、`workbench/index.tsx` 等）均无 deprecated 项。

## 与规格的偏差（做了什么不同的决定、原因）

1. **契约同步保留两处既有扩展字段**：`engine/types.ts`、`engine/serviceContract.ts` 已同步契约 v1.4 的全部变化（`MenuConfig.involveApproval`、删除 `WorkflowConfig.enabled`、`schemaVersion: 4`、`PublishPreview.workflowChanged`），但保留此前任务在引擎副本中已有的 `CategoryTreeField.logicRules?: LogicRule[]` 与 `ConsoleRow.hasUnpublishedDraft?: boolean`。这两项被不在本任务可改范围内的 `form-designer/**`、`console/index.tsx` 使用，若照抄 `docs/contracts` 删除会破坏类型检查，详见「待 Claude 确认」1。
2. **关闭审批的存量记录判定使用记录状态**：规格写「还有实例状态为 `running` 或 `back` 时拦截」；`PublishValidationInput` 只传 `records`、不含 `workflowInstances`，且 `engine/service/publish.ts` 不在本任务可改文件内，因此 `approvalClosureIssues` 以本台账未删除记录中 `sys.status === 'waiting' || 'back'` 计数。正常流程下这两类记录与 `running/back` 实例一一对应（退回到已完成审批节点时记录状态为 `back`、实例为 `running`，同样计入），详见「待 Claude 确认」2。
3. **「是否涉及审批」放在基础信息区块首行**：按「基础信息里」放在「基础信息」Section 首行（紧跟「支持端」区块之后、菜单名称之前），使用单选「是 / 否」+ 信息图标提示；其余字段顺序不动。
4. **问题清单定位到流程页签采用浏览器自定义事件**：`workbench/WorkbenchContext.tsx` 不在本任务可改文件内，`PublishIssues` 无法直接向 `WorkflowTab` 传定位参数；在 `workbench/workflow/ops.ts` 导出 `WORKFLOW_LOCATE_EVENT`，`PublishIssues` 点击「定位」时派发事件，`WorkflowTab` 监听后按 target 选中节点并打开属性面板或打开 `EdgeConditionModal`，同时保留原有的首批问题自动定位。菜单项定位通过 `#menu-involve-approval` 锚点滚动并聚焦单选框（`workbench/menu/involveApprovalAnchor.ts`），`PublishIssues` 与流程空状态按钮共用。
5. **`addNode` 在多个连线进入最后一个结束节点时全部改接到新节点**：按规格「原来指向该结束节点的连线改接到新节点」实现为遍历所有 `targetId === lastEnd.id` 的连线改接，再补一条「新节点 → 结束」；没有结束节点时保留原按选中节点追加并接线的降级逻辑。
6. **`submitRecord` 不涉及审批校验前置**：沿用原实现结构，把原 `!config.enabled` 分支改为 `!isApprovalInvolved(snapshot)` 返回 `VALIDATION`「该台账不涉及审批」（先于按钮权限与记录查找），避免原有测试/流程行为变化。
7. **工作台刷新兜底的未保存快照同步恢复 `workflow`**：`workbench/index.tsx` 原有 `pagehide/beforeunload` 备份恢复只恢复 `menu/form/list`，补上 `workflow`，以免流程修改在自动保存窗口内刷新丢失。

## PRD 之外自拟的文案

- 无新增 PRD 之外文案：本次提示、空态、错误文案均逐字来自规格或 `reviews/P2-review.md`（如「当前台账不涉及审批」「如需审批，请在菜单配置中把『是否涉及审批』改为『是』」「去菜单配置」「本次发布关闭审批，发布后新增的记录无需审批」「还有 N 条记录在审批中或已退回，请处理完成后再关闭审批」「该台账不涉及审批」「你不是当前办理人，无法处理该任务」「当前无权查看该记录的审批记录」）。
- 新增内部事件名 `lowcode-engine:locate-workflow` 与锚点 id `menu-involve-approval` 仅用于 DOM/事件定位，不展示给用户。

## 待 Claude 确认

1. **契约副本中的两处既有扩展字段**：`docs/lowcode-engine-demo/contracts/types.ts` 与 `service.ts` 的 v1.4 文本不含 `CategoryTreeField.logicRules?` 与 `ConsoleRow.hasUnpublishedDraft?`（注释标「契约 v1.3 文本暂缺，待 Claude 确认」），但引擎副本此前已有且被 `form-designer/**`、`console/index.tsx` 使用。为避免破坏既有代码，本次同步只应用 v1.4 变化并保留这两项；如后续契约补入文本或要求删除，需同步调整使用方。是否确认保留？
2. **关闭审批校验的数据来源**：`approvalClosureIssues` 目前统计 `records` 中 `sys.status` 为 `waiting`/`back` 的数量（文案为「还有 N 条记录」）。如果希望严格按 `workflowInstances` 的 `status` 统计（例如存在实例与记录状态不一致的脏数据），需要允许改 `PublishValidationInput` 传入实例列表或改 `engine/service/publish.ts`；请在下一任务或审查中确认口径。
3. **定位交互的实现方式**：因 `WorkbenchContext.tsx` 不在本任务可改文件内，流程页签定位使用自定义浏览器事件 `WORKFLOW_LOCATE_EVENT`（`workbench/workflow/ops.ts`）。如希望改成 context 显式 `locate` 状态，可后续统一收敛；当前行为已通过界面走查验证节点选中/属性面板打开与连线条件弹窗打开。
4. **系统字段权限写法的范围**：按 P02-5 已让 `defaultFieldPermissions`、`permissionRefOfField` 对系统字段写入 `{ kind: 'system', key }`，`buildPermissionRows` 兼容旧 `{ kind: 'field', fieldId }` 并在保存时改写为 system 写法；种子 L4 节点权限目前只引用自定义字段，未涉及系统字段。请确认后续 P05/P06 的审批权限读取也统一按 system 写法处理。

## 参考的现有代码

按 `src/pages/lowcode-engine/AGENTS.md` 的只读要求，只读查看了本机 `E:\HSE` 下现有系统（`welleyao-hse-web`、`welleyao-hse-plus`，未修改、未提交、未复制依赖或接口地址），本任务以规格和契约为准：

- `E:\HSE\welleyao-hse-web\src\bpmnhdt\panel\TaskPanel.vue`：查看节点属性与「表单内容」字段权限配置弹窗（是否显示/是否编辑/是否必填）的结构，用于核对 P02-5 字段权限 system 写法保存与旧写法兼容的字段语义（实现仍按本 demo 的 `NodeFieldPermission` 契约）。
- `E:\HSE\welleyao-hse-web\src\bpmnhdt\panel\SequenceFlowPanel.vue`：查看「逻辑流程」出线条件与默认出线的配置交互，用于核对 P03-5 定位打开连线条件弹窗的交互含义。
- `E:\HSE\welleyao-hse-web\src\components\Process\submitVerify.vue`：查看审批提交弹窗的审批意见/附件/终止/退回等字段与按钮语义，仅用于核对审批动作文案与错误码语义（本任务未改审批弹窗 UI）。
- `E:\HSE\welleyao-hse-web\src\components\Process\approvalRecord.vue`：查看审批记录弹窗的「审批记录 / 审批信息」页签及任务名称、办理人、状态、审批意见等列，用于核对 `getWorkflowDetail` 权限与审批记录数据范围口径；本任务未改运行端审批记录 UI。

## 提交列表

- `feat(lowcode): 是否涉及审批开关与 P2 裁定落地（FX5）`（契约同步、迁移、种子、规则、service、工作台 UI 与测试）
- 本报告与截图提交：`docs(lowcode): 补充 FX5 执行报告`
