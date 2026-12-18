# UX7 报告

分支：`ydds123/lowcode-UX7`（工作区 `lowcode-UX7`）
日期：2026-12-18

## 完成情况（逐条对应验收清单：✅ / ⚠️ 部分 / ❌ 未做 + 一句证据）

- ✅ **新增、编辑、查看改为居中浮窗（Modal）**：`runtime/web/RecordFormDrawer.tsx` 改名为 `runtime/web/RecordFormModal.tsx`，容器由 `Drawer` 改为 `Modal`，宽度 `min(1080px, 92vw)`，内容区 `styles.body` 限高 `60vh` 可滚动，底部按钮栏在 `footer` 固定；新增/编辑/查看共用同一容器与底部栏（查看底部仅「关闭」，有编辑权限时再显示「编辑」）。旧 `RecordFormDrawer.tsx` 因非本任务独占文件仍引用旧路径，保留为转发文件（详见「待 Claude 确认」）。
- ✅ **纯台账详情精简并改为浮窗**：`shared/detail/useRecordDetailOps.ts` 仅在涉及审批时读取流程数据；`shared/detail/RecordDetailView.tsx` 对纯台账不渲染状态栏（状态 / 当前节点 / 当前办理人）和任何流程入口（含「进度」「审批记录」），只有只读表单；详情走同一个 `RecordFormModal` 查看浮窗。
- ✅ **台账+审批流详情保持流程信息，仅换容器**：审批台账的查看浮窗保留状态栏、待生效操作标签与流程按钮（提交 / 审批 / 进度 / 撤回），只把页面容器换成居中浮窗；编辑权限改由底部栏「编辑」承接。
- ✅ **RecordPage 独立页路由保留，内容样式与浮窗一致**：`runtime/web/RecordPage.tsx` 保留路由与加载中 / 已删除 / 失败重试三态，页面内容直接渲染同一 `RecordFormModal mode="view"`，从集中页或外部入口跳转进来看到的浮窗内容、状态栏精简规则与列表一致；关闭返回台账列表。
- ✅ **界面约定检查**：`drawer-web` 由 1 降为 0（`shared/detail/DetailTableDrawer.tsx` 同步由 `Drawer` 改为 `Modal`，文件名因外部引用未改），无新增 `raw-color` / `modal-width` / `drawer-web` 违规。
- ✅ **测试**：新增/更新 `runtime/web/__tests__/RecordFormModal.test.tsx`（浮窗渲染与底部按钮栏切换、纯台账不显示流程信息、台账+审批流仍显示流程信息）与 `shared/detail/__tests__/DetailTableDrawer.test.tsx`（APP 容器改为 Modal）。
- ✅ **`npx antd lint src/pages/lowcode-engine --format json`**：退出码 0，仅 2 条既有文件告警，本任务改动/新建文件 0 条（详见下方摘要）。

### 自动验收（对应的测试文件与用例名）

- `src/pages/lowcode-engine/runtime/web/__tests__/RecordFormModal.test.tsx`
  - `浮窗容器与底部按钮栏（UX7） › 新增与编辑用居中 Modal，纯台账底部只有取消/保存`
  - `浮窗容器与底部按钮栏（UX7） › 台账+审批流的新增浮窗底部有取消/暂存/提交`
  - `浮窗容器与底部按钮栏（UX7） › 查看浮窗：纯台账不显示状态/当前节点/当前办理人，也没有进度等流程入口`
  - `浮窗容器与底部按钮栏（UX7） › 查看浮窗：无编辑权限时底部只有关闭，不显示编辑`
  - `浮窗容器与底部按钮栏（UX7） › 查看浮窗：有编辑权限时显示编辑，点击后切到编辑表单与对应底部按钮栏`
  - `浮窗容器与底部按钮栏（UX7） › 查看浮窗：台账+审批流保留流程信息与「进度」`
  - 原有校验定位 / 关闭确认 / 选择器默认值用例保留并更新为 `RecordFormModal`
- `src/pages/lowcode-engine/shared/detail/__tests__/DetailTableDrawer.test.tsx`
  - `DetailTableDrawer 编辑权限（FX2）与浮窗容器（UX7） › terminal=app 时浮窗用 getContainer 渲染到手机外框内容区`
  - 其余编辑权限、三态与批改用例保持通过

### 界面验收（浏览器走查结果；📸 条目附截图文件名）

