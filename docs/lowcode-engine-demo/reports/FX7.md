# FX7 报告

分支：`ydds123/lowcode-FX7`（从 `feat/lowcode-engine` 拉出，`BASE_OK`；工作区 `lowcode-FX7`）

## 完成情况（逐条对应验收清单：✅ / ⚠️ 部分 / ❌ 未做 + 一句证据）

### 自动验收（Jest，5.1）

| 验收项 | 结论 | 测试文件与用例名 / 证据 |
|---|---|---|
| 1. `workflowParticipants` 覆盖发起人、处理人、转办接收人、被抄送人；`openToAll` 的任务不把所有人算作参与人 | ✅ | `engine/rules/__tests__/fx7-participants.test.ts` ›「汇总发起人、实际处理人、当前待办办理人、转办接收人与被抄送人；不把未处理的人或无关记录算进来」：断言集合精确等于预期 8 人（含发起人、实际处理人、当前待办办理人、转办接收人、被抄送人），不包含未处理人/无关记录；另在服务用例中断言赵六的「全部」不包含 `openToAll` 任务记录 10029。 |
| 2. 赵六（没有 L4 任何权限）被抄送后：「全部」页签有记录，`ops` 只有查看和进度；`getWorkflowDetail`、`getWorkflowRecordView` 成功；非参与人返回 `FORBIDDEN` | ✅ | `fx7-participants.test.ts` ›「赵六没有 L4 任何权限，被抄送后「全部」有记录、ops 只有查看和进度，进度与只读视图可访问；非参与人返回 FORBIDDEN」：赵六「全部 (3)」含 10030/10033/10035，10033 `ops=['view','progress']`，`getWorkflowDetail`/`getWorkflowRecordView` 均成功；对 10026 两个接口都返回 `FORBIDDEN`。 |
| 3. 数据范围外的 `openToAll` 待办行有「审批」操作 | ✅ | `fx7-participants.test.ts` ›「数据范围外的 openToAll 待办行仍有「审批」操作」：王五（数据范围不含公司根部门）的待办行 10029 `ops` 含 `approve`、不含 `view`。 |
| 4. 每个台账的表单都有五个常驻系统字段记录；同一份数据迁移两次结果不变 | ✅ | `engine/rules/__tests__/fx7-system-fields.test.ts`：›「补齐缺失的五个系统字段记录，已有的不动，且幂等、不修改入参」、›「种子全部台账（草稿与正式版本快照）都有五个常驻系统字段记录；状态字典已改名」、›「v5 数据加载迁移幂等补齐五个系统字段记录并给状态字典改名；同一份数据迁移两次结果不变」、›「草稿规范化（normalizeSnapshot）补齐五个常驻系统字段记录且幂等」。 |
| 5. `listAddableWorkflowLedgers` 能列出 0 条记录的审批台账；没有新增权限的台账不列出 | ✅ | `fx7-participants.test.ts` ›「listAddableWorkflowLedgers 列出 0 条记录的审批台账；没有新增权限的台账不列出」：构造 0 条记录的已发布审批台账 L6（LDG0006）可被张三列出，且不列出非审批台账 LDG0001/LDG0005；切到无权限的赵六返回 `[]`。 |
| 6. `approveTask` 传入不可编辑字段的值时成功且这些值没有写入 | ✅ | `fx7-participants.test.ts` ›「approveTask 传入不可编辑字段的值时成功且这些值没有写入」：李四审批 10032 时同时传 `DEVICE`（不可编辑）与 `REMARK`（可编辑），审批成功、`DEVICE` 保持原值、`REMARK` 写入；`workflow-q03-service.test.ts` 也覆盖 `saveTaskDraft` 静默忽略不可编辑字段。 |
| 7. 开始、条件、抄送、结束节点的名称为空时，校验报问题 | ✅ | `engine/rules/__tests__/fx7-workflow-validate.test.ts` ›「开始、审批、条件、抄送、结束节点名称为空时都报问题，target 为节点 id」：遍历种子 L4 五种节点，清空名称后均产生 `tab='workflow'`、`target=节点 id`、message 含「名称」的问题。 |
| 其他规格项（契约字段、状态筛选项排序、listPosts） | ✅ | `fx7-participants.test.ts`：›「WorkflowDocRow 返回 ledgerCode、instanceId、taskId 契约字段」、›「listWorkflowDocFilters 的状态按字典顺序排列」、›「listPosts 按 order 排序返回平台岗位」；`WorkflowCenterPage.test.tsx` ›「「+ 新增」调用 listAddableWorkflowLedgers 列出可选台账（含 0 条记录台账）」。 |
| 既有测试无回归 | ✅ | `node scripts/lowcode/verify.mjs --full`：Jest 107 suites / 715 tests 全通过（新增 3 个 FX7 套件 + 集中页新增 1 个用例；仅按 v2.1 语义更新了 3 处旧断言：参与人免按钮权限、不可编辑字段静默忽略、迁移快照比对忽略常驻系统字段）。 |

