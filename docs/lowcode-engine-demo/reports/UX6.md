# UX6 报告

分支：`ydds123/lowcode-UX6`（工作区 `lowcode-UX6`）

## 完成情况（逐条对应任务规格）

### 列表配置

1. ✅ **列与显示**：`ColumnsEditor.tsx` 在列列表末尾固定加入一行「操作」，宽度读 `list.rowOpsWidth`（输入框 80–400，`onHeaderCell`/`onCell` 只调宽度），无拖动手柄、无删除按钮，右侧操作格显示「固定」；普通列仍可删除、拖动/键盘排序。筛选复选框位于「列宽」右侧，不可筛选类型禁用并加 Tooltip 说明原因（`ColumnsEditor.tsx` 中给禁用复选框包了可接收悬停事件的 `span`）。筛选区顺序继续由 `filterableRefs` 按列顺序生成。
2. ✅ **分页与排序**：删除 `PagingSortEditor.tsx` 中的「固定表头」配置项（保留「每页条数」「固定首列」「默认排序字段」「排序方式」）；运行端 `LedgerPage`/`ApprovalLedgerView` 继续固定表头（`scroll.y` + `ledger.css` 高度约束）。
3. ✅ **批量操作配置弹窗**：`BatchFieldsModal.tsx` 过滤掉 `batchConfigCandidates` 返回的「系统默认字段」分组，只按画布分组列出可配置业务字段及其状态标签；底层规则 `engine/rules/batch.ts` 未改。
4. ✅ **分类树配置弹窗**：`CategorySettingsDrawer.tsx` 在自定义来源（「在本页面自行维护分类」）的关联组件行旁新增「维护分类」按钮与节点数；新增 `CategoryNodesModal.tsx`，`Modal` 宽 720 内复用现有 `workbench/form-designer/properties/CategoryNodesEditor`；确定时通过 `saveWith` 写回 `draft.form.fields[fieldId].nodes`，并同步清理被删节点的 `defaultOptionIds` 与 `logicRules.triggerOptionIds`。分类约束（层级/平铺、最大层级、重名规则）取当前抽屉草稿值。

### 效果页列表

5. ✅ **操作列**：`LedgerPage.tsx`、`ApprovalLedgerView.tsx`、`ListPreview.tsx` 操作列宽度均改为读 `list.rowOpsWidth`（缺失时回退 160）；标准列表与 `WorkflowRowActions` 的行操作统一为紧凑 link 按钮（`paddingInline: 0`、`fontSize: 13`、`border: 0`、`Space size={4}`），操作列单元格左右内边距 6px，使 L4「我的暂存」5 个按钮（查看/编辑/提交/进度/删除）在默认 `rowOpsWidth: 160` 内单行贴合显示，不换行。**L 系列种子 `rowOpsWidth` 的收紧未改 `engine/seed.ts`（不属于本任务独占文件），见「待 Claude 确认」1。**
6. ✅ **列截断**：
   - `shared/format.ts` 新增 `computeTableLayout`：列宽合计不足容器宽度时由最后一个非固定列撑满，超出时 `scrollWidth` 精确等于列宽合计；`LedgerPage`/`ApprovalLedgerView` 用 `ResizeObserver` 读取表格容器宽度，并把批量选择列（宽 32）计入合计；表格启用 `tableLayout="fixed"` 并按计算后的列宽渲染。
   - `ledger.css` 给固定列左右加 antd `--ant-color-split` 内阴影，并设置表头/单元格 `overflow: hidden`、省略号样式；`shared/workflowList/cells.tsx` 的 `EllipsisCell`/`AttachmentCell` 与 `workflowColumns.tsx` 的 `EllipsisText` 均用省略号 + antd `Tooltip` 显示全文。
