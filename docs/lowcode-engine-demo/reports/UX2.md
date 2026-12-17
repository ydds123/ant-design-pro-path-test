# UX2 报告

分支：`ydds123/lowcode-UX2`

## 完成情况

### 服务端复用的 listRecords 筛选/分类/排序纯函数（报告第一节）

先 `git grep -n "matchFilter\|compareRecords\|matchCategory\|resolveCategoryNodes\|effectiveCountScope" -- src/pages/lowcode-engine/engine` 找到并确认 `runtime.ts` 的 `queryRecords` 已在使用：

- 筛选匹配：`src/pages/lowcode-engine/engine/rules/recordQuery.ts` 的 `matchFilter(record, refKey, value, form)`，语义与 `RecordQuery.filters` 相同；`listWorkflowDocs`（`ledgerId` 有值时）逐条对 `query.filters` 调用它。
- 分类树：`src/pages/lowcode-engine/engine/rules/category.ts` 的 `resolveCategoryNodes(snapshot, optionSources)`、`effectiveCountScope(config, resolved.hierarchical)`、`matchCategory(record, selection, resolved, scope)`，与 `runtime.ts` 的 `categoryScope` / `queryRecords` 相同（`category` 不传视为 `'all'`；未知节点按 `'all'` 处理）。
- 排序：`src/pages/lowcode-engine/engine/rules/recordQuery.ts` 的 `compareRecords(left, right, sort, form)`，与 `runtime.ts` 的 `queryRecords` 排序相同；集中页不传 `sort` 时仍沿用原 `updatedAt` 倒序。
- `listWorkflowDocs` 传 `ledgerId` 时只取本台账候选；页签范围、参与人、`ops` 仍走原 `buildCandidates` 与 `docOps`，没有另写一套；台账筛选与分类同时作用于列表行和 `tabCounts`；每行附带 `record`。不传 `ledgerId` 时逻辑保持原样（行对象不带 `record`），集中页测试与快照对比通过。
- `listWorkflowDocFilters(terminal, ledgerId)`：传 `ledgerId` 时只返回本台账的发起人、节点名称；状态候选取本台账菜单配置的 `workflow.statusSourceId` 状态字典（enabled 且 selectable 的项，按字典顺序）。
- 契约 v2.4 同步到 `src/pages/lowcode-engine/engine/serviceContract.ts`（`WorkflowDocQuery.ledgerId/filters/category/sort`、`WorkflowDocRow.record`、`listWorkflowDocFilters(terminal, ledgerId?)`），未改 `contracts/types.ts`、未新增依赖。

### 共用组件与页面分流

- 新建 `shared/workflowList/`：`WorkflowTabs`（Web 括号计数 / APP 圆角角标两种样式）、`WorkflowFilters`（当前节点、流程状态、发起人，集中页额外带关键词）、`workflowColumns(...)`（流程状态用圆点+标签，集中页保留所属部门/区域列，台账列表隐藏重复状态列）、`WorkflowRowActions`（按 `row.ops` 渲染，内置审批弹窗、进度、撤回确认、删除确认，沿用集中页实现）、`WorkflowDocCard`（APP 审批卡片，当前节点蓝标签 + 流程状态标签），以及 `tabs.ts`、`statusInfo.ts` 纯函数。
- 集中页 `workflow-center/index.tsx` 改用上述组件拼装；`query.ts` 改为重新导出共享的 `WORKFLOW_TABS`/`formatCount`/`resolveRowStatus`；集中页外观与行为不变，原有测试通过。
- Web：`LedgerPage.tsx` 在读取 `getRuntimeMeta` 后按 `isApprovalInvolved(snapshot)` 分流；未涉及审批继续走原 `StandardLedgerPage`（原列表代码路径保留）；涉及审批渲染新建 `runtime/web/ApprovalLedgerView.tsx`：
  - 台账配置筛选项 + 流程筛选三项（当前节点、流程状态、发起人），「查询 / 重置」沿用台账筛选区样式；筛选值校验、展开更多沿用现有实现；
  - 列表卡片顶部 `WorkflowTabs`，默认「我的待办」，切页签页码回 1；
  - 工具栏「新增」按 `allowedOps` 显示；仅「我的暂存」显示行勾选和「批量删除」，其他批量入口不显示；
  - 列为台账业务列（渲染、列宽、首列固定、时间列排序、数据版本说明沿用现有实现）+ 固定流程列（当前节点、流程状态、发起人、发起时间、更新时间）+ 操作列；业务列已有 `sys:status` 时不再重复加「流程状态」列（种子 LDG0004 与 fixture LDG0006 均有 `sys:status`，报告与截图中不再出现重复的「流程状态」列）；操作列用 `WorkflowRowActions` 按 `row.ops` 渲染；
  - 去掉原「待我审批」开关；分类树配置存在时照旧显示在左侧并作用于当前页签；空态沿用集中页文案。
