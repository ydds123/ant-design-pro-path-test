# UX1 界面审查（流程与审批 v2 对齐 DESIGN.md）

> 2026-12-17，UX1 worker。审查范围：`workbench/workflow/**`、`shared/workflow/**`、`workflow-center/**`、APP 端 Q05 新增文件（`AppTodoPage`、`AppApprovalPage`、`AppProgressPage`、`AppNodeCandidatesSheet`、`AppWorkflowFilterDrawer`）。
> 依据：`src/pages/lowcode-engine/DESIGN.md` 全文、ai-for-ui v1.3.0（`emil-ui-review/SKILL.md` + `STANDARDS.md`、`emil-design-foundations`、`emil-surfaces`、`emil-forms-and-inputs`、`emil-break-ui`、`emil-ui-polish`、`emil-touch-and-accessibility`、`emil-mobile-native`、`emil-unslop-writing`）、附图 `docs/lowcode-engine-demo/mockups/workflow-v2/*.png`。
> 改动前截图保存在 `docs/lowcode-engine-demo/reports/UX1/before/`（下文以「截图：」引用）；改动后并排对照见 `reports/UX1.md` 与 `reports/UX1/并排-*.png`。

**结论：Blocked。** 存在三类阻断项：① 范围内大量写死十六进制 / rgba 颜色（`verify` 已明确写死颜色阻断）；② 13 个 Modal 宽度不在 560 / 720 / `min(1080px, 92vw)` 三档；③ 压测下 999+ 页签数量直接撑破页签栏、长英文/长姓名在固定列宽中逐字断行、空状态没有说明。另有若干字号/间距、自绘控件、删除按钮形态与背景解释直接铺开的问题。

---

## 一、全局问题（跨界面）

