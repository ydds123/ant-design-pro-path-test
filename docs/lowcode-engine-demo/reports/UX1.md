# UX1 报告

分支：`ydds123/lowcode-UX1`

## 完成情况（逐条对应验收清单：✅ / ⚠️ 部分 / ❌ 未做 + 一句证据）

### 自动验收

| 验收项 | 结论 | 证据 |
|---|---|---|
| 1. 「界面约定检查」范围内文件 `modal-width` 为 0 | ✅ | `node scripts/lowcode/taste-check.mjs`：`modal-width 19`（含基线）→ 9（剩余均为范围外存量）；范围内 `workbench/workflow/**`、`shared/workflow/**`、`workflow-center/**` 与 Q05 APP 文件为 0；12 个弹窗全部改为 560 / 720 / `min(1080px, 92vw)` 三档 |
| 2. 范围内 `raw-color` 降为 0 | ✅ | 总 `raw-color 709` → `367`（范围内 0；剩余 367 处全在范围外存量文件与 `app.css` / `PhoneFrame` 等既有代码）。逐文件脚本复核：范围内的 60 个非测试文件 `raw-color` 0、`modal-width` 0；签字板笔迹、canvas、bpmn 渲染器也改为 `theme.useToken()` 取值或 CSS 变量，未留无法用 token 表达的例外 |
| 3. 已有测试全部通过；改了结构的组件补测试 | ✅ | `verify --full`：`Test Suites: 113 passed, 113 total`，`Tests: 749 passed, 749 total`（改动前 112/736）；新增 `shared/workflow/tokens.ts`、`workflow/form-designer/deleteConfirm.ts` 与测试 |
| 4. `verify --full` 通过，报告贴出改动前后数量 | ✅ | 见下方「verify --full 汇总输出」；本次改动前后界面约定检查：`raw-color 709 → 367`、`modal-width 19 → 9`、`drawer-web 1 → 1`（无新增） |
| 5. 附带修正：卡片字段规则 / 隐藏「更多」/ 旧字典状态 / 删除确认影响清单 | ✅ | 测试：`runtime/app/__tests__/appWorkflowQ05.test.ts`（卡片前 4 列排除标题与状态、仅标题/状态时回退、超过 4 列只取 4 列）；`AppApprovalPage.test.tsx`（三项操作全关时隐藏「更多」）；`shared/workflow/__tests__/status.test.ts`、`workflow-center/__tests__/query.test.ts`、`shared/filters/__tests__/statusOptions.test.ts`（旧字典写入记录按旧字典显示、同名标签追加「（字典名）」）；`workbench/form-designer/__tests__/deleteConfirm.test.ts`（确认框影响清单与发布确认一致，包含「流程」引用） |

### 界面验收（Orca 内置浏览器走查）

> 改动前截图在 `docs/lowcode-engine-demo/reports/UX1/before/`，改动后在 `after/`，与附图的并排对比以及改动前后对比在 `reports/UX1/并排-*.png`、`改动前后-*.png`、`压测-*.png`。
> 走查中临时在 `config/config.ts` 关闭 MFSU 启动开发服务器，走查结束已还原，不在任何提交中；演示数据压测后已重置回种子。