### 界面验收（Orca 内置浏览器走查，5.2）

> 走查前在工作区开发服务器（`localhost:8002`，`node scripts/lowcode/dev.mjs`，webpack）通过演示面板「重置演示数据」恢复种子；先按 Q04 界面验收第 3 条走完重大检修全流程（张三新增「重大检修风机」（重大）并提交 → 孙七同意 → 李四（设备部）填写审批说明、手写签字后通过），再切到赵六验证。截图与并排对比图均保存在 `docs/lowcode-engine-demo/reports/FX7/`。

| 验收项 | 结论与证据 | 截图 / 并排对比 |
|---|---|---|
| 5.2.1 重大检修走完后切到赵六：「全部」里能看到这条记录；点「查看」只读打开，点「进度」看到抄送记录 | ✅ 赵六「全部 (4)」中可见「重大检修风机 / 张三 / 信息部 / — / 已通过 / 2026-12-16 12:49 / 2026-12-16 12:53 / 查看 进度」，同列还可见赵六参与的三条种子记录；操作列仅「查看」「进度」（无审批/编辑/删除/撤回）。点「查看」弹出「设备检修申请详情」只读弹窗，内容为「检修信息：检修设备 重大检修风机 / 检修等级 重大 / 计划日期 2026-12-21 / 检修内容 更换风机轴承并做动平衡 / 审批说明 同意更换，已确认方案。」，弹窗内无任何 input/textarea/select 控件（只读），底部「关闭」。点「进度」打开「审批进度」，默认「流程节点」页签显示 bpmn 流程图与图例；切到「流转记录」可见四行：1 申请阶段 张三 提交、2 部门负责人审批 孙七 同意「同意。」、3 设备部审批 李四 同意「同意实施。」、4 抄送安环部 赵六 抄送；流转记录列名顺序与 web-05 一致。 | `5.2.1-赵六全部页签.png`、`5.2.1-查看只读.png`、`5.2.1-审批进度-流程节点.png`、`5.2.1-审批进度-流转记录.png`；并排对比：`并排-5.2.1-全部-vs-web-01.png`、`并排-5.2.1-查看-vs-web-03.png`、`并排-5.2.1-流程节点-vs-web-04.png`、`并排-5.2.1-流转记录-vs-web-05.png` |
| 5.2.2 集中页「+ 新增」的台账列表正确 | ✅ 张三点击「+ 新增」弹出「选择台账」弹窗；展开「台账」下拉，仅列出涉及审批、已发布且有新增权限的「设备检修申请」（LDG0004），未列出巡检点台账/隐患治理等非审批台账；无选项时显示「暂无可新增的审批台账」。 | `5.2.2-新增可选台账.png`；并排对比：`并排-5.2.2-新增台账-vs-web-01.png` |
| 5.2.3 `verify --full` 通过；antd lint 改动文件无 deprecated；控制台无运行时异常 | ✅ 最终 `verify --full` 退出码 0（见下）；`npx antd lint src/pages/lowcode-engine --format json` 共 3 条存量 deprecated，均在未改动的旧文件（`shell/LowcodeWrapper.tsx:59` Spin `tip`、`workbench/form-designer/properties/ConditionalDefaultsEditor.tsx:561` Alert `message`、`workbench/form-designer/properties/index.tsx:186` Collapse `expandIconPosition`），本任务改动/新建文件 0 条；走查日志仅有仓库既有 React Intl 菜单分组缺失翻译提示，无 JS 运行时异常；审批中「暂存」「处理中…」等按钮禁用态、输入校验、手写签字板均正常。 | — |