| # | 级别 | 位置（文件:行 / 截图） | 违反规则 | 修法 |
|---|---|---|---|---|
| G1 | **Blocking** | `workbench/workflow/workflow.css` 全文（36 种颜色值）、`shared/workflow/canvas/canvas.css` 全文、`shared/workflow/canvas/modules/renderer.ts:126-205`、`shared/workflow/StatusTag.tsx:23-99`、`shared/workflow/ApprovalModal.tsx:161`、`ApprovalConfirm.tsx:230-398`、`BackDialog.tsx:163-237`、`TerminateDialog.tsx:160-191`、`TransferDialog.tsx:152-201`、`ApprovalAttachments.tsx:72`、`FlowRecordTable.tsx:62-232`、`ProgressView.tsx:140-355`、`SignaturePad.tsx:125-202`、`workflow-center/index.tsx:82,408,653,777`、`RecordViewModal.tsx:75`、`AppTodoPage.tsx:69-734`、`AppApprovalPage.tsx:174-426`、`AppProgressPage.tsx:52-793`、`AppNodeCandidatesSheet.tsx:180-321`、`AppWorkflowFilterDrawer.tsx:133-211`、`runtime/app/appWorkflow.ts:383-390`。截图：全部改动前截图 | DESIGN「颜色」：新写和改动的代码颜色一律用 antd token，不写十六进制或 rgba；`verify` 把新增 `raw-color` 判为失败 | 全部改为 `theme.useToken()` 的 token（`colorPrimary` / `colorSuccess` / `colorWarning` / `colorError` / `colorText*` / `colorBorder*` / `colorBg*` / `colorFill*` / `boxShadow*` 等）；CSS 文件通过根容器注入 `--lc-wf-*` 等 CSS 变量（变量值来自 token），文件内不出现字面色值；bpmn 渲染器使用同一组 CSS 变量。范围内 `raw-color` 收尾归零 |
| G2 | **Blocking** | 宽度不合规：`EdgeConditionModal.tsx:237` 820、`FieldPermissionModal.tsx:160` 780、`NodeOperationsModal.tsx:34` 520、`UserSelectTransferModal.tsx:299` 920、`ApprovalConfirm.tsx:188` 640、`ApprovalModal.tsx:89` 960、`ProgressView.tsx:326` 1040、`TransferDialog.tsx:111` 520、`workflow-center/index.tsx:737` 480、`RecordViewModal.tsx:50` 800、`BackDialog.tsx:122`/`TerminateDialog.tsx:117` 560（合规但需统一内滚动）。截图：03、04、06、07、08 | DESIGN「表面」：Modal 宽度只有 560、720、`min(1080px, 92vw)` 三档；大弹窗内部滚动（body 最高 60vh），表头吸顶，底部按钮始终可见 | 统一为：轻量选择/开关/单列小表单 `560`（NodeOperations、TransferDialog、集中页选择台账、退回、终止）；规则与表单 `720`（EdgeCondition、FieldPermission、ApprovalConfirm、RecordViewModal）；大表格/大表单 `min(1080px, 92vw)`（UserSelectTransfer、ApprovalModal、ProgressView）。大弹窗 `styles.body` 限 `maxHeight: '60vh', overflowY: 'auto'`，表格 `scroll.y` / `sticky` 保持表头吸顶，footer 不随 body 滚动 |
| G3 | **Should fix** | 字号与间距越档：`workflow.css` 面板内边距 20、区块 14、字号 15/16/14；`workflow-center/index.tsx:506` `12px 24px 16px`、`:511`/`:647` `16px 20px`、`:538` `16px 20px`、`:650` 16、`:775` padding 24；`AppTodoPage.tsx:373,387,389,411,429,466,507,521,599`（padding/margin 10/14/6，字号 10/14/16）；`AppProgressPage.tsx:142,292,349,387,407,446,472,541,664,744-775`（15/14/12、margin 6/2/10/14）；`NodePanelParts.tsx:133-155` 无间距约束；`RecordViewModal.tsx:73` padding 32。截图：02、05、10、14 | DESIGN「字号」正文/标签/说明 13、元数据 12、分节标题 13/600；DESIGN「间距与布局」间距只用 4/8/12/16，面板内边距 12、属性面板 10，内容撑满宽度 | 字号按 13（正文/标签/说明）/12（时间、ID、计数、表头）；分节标题统一 13/600；面板内边距改用 10（属性面板）或 12；间距收敛到 4/8/12/16（如 14→12、10→12/8、6→4/8、20→16、24→16、32→16）。APP 卡片标题保留 15/16 作为标题层级，正文与说明按 13、元数据 12 |
| G4 | **Should fix** | 自绘控件替代 antd 原生组件：`NodePanelParts.tsx:190-222` ConfigRow 自绘 `<button>`；`EdgeConditionModal.tsx:302-338`、`:241-251` 自绘 link/button + footer；`NodeOperationsModal.tsx:39-49`、`UserSelectTransferModal.tsx:304-315`、`:349-355`、`:372-380` 自绘按钮；`AppTodoPage.tsx:607-661` 自绘 tablist；`AppProgressPage.tsx:759-795` 自绘 tablist；`AppApprovalPage.tsx:391-448` 自绘动作项 `button`。截图：02、05、10、14 | DESIGN「组件与实现」一律用 antd 原生组件，定制样式通过语义类名与 token 完成，不允许自己画 antd 已有的组件；emil-forms-and-inputs 第 9 条按钮必须是含 loading/disabled 语义的按钮 | 配置入口改 `Button`（保留整行样式与 aria-label）；link 操作改 `Button type="link"`；删除改图标按钮；弹窗 footer 改 `Button`；APP 页签改 `Tabs`（label 内放计数 Badge/span，保留 `role=tab` 与可测文本）或至少保留原生 tab 语义并用 token；动作面板项改 `Button` block；保留现有键盘/读屏语义 |
| G5 | **Should fix** | 数字/时间不足等宽，页签计数不压缩：`workflow-center/index.tsx:666` 显示 `我的暂存 (1004)`，`:451-457` 时间列比例数字；`AppTodoPage.tsx:645` 直接显示 `1004`、`:484` 时间/计数；`AppProgressPage.tsx` 耗时/时间。压测截图：17、20、21 | 任务「压测发现的问题：截断加 `title`，数字用等宽，空状态补说明」；emil-ui-polish / emil-break-ui「动态数字用 tabular-nums」「计数用 Intl/compact 形式」 | 计数统一走 `formatCount`（>999 显示 `999+`），所有页签/角标/分页/时间/耗时单元格加 `fontVariantNumeric: 'tabular-nums'`；截断文本补 `title`（或 Tooltip + aria-label） |
| G6 | **Should fix** | 删除操作未统一图标 + Tooltip：`workflow-center/index.tsx:467-478` 行操作「删除」为文字按钮；`EdgeConditionModal.tsx:323-338` 文字「删除」；`UserSelectTransferModal.tsx:119-135` 文字「移除」。截图：05、04 | DESIGN「交互」删除统一用「垃圾桶图标 + Tooltip + aria-label」，危险色；按钮禁用时用 Tooltip 说明原因 | 统一为 `Tooltip + Button type="text" size="small" danger icon={<DeleteOutlined />} aria-label="删除…"`；保留可访问名称与原有回调 |
| G7 | **Should fix** | 空状态只有「暂无数据」：`workflow-center/index.tsx:704`、`AppTodoPage.tsx:41,387`；其它 `Empty` 也只有四个字。压测截图：19、22 | DESIGN「交互」空状态说明要直接显示；emil-design-foundations「Empty states explain and act」；emil-break-ui「空列表」 | 集中页区分「当前筛选无结果」与「当前页签暂无记录」，给出一句原因与下一步（如「未找到符合条件的单据，可调整筛选条件或重置后重试」）；APP 列表按页签给说明（如「暂无待办任务」），保留空态视觉不大改 |

