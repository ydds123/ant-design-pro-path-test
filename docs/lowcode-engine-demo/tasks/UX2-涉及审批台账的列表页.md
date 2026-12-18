# UX2 涉及审批的台账：列表页切换为页签式审批列表（Web + APP）

> 单任务。执行流程：`docs/lowcode-engine-demo/WORKER.md`。工作区名 `lowcode-UX2`，报告 `reports/UX2.md`。
> 基于已合并 FX11 的 `feat/lowcode-engine`。先读：
> - 用户的两张图：`mockups/workflow-v2/web-01-流程审批列表.png`、`app-01-任务列表.png`；
> - `src/pages/lowcode-engine/DESIGN.md`、`AGENTS.md`。
>
> **用户 2026-12-17 纠正**：这两张图表达的是「台账开了『涉及审批』后，**它自己的列表页**就明显变成这个样子（列表样式和操作都变）」，不是另做一个跨台账页面。此前把它理解成了跨台账的集中页，集中页保留，作为跨台账的汇总入口。
>
> 契约 v2.4（只改 `contracts/service.ts`）：`WorkflowDocQuery` 增加 `ledgerId`、`filters`、`category`、`sort`；`WorkflowDocRow` 增加 `record`；`listWorkflowDocFilters` 增加 `ledgerId`。本任务原样同步到 `engine/serviceContract.ts`。

## 0. 用户确认的结构

```
台账列表页
 ├─ 未涉及审批：保持现状，一行都不改
 └─ 涉及审批：换成审批列表
     ├─ 页签：我的暂存 / 我发起的 / 我的待办 / 我的已办 / 全部（带数量，默认「我的待办」，只看本台账）
     ├─ 筛选：台账配置的筛选项 + 流程筛选（当前节点、流程状态、发起人）
     ├─ 工具栏：新增；批量操作只在「我的暂存」里保留批量删除
     ├─ 表格列：台账配置的业务列 + 固定流程列（当前节点、流程状态（圆点+标签）、发起人、发起时间、更新时间）
     │          不加「单据名称」列（单据取值已经去掉，单据名称都会是台账名）
     └─ 行操作：按页签和权限（服务端算好的 WorkflowDocRow.ops）
APP 台账页（涉及审批）
 ├─ 顶部页签：同上，带数量；右上角「筛选」
 ├─ 卡片：标题 + 当前节点标签（蓝）+ 流程状态标签（状态色）+ 台账配置的卡片字段
 └─ 右下角悬浮「+」新增
跨台账集中页（Web「流程审批」、APP「待办」）：保留，和台账内审批列表共用同一套组件
```

## 1. 服务端（`engine/service/workflowDocs.ts`）

- `listWorkflowDocs` 传了 `ledgerId` 时：
  - 只取这个台账；
  - 页签范围、参与人规则、`ops` 的计算和集中页一模一样，不要另写一份；
  - 在此基础上叠加台账筛选 `filters` 和分类树 `category`。复用 `listRecords` 已有的筛选和分类纯函数，先 `git grep` 找到它们，再写进报告第一节；
  - `sort` 也复用 `listRecords` 的排序；
  - 每行带上 `record`；
  - `tabCounts` 也按本台账、加上台账筛选来算。
- `listWorkflowDocFilters(terminal, ledgerId)`：只返回本台账的发起人、节点名称、状态候选。状态候选取本台账菜单配置选的状态字典。
- 不传 `ledgerId` 时，行为和返回内容跟现在完全一致，集中页的现有测试不能改。

## 2. 共用组件（从 `workflow-center/index.tsx` 拆出）

- 拆出 `shared/workflowList/`，至少包括：
  - `WorkflowTabs`：页签和数量；
  - `WorkflowFilters`：流程筛选三项；
  - `workflowColumns(...)`：固定流程列，流程状态用圆点加标签；
  - `WorkflowRowActions`：按 `ops` 渲染操作，打开审批弹窗、进度、撤回确认、删除确认，沿用集中页现有的实现。
- 集中页改成用这些组件拼出来，外观和行为不变。集中页测试照常通过。

## 3. Web 台账页（`runtime/web/LedgerPage.tsx`）

- 根据当前正式版菜单配置的「是否涉及审批」分两种渲染：
  - **否**：现在的代码路径，一行都不改；
  - **是**：新的审批列表视图。建议拆成 `runtime/web/ApprovalLedgerView.tsx`，`LedgerPage` 只负责分流。