| 验收项 | 结论与证据 | 截图 / 并排对比 |
|---|---|---|
| 流程设计器：选中审批节点，右栏 | ✅ 节点「部门负责人审批」选中后右栏显示「流程节点配置」：分节标题带 3×14 主色竖条（基础属性 / 表单内容 / 节点操作配置 / 审批人员 / 签字人员 / 节点转流方式），背景解释收进 info 图标，节点状态说明已移入 InfoTip，「按以下条件的交集确定…」直出文案移除；属性面板内边距 10，支持人员配置入口改为 antd `Button`（filled primary） | `after/02-流程设计器-选中审批节点.png`；`并排-web-02-流程节点配置.png` |
| 流程设计器：表单内容弹窗 | ✅ 宽度 720（原 780），表头吸顶（`scroll.y=360`），底部「确定」可见；分类来源锁定与系统写值提示使用 token 颜色、字号 13 | `after/03-表单内容弹窗.png`；`改动前后-03-表单内容弹窗.png` |
| 流程设计器：连线条件弹窗 | ✅ 宽度 720（原 820），每行删除改为垃圾桶图标 + Tooltip + aria-label，行内「新增」保留现有系统「在下方新增」交互（图标按钮），底部增加整行虚线「新增条件」；footer 改为 antd 按钮；无横向滚动 | `after/04-连线条件弹窗.png`；`改动前后-04-连线条件弹窗.png` |
| 集中页：五个页签、操作列、新增时选择台账 | ✅ 五个页签「我的暂存 / 我发起的 / 我的待办 / 我的已办 / 全部」及计数完整；筛选区 13px 标签、卡片内边距 16、间距 12/16；操作列删除改为垃圾桶图标 + Tooltip（aria-label 仍为「删除」）；新增选择台账弹窗宽 560（原 480），底部「取消 / 确定」修复 float 导致的遮挡 | `after/05-集中页.png`、`after/24-集中页-新增选择台账.png`；`并排-web-01-流程审批列表.png` |
| 集中页：审批弹窗 | ✅ 宽度 `min(1080px, 92vw)`（原 960），body 最高 60vh 内部滚动、无横向滚动条，底部「更多 / 暂存 / 审批」始终可见；loading 间距 16、颜色 token | `after/06-审批弹窗.png`；`并排-web-03-审批弹窗.png` |
| 集中页：审批确认 | ✅ 宽度 720（原 640），必填星/错误/标签颜色 token，错误与说明 13px；底部按钮去除 float 后位于弹窗内，表单体可 60vh 滚动 | `after/07-审批确认.png`；`改动前后-07-审批确认.png` |
| 集中页：审批进度（流程节点 / 流转记录） | ✅ 宽度 `min(1080px, 92vw)`（原 1040）；图例改为 antd Tag（未完成 / 进行中 / 已完成 / 未经过）；流转记录表头吸顶、时间/耗时等宽数字；节点画布与状态色全部 token 化 | `after/08-审批进度-流程节点.png`、`after/09-审批进度-流转记录.png`；`并排-web-04-审批进度-流程节点.png`、`并排-web-05-审批进度-流转记录.png` |
| APP：任务列表 | ✅ 页签改为 antd `Tabs`，五个页签与角标（含 999+）可完整显示/横向滚动；卡片字段按 Q05-1 只取 APP 列前 4 列并排除主标题与状态列（种子 L4 卡片显示「检修等级：一般」）；长标题 2 行截断并带 `title`，长节点标签限宽省略带 `title`；空态按页签给「暂无待办任务 / 暂无已办任务」 | `after/10-APP任务列表.png`；`并排-app-01-任务列表.png` |
| APP：筛选抽屉 | ✅ 四个筛选项标签颜色 token、字号 13，底部「重置 / 取消 / 确定」保留原交互；标签颜色由写死 rgba 改为 `colorTextSecondary` | `after/11-APP筛选抽屉.png`；`改动前后-11-APP筛选抽屉.png` |
| APP：审批页 | ✅ 标题「设备检修申请审批」、右上「审批进度 →」、可折叠表单与底部「更多 / 暂存 / 审批」保留；三项节点操作全关时隐藏「更多」（Q05-3）；操作抽屉项改 antd `Button`，颜色全部 token | `after/12-APP审批页.png`、`after/13-APP更多动作.png`；`并排-app-02-审批页.png`、`改动前后-13-APP更多动作.png` |
| APP：审批进度、可参与审批人员 | ✅ 页签改 antd `Tabs`；四态卡片/标签/图标/时间线/附件/签字颜色 token 化，时间与耗时等宽；「可参与审批人员」面板标题、人数、头像色板（antd 预设色 key → token）、行标签 token 化，超长姓名/部门可换行且不挤标签 | `after/14-APP审批进度-流程节点.png`、`after/15-APP可参与审批人员.png`、`after/16-APP审批进度-流转记录.png`；`并排-app-03-审批进度与可参与审批人员.png` |
| 压测截图：超长名称 | ✅ 注入超长中文单据名、超长英文名（含版本号）、`Aleksandra Wiśniewska-Kowalczyk`、长部门名后：集中页 4 行全部单行省略并带 `title`，表头与行高稳定；APP 卡片标题 2 行省略带 `title`，长节点标签限宽省略 | `after/17-压测-集中页-超长名称.png`、`after/18-压测-APP列表-超长名称.png`；`压测-17-超长名称-集中页.png`、`压测-18-超长名称-APP.png` |
| 压测截图：空列表 | ✅ 集中页筛选无结果显示「未找到符合条件的单据，可调整筛选条件或重置后重试」；APP「我的已办」空显示「暂无已办任务」 | `after/19-压测-集中页-空列表.png`、`after/22-压测-APP列表-空列表.png`；`压测-19-空列表-集中页.png`、`压测-22-空列表-APP.png` |
| 压测截图：999+ | ✅ 注入 1000 条草稿后集中页页签显示「我的暂存 (999+)」「全部 (999+)」；APP 角标显示 `999+`，五页签可横向滚动访问 | `after/20-压测-集中页-999加.png`、`after/21-压测-APP列表-999加.png`；`压测-20-999加-集中页.png`、`压测-21-999加-APP.png` |
| 附带修正 4：有记录值字段删除确认框影响清单 | ✅ 表单设计器删除「检修设备」（有记录值）弹确认框显示「保存并发布后，该字段将从表单中移除，历史记录里的值一并清除。」+「检修设备：影响 表单、列表、APP 卡片、流程」，按钮仍为「取消 / 保存并发布」；无记录值字段路径保持直接删除不弹确认 | `after/23-有记录值字段删除确认影响清单.png` |