## verify --full 汇总输出（原文粘贴）

命令：`node scripts/lowcode/verify.mjs --full`（退出码 0）

```text
✅ TypeScript（本模块错误 0 个）

✅ Biome lint

✅ Jest 单元测试
Test Suites: 107 passed, 107 total
Tests:       715 passed, 715 total

✅ 生产构建（max build）

================ 汇总 ================
✅ TypeScript（本模块错误 0 个）
✅ Biome lint
✅ Jest 单元测试
✅ 生产构建（max build）

全部通过
```

`npx antd lint src/pages/lowcode-engine --format json` 摘要：`{"issues":3,"summary":{"total":3,"deprecated":3,"a11y":0,"usage":0,"performance":0}}`，3 条均为存量旧文件；本任务改动/新建文件 0 条 deprecated。

## 与规格的偏差（做了什么不同的决定、原因）

1. **新增两个规则文件**：为满足「规则写成纯函数」与可测试性，新增 `engine/rules/workflowParticipants.ts`（`workflowParticipants`）与 `engine/rules/workflowSystemFields.ts`（`ensureSystemFieldRecords`、`RESIDENT_SYSTEM_FIELD_KEYS`），均符合可改文件模式 `engine/rules/workflow*.ts`。
2. **`engine/constants.ts` 增补 `SERVICE_OPS` 两项**：契约 v2.1 新增 `listAddableWorkflowLedgers`、`getWorkflowRecordView`，而 `SERVICE_OPS` 的类型是 `Record<keyof LedgerService, string>`，不补键无法通过 TypeScript；新增标签「读取可新增审批台账」「读取流程审批记录详情」。该文件不在规格第 4 节列表，但为契约同步的编译必需。
3. **「查看」改为集中页内只读弹窗**：Q04 的「查看」原本跳转 `/lowcode-engine/ledger/:code/record/:recordId`，流程参与人（如赵六）没有台账菜单权限会被 `getRuntimeMeta` 拦截，无法满足 5.2.1「点查看只读打开」。因此在 `workflow-center/**` 新增 `RecordViewModal.tsx`，调用契约 v2.1 的 `getWorkflowRecordView` 并按 `FormRenderer mode="view"` 展示；运行时记录页的原有查看路径不变。
4. **`listNodeCandidates` 同步允许流程参与人**：参与人可看进度，进度节点的「可参与审批人员」也应可读；权限判断与 `getWorkflowDetail` 一致（数据范围内且有审批记录权限，或是流程参与人）。非参与人规则未被放宽。
5. **`listAddableWorkflowLedgers` 的「有新增权限」判定**：按 `canEnterLedger(terminal)` 且 `allowedOps(terminal)` 含 `add` 实现；这样与点击「确定」后打开 `getRuntimeMeta`/新增抽屉的权限链路一致（否则列表中的台账点开会失败）。
6. **迁移归属与幂等**：新增 `normalizeWorkflowV21State`，对 schemaVersion=5 的数据加载时以及旧版本升级完成后都执行：`os-wf-status` 若仍叫「流程状态」改为「流程状态（通用）」，并对每个台账草稿与所有正式版本快照调用 `ensureSystemFieldRecords`（`createdAt` 固定为 `2026-12-16 00:00:00`，保证两次迁移 JSON 完全一致）。`ensureSystemFieldRecords` 不修改入参、已有系统字段（即使改名/在画布上/停用）保持原样。
7. **既有测试按 v2.1 语义更新**（未删除、未跳过）：`workflow-q03-service.test.ts` 与 `workflow-v2-rules.test.ts` 中「APP 端无审批记录权限时 FORBIDDEN」改为使用非参与人记录 10034（发起人/参与人按 v2.1 不再受按钮权限限制）；`workflow-q03-service.test.ts` 中 `saveTaskDraft` 传入不可编辑字段由报 `VALIDATION` 改为成功且不写入；`migrations.test.ts` 的旧快照比对排除 v2.1 新增的五个常驻系统字段记录。
8. **`shared/workflow/docRow.ts` 未改动**：契约已正式包含 `ledgerCode`/`instanceId`/`taskId`，`workflow-center/index.tsx` 已直接读取契约字段；`docRow.ts` 仍被 `runtime/web/**` 引用（本任务不允许改 runtime），保留兼容读取函数。`workbench/workflow/index.tsx` 已删除 `createSeedPosts()` 回退，直接调用 `ledgerService.listPosts()`。