---

## 二、流程设计器（`workbench/workflow/**`）

| # | 级别 | 位置（文件:行 / 截图） | 违反规则 | 修法 |
|---|---|---|---|---|
| W1 | **Should fix** | 右栏面板内边距 `20px`、分节间距 `14px`、标题 `15px`/`16px`：`workflow.css:248-292`；左栏头部 `16px 16px 10px`、条目 `12px 14px`、字号 15/14：`:41-174`。截图：02 | DESIGN「间距与布局」属性面板 padding 10、正文 13、分节标题 13/600；内容撑满宽度不留大块空白 | 右栏 header/body 改为 12/10 间距，分节 12px 上下；title 13/600 并加 3×14 主色竖条；左栏标题/条目字号 13（标题可 14/600），间距收敛 8/12 |
| W2 | **Should fix** | 背景解释直接铺开：`ApprovalNodePanel.tsx:155-158`「按以下条件的交集确定审批人员，未配置的条件不参与」与 section 的 InfoTip 重复；`CcNodePanel.tsx:42-45` 同样；节点状态说明 `ApprovalNodePanel.tsx:109-113`、`StartNodePanel.tsx:51-55`、`ProcessSettingsPanel.tsx:209-213` 直接显示「默认通用，可自行配置状态的数据字典」。截图：02 | DESIGN「交互」背景解释收进 `shared/InfoTip`，影响操作结果的约束才直接显示 | 删除重复的直出说明，把说明放进已有 section/字段的 `InfoTip`（`PanelSection`/`FormField` 已支持 `info`）；保留「未配置的条件不参与」「不选择时取…」这类影响结果的约束直出 |
| W3 | **Should fix** | `workflow.css:335-380` ConfigRow 为自绘 `<button>`，浅蓝底/主色写死；`NodePanelParts.tsx:190-222` 无 hover/focus token | DESIGN「组件与实现」「颜色」；emil-forms-and-inputs 第 9 条 | 改为 antd `Button`（block 或 `type="text"` + 语义类名），颜色从 `colorPrimaryBg` / `colorPrimary` / `colorTextSecondary` 取；保留 `aria-label="配置表单内容：已配置"` 等现有可访问名称 |
| W4 | **Should fix** | 连线条件弹窗：`EdgeConditionModal.tsx:237` 宽 820；`:241-251` 自绘 footer 按钮；`:302-338` 文字「添加 / 删除」；`:360-369` 提示文字写死 12px 色值。截图：04 | DESIGN「表面」「交互」「组件与实现」；G2 / G4 / G6 | 宽度改 720；footer 改 antd Button（保留「不设置逻辑条件」danger、「确定」primary、「取消」）；每行删除改垃圾桶图标 + Tooltip；保留现有系统「每行新增（插入到本行后）」交互，文案改「新增条件」并加图标；提示文字 13px token；弹窗 body 限制 60vh 滚动 |
| W5 | **Should fix** | 表单内容弹窗：`FieldPermissionModal.tsx:160` 宽 780；`:30-37` 系统写值 12px 写死灰；`:96-100`/`workflow.css:628-631` 分类锁定提示 12px 写死橙；表格固定 `scroll.y=420` 与底部按钮分离。截图：03 | DESIGN「表面」720 / 大表格规则、字号≥13 说明、颜色 token、表头吸顶 | 宽度改 720；锁提示/系统写值改 token 并升到 13（或保留 12 仅作元数据时改 13）；body `maxHeight: 60vh` 内部滚动，表头 `scroll.y` 吸顶，底部「确定」始终可见 |
| W6 | **Should fix** | 人员穿梭弹窗：`UserSelectTransferModal.tsx:299` 宽 920；footer 自绘按钮 `:304-315`；重置按钮自绘 `:349-355`；清空/移除自绘 `:119-135,372-380`。截图：无弹窗截图，走查时补 | DESIGN「表面」大表格 `min(1080px,92vw)`、「组件与实现」、「交互」删除图标 | 宽度改 `min(1080px, 92vw)`；footer/重置改 antd Button；清空改 `Button type="link"`；移除改垃圾桶图标 + Tooltip + aria-label；左右表格 `scroll.y` 保持表头吸顶，body 最高 60vh |
| W7 | **Should fix** | 节点操作弹窗：`NodeOperationsModal.tsx:34` 宽 520；`:39-49` 自绘按钮；`workflow.css:601-615` 行卡片写死边框与字号 14。截图：无弹窗截图，走查时补 | DESIGN「表面」560 档、原生组件、token、正文 13 | 宽度改 560；footer 改 antd Button；行边框/文字 token，标签 13；body 最高 60vh |
| W8 | **Blocking** | 画布与渲染器颜色全写死：`workflow.css:124-169` 节点图标色；`canvas.css:3-158` 网格、连线、选中态、错误态、只读四态色；`renderer.ts:126-205` 节点 fill/stroke/文字/图标；`FlowCanvas.tsx` 容器未注入 token。截图：02、08 | DESIGN「颜色」+ `verify` 阻断写死色 | 在 `FlowCanvas` 根容器注入 `--lc-wf-*` 变量（值来自 `theme.useToken()`），`canvas.css` / `renderer.ts` 全部用变量；节点色映射：开始 `colorSuccess/Bg`、审批 `colorPrimary/InfoBg/InfoBorder`、条件 `colorWarning/Bg`、结束 `colorError/ErrorBg`、抄送 `purple/purple1`；只读四态用 `success/warning/error/default` 语义色 token |
| W9 | **Should fix** | `NodeLibrary.tsx` 图标与 `workflow.css:78-110` 卡片悬停阴影写死；`StartNodePanel` / `ApprovalNodePanel` 的 `lc-wf-hint` 12px 与 `lc-wf-readonly-tip` 12px 用于操作约束；`lc-wf-issue-banner` 12px。截图：02 | DESIGN「字号」操作依据说明≥13、「颜色」token | 升级操作约束/校验提示到 13px，元数据（数量、状态摘要）才用 12；图标与悬停阴影全部 token 变量 |