7. ✅ **删除按钮**：`WorkflowRowActions.tsx` 的 `delete` 分支由图标按钮改为文字 link 按钮「删除」，保留 `danger`；标准列表 `LedgerPage.tsx` 行操作与之一致。
8. ✅ **筛选区方案 A**：新增 `shared/filters/filterScheme.ts`（纯规则：前 3 个 / 更多、校验、Tag 生成、条件合并与移除）和 `shared/filters/FilterSchemeA.tsx`（筛选卡片）。第一行最多 3 个筛选项（按列顺序），其余放进「更多筛选（N）」Popover；浮层内「重置」只清空草稿、「确定」才校验并生效；已生效条件在下方以可单独关闭的 Tag 展示，末尾为「清空」；「查询」为 primary 按钮；「更多筛选」按钮带 `aria-expanded`。Popover 渲染在浮层中且 Tag 行固定最小高度 24px，展开/收起与条件增删时卡片/列表位置不变。`ApprovalLedgerView.tsx` 同样接入方案 A，并将流程筛选（当前节点/流程状态/发起人）与台账筛选项按顺序合并为统一条件条目。
9. ⚠️ **附件和图片作为列与筛选**：
   - 附件列：`AttachmentCell` 显示文件名，多个文件用逗号 `, ` 分隔，超长省略号 + Tooltip；`shared/format.ts` 提供 `attachmentFileNames` / `formatAttachmentNames` 并有单测。
   - `displayImages` 为真时：FX16 的 `shared/fields/ImageThumbs.tsx` 尚未合并，按规格先显示文件名（待 FX16 合并后接入），见「待 Claude 确认」3。
   - 附件筛选：`shared/filters/filterSpec.ts` 将 `attachment` 映射为 `containsText` 文本框（`请输入{字段名}关键词`），界面筛选控件、浮层、Tag 均可用；并在 `shared/format.ts` 提供并测试了 `attachmentMatchesKeyword`（按文件名包含关键字）。**服务端 `queryRecords` 的 `matchFilter` 附件分支尚未接入**（需要改 `engine/rules/recordQuery.ts`，该文件不在本任务独占文件表），运行端按附件筛选当前返回空结果，见「待 Claude 确认」2。

### 自动验收（对应的测试文件与用例名）

- `src/pages/lowcode-engine/workbench/list-config/__tests__/ux6-list-config.test.tsx`
  - `UX6 列表配置 › 列与显示固定有「操作」行：只能改宽度（80–400），不能删除和拖动排序`
  - `UX6 列表配置 › 分页与排序不再提供「固定表头」配置`
  - `UX6 列表配置 › 批量操作配置弹窗不显示「系统默认字段」分组，只列业务字段`
- `src/pages/lowcode-engine/shared/__tests__/formatUx6.test.ts`
  - `UX6 列表显示与布局工具 › 附件文件名以逗号分隔显示，空值显示「—」`
  - `UX6 列表显示与布局工具 › 附件按文件名关键字包含匹配`
  - `UX6 列表显示与布局工具 › 截断：1 列、5 列、20 列分别计算滚动宽度，不足时最后一列填满，超出时精确等于列宽合计`
  - `UX6 列表显示与布局工具 › 固定列不参与最后一列自适应，滚动宽度按含固定列的合计精确计算`
- `src/pages/lowcode-engine/shared/filters/__tests__/filterScheme.test.ts`
  - `UX6 筛选区方案 A 规则 › 第一行最多 3 个筛选项，其余进入更多筛选`
  - `UX6 筛选区方案 A 规则 › 数值、日期区间校验沿用原查询区提示`
  - `UX6 筛选区方案 A 规则 › 浮层「确定」只合并浮层内条件；移除单个条件与清空`
  - `UX6 筛选区方案 A 规则 › 已生效条件按筛选项顺序生成 Tag，空值不显示`
  - `UX6 筛选区方案 A 规则 › Tag 值文案覆盖文本、数值、日期与选项来源`
- `src/pages/lowcode-engine/shared/filters/__tests__/FilterSchemeA.test.tsx`
  - `UX6 筛选区方案 A 组件 › 第一行只渲染前 3 个筛选项，其余放进「更多筛选（N）」Popover，带 aria-expanded`
  - `UX6 筛选区方案 A 组件 › 浮层内修改点「确定」才生效；Tag 可单独移除，「清空」后全部移除`
  - `UX6 筛选区方案 A 组件 › 浮层内「重置」只清空草稿，点「确定」后已生效条件被清除`
- `src/pages/lowcode-engine/shared/filters/__tests__/filterSpec.test.ts`
  - `字段 → 筛选控件规格（PRD 2.7） › 6. 业务字段逐行匹配映射表，{字段名称} 替换为字段名称`（更新附件期望为 `containsText` 文本框）