- APP：`AppLedgerPage.tsx` 同样在读取元信息后分流；未涉及审批继续走原卡片台账页（保留原筛选抽屉、批量、详情行为）；
  - 涉及审批页 `AppApprovalLedgerPage`：顶部 `WorkflowTabs`（带数量、可横向滚动、默认「我的待办」）、右上「筛选」打开合并抽屉、卡片第一行标题取台账配置卡片标题、右侧当前节点（蓝）+ 流程状态（状态色）、下方按台账 APP 列配置展示字段（LDG0006 未配置副标题列，沿用原回退规则显示单据编号/发起人/所属部门/更新时间）、点卡片进详情、右下角悬浮「+」按新增权限显示；
  - 筛选抽屉复用 `AppWorkflowFilterDrawer` 并内嵌从 `AppFilterDrawer.tsx` 抽出的 `AppLedgerFilterSection`（台账筛选项 + 分类树），台账审批模式下不再显示「单据名称/编号」关键词，保留流程筛选三项；
  - `AppTodoPage.tsx` 的跨台账任务列表保留，页签改用 `WorkflowTabs`、卡片改用共享 `WorkflowDocCard`，与台账审批卡片样式统一。

### 自动验收（测试文件与用例名）

| 验收项 | 结论 | 测试文件与用例 |
|---|---|---|
| 服务端 `ledgerId` 限定、每行带 `record`、`tabCounts` 按台账计算 | ✅ | `engine/rules/__tests__/ux2-workflow-ledger.test.ts` ›「传 ledgerId 只返回本台账记录、每行带 record，tabCounts 按本台账计算」 |
| 台账筛选叠加流程筛选（不传 `ledgerId` 不生效） | ✅ | `ux2-workflow-ledger.test.ts` ›「台账筛选叠加流程筛选，且不传 ledgerId 时不生效」 |
| 分类树叠加页签（行与 tabCounts 都只统计当前分类） | ✅ | `ux2-workflow-ledger.test.ts` ›「分类树叠加页签：行与 tabCounts 都只统计当前分类」 |
| `sort` 复用记录排序 | ✅ | `ux2-workflow-ledger.test.ts` ›「sort 复用记录排序规则（台账业务日期列升降序）」 |
| `listWorkflowDocFilters(terminal, ledgerId)` 只返回本台账候选、状态取本台账字典 | ✅ | `ux2-workflow-ledger.test.ts` ›「listWorkflowDocFilters 传 ledgerId 只返回本台账候选，状态取本台账状态字典」 |
| 不传 `ledgerId` 时与旧结果一致（快照对比） | ✅ | `ux2-workflow-ledger.test.ts` ›「不传 ledgerId 时与旧结果一致（集中页快照对比，行不带 record）」；快照 `__snapshots__/ux2-workflow-ledger.test.ts.snap` |
| 纯函数查询参数与卡片模型 | ✅ | `ux2-workflow-ledger.test.ts` ›「buildWorkflowLedgerQuery 传递台账、筛选、分类、排序与流程筛选」「buildWorkflowCardModel 标题取台账配置卡片标题，字段取 APP 列前 4 列」 |
| 是否涉及审批两种渲染的分流（Web、APP） | ✅ | `runtime/web/__tests__/ApprovalLedgerView.test.tsx` ›「LedgerPage 按正式版「是否涉及审批」分流：是渲染审批列表，否保持原台账列表」；`runtime/app/__tests__/AppLedgerPage.test.tsx` ›「未涉及审批：保持原卡片台账页，不显示审批页签」/「涉及审批：默认我的待办页签…」 |
| 默认在「我的待办」页签 | ✅ | `ApprovalLedgerView.test.tsx` ›「默认「我的待办」；切换页签重新查询并将页码回到 1」；`AppLedgerPage.test.tsx` ›「涉及审批：默认我的待办页签…」 |
| 只有「我的暂存」有勾选和批量删除 | ✅ | `ApprovalLedgerView.test.tsx` ›「只有「我的暂存」有行勾选和批量删除；「我的待办」行上有审批与进度」 |
| 已有 `sys:status` 列时不重复显示流程状态列 | ✅ | `ApprovalLedgerView.test.tsx` ›「业务列已有 sys:status 时不重复显示流程状态列；没有时补流程状态列」 |
| APP 卡片上的两个标签 | ✅ | `AppLedgerPage.test.tsx` ›「涉及审批：默认我的待办页签，卡片带当前节点（蓝）与流程状态两个标签，右上筛选、右下新增」 |
| APP 合并筛选抽屉 | ✅ | `AppLedgerPage.test.tsx` ›「涉及审批：筛选抽屉合并台账筛选项与流程筛选三项」 |
| 现有集中页 / APP 待办 / APP 筛选等测试不回归 | ✅ | `workflow-center/__tests__`、`runtime/app/__tests__/AppTodoPage.test.tsx`、`appWorkflow.test.ts`、`appWorkflowQ05.test.ts` 等全部通过；全量 Jest 137 suites / 877 tests 通过 |