---

## 三、共享审批组件（`shared/workflow/**`）

| # | 级别 | 位置（文件:行 / 截图） | 违反规则 | 修法 |
|---|---|---|---|---|
| S1 | **Should fix** | 审批弹窗：`ApprovalModal.tsx:89` 宽 960；`:159` loading 内边距 24；`:161` 文字 rgba；`:189-203` 表单无 body 高度限制。截图：06 | DESIGN「表面」大弹窗内部滚动 + 宽度三档；「颜色」「间距」 | 宽度改 `min(1080px, 92vw)`；body `maxHeight: 60vh, overflowY: auto`；loading padding 16、文字 `colorTextTertiary`；footer 已有 antd Button，保留 |
| S2 | **Should fix** | 审批确认：`ApprovalConfirm.tsx:188` 宽 640；`:230,235,260,283,302,322,327,338,390,398` 写死文字/必填星/错误色；错误文字 12px；表单间距 16。截图：07 | DESIGN「表面」720 表单档、「颜色」token、「字号」错误提示≥13 | 宽度改 720；颜色改 `colorText` / `colorError` / `colorTextSecondary`；错误提示 13px；区块间距收敛 12/16；body 最高 60vh 滚动 |
| S3 | **Should fix** | 退回/终止/转办：`BackDialog.tsx:163-237`、`TerminateDialog.tsx:160-191`、`TransferDialog.tsx:152-201` 写死标签/必填星/错误色；`TransferDialog.tsx:111` 宽 520；错误提示 12px。`:172-193` 加载失败提示 12px。 | DESIGN「颜色」「字号」「表面」 | 颜色全部 token；TransferDialog 宽度改 560；错误/加载失败提示 13px；其余保持 560 档 |
| S4 | **Should fix** | 审批进度：`ProgressView.tsx:326` 宽 1040；`:140,198-213,269,314` 写死颜色；`:186-215` 图例 `ul/li` 自绘，`:268-293` 悬浮层自绘 tooltip；`:221` 固定 460 高度。截图：08 | DESIGN「表面」`min(1080px,92vw)` 大表格档 + body 滚动；「颜色」token；「组件与实现」优先原生组件 | 宽度改 `min(1080px, 92vw)`；图例改 antd `Tag`/`Badge`（保留 `aria-label` 列表语义与 `未完成/进行中/已完成/未经过` 文案）；悬浮层文字颜色 token；高度用 `min(460px, 50vh)` 或容器自适应，body 最高 60vh 滚动；loading padding 16 |
| S5 | **Should fix** | 流转记录表：`FlowRecordTable.tsx:62-95` 状态圆点颜色写死；`:206,229-231` 文件大小/签字图片边框背景写死；`actionColor` 返回 Tag 颜色名（可保留）。截图：09 | DESIGN「颜色」token；「字号」元数据 12；表格宽固定 960 | 状态圆点/图标改 token（success/primary/default/error）；附件大小 12 元数据用 `colorTextTertiary`；签字图边框用 `colorBorderSecondary`、背景 `colorBgContainer`；表格保持 `scroll.x` 横向滚动、表头通过容器滚动吸顶 |
| S6 | **Should fix** | 签字板：`SignaturePad.tsx:125` 笔迹 `#1f1f1f`；`:200-202` 边框 `#d9d9d9`、背景 `#fff`；`:216` 提示 rgba。截图：07 | DESIGN「颜色」token（签字板笔迹也可从 token 读取） | 组件内 `const { token } = theme.useToken()`：笔迹 `token.colorText`、边框 `token.colorBorder`、背景 `token.colorBgContainer`、提示 `token.colorTextTertiary`；无需保留字面色值 |
| S7 | **Should fix** | 状态标签：`StatusTag.tsx:23-54` 五套写死色板，`:74-99` 内联写死；`shared/workflow/status.ts:35-60` 只查当前字典，查不到回退默认标签；集中页筛选候选也无跨字典解析与同名后缀。截图：05、17、18 | DESIGN「颜色」：附图状态色按字典项 `color` 对应 antd 状态色 token，不写十六进制；附带修正 Q06-3 | 颜色映射到 antd token：`processing→colorInfo*`、`success→colorSuccess*`、`warning→colorWarning*`、`error→colorError*`、`default→colorFill*/colorTextSecondary/colorBorderSecondary`；`engine/rules/workflowStatus.ts` 新增 `resolveStatusOption(optionId, platform)` 在全部字典中查找（返回 label/color/所属字典名）；`statusTagOf`、`StatusTag`、集中页行与筛选候选、台账列表筛选候选统一使用；筛选候选同名标签追加「（字典名）」 |
| S8 | **Should fix** | 审批附件：`ApprovalAttachments.tsx:72` 文件大小 rgba；提示 12px。 | DESIGN「颜色」「字号」元数据 12 可保留，但颜色需 token | 大小改 `colorTextTertiary`；提示保持 12（元数据说明可 13？按业务说明升 13），删除图标已有 Tooltip/aria 保留 |