## 参考的现有代码

只读查看了：

- `E:\HSE\welleyao-hse-web\src\bpmnhdt\panel\SequenceFlowPanel.vue`：逻辑流程配置弹窗的字段 / 判断方式 / 值三列、每行可添加（插入到本行后）/ 删除、底部按钮；本次保留「行内新增」交互，仅把删除改成垃圾桶图标并新增底部整行虚线「新增条件」。
- `E:\HSE\welleyao-hse-web\src\bpmnhdt\panel\TaskPanel.vue`：审批节点基础属性（节点名称、默认审批意见、节点状态）、表单内容与节点操作配置入口、四维度审批人员配置；核对控件顺序与入口文案未变。
- `E:\HSE\welleyao-hse-web\src\components\Process\submitVerify.vue`：审批弹窗内的附件白名单（doc/docx/xls/xlsx/ppt/txt/pdf/zip）、审批意见、退回 / 终止 / 转办按钮；确认 footer 使用原生按钮组，本次仅统一为 antd `Button` 并修复 footer 布局。
- `E:\HSE\welleyao-hse-web\src\components\Process\approvalRecord.vue`：审批进度「流程节点 / 流转记录」双页签与流程节点图；本次保持 tab 名与交互，只调整弹窗宽度/图例组件与 token 颜色。
- `E:\HSE\welleyao-hse-web\src\views\workflow\task\*.vue`：待办/已办/发起/全部等任务列表与操作入口；集中页与 APP 任务列表的页签和操作列沿用既有交互。
- `E:\HSE\welleyao-hse-plus\...\service\impl\ActTaskServiceImpl.java`、`ActHiTaskinstServiceImpl.java`：审批、退回、终止、转办的动作语义；本次未改任何流程动作语义。

## verify --full 汇总输出

```text
✅ TypeScript（本模块错误 0 个）

✅ Biome lint

⚠️ 界面约定检查（宽度、抽屉只告警）
界面约定检查：raw-color 367，modal-width 9，drawer-web 1（含基线）
没有超出基线的新违规

✅ Jest 单元测试
Test Suites: 113 passed, 113 total
Tests:       749 passed, 749 total

✅ 生产构建（max build）

================ 汇总 ================
✅ TypeScript（本模块错误 0 个）
✅ Biome lint
✅ Jest 单元测试
✅ 生产构建（max build）

全部通过
```

### antd lint 摘要

`npx antd lint src/pages/lowcode-engine --format json`:

- `summary: { total: 3, deprecated: 3, a11y: 0, usage: 0, performance: 0 }`
- 3 条均为存量文件、非本任务改动文件：`shell/LowcodeWrapper.tsx:59`（Spin `tip`）、`workbench/form-designer/properties/ConditionalDefaultsEditor.tsx:561`（Alert `message`）、`workbench/form-designer/properties/index.tsx:186`（Collapse `expandIconPosition`）。本任务改动或新建文件 deprecated 0 条。

## 与规格的偏差

1. **弹窗宽度档位选择**：按内容选择 560 / 720 / `min(1080px, 92vw)`：节点操作、转办、集中页选择台账、退回/终止用 560；连线条件、表单内容、审批确认、记录查看用 720；审批弹窗、人员穿梭、审批进度用 `min(1080px, 92vw)`。大弹窗 body 均限制 `maxHeight: 60vh`、`overflowY: auto`、`overflowX: hidden`（避免 antd 表单负边距产生横向滚动条），footer 始终在弹窗内；修复了原 `<Space style={{ float: 'right' }}>` 在 antd v6 Modal 中 footer 高度塌陷、按钮被弹窗底边裁切的既有缺陷（涉及集中页选择台账、审批确认、退回、终止、转办）。
2. **新增按钮**：连线条件弹窗保留 Q02 对照的现有系统「每行可添加（插入到本行后）」交互，以图标按钮保留；同时按 DESIGN.md 增加整行虚线按钮「新增条件」（追加到末尾），文案以「新增…」开头。未把行内插入改为仅末尾追加。
3. **状态字典筛选（Q06-3）**：为满足「台账列表的『流程状态』筛选候选也改用 `resolveStatusOption`」，改动了任务「可改文件」未明确列出的 `shared/filters/FilterControl.tsx`、`shared/filters/statusOptions.ts` 与 `runtime/web/LedgerPage.tsx`（传入 `optionSources` / `statusSourceId`，仅状态筛选相关）。筛选候选判定状态字典的规则：默认状态字典、台账当前状态字典、含 `color` 项的字典、名称含「状态」的字典；同名标签追加「（字典名）」。如认为应改由其他任务实现，请告知。
4. **`resolveStatusOption` 位置与返回值**：新增在 `engine/rules/workflowStatus.ts`（`workflow*.ts` 内仅新增该函数与导出类型，未改其他既有函数语义）；返回 `{ optionId, label, color, sourceId, sourceName }`，全部字典找不到时才对默认状态 id 兜底，未知 id 保留 id 本身而不回退默认标签。`statusTagOf` 改为调用它（返回值仍严格为 `{ label, color }`，兼容既有测试）。
5. **集中页行状态**：除 `StatusTag` 外，集中页列表行状态与筛选候选用 `workflow-center/query.ts` 的 `resolveRowStatus` / `buildStatusFilterOptions` 再解析一次（并用 `formatCount` 将 >999 显示 `999+`），因此不修改 `engine/service/workflowDocs.ts` 也能按所属字典显示历史记录。
6. **APP 页签与 `app.css`**：Q05 自绘 tablist 改为 antd `Tabs`；因 antd Tabs 的 `.ant-tabs-nav-operations` 仍占 58px 导致「全部」页签被挤出，在 `runtime/app/app.css` 增加 6 条布局规则（仅布局，无颜色变化）隐藏溢出占位、允许页签横向滚动；`AppTodoPage` / `AppProgressPage` 的 `Tabs` 共用 `.lc-app-workflow-tabs` 类。手机外框颜色未动。
7. **Q06-4 字段删除**：严格保留用户设计的两条路径：无记录值字段不弹确认直接 `deleteCustomField(form, fieldId, [])` 从画布移除；有记录值字段确认框保留「保存并发布」，只新增 `pendingDeleteImpacts(snapshot, fieldId)` 生成的影响清单行（格式与发布确认框一致：`字段名：影响 表单、列表、APP 卡片、流程`）。因此 `workflow-q06-walkthrough.test.ts` 第 1 条测试改为「有记录值字段」语义（原「已发布但无记录值置待删除」已被 UX1 1.5-4 推翻）；`engine/rules/canvasOps.ts` 未改。
8. **APP 卡片字段（Q05-1）**：按裁定排除 `appStyle === 'title'` 的主标题列与 `sys:status` 列后再取前 4 列；种子 L4 列表列中仅「检修等级」可用，因此卡片只显示 1 行字段（状态仍在右上角标签显示），这是规则直接结果。
9. **「移除」按钮**：人员穿梭弹窗右侧「移除」改为垃圾桶图标 + Tooltip + aria-label（可访问名称含姓名），不再显示文字「移除」；`ApprovalAttachments` 的移除附件按钮补充 Tooltip。
10. **删除字段确认框测试**：为避免为渲染整个表单设计器引入大量 mock，抽出了 `workbench/form-designer/deleteConfirm.ts`（确认文案与影响清单行格式化函数）并单测；确认框组件已调用它，并在浏览器走查中截图验证（`after/23-有记录值字段删除确认影响清单.png`）。
11. **未改范围外存量**：`LedgerPage.tsx`、`FilterControl.tsx`、form-designer index 中原有写死颜色未顺手改动（按「范围以外的界面一律不动」）；因此全仓 `raw-color` 统计仍保留范围外基线 367。