### 界面验收（Orca 内置浏览器）

| 验收项 | 结论与证据 | 截图 |
|---|---|---|
| 1. 📸 Web LDG0006 默认「我的待办」，5 个页签各一张，数量与集中页一致 | ✅ 导入 `fixtures/hazard-verify.json` 后打开 `/lowcode-engine/ledger/LDG0006`；默认选中「我的待办 (1)」，五个页签数量为 我的暂存 0 / 我发起的 0 / 我的待办 1 / 我的已办 12 / 全部 13；服务端测试核对各页签 `total === tabCounts[tab]`，集中页跨台账 `all` 计数大于单台账；LDG0006 业务列自带 `sys:status`，因此表头为业务列 +「状态」+ 固定流程列（当前节点、发起人、发起时间、更新时间），不重复「流程状态」列 | `UX2/after/01-web-LDG0006-1-我的待办.png`、`UX2/after/01-web-LDG0006-我的暂存.png`、`UX2/after/01-web-LDG0006-我发起的.png`、`UX2/after/01-web-LDG0006-我的已办.png`、`UX2/after/01-web-LDG0006-全部.png`、`UX2/after/01-web-LDG0006-全部-右侧固定流程列.png` |
| 2. 📸 Web 台账筛选（隐患等级）+ 流程筛选（流程状态=整改中）组合查询，再重置 | ✅ 全部分页先有 13 条；fixture 原本无「整改中」记录，为验证组合查询先在 LDG0006 以赵六同意 W8（状态进入整改中）。选择「隐患等级=一般隐患」「流程状态=整改中」点查询后只剩 W8 1 条，页签同步按台账筛选变为 我的已办 11 / 全部 11；点「重置」后筛选项清空、恢复 13 条（我的待办 1 / 我的已办 12 / 全部 13） | `UX2/after/02-web-LDG0006-组合查询-一般隐患+整改中.png`、`UX2/after/02-web-LDG0006-重置后.png` |
| 3. 📸 Web 「我的暂存」有勾选和批量删除；「我的待办」没有勾选、行上有审批、进度；行上审批后从「我的待办」移到「我的已办」 | ✅ 切换到孙七打开 LDG0004：我的待办 2 条，无复选框、无「批量删除」，行上有「查看 / 审批 / 进度」；新增并暂存「验收草稿设备」（记录 10252）后切到我的暂存：出现行复选框、表头全选与「批量删除」，勾选后按钮可用并显示「已选 1 条」；回到我的待办点 3号装车泵「审批 → 审批 → 确认（同意。）」后：我的待办 2→1（3号装车泵消失）、我的已办 2→3，我的已办中 3号装车泵状态为「已通过」 | `UX2/after/03-web-LDG0004-我的待办-无勾选.png`、`UX2/after/03-web-LDG0004-我的暂存-勾选与批量删除.png`、`UX2/after/03-web-LDG0004-审批后-我的待办.png`、`UX2/after/03-web-LDG0004-审批后-我的已办.png` |
| 4. 📸 Web 未涉及审批台账列表与改动前一样（改动前后对比） | ✅ 任选种子台账 LDG0001（巡检点台账）：改动前与改动后均为左侧分类树 + 4 个筛选项 + 展开更多 + 查询/重置 + 新增/表单批量操作 + 7 列列表 + 共 25 条分页；截图逐项一致 | 改动前 `UX2/before/01-未涉及审批台账-LDG0001.png`；改动后 `UX2/after/04-web-未涉及审批台账-LDG0001-改动后.png` |
| 5. 📸 APP 隐患台账页页签、卡片两个标签、筛选抽屉、悬浮「+」；未涉及审批台账 APP 页不变 | ✅ `/lowcode-engine/app/ledger/LDG0006`：顶部页签角标 我的暂存 0 / 我发起的 0 / 我的待办 1 / 我的已办 12 / 全部 13（默认我的待办，横向滚动样式沿用 `.lc-app-workflow-tabs`）；卡片标题「W8 即查即改 测试隐患」，右上当前节点蓝标签「整改中」+ 流程状态标签「整改中」，下方回退字段单据编号/发起人/所属部门/更新时间；右上「筛选」抽屉显示台账筛选项（隐患等级/隐患类型/治理类型/状态）与流程筛选三项（发起人/当前节点/流程状态），底部重置/取消/确定；右下悬浮「+」。LDG0001 APP 页改动前后一致 | 改动前 APP 未涉及审批 `UX2/before/04-APP未涉及审批台账-LDG0001.png`；改动后 `UX2/after/05-app-LDG0006-页签与卡片.png`、`UX2/after/05-app-LDG0006-筛选抽屉.png`、`UX2/after/05-app-未涉及审批台账-LDG0001-改动后.png` |
| 6. 📸 集中页（Web 流程审批、APP 待办）和改动前一样 | ✅ Web 集中页 `/lowcode-engine/workflow`：查询区（单据名称/编号、发起人、当前节点、流程状态）+ 列表数据标题 + 五页签 + 新增 + 单据名称/发起人/所属部门区域/当前节点/流程状态/发起时间/更新时间/操作列，与改动前结构一致；APP 待办 `/lowcode-engine/app/workflow/todo`：任务列表标题 + 筛选 + 五页签角标 + 共享卡片 + 悬浮「+」；两页均与改动前截图对照结构/样式一致（仅演示数据随走查状态变化） | 改动前 `UX2/before/02-集中页-Web流程审批.png`、`UX2/before/03-集中页-APP待办.png`；改动后 `UX2/after/06-web-集中页-流程审批-改动后.png`、`UX2/after/06-app-集中页-待办-改动后.png` |