---

## 四、流程审批集中页（`workflow-center/**`）

| # | 级别 | 位置（文件:行 / 截图） | 违反规则 | 修法 |
|---|---|---|---|---|
| C1 | **Should fix** | 选择台账弹窗：`workflow-center/index.tsx:737` 宽 480、`:775` loading padding 24、`:777` 文字 rgba；`Modal` 无 body 滚动。截图：05（走查时补弹窗） | DESIGN「表面」560 档、「颜色」「间距」 | 宽度改 560；loading padding 16、文字 `colorTextTertiary`；body 最高 60vh |
| C2 | **Should fix** | 查看记录弹窗：`RecordViewModal.tsx:50` 宽 800、`:73` padding 32、`:75` loading 文字 rgba。 | DESIGN「表面」720 表单档、「颜色」「间距」 | 宽度改 720；padding 16；文字 token；body 内部滚动最高 60vh |
| C3 | **Should fix** | 页面卡片与间距：`workflow-center/index.tsx:506` `12px 24px 16px`、`:511`/`:647` `16px 20px`、`:538` `16px 20px`、`:649-654`「列表数据」16px；`:75` 查询项 `minWidth:190`。截图：05、17 | DESIGN「间距与布局」页面级 16、区块 12、控件 8、不要 20/24；分节标题 13/600 | childrenContentStyle 改 `12px 16px 16px`；卡片 body `16px`；筛选 gap `12px 16px`；「列表数据」13/600；输入项宽度保持 180–340（当前 minWidth 190 可改 180） |
| C4 | **Should fix** | 列表表格压测：`workflow-center/index.tsx:396-482` 发起人列固定 90px，长姓名（`Aleksandra Wiśniewska-Kowalczyk`）逐 ~7 字符换行成 7 行；单据名称、部门无截断/title；行高被撑高。截图：17 | 任务压测要求「截断加 title」；emil-break-ui「Truncate, wrap, or clamp」「Text overflows its box…」；DESIGN 界面紧凑 | 文本列使用 `ellipsis: { showTitle: true }`（或自定义 `Typography.Text ellipsis={{ tooltip }}`）；发起人列宽至少 120、部门 160、单据名称 240；对长英文加 `overflow-wrap: anywhere`；全表保持横向滚动 |
| C5 | **Should fix** | 页签与操作列：`workflow-center/index.tsx:664-667` 页签标签未压缩显示 `1004` / `1014`；`:466-479` 操作按钮写死链接色、删除为文字；`:408` 标题链接 `#1677ff`；`WORKFLOW_DOC_OP_LABELS` 文案保持。截图：05、17、20 | 任务压测「页签数量 999+」「数字用等宽」；DESIGN「交互」删除图标 + Tooltip；「颜色」token | 页签标签计数用 `formatCount`（`999+`）并加 `tabular-nums`；标题链接用 `colorLink` token；操作列删除改为垃圾桶图标 + Tooltip（aria-label「删除」），其余保留文字操作；时间列加 `tabular-nums` |
| C6 | **Should fix** | 空状态：`workflow-center/index.tsx:681-731` 失败态有按钮但空态只有「暂无数据」。截图：19 | DESIGN「交互」空状态说明；emil-design-foundations「Empty states explain and act」 | `Empty` 的 description 按「是否有筛选条件」区分：有筛选 →「未找到符合条件的单据，可调整筛选条件或重置后重试」；无筛选 →「当前页签暂无单据」 |
| C7 | **Should fix** | 状态列与筛选候选：`:433-445` 直接用 `row.status`；`:596-616` 直接用 `filtersReq.data.statuses` 的 label，没有跨字典解析，也没有同名后缀。 | 附带修正 Q06-3；DESIGN「颜色」字典状态色 | 行状态用 `resolveStatusOption(row.status.optionId, { optionSources })` 解析后再传给 `StatusTag`；筛选项用 `resolveStatusOption` 重新解析，候选同名标签追加「（字典名）」，在 `workflow-center/query.ts` 提供纯函数并补测试 |