- 既有测试全量通过（`engine/rules/__tests__/batch.test.ts` 等未改规则层测试保持通过）。

### 界面验收（浏览器走查结果；📸 条目附截图文件名）

1. **✅ 通过 · 📸 列表配置里有「操作」行，没有「固定表头」；批量操作弹窗里没有系统字段；分类树弹窗里有「维护分类」入口**
   - 证据：隐患治理台账（LDG0005）工作台「页面与列表配置 → 列表设置」中，`列与显示` 表格最后一行显示「操作」，列宽 160（输入框可改），无删除列按钮与拖动排序按钮，操作列显示「固定」；`分页与排序` 仅有每页条数、固定首列、默认排序字段、排序方式，无「固定表头」（`1-list-config.png`）。`工具栏与操作 → 配置` 打开的「批量操作配置」只显示「隐患登记」等画布分组及业务字段，无「系统默认字段」及「记录 ID」等系统字段（`1-batch-fields.png`）。「分类树设置」弹窗自定义来源下显示「关联组件：隐患类型」「维护分类」「共 35 个节点」，点击「维护分类」打开原有「配置分类选项」分类节点维护弹窗（含「添加一级分类」与分类树）（`1-category-maintenance.png`）。
   - 看图自查：`1-list-config.png` 操作行完整可见、未被遮挡；表头与各列完整；`1-batch-fields.png` 分组标题与字段名完整、无系统字段；`1-category-maintenance.png` 「维护分类」入口位于自定义来源下方且文字完整可读。
2. **✅ 通过 · 📸 隐患台账和 L4 都拖到最右，没有截断的列（截图逐列核对）**
   - 证据：隐患治理台账（LDG0005）横向滚动到最右，表头「隐患名称 / 隐患类型 / 隐患等级 / 隐患状态 / 责任部门 / 隐患治理期限 / 最近编辑时间 / 操作」逐列完整显示（`2-hazard-far-right.png`）；L4 设备检修申请「我的暂存」页签横向滚动到最右，表头完整可见：选择框 / 检修设备 / 流程状态 / 当前办理人 / 最近编辑时间 / 当前节点 / 发起人 / 发起时间 / 更新时间 / 操作，`ant-table-header` 与 `ant-table-body` 的 `scrollLeft` 同步为 529/529，无半个表头或单字截断（`2-l4-far-right.png`）。固定列样式已生效：固定列计算样式为 `inset ±10px…` / 自定义 `inset ±8px 0 8px -8px var(--ant-color-split)` 阴影。
   - 看图自查：两张图最右侧「操作」列及按钮均完整显示；L4 固定流程列与操作列未被裁切；隐患台账最右侧「操作」列与文字「删除」完整可读。
3. **✅ 通过 · 📸 筛选区方案 A：「更多筛选（N）」打开浮层；生效后显示 Tag；移除 Tag 后列表恢复；列表本身的位置不跳动**
   - 证据：隐患治理台账 LDG0005 首行显示前 3 个筛选项（隐患名称、隐患类型、隐患等级），右侧为「更多筛选（2）」「查询」「重置」；点击「更多筛选（2）」后按钮 `aria-expanded=true`，Popover 悬浮展示「隐患状态 / 责任部门」及「重置 / 确定」，列表卡片与筛选卡片位置不变（`3-more-popover.png`）。选择「隐患状态=整改中」后浮层内草稿不立即生效；点「确定」后浮层关闭，出现可关闭 Tag「隐患状态：整改中」与末尾「清空」，总数由 200 变为 67（`3-filter-tag.png`）。点击 Tag 关闭图标后 Tag 消失，总数恢复 200，列表卡片 `top` 仍为 194.421875px（与有 Tag 时一致，`3-filter-restored.png`）。L4 审批台账的「更多筛选（1）」中发起人选择「张三」点确定后生成 Tag「发起人：张三」并可关闭，列表随之为 1 条。
   - 看图自查：浮层不遮挡筛选项与操作按钮，浮层内文字与按钮完整；Tag 行文字可读、不重叠；筛选卡片高度在浮层打开及 Tag 增删前后不变（Tag 行固定最小高度 24px）。