#### 与用户两张附图并排对照

| 用户附图 | 改动后实现截图 |
|---|---|
| ![web-01 流程审批列表](../mockups/workflow-v2/web-01-流程审批列表.png) | ![LDG0006 全部](../UX2/after/01-web-LDG0006-全部.png) |
| ![app-01 任务列表](../mockups/workflow-v2/app-01-任务列表.png) | ![APP LDG0006](../UX2/after/05-app-LDG0006-页签与卡片.png) |

#### 改动前后对比

| 项目 | 改动前 | 改动后 |
|---|---|---|
| Web 未涉及审批台账 LDG0001 | ![before](../UX2/before/01-未涉及审批台账-LDG0001.png) | ![after](../UX2/after/04-web-未涉及审批台账-LDG0001-改动后.png) |
| APP 未涉及审批台账 LDG0001 | ![before](../UX2/before/04-APP未涉及审批台账-LDG0001.png) | ![after](../UX2/after/05-app-未涉及审批台账-LDG0001-改动后.png) |
| Web 流程审批集中页 | ![before](../UX2/before/02-集中页-Web流程审批.png) | ![after](../UX2/after/06-web-集中页-流程审批-改动后.png) |
| APP 待办集中页 | ![before](../UX2/before/03-集中页-APP待办.png) | ![after](../UX2/after/06-app-集中页-待办-改动后.png) |