1. **✅ 通过 · 📸 纯台账 L1：新增、编辑、查看都是居中浮窗；查看时没有「状态 / 当前节点 / 当前办理人」**
   - 证据：`/lowcode-engine/ledger/LDG0001` 点击「新增」打开标题为「新增巡检点台账记录」的居中 Modal，底部「取消 / 保存」（`1-l1-create-modal.png`）；点击行内「编辑」打开标题为「编辑巡检点台账记录」的居中 Modal，字段带出记录值，底部「取消 / 保存」（`1-l1-edit-modal.png`）；点击行内「查看」（以及直接打开 `/lowcode-engine/ledger/LDG0001/record/10025`）打开标题为「巡检点台账详情」的居中 Modal，正文只有「基本信息」分组字段，没有「状态： / 当前节点： / 当前办理人：」也没有「进度 / 审批记录」等流程按钮，底部为「关闭 / 编辑」（`1-l1-view-modal.png`）；在查看浮窗点击「编辑」后标题切为「编辑巡检点台账记录」、底部切为「取消 / 保存」，取消后回到列表。
   - 看图自查：三张截图中浮窗居中、宽约 1080px、标题/字段/底部按钮完整可读，无重叠、无遮挡、无重复文案；查看截图背景页无重复的页面标题。
2. **✅ 通过 · 📸 台账+审批流 L4：查看浮窗里有流程信息和「进度」**
   - 证据：`/lowcode-engine/ledger/LDG0004` 点击第一行「查看」打开「设备检修申请详情」居中浮窗，顶部显示「状态：待审批」「当前节点：部门负责人审批」「当前办理人：所有人」，右上角有「审批 / 进度 / 撤回」按钮（含「进度」），正文为「检修信息」只读表单；该记录审批中不可编辑，底部只显示「关闭」（`2-l4-view-modal.png`）。
   - 看图自查：状态、当前节点、当前办理人、审批/进度/撤回与底部「关闭」均完整可读，无重叠或遮挡；流程状态标签为「待审批」黄色标签。
3. **✅ 通过 · 📸 长表单（隐患台账）在浮窗里滚动时，底部按钮栏保持不动**
   - 证据：`/lowcode-engine/ledger/LDG0005` 点击行内「编辑」打开「编辑隐患治理记录」居中浮窗，内容区（`.ant-modal-body`）限高 60vh 出现内部滚动条，底部「取消 / 保存」固定可见（`3-hazard-edit-scroll-top.png`）；把内容区滚动到底（`scrollTop=924`、`scrollHeight=1696`、`clientHeight=772`）后显示「属地意见 / 整改结果 / 整改验收」等后续字段，底部「取消 / 保存」仍在原位置不变（`3-hazard-edit-scrolled.png`）。
   - 看图自查：滚动前后浮窗标题栏与底部按钮栏位置一致，无被内容顶走或遮挡；滚动条位于内容区右侧，底部按钮完整可读。

## verify --full 汇总输出（原文粘贴）

```text
✅ TypeScript（本模块错误 0 个）

✅ Biome lint

⚠️ 界面约定检查
界面约定检查：raw-color 345，modal-width 7，drawer-web 0（含基线）
没有超出基线的新违规

✅ Jest 单元测试
Test Suites: 156 passed, 156 total
Tests:       984 passed, 984 total

✅ 生产构建（max build）

================ 汇总 ================
✅ TypeScript（本模块错误 0 个）
✅ Biome lint
✅ Jest 单元测试
✅ 生产构建（max build）

全部通过
```

## antd lint 输出摘要

`npx antd lint src/pages/lowcode-engine --format json` 退出码 0：`summary: { total: 2, deprecated: 2, a11y: 0, usage: 0, performance: 0 }`。两条均为既有文件告警（`shell/LowcodeWrapper.tsx:59` 的 `Spin tip`、`workbench/form-designer/properties/index.tsx:186` 的 `Collapse expandIconPosition`），本任务改动/新建文件 0 条。

## 与规格的偏差（做了什么不同的决定、原因）