4. **✅ 通过 · 📸 删除按钮是文字「删除」；操作列的宽度和按钮刚好贴合**
   - 证据：L4 审批台账「我的暂存」页签行操作显示「查看 编辑 提交 进度 删除」，「删除」为红色文字 link 按钮（不再是垃圾桶图标）；5 个按钮同一行（`y=395`），按钮宽 26px、间距 4px，整体落在 160px 操作列内（单元格内容区 148px，按钮总宽 146px），无换行（`4-delete-text.png`）。隐患治理台账行操作同样为文字「查看 编辑 删除」，删除为危险色（见 `5-attachment-column.png`）。
   - 看图自查：`4-delete-text.png` 中 5 个操作按钮单行贴合、无按钮文字重叠或被裁切，红色「删除」清晰；操作列表头完整。
   - 备注：L 系列种子中只有 3 个行操作的台账仍按 `rowOpsWidth: 160` 展示（种子收紧需改 `engine/seed.ts`，见待确认 1）。
5. **⚠️ 部分通过 · 📸 附件列，以及附件按文件名筛选**
   - 证据：走查时在 LDG0005 工作台列表配置中添加「整改前照片」列并勾选「筛选」，保存草稿并发布 V2（本地演示数据；工作区源码未改种子）；运行端给首条记录上传 `消防泵检验报告.pdf` 后保存。列表最右侧「整改前照片」列显示 `消防泵检验报告.pdf`（其余行「—」），列头与文件名完整无截断（`5-attachment-column.png`）。「更多筛选（3）」中附件筛选项为文本框「整改前照片」，输入关键字「消防泵」点「确定」后生成 Tag「整改前照片：消防泵」，但列表显示「未找到符合条件的记录」（`5-attachment-filter-pending.png`）——原因见待确认 2（服务端 `matchFilter` 未接入附件字段，非界面问题）。`displayImages` 为真时当前显示文件名（FX16 ImageThumbs 未合并）。
   - 看图自查：`5-attachment-column.png` 中附件列头「整改前照片」与文件名 `消防泵检验报告.pdf` 完整可读、无省略号裁切；操作列 3 个按钮完整；`5-attachment-filter-pending.png` 中 Tag「整改前照片：消防泵 × 清空」完整可见、空态文案完整。

## verify --full 汇总输出（原文粘贴）