## verify --full 汇总输出（原文粘贴）

```text
✅ TypeScript（本模块错误 0 个）

✅ Biome lint

⚠️ 界面约定检查
界面约定检查：raw-color 354，modal-width 8，drawer-web 1（含基线）
没有超出基线的新违规

✅ Jest 单元测试
Test Suites: 137 passed, 137 total
Tests:       877 passed, 877 total

✅ 生产构建（max build）

================ 汇总 ================
✅ TypeScript（本模块错误 0 个）
✅ Biome lint
✅ Jest 单元测试
✅ 生产构建（max build）

全部通过
```

### antd lint 摘要

`npx antd lint src/pages/lowcode-engine --format json`：

- `summary: { total: 2, deprecated: 2, a11y: 0, usage: 0, performance: 0 }`
- 2 条均为存量文件、非本任务改动/新建文件：`shell/LowcodeWrapper.tsx:59`（Spin `tip`）、`workbench/form-designer/properties/index.tsx:186`（Collapse `expandIconPosition`）。本任务改动或新建文件 deprecated 0 条。

## 与规格的偏差

1. **`engine/service/workflow.ts` 两行转发**：规格「可改文件」未列出该文件，但 `listWorkflowDocFilters` 契约新增 `ledgerId?`，`workflow.ts` 的 `run()` 包装层需要把第二参数透传给 `listWorkflowDocFiltersImpl`，否则页面传入的 `ledgerId` 会丢失；本次只改了该方法一行签名与一行调用。
2. **批量删除**：规格写「沿用现有的批量删除实现」，但 `git grep "批量删除" -- src/pages/lowcode-engine` 仅找到既有报告/任务文档，当前代码里只有「表单批量操作」（批量修改），没有现成的批量删除实现。本次在 `ApprovalLedgerView` 的「我的暂存」页签按现有删除确认风格实现了批量删除：勾选行后点「批量删除」，确认框确认后逐条调用 `ledgerService.deleteRecord`（未改 `service/batch.ts` 与契约）；确认文案为自拟，见下一节。
3. **分类树作用于 `tabCounts`**：规格写「`tabCounts` 也按本台账、加上台账筛选来算」，本次把 `filters` 与 `category` 都作为本台账筛选条件计入页签计数（选择分类后页签数量随分类变化，切页签仍按该分类过滤），与列表语义一致。若希望页签计数忽略分类，请确认。
4. **验收 2 的「整改中」数据准备**：`fixtures/hazard-verify.json` 初始没有「整改中」状态的记录；为验证组合查询，走查时先在 LDG0006 以赵六同意 W8（记录 10246），使其由待分配进入整改中；验收 1 的五张页签截图在审批前截取（0/0/1/12/13），验收 2 截图在审批后（组合查询 1 条，重置 13 条）。
5. **验收 3 的台账选择**：LDG0006 只有 W8 一条待办，而 W8 的下一节点「整改中」办理人仍是赵六本人，审批后不会离开「我的待办」；因此验收 3 改用同样涉及审批的 LDG0004（设备检修申请）并以孙七身份验证：新建暂存草稿展示勾选/批量删除，审批 10028「3号装车泵」后从我的待办（2→1）移到我的已办（2→3）。
6. **`AppRecordDetail.tsx` 未改**：规格「APP 台账页…详情底部操作按 ops 显示」所指详情页不在本任务可改文件清单中；现有 `AppRecordDetail` 已通过 `appDetailOps`/`visibleRecordOps` 按流程阶段与权限计算底部操作，本次未改该文件。卡片点击进入该详情页。
7. **APP 台账审批页未加批量**：规格 APP 审批页只列页签、筛选、卡片、悬浮新增，未提批量；本次审批页不显示批量入口，未涉及审批页保持原批量能力。
8. **新增共享文件**：`shared/workflowList/` 下除要求的 `WorkflowTabs`、`WorkflowFilters`、`workflowColumns`、`WorkflowRowActions` 外，按 APP 卡片统一样式需要新增 `WorkflowDocCard`，并新增 `tabs.ts`、`statusInfo.ts` 纯函数与 `engine/rules/workflowCard.ts`、`workflowLedgerQuery.ts` 纯函数；`runtime/web/ApprovalLedgerView.tsx` 为新建文件。