- 审批列表视图，从上到下：
  1. **筛选区**：先放台账配置的筛选项，用现有渲染；后面接流程筛选三项：当前节点、流程状态、发起人。「查询 / 重置」沿用现有样式。
  2. **页签**：放在表格卡片顶部，和图 web-01 的「列表数据」区一样。默认「我的待办」，切换页签时页码回到 1。
  3. **工具栏**：「新增」按新增权限显示。只在「我的暂存」页签显示行勾选和「批量删除」，沿用现有的批量删除实现；其他批量操作（批量编辑等）在审批列表里一律不显示。
  4. **表格**：
     - 先是台账配置的业务列，渲染、列宽、固定列沿用现有表格；
     - 接着是固定流程列：当前节点、流程状态、发起人、发起时间、更新时间；
     - 最后是操作列；
     - 原来的「待我审批」开关去掉，由页签代替；
     - 业务列里如果已有「状态」列（`sys:status`），就不再重复加「流程状态」列，只用业务列那一个，写进报告。
  5. **分类树**：台账配置了分类树的话照旧显示在左侧，作用于当前页签。
- 空态按页签显示，沿用集中页已有的空态文案。

## 4. APP 台账页（`runtime/app/AppLedgerPage.tsx`）

- 涉及审批时：
  - 顶部是页签，带数量（图 app-01）。页签可以横向滚动，默认「我的待办」；
  - 右上角「筛选」打开筛选抽屉，抽屉里是台账筛选项加流程筛选三项。复用 `AppWorkflowFilterDrawer` 和现有的台账筛选抽屉，不要再写一个；
  - 卡片：
    - 第一行是标题，取台账配置的卡片标题；
    - 右侧两个标签：当前节点（蓝）、流程状态（按状态色）；
    - 下面是台账配置的卡片字段；
    - 点卡片进详情，详情底部的操作按 `ops` 显示；
  - 右下角悬浮「+」新增，按新增权限显示。
- 未涉及审批：保持现状。
- APP「待办」页（`AppTodoPage.tsx`）保留，作为跨台账汇总；卡片样式和台账页的审批卡片统一，共用一个卡片组件。

## 5. 测试

- 服务端：
  - `ledgerId` 限定；
  - 台账筛选叠加流程筛选；
  - 分类加页签；
  - `tabCounts` 按台账计算；
  - 不传 `ledgerId` 时和旧结果一致（快照对比）。
- 组件：
  - 是否涉及审批两种渲染的分流；
  - 默认在「我的待办」页签；
  - 只有「我的暂存」有勾选和批量删除；
  - 已有 `sys:status` 列时不重复显示流程状态列；
  - APP 卡片上的两个标签。

## 可改文件

- `engine/serviceContract.ts`：照契约同步；
- `engine/service/workflowDocs.ts`、`engine/rules/`；
- `shared/workflowList/`（新建）、`workflow-center/`；
- `runtime/web/LedgerPage.tsx`、`runtime/web/ApprovalLedgerView.tsx`（新建）、`runtime/web/ledger.css`；
- `runtime/app/AppLedgerPage.tsx`、`runtime/app/AppTodoPage.tsx`、`runtime/app/AppWorkflowFilterDrawer.tsx`、`runtime/app/AppFilterDrawer.tsx`、`runtime/app/app.css`；
- 对应的测试文件。

不改 `contracts/types.ts`，不新增依赖。

## 界面验收（📸 必截图，和用户的两张图并排放进报告）

1. 📸 Web：「隐患治理（验证）」台账页（先导入 `fixtures/hazard-verify.json`），默认在「我的待办」。切到 5 个页签，各截一张，数量和集中页里同一台账的数据一致。
2. 📸 Web：台账筛选（隐患等级）加流程筛选（流程状态 = 整改中）组合查询，再重置。
3. 📸 Web：「我的暂存」有勾选和批量删除；「我的待办」没有勾选，行上有审批、进度；从行上审批一条，它从「我的待办」移到「我的已办」。
4. 📸 Web：未涉及审批的台账（任选一个种子台账）列表和改动前一样，把改动前后的截图对比放进报告。
5. 📸 APP：隐患台账页的页签、卡片上的两个标签、筛选抽屉、悬浮「+」；未涉及审批的台账 APP 页不变。
6. 📸 集中页（Web「流程审批」、APP「待办」）和改动前一样。

## 验收

- `verify --full` 通过；界面约定检查没有新违规。
- 报告最后写「待 Claude 确认」。