```text
✅ TypeScript（本模块错误 0 个）

✅ Biome lint

⚠️ 界面约定检查
界面约定检查：raw-color 350，modal-width 8，drawer-web 1（含基线）
没有超出基线的新违规

✅ Jest 单元测试
Test Suites: 160 passed, 160 total
Tests:       993 passed, 993 total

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
- 2 条均为存量文件、非本任务改动/新建文件：`shell/LowcodeWrapper.tsx:59`（Spin `tip`）、`workbench/form-designer/properties/index.tsx:186`（Collapse `expandIconPosition`）。本任务改动或新建文件 deprecated 0 条（新建 `CategoryNodesModal.tsx` 时发现 `maskClosable` 在 antd v6 已废弃，已改用 `mask={{ closable: !saving }}`）。

## 与规格的偏差

1. **行操作按钮紧凑样式**：为了在 `rowOpsWidth: 160` 下让 L4「我的暂存」5 个按钮单行贴合，`WorkflowRowActions.tsx` / `LedgerPage.tsx` 的行操作 link 按钮改为 `paddingInline: 0`、`fontSize: 13`、`border: 0`、`Space size={4}`，操作列单元格内边距改为 6px。功能与文案不变。
2. **Tag 行固定高度**：为保证「筛选区展开、收起时卡片高度不跳动」并避免 Tag 出现/移除时列表下移，`FilterSchemeA` 在有筛选项时始终保留 24px 的最小 Tag 行高度（无已生效条件时为空白）。
3. **方案 A 同时用于审批台账**：`ApprovalLedgerView` 将台账列筛选项与流程筛选（当前节点/流程状态/发起人）合成统一条件列表参与「前 3 + 更多」逻辑，流程筛选也能生成可移除 Tag；完全由本任务自有文件实现。
4. **列表预览操作列**：`ListPreview` 也按 `rowOpsWidth` 显示操作列（即使没有启用行操作也保留固定操作行），与运行端固定操作列一致。
5. **rowOpsWidth 保存拦截**：`engine/rules/draftValidation.list.ts` 未校验 `rowOpsWidth` 80–400（该规则文件不在本任务独占范围），因此在 `ListSettingsDrawer` 点确定时对非法 `rowOpsWidth` 做本地拦截并提示「请输入 80 至 400 之间的整数列宽」，同时在 `ColumnsEditor` 行内显示错误。
6. **批量操作弹窗分组结构**：去掉「系统默认字段」后直接以画布分组作为顶层展开行，不再包一层「表单字段」。
7. **附件筛选服务端未接入**：见待确认 2；本次只在共享层提供并测试了 `attachmentMatchesKeyword`，未改 `engine/rules/recordQuery.ts`。
8. **未改种子与契约**：未改 `engine/types.ts`、`engine/serviceContract.ts`、`engine/seed.ts`、`engine/rules/recordQuery.ts`、`shared/fields/`、`workbench/form-designer/` 及任何其他任务文件；`CategoryNodesModal` 只引用未改动的 `form-designer/properties/CategoryNodesEditor`。

## PRD 之外自拟的文案

- 列表配置「操作」行：右侧固定列显示「固定」；行宽非法提示「请输入 80 至 400 之间的整数列宽」。
- 分类树配置「维护分类」按钮旁：`共 N 个节点`（沿用表单设计器「配置分类选项」的既有节点数文案格式）；无法维护时 Tooltip「请先添加并启用分类树组件」。
- 附件筛选 placeholder 沿用字段文本筛选规则：`请输入{字段名称}关键词`。
- 筛选方案 A：「更多筛选（N）」「清空」；所有新筛选区按钮沿用「查询」「重置」「确定」「取消」。

## 参考的现有代码

未参考（本次只复用本仓库已有的分类节点维护组件 `CategoryNodesEditor`、筛选控件 `FilterControl` 与现有列表/审批列表实现，未查阅 `E:\HSE` 下现有系统代码）。

## 提交列表

- `7af95da7` feat(lowcode): 完成列表配置与效果页列表改造（UX6）
- 本报告与 `reports/UX6/` 截图：docs(lowcode): 补写 UX6 报告与界面验收截图（UX6）

## 待 Claude 确认

1. **L 系列种子 `rowOpsWidth` 收紧**：任务规格第 5 条要求 L 系列种子按按钮实际宽度收紧、迁移默认值 160 不动；`engine/seed.ts` 不在本任务独占文件表（engine 归 FX15），本次未修改种子，目前 L 系列仍为 160。已通过紧凑按钮样式让 L4 5 个按钮在 160 内贴合显示，但 3 个按钮的台账（如 LDG0001/LDG0003/LDG0005）仍有一定空余宽度。请确认由谁修改 `engine/seed.ts` 中的种子值（例如按 3/4/5 个按钮分别收敛）或由协调者在合并时调整。
2. **服务端 `queryRecords` 附件按文件名匹配**：需要改 `engine/rules/recordQuery.ts` 的 `matchField`，增加 `case 'attachment'`：
   ```ts
   case 'attachment':
     return value.kind === 'text' && attachmentMatchesKeyword(recordValue, value.keyword);
   ```
   （`attachmentMatchesKeyword` 已在 `shared/format.ts` 提供并有单测）。该文件不在本任务独占文件表，且反馈冲突说明只允许在 `engine/rules/` 新建文件，因此本次未改现有规则文件；运行端筛选控件与 Tag 已正常，但服务端筛选当前返回 0 条（见 `5-attachment-filter-pending.png`）。请确认授权直接改该规则文件，或由协调者按上述一行接入。
3. **FX16 `shared/fields/ImageThumbs.tsx` 尚未合并**：按规格 `displayImages: true` 的附件列先显示文件名；待 FX16 合并后由协调者接入 `AttachmentCell`（位置 `shared/workflowList/cells.tsx`，已留注释）。
4. **`CategoryNodesEditor` 跨目录复用**：`CategoryNodesModal.tsx` 引用了 `workbench/form-designer/properties/CategoryNodesEditor.tsx`（只读复用，未修改）。若 FX16 合并时调整该组件 props 或文件位置，请同步本文件。