## PRD 之外自拟的文案

- `空态`：集中页「未找到符合条件的单据，可调整筛选条件或重置后重试」「当前页签暂无单据」「暂无可新增的审批台账，请先确认台账已发布并启用审批」；APP「暂无待办任务」「暂无已办任务」「当前页签暂无单据」「暂无可参与审批人员，可能是审批人员尚未配置或交集为空」。
- `按钮/提示`：连线条件底部「新增条件」、行内按钮 Tooltip「在下方新增条件」/「删除条件」、附件删除 Tooltip「移除附件」。
- `InfoTip`：审批人员「审批人员按人员、部门、岗位、角色四个条件的交集确定，未配置的条件不参与；四维度都未配置或交集为空时所有人可办理」；抄送人员对应文案；节点状态「默认通用，可自行配置状态的数据字典」。
- `删除确认框`：保留原提示「保存并发布后，该字段将从表单中移除，历史记录里的值一并清除。」，新增影响行 `字段名：影响 …`（与发布确认框一致）。

## 待 Claude 确认

1. `shared/filters/FilterControl.tsx`、`shared/filters/statusOptions.ts`、`runtime/web/LedgerPage.tsx`（仅状态筛选传参）与 `runtime/app/app.css`（仅页签布局规则）超出「范围」逐项列举，但为完成 Q06-3 与 APP 页签可读性所必需，请确认是否接受。
2. UX1 1.5-4 要求无记录值字段直接移除，不再置待删除：若该字段已发布且被流程/列表引用，直接移除后保存/发布校验可能提示引用失效，需要用户再调整引用。这是按用户决定保留的原有设计路径，请确认该已知影响可接受（Q06 曾为此改为置待删除，本次按要求回退 UI 行为、纯函数 `canvasOps` 未改）。
3. `resolveStatusOption` 对「同名标签」后缀使用字典项的 `source.name`（如「流程状态（通用）」「检修审批状态」），嵌套括号显示为 `待审批（流程状态（通用））`；如果希望去掉内层括号或改用短名请告知。
4. APP 任务列表 999+ 时五个页签总宽超过 390px 手机外框，使用隐藏滚动条的横向滚动（可拖动访问「全部」）；是否接受该横向滚动方案，或改为缩短页签文案/更多菜单。
5. `Q05-1` 后种子 L4 的任务卡片只显示「检修等级」一行（其余 APP 列为主标题/隐藏/状态）；符合裁定但视觉较空，请确认是否需要调整种子列配置（本次未改种子）。

## 提交列表

- `ab12f5f7` docs(lowcode): 新增流程审批界面审查（UX1）（第一个提交：`reviews/UX1-ui-review.md`）
- `90f64d93` feat(lowcode): 流程审批界面按 DESIGN 对齐并完成附带修正（UX1）
- `24987fd8` fix(lowcode): 弹窗底部按钮改为弹性布局并隐藏横向滚动（UX1）
- 本报告与 `reports/UX1/` 截图/并排对比图为 docs(lowcode) 提交（UX1）