---

## 五、APP 端 Q05 界面（`runtime/app/**`）

| # | 级别 | 位置（文件:行 / 截图） | 违反规则 | 修法 |
|---|---|---|---|---|
| A1 | **Blocking** | 任务列表写死色值遍布整页：`AppTodoPage.tsx:69-734`（节点标签、错误文字、标题、字段、页签 badge、指示条、筛选/新增按钮、选择台账列表）；`AppWorkflowFilterDrawer.tsx:133-211` 标签色；`AppProgressPage.tsx:52-793`；`AppApprovalPage.tsx:174-426`；`AppNodeCandidatesSheet.tsx:180-321`；`runtime/app/appWorkflow.ts:383-390`（头像色板）。截图：10-18 | DESIGN「颜色」+ `verify` 阻断 | 全部改 `theme.useToken()` 与 token 派生 CSS 变量；头像色板改为 antd 预设色 key（`blue/purple/cyan/orange/magenta/geekblue`），由组件映射 token 值 |
| A2 | **Should fix** | 任务列表字号/间距/自绘控件：`AppTodoPage.tsx:370-529`（loading padding 48、marginTop 12、card padding 14、marginBottom 10、gap 6、标题 16、字段 13）；`:589-664` 自绘 tablist（font 13，badge font 10）；`:541-555` 筛选按钮写死白底/半透明白；`:678-744` 选择台账 Drawer 内自绘按钮与写死边框。截图：10、18 | DESIGN「字号」「间距」「组件与实现」；emil-mobile-native 触控≥44；emil-break-ui | 间距收敛 4/8/12/16（如 14→12、10→8/12、48→32 或 24 外留白可保留视觉但用 16+16 组合）；badge 字号≥12；筛选/新增按钮改 antd Button + token；选择台账列表改 antd Button block；保留 APP 底部面板（Drawer）与 44px 触控 |
| A3 | **Should fix** | 任务列表压测：长标题（中文/英文）在卡片标题占 4-5 行且没有全文入口；节点名标签 `whiteSpace: nowrap` 无最大宽度，长节点名会挤压标题；字段值无 `overflow-wrap:anywhere`；页签 5 个在 360px 宽度下「全部」被裁且 999+ 时更宽；空态只有「暂无数据」。截图：18、21、22 | 任务压测要求（超长名称、空列表、999+）；emil-break-ui「Text overflows…」「Badge wraps」「Truncated text with no way to read it」；DESIGN 交互空态说明 | 卡片标题 `-webkit-line-clamp: 2`（或 `line-clamp:2`）+ `title`；节点标签 `maxWidth: 140 + ellipsis + title`，`flex-shrink: 0`；字段值 `overflowWrap: 'anywhere'`，标签 `flexShrink:0`；计数 `formatCount`（999+）+ `tabular-nums`；页签容器保留横向滚动并加可滚动提示（或收紧间距与 badge 宽度，确保 999+ 可滚动到达）；空态按页签给说明（如「暂无待办任务」） |
| A4 | **Should fix** | 审批页：`AppApprovalPage.tsx:174-181` 进度按钮写死白/透明；`:234-299` footer 写死背景/边框/浅兰/主色；`:391-448` 更多动作面板自绘按钮与写死色；任务 Q05-3：三项操作全关时「更多」仍显示且禁用（Q05 报告已知差异，UX1 要按 Q03 裁定隐藏）；`:141` 标题等。截图：12、13 | 附带修正 Q05-3「没有可用操作时隐藏更多，和 Web 一致」；DESIGN「颜色」「组件与实现」；emil-design-foundations「One primary action」 | `hasOperations === false` 时不渲染「更多」按钮，仅保留「暂存」「审批」；所有颜色 token；动作项改 antd Button block + token 图标底色；footer 背景/顶部分隔线 token；保留现有审批/暂存/更多交互与 aria-label |
| A5 | **Should fix** | 审批进度：`AppProgressPage.tsx:52-80` 四态样式写死；`:82-121` 图标/圆点写死；`:130-163` InfoLine 写死；`:222-266` 预览浮层写死；`:372-390` 状态标签写死；`:498-508` 候选链接写死蓝；`:615-731` 流转卡片写死；`:759-795` 自绘 tablist。截图：14、16 | DESIGN「颜色」「字号」「间距」「组件与实现」；emil-mobile-native | 四态映射 token（done→success、active→warning、pending→default、skipped→textTertiary/border）；图标/文字/边框/阴影/遮罩全部 token；时间/耗时加 `tabular-nums`，32/15/14→13/12 层级；tablist 改 antd `Tabs`（保留文案与标签测试）或至少 token 与语义化；保留现有时间线四态与候选人交互 |
| A6 | **Should fix** | 可参与审批人员面板：`AppNodeCandidatesSheet.tsx:180-321` 写死标题/人数/边框/头像/名字/部门/标签；`:234-297` 行内布局对超长人名/部门没有 `min-width:0` 与 `overflow-wrap:anywhere`（部门行有 break-word，姓名没有）；`:298-324` 加载更多/没有更多文案与颜色。截图：15（走查时可加超长压测） | DESIGN「颜色」「字号」；emil-break-ui「long name/email overflow」「Badge wraps」 | 全部颜色 token；头像色板由 appWorkflow 导出 token 预设色；姓名/部门加 `minWidth:0, overflowWrap:'anywhere'`，标签 `flexShrink:0`；底部说明 12px 元数据；保留分页/去重/关闭交互 |
| A7 | **Should fix** | 筛选抽屉：`AppWorkflowFilterDrawer.tsx:125-233` 标签颜色写死 rgba，字号 13 可保留；底部按钮为 antd Button 但布局 gap 8 合规；筛选项含 4 项间距 16 合规。截图：11 | DESIGN「颜色」token | 标签改 `colorTextSecondary`；保留现有 Drawer 结构、重置/取消/确定交互 |