## PRD 之外自拟的文案

- Web 审批列表批量删除确认框：标题「批量删除」，正文「确定删除选中的 N 条记录？删除后，本记录及其明细将退出业务查询。」，确认按钮「删除」，成功提示复用「删除成功」。
- Web 审批列表工具栏已选计数：「已选 N 条」。
- APP 审批台账加载/失败文案：「正在加载列表…」「列表加载失败，请重新加载」「重新加载」；空态按页签/筛选复用集中页文案（「未找到符合条件的单据，可调整筛选条件或重置后重试」「暂无待办任务」「暂无已办任务」「当前页签暂无单据」）；「没有更多了」沿用 APP 待办已有文案。
- Web 审批列表空态复用集中页已有文案（「未找到符合条件的单据，可调整筛选条件或重置后重试」「当前页签暂无单据」）；列表加载失败复用「列表加载失败，请重新查询」「重新查询」。

## 参考的现有代码

未参考（本次只复用本仓库已有的集中页审批组件、台账筛选/分类渲染与现有系统字典/审批弹窗实现，未查阅 `E:\HSE` 下现有系统代码）。

## 提交列表

- `d7cfd6cc` feat(lowcode): 涉及审批台账列表切换为页签式审批列表（UX2）
- 本报告与 `reports/UX2/` 截图对比图：docs(lowcode): 补写 UX2 报告与界面验收截图（UX2）

## 待 Claude 确认

1. `engine/service/workflow.ts` 的 `listWorkflowDocFilters` 两行参数透传超出了「可改文件」逐项列举，但为契约 v2.4 在页面生效所必需，请确认是否接受。
2. 仓库中未找到现成的批量删除实现，本次在 `ApprovalLedgerView` 按现有删除确认风格实现「我的暂存」勾选 + 批量删除（见偏差 2），请确认该实现与自拟确认文案是否接受。
3. `tabCounts` 是否需要把分类树选择计入（当前已计入），以及组合查询/重置时页签数量随之变化是否符合预期（见偏差 3）。
4. 验收 2 预置数据（先同意 W8 产生「整改中」记录）与验收 3 改用 LDG0004（见偏差 4、5）是否可接受。
5. `AppRecordDetail.tsx` 未改（见偏差 6）；如要求详情底部操作严格基于 `WorkflowDocRow.ops`（含参与人只读、跨页签权限差异），需要把该文件纳入可改范围后再改。
6. APP LDG0006 卡片下方按既有回退规则显示「单据编号 / 发起人 / 所属部门 / 更新时间」（该台账未配置 APP 副标题列）；是否需要在 fixture/种子中补配 APP 列，请确认。