## PRD 之外自拟的文案

- 集中页只读查看弹窗：标题「{台账名称}详情」（如「设备检修申请详情」）、加载中「正在加载记录…」、失败「记录加载失败，请重新加载」/「重新加载」、底部按钮「关闭」。
- 服务权限错误文案：`getWorkflowRecordView` 非参与人且无权限时 `FORBIDDEN`，message「当前无权查看该记录」。
- 演示面板失败注入新增操作标签：「读取可新增审批台账」「读取流程审批记录详情」。
- 以上短句为本任务新增界面/接口的最小自拟文案，未改动任何既有 PRD 文案。

## 待 Claude 确认

1. **`engine/constants.ts` 的 `SERVICE_OPS` 补充**：因契约 v2.1 新增两个服务方法，为通过类型检查补了两个中文标签（见「与规格的偏差」第 2 条），请确认是否接受该文件改动，或由后续任务统一维护。
2. **迁移快照补常驻系统字段与旧测试断言**：v2.1 要求所有历史台账快照都补齐五个常驻系统字段，因此 `migrations.test.ts` 对 v2 夹具「原有快照内容未变」的断言改为排除这五个常驻字段后再比对；另外旧测试中「发起人/参与人仍受按钮权限限制」的断言已按 Q1～Q3 评审的参与人规则更新为用非参与人记录验证。
3. **流程参与人在 `getWorkflowDetail` / `getWorkflowRecordView` / `listNodeCandidates` 的权限**：按契约 v2.1「不受数据范围和按钮权限限制」直接放行参与人的只读访问；若 APP 端与 Web 端需要区分更细的只读限制，请确认。
4. **`listAddableWorkflowLedgers` 是否要求菜单可进入**：当前要求「可进入台账菜单 + 有新增按钮权限」，以便集中页选择后可正常打开新增抽屉；如业务口径只要求按钮权限（不要求菜单授权），请告知后可放宽。

## 参考的现有代码（E:\HSE 只读参考）

按 `src/pages/lowcode-engine/AGENTS.md` 的只读要求查阅，未修改、未复制依赖或接口地址：

- `E:\HSE\welleyao-hse-web\src\bpmnhdt\panel\ParticipantPanel.vue`：节点属性面板的 `id`/`name` 必填校验规则（`required: true`）；据此确认「所有节点名称必填」的交互来源，本 demo 扩展为开始、审批、条件、抄送、结束全部节点并定位到节点 id。
- `E:\HSE\welleyao-hse-web\src\components\Process\submitVerify.vue`：审批时抄送对象 `wfCopyList` / `selectCopyUserList` / `selectCopyUserIds` 的采集与提交写法；据此确认抄送对象应记录在审批动作/抄送动作 `ccUserIds` 中，并纳入流程参与人。
- `E:\HSE\welleyao-hse-web\src\views\workflow\task\taskCopyList.vue`：被抄送任务列表仅提供「查看」操作、列包含办理人/流程状态；据此确认被抄送人的集中页操作应为只读「查看 + 进度」，并进入「全部」页签。
- `E:\HSE\welleyao-hse-plus\welleyao-modules\welleyao-workflow\src\main\java\com\welleyao\workflow\service\impl\ActTaskServiceImpl.java`：审批完成时写入 `TaskStatusEnum.COPY` 的「抄送」评论，以及 `ParticipantVo.candidate` 的候选人概念；据此对齐 `WorkflowAction.action='cc'`、`ccUserIds` 与参与人/待办办理人的数据语义。
- `E:\HSE\welleyao-hse-web\src\bpmnhdt\panel\` 目录清单（`TaskPanel.vue`、`StartEndPanel.vue`、`SequenceFlowPanel.vue` 等）与 `E:\HSE\welleyao-hse-plus\welleyao-modules\welleyao-workflow\src\main\java\com\welleyao\workflow\service\impl` 目录清单：用于确认现有流程节点属性、审批记录与流程服务文件位置。

## 提交列表

- `87371ea8` feat(lowcode): 流程参与人与契约 v2.1 落地（FX7）
- 本报告：docs(lowcode): 补充 FX7 执行报告（FX7）