- **保留 `RecordFormDrawer.tsx` 转发文件**：`RecordFormModal.tsx` 已是完整实现，但 `runtime/web/LedgerPage.tsx`、`runtime/web/ApprovalLedgerView.tsx`（UX6 独占）与 `workflow-center/index.tsx`（归属表未列出）仍引用旧路径；按「不改归属表以外的文件」未越界改这些文件，改由旧的 `RecordFormDrawer.tsx` 转发默认导出和类型（`RecordFormDrawerProps` 兼容别名），使三处调用方无需改动即可获得新的居中浮窗行为，`verify` 保持通过。合并后由 UX6/协调者把引用改为 `RecordFormModal` 并可删除该转发文件。
- **列表「查看」仍走 `RecordPage` 路由**：`LedgerPage.tsx` / `ApprovalLedgerView.tsx` 的 `view` 操作属于 UX6 文件，未改动；`RecordPage.tsx` 现在用同一个 `RecordFormModal mode="view"` 呈现详情浮窗，因此从列表点击「查看」看到的就是居中浮窗（内容、状态栏精简、底部按钮栏与列表内浮窗一致），关闭后返回列表。
- **`RecordPage` 页面外壳使用 `PageContainer title={false}`**：独立页只作为查看浮窗的宿主，避免页面标题与浮窗标题重复；加载中/失败/已删除态仍保留标题。
- **查看浮窗内点击「编辑」并保存后回到查看态**：`mode="view"` 打开的浮窗在编辑保存后停留在查看浮窗并刷新记录/流程操作；从列表打开的新增/编辑浮窗保存后行为不变（由外层关闭）。
- **撤回确认弹窗宽度 480 → 560**：`RecordPage` 原有的撤回确认框宽 480 不在 DESIGN.md 允许的三档内，本次迁移到 `shared/detail/RecordDetailView.tsx` 时改为 560；同时把 `RecordPage`、`DetailTableDrawer` 内用到的写死颜色（`rgba(0,0,0,0.65)`、`#f0f0f0`、`#ff4d4f`）改为 antd token，`raw-color` 计数由基线减少。
- **`DetailTableDrawer` 同步改为 `Modal`**：为满足「界面约定检查不能新增 drawer-web 违规（理想情况下由 1 降到 0）」，在独占目录 `shared/detail/` 内将其容器由 `Drawer` 改为 `Modal`（宽度 `min(1080px, 92vw)`，APP 端继续用 `getContainer` 挂到手机内容区，由 `app.css` 呈现底部面板样式）；文件名与组件名未改，因为 `shared/fields/CustomTableField.tsx` 与 `runtime/app/AppRecordDetail.tsx` 不在本任务独占范围。
- **测试文件改名**：原 `runtime/web/__tests__/RecordFormDrawer.test.tsx` 随组件改名为 `runtime/web/__tests__/RecordFormModal.test.tsx`，保留原有断言并补充查看浮窗相关用例；`shared/detail/__tests__/DetailTableDrawer.test.tsx` 中 APP 容器断言由 `.ant-drawer` 更新为 `.ant-modal`。

## PRD 之外自拟的文案

无新增自拟文案：沿用现有「新增/编辑{台账名称}记录」「{台账名称}详情」「取消 / 保存 / 暂存 / 提交 / 关闭 / 编辑」「选项来源或人员、部门数据加载失败，部分字段显示可能不完整」「该记录暂无待办任务」「已提交审批 / 已撤回」等既有文案。

## 参考的现有代码

未参考（本任务为记录浮窗容器调整与纯台账详情精简，按任务规格、DESIGN.md 与仓库现有 Web 运行端代码实现；未查阅 `E:\HSE` 现有系统代码）。

## 待 Claude 确认

1. **文件归属与「所有引用一并改掉」冲突**：`runtime/web/LedgerPage.tsx`、`runtime/web/ApprovalLedgerView.tsx`（归属 UX6）和 `workflow-center/index.tsx`（归属表未列）仍从 `RecordFormDrawer` 路径导入；按归属规则未修改它们，保留 `RecordFormDrawer.tsx` 作为转发到 `RecordFormModal` 的兼容文件。请确认是否接受该处理，或在 UX6 合并/协调者合并时把三处引用改为 `RecordFormModal` 并删除转发文件。
2. **列表「查看」是否要改为不经路由直接弹浮窗**：当前列表「查看」仍由 UX6 文件导航到 `RecordPage`，而 `RecordPage` 已改为展示同一个查看浮窗（界面验收可通过、关闭返回列表）；若希望列表「查看」直接打开 `RecordFormModal mode="view"`、`RecordPage` 仅保留给集中页/外部跳转，需要修改 UX6 的 `LedgerPage.tsx` / `ApprovalLedgerView.tsx`（把 `case 'view'` / `onView` 改为打开浮窗），请确认由谁承接。
3. **`DetailTableDrawer` 文件名未改**：容器已改为 `Modal`，但文件名/组件名保持 `DetailTableDrawer` 以避免越界修改 `shared/fields/CustomTableField.tsx`、`runtime/app/AppRecordDetail.tsx` 的引用；如需要统一改名为 `DetailTableModal`，请协调者在合并后处理。
4. **`RecordPage` 独立页交互**：现为路由内直接呈现查看浮窗（`PageContainer title={false}`，关闭返回列表）。若希望独立页保留页面标题/内容区布局而不是直接显示浮窗，请确认后再调整。

## 提交列表

- `feat(lowcode): 记录新增编辑查看改为居中浮窗并精简纯台账详情（UX7）`
- `docs(lowcode): 补写 UX7 报告与界面验收截图（UX7）`