---

## 六、压测结论（emil-break-ui 方法）

压测数据通过数据边界注入（临时修改浏览器内 `lowcode-demo:v1`，走查后已重置恢复种子），未改组件 DOM/CSS：

| 压测项 | 最坏值 | 当前表现（改动前） | 结论与修法 |
|---|---|---|---|
| 超长单据名称（中文） | `超长设备名称：LNG储罐区3号低温泵机组及其配套安全联锁与紧急切断阀系统年度检修申请记录（2026年度第四季度专项）` | 集中页「单据名称」列换行 4-5 行、行高突变，无 `title`；APP 卡片标题占 4 行，无全文入口。截图：17、18 | Should fix：集中页列 `ellipsis + title`；APP 卡片标题 `line-clamp: 2` + `title`；长文本 `overflow-wrap:anywhere` |
| 英文名称 / 含版本号文件名 | `Quarterly Fire Protection System Inspection and Maintenance Work Order — Building 12, North Campus (Approved) v12.pdf` | 集中页 230px 列断行成 6 行、可读性差；APP 卡片标题可换行但较长；顶栏页签「全部 14」被裁。截图：17、18 | Should fix：集中页名称/发起人/部门均截断 + title；APP 标题 clamp + tooltip；页签容器确保可滚动/不被裁切 |
| 超长人名（带变音符号/连字符） | `Aleksandra Wiśniewska-Kowalczyk` | 集中页发起人列宽 90px，按 ~7 字符断成 7 行，行高失控（截图 17）。 | Should fix：发起人列加宽 + ellipsis + title；`overflow-wrap:anywhere` 仅作为最后兜底，不再逐字断在窄列 |
| 超长部门名 | `信息技术与数字化转型运营中心（华东区）` | 集中页部门列换行 3-4 行；APP 底部身份标签超长但可显示（演示面板不在范围）。截图：17 | Should fix：部门列 ellipsis + title；APP 候选人副标题 `minWidth:0` + `overflowWrap:anywhere` |
| 0 条记录 / 空列表 | 集中页关键词 `ZZZ-不存在的单据`（0 条）；APP 我的已办 0 条 | 集中页仅显示「暂无数据」；APP 仅显示「暂无数据」，没有说明原因或下一步。截图：19、22 | Should fix：按筛选/页签补说明文案（见 G7） |
| 页签数量 999+ | 注入 1000 条草稿后：`我的暂存 (1004)`、`全部 (1014)`；APP 角标 `1004` | 集中页页签标签直接显示 4 位数；APP 角标变宽，原本已接近满宽的五页签被挤出可视区（截图 20、21）。 | Should fix：计数 `formatCount` → `999+`；数字 `tabular-nums`；收紧 APP 页签间距与 badge 宽度并保留横向滚动可达（`overflowX:auto` + 可滚动提示） |
| 超长节点名（APP 卡片右上标签） | 节点名较长时标签 `whiteSpace:nowrap` 且未限宽 | 代码审查定位（`AppTodoPage.tsx:450-452`）会把标题列压得很窄；本次截图未单独造长节点名，修复时一并处理 | Should fix：节点标签 `maxWidth` + 省略 + `title`，并保持 `flexShrink:0` |
| 全部状态同时出现 / 同名状态标签 | 切字典后旧记录 `oi-wf-*` 与新记录 `oid-*` 共存 | 集中页状态行依赖服务回退 label；筛选候选未按所属字典解析，同名标签无法区分（Q06-3） | Should fix：`resolveStatusOption` 全字典解析，筛选候选同名追加「（字典名）」（见 S7、C7） |
| 200% 缩放 / 长文本表单 | 320px 容器 | 本次走查未覆盖浏览器 200% 缩放；代码层面弹窗宽度用 `min(1080px, 92vw)`、APP 输入框保持 16px（app.css 范围外） | 收尾用 `emil-ui-review` 自查；弹窗 body 60vh 滚动保证小屏可用 |

---

## 七、改动顺序

1. 先建立 token 基础设施（antd token → 局部 CSS 变量）并替换范围内所有写死颜色；
2. 统一弹窗宽度三档与内部滚动；替换自绘按钮/页签为 antd 原生组件；
3. 节点面板扁平化、InfoTip、删除图标、新增按钮、字号间距收敛；
4. 压测修复（截断 + title、等宽数字、999+、空状态说明）；
5. 附带修正 1～4（卡片字段、隐藏更多、resolveStatusOption、字段删除影响清单）；
6. 补测试并运行 `verify.mjs --full`、`antd lint`、浏览器并排走查。
