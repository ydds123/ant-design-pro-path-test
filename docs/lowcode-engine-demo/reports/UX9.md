# UX9 报告

分支：`ydds123/lowcode-UX9`（工作区 `lowcode-UX9`，基于已合并 FX15 的 `feat/lowcode-engine`）
日期：2026-12-18
规格：`docs/lowcode-engine-demo/tasks/UX9-APP走查修复.md`
原文：`docs/lowcode-engine-demo/reviews/feedback-2026-12-18/APP走查报告-20261218.md`（按优先级逐条处理）

## 完成情况（逐条对应规格）

### P0

- ✅ **1. 卡片字段名过长撑破卡片**：
  - `WorkflowDocCard` 字段名列改为 `maxWidth: '40%'` + `minWidth: 0` + `overflow: hidden` + `textOverflow: 'ellipsis'` + `whiteSpace: 'nowrap'`，`title` 放字段全名；字段值最多显示 3 行（`-webkit-box` + `WebkitLineClamp: 3` + `overflow: hidden`），`title` 保留完整值。
  - 补充了 32 字字段名用例（`ux9-workflow-card.test.tsx`）。
  - 附带：右侧标签区 `minWidth: 0`、`maxWidth: '55%'`、`flexWrap: 'wrap'`；节点标签 `maxWidth: 'min(140px, 100%)'`。
- ✅ **2. 右下角 FAB 遮挡卡片「更多操作」**：
  - 常规台账、审批台账、任务列表的列表内容区在显示 FAB 时预留右侧 72px、底部 88px 安全区；常规台账原先放在内容区内 `sticky` 的 FAB 改为 `PhoneFrame` overlay 层的 `absolute right: 16 / bottom: 16`（与审批台账、任务列表一致），保证卡片和「更多操作」不会被 FAB 压住。
  - 浏览器实测：`巡检点台账` 列表滚到底 25 条记录，FAB 与所有「更多操作」按钮重叠数 `0`；列表 `paddingRight=72px`、`paddingBottom=88px`。

### P1

- ✅ **3. 筛选抽屉控件太小**：
  - `app.css` 在 `#lowcode-app-phone-screen .ant-drawer` 作用域内统一：输入框/选择器/日期选择器/数字输入高度 44px，输入字号 16px；清空图标（输入框、选择器、日期选择器）可点区域扩大到 44×44。
  - 适配 antd v6 Select 根节点（`.ant-select`，没有 `.ant-select-selector`）：`min-height: 44px !important`、`align-items: center`，placeholder/content/input 字号 16px。
  - 浏览器实测：输入框外层高 44px（内层 input 42px，字号 16px）、TreeSelect/Select 高 44px、RangePicker 高 44px、`ant-input-clear-icon` 44×44px。
- ✅ **4. 页签触控区太小、计数溢出**：
  - `app.css` 页签触控高度统一 44px，`flex: 1 0 auto` 均分可用宽度、间距均匀；页签栏 `overflow-x: auto` 且隐藏滚动条。
  - 新增 `runtime/app/AppWorkflowTabs.tsx` 包装 `WorkflowTabs`：溢出时左右边缘按滚动位置显示渐隐提示；初次进入与切换页签时把激活页签自动滚到可见区域，并监听滚动/尺寸变化更新提示。
  - 浏览器实测：注入 999+ 后 `ant-tabs-nav-wrap` 为 `scrollWidth=432 > clientWidth=366`，左侧位置显示右侧渐隐，滚到最右 `scrollLeft=66` 显示左侧渐隐；点击「全部」后自动滚动到最右且激活页签完整可见；页签高度全部 44px。
- ✅ **5. 长状态标签溢出**：
  - `WorkflowDocCard` 用 `.lc-app-status-wrap` 包裹 `StatusTag`，包裹层 `title` 放全名、`minWidth: 0`、`maxWidth: '100%'`；`app.css` 对 `.lc-app-status-wrap > span` 强制 `display: inline-block` 并加 `max-width: 100%`、`overflow: hidden`、`text-overflow: ellipsis`、`white-space: nowrap`（覆盖 StatusTag 根节点内联 `inline-flex`）；右侧标签区限制 `maxWidth: '55%'` 且可换行。
  - 未直接改 `shared/workflow/StatusTag.tsx`（文件归属表未将其归入 UX9，见「待 Claude 确认」）；用 `app.css` 作用域 + 包裹层实现同样效果。
- ✅ **6. 卡片没有按下反馈**：
  - `WorkflowDocCard` 整卡按钮与常规台账卡片按钮加 `className="lc-app-card-button"`、`transition: background-color 120ms ease`；`app.css` 增加 `.lc-app-card-button:active { background: var(--lc-fill-tertiary) !important; }`（antd `colorFillTertiary` = rgba(0,0,0,0.04)），不改字重。
- ✅ **7. 下拉刷新在模拟器里用鼠标触发不了**：
  - `PhoneFrame` 增加 Pointer 事件（鼠标/指针，`pointerType === 'touch'` 时继续走原 TouchEvent，避免重复触发），滚动区加 `overscroll-behavior: contain`；
  - 阈值按阻尼 0.5 推算：`PULL_TRIGGER_DISTANCE = 64`（原始拖动位移），`PULL_THRESHOLD = 32`（阻尼后可见距离），拖动 64px 即提示「松开刷新」并触发刷新；最大可见下拉距离 72px 保持。
  - 浏览器实测：鼠标在任务列表顶部从 y=480 拖到 y=560，出现「松开刷新」；松开后 MutationObserver 捕获到「正在加载列表…」重新加载状态，列表恢复并保留数据。
  - **触控手感还需要真机确认**（阻尼、阈值与触摸滚动兼容性按规格要求在报告中注明）。
- ✅ **8. 筛选生效后看不出来**：
  - 新增 `runtime/app/filterChipModel.ts`（纯函数：流程筛选/台账分类与字段条件的可读标签、移除逻辑）+ `runtime/app/AppFilterChips.tsx`（列表上方可单独移除的 Tag 条件标签）；
  - 任务列表、普通台账、审批台账的筛选按钮加激活态（`aria-pressed`、主色/`colorPrimaryActive` + 边框/白底激活样式）和数量角标（antd `Badge` 显示已选条件数）；移除标签后重新请求列表。
  - 浏览器实测：任务列表输入「泵」应用筛选后按钮 `aria-pressed=true`、背景 `rgb(9, 88, 217)`、角标 `1`、条件标签「单据名称/编号：泵 ×」；普通台账输入「仓库」后标签「巡检点名称：仓库 ×」且列表明细只剩匹配记录。
- ✅ **9. 滚动条导致内容横向跳动 15px**：
  - `.lc-app-screen` 设置 `scrollbar-width: none`、`-ms-overflow-style: none`、`::-webkit-scrollbar { display: none; width: 0; height: 0; }`；浏览器计算样式 `scrollbar-width: none`，列表/无列表页面内容宽度均保持 374px（`scrollWidth === clientWidth === 374`）。
- ✅ **10. 主色统一为 antd 主色 token**：
  - `PhoneFrame.tsx` 通过 `theme.useToken()` 把标题栏/状态栏/FAB 等改为 `colorPrimary` 等 token，并注入 `--lc-*` CSS 变量给 `app.css` 使用；
  - `AppHome.tsx`、`AppPreviewPage.tsx`、`AppRecordForm.tsx` 全部内联主色/灰阶改为 antd token；`app.css` 全部写死颜色改为 `var(--lc-*)`（无任何十六进制/rgba 残留）。
  - 浏览器实测：L4 页面标题栏、状态栏、FAB、激活页签计数、页签下划线背景全部为 `rgb(22, 119, 255)`（antd `#1677ff`）。
  - 界面约定检查：`raw-color` 从基线 **352 降到 279**（本任务范围 5 个文件共移除 73 处原始颜色，`PhoneFrame.tsx` 15、`AppHome.tsx` 23、`AppPreviewPage.tsx` 6、`AppRecordForm.tsx` 7、`app.css` 22），无新增违规；基线由 Claude 刷新。

### 自动验收（测试文件与用例名）

- `src/pages/lowcode-engine/runtime/app/__tests__/ux9-workflow-card.test.tsx`
  - `UX9 APP 审批卡片边界与交互 › 32 字字段名不溢出：限宽 40%、单行省略、title 保留全名；字段值最多 3 行`
  - `UX9 APP 审批卡片边界与交互 › 长状态标签被截断：包裹层保留全名 title，标签区不超过卡片宽度`
  - `UX9 APP 审批卡片边界与交互 › 卡片按下反馈：120ms 背景过渡，按下浅灰底（token），不改字重`
- `src/pages/lowcode-engine/runtime/app/__tests__/ux9-phone-frame.test.tsx`
  - `UX9 APP 模拟器 pointer 下拉刷新 › 阈值按下拉 64px 与阻尼 0.5 推算为 32px`
  - `UX9 APP 模拟器 pointer 下拉刷新 › 鼠标/指针下拉 64px 触发刷新，不足阈值不触发；滚动区带 overscroll-behavior: contain`
  - `UX9 APP 模拟器 pointer 下拉刷新 › 刷新中显示「正在刷新…」`
- `src/pages/lowcode-engine/runtime/app/__tests__/ux9-app-layout.test.tsx`
  - `UX9 APP FAB 安全区 › 任务列表：列表底部与右侧给悬浮「+」留安全区`
  - `UX9 APP FAB 安全区 › 普通台账：列表底部与右侧给悬浮「+」留安全区`
  - `UX9 APP FAB 安全区 › 审批台账：列表底部与右侧给悬浮「+」留安全区`
  - `UX9 APP 筛选生效提示 › 任务列表：应用筛选后按钮显示激活态与数量角标，列表上方出现可单独移除的条件标签`
- `src/pages/lowcode-engine/runtime/app/__tests__/ux9-app-tabs.test.tsx`
  - `UX9 APP 页签大计数与自动滚动 › 计数 999+ 时页签横向溢出显示右侧渐隐提示，滚到中间两侧都有提示，切换页签自动滚到可见区域`
- `src/pages/lowcode-engine/runtime/app/__tests__/ux9-app-css.test.ts`
  - `UX9 APP 样式约定 › 页签触控高度至少 44px，页签栏可横向滚动并隐藏原生滚动条`
  - `UX9 APP 样式约定 › 筛选抽屉控件高度 44px、输入字号 16px、清空图标可点区域 44×44`
  - `UX9 APP 样式约定 › app.css 不再包含写死的十六进制或 rgb/rgba 颜色（全部走 token 变量）`
- `src/pages/lowcode-engine/runtime/app/__tests__/ux9-app-filter-chips.test.ts`
  - `UX9 已选筛选条件标签与筛选计数 › 流程筛选：关键字、发起人、当前节点、流程状态都能生成标签并单独移除`
  - `UX9 已选筛选条件标签与筛选计数 › 台账筛选：分类与字段条件生成标签，label/value 可读，移除只影响对应条件`

### 界面验收（Orca 内置浏览器走查，截图在 `docs/lowcode-engine-demo/reports/UX9/`）

> 环境：`node scripts/lowcode/dev.mjs`（端口 8005），mock 账号 `admin / ant.design` 登录，演示身份「张三 · 信息部 · 台账配置人员」。走查修改的演示数据（L4 临时改为 32 字字段名并发布 V2）结束后已用演示面板「重置演示数据」恢复（L4 回到 V1，字段名恢复「检修等级」）。

1. ✅📸 **32 字字段名的卡片，卡片不撑破**（`01-32字字段名卡片.png`）
   - 证据：在工作台把 L4「设备检修申请」的字段「检修等级」改名为 32 字「超长字段名称用于测试卡片字段省略号显示效果的应急演练专用名称台账」，保存草稿并发布 V2；打开 APP `/lowcode-engine/app/ledger/LDG0004`，「我的待办」卡片显示该字段名被截断为「超长字段名称用…」，测量 `labelWidth=106.39px`（占字段行 40% 上限）、`labelTitle` 为完整 32 字全名、`textOverflow=ellipsis`、`whiteSpace=nowrap`；卡片 `clientWidth=scrollWidth=290`，手机滚动区 `clientWidth=scrollWidth=374`，无横向滚动条；字段值「一般」正常显示。
   - 看图自查：卡片右边界留在 FAB 左侧安全区内，长字段名显示省略号、未溢出或压到字段值；标题「LNG储罐 T-101」两行完整，节点/状态标签完整可读；底部 5 个页签（我的暂存 3 / 我发起的 6 / 我的待办 1 / 我的已办 0 / 全部 14）都在一屏内、无裁切，触控行高 44px。
2. ✅📸 **列表滚到底，FAB 没有遮挡「更多操作」**（`02-列表底部FAB安全区.png`）
   - 证据：打开普通台账 `/lowcode-engine/app/ledger/LDG0001`（巡检点台账），滚动加载到 25 条后反复滚到底（`scrollTop=2526`、`scrollHeight=3282`、`clientHeight=756`）；实测 FAB `left=1177, top=912, right=1225, bottom=960`，全部「更多操作」按钮右边界 `1165`，重叠数 `0`；列表 `paddingRight=72px`、`paddingBottom=88px`。
   - 看图自查：底部最后一张卡片「LNG罐区东侧巡检点」和「没有更多了」完整可见；「更多操作」图标在卡片右侧、FAB 在其右下方独立区域，无遮挡；卡片文字完整、无重叠，滚动条不可见、内容宽度未跳动。
3. ✅📸 **筛选抽屉的控件尺寸；筛选生效后的角标和已选条件标签**（`03a-筛选抽屉控件尺寸.png`、`03b-筛选激活态角标与已选条件.png`）
   - 证据：L1 打开筛选抽屉并输入「仓库」后测量：输入框外层 311×44、内层输入 42 高且字号 16px、TreeSelect/Select 高 44px、RangePicker 高 44px、输入清空图标 44×44；抽屉底部「重置/取消/确定」与关闭按钮保持 44px。任务列表（`03b`）应用关键字「泵」后：筛选按钮 `aria-pressed=true`、背景 `rgb(9, 88, 217)`（colorPrimaryActive）、白色文字，数量角标显示 `1`；列表上方出现可移除 Tag「单据名称/编号：泵 ×」，卡片按条件过滤为 5 条。
   - 看图自查：`03a` 中「巡检点名称」输入框内的清空圆点居中、文字 16px 清晰，所属区域/巡检周期/启用日期/最近编辑时间控件高度一致，标签与控件无重叠、无截断；`03b` 中激活筛选按钮、数量角标、条件标签与关闭「×」都清晰可见，页签五枚完整显示，卡片右侧安全区未被 FAB 压住。
4. ✅📸 **页签显示 999+ 时可以滚动，并有渐隐提示**（`04a-999+页签右侧渐隐.png`、`04b-999+页签滚动到最右与左侧渐隐.png`）
   - 证据：按原走查报告做法在页面内临时注入五个页签计数为 `999+`（不写业务数据），L4 任务列表页签栏 `clientWidth=366`、`scrollWidth=432`，页签高度均为 44px；初始位置右侧出现渐隐层（`.lc-app-tabs-fade-right`），滚到最右 `scrollLeft=66` 后左侧出现渐隐层（`.lc-app-tabs-fade-left`）；点击「全部」后自动滚到最右（`scrollLeft=66`）且激活页签矩形完整落在页签栏可视区内（`activeVisible=true`）；原计数刷新后全部恢复。
   - 看图自查：`04a` 五个页签均显示「999+」，右侧边缘可见渐隐、无滚动条；`04b` 滚动到最右后「全部 999+」完整显示、左侧边缘出现渐隐；文字未重叠、页签高度一致。
5. ✅📸 **标题栏、按钮、激活态是同一种主色**（`05-主色统一.png`）
   - 证据：L4 页面计算样式：标题栏 `.lc-app-bar` 背景 `rgb(22, 119, 255)`、状态栏背景 `rgb(22, 119, 255)`、FAB 背景 `rgb(22, 119, 255)`、激活页签计数角标背景 `rgb(22, 119, 255)`、页签下划线背景 `rgb(22, 119, 255)`，全部等于 antd token `colorPrimary`（`#1677ff`），不再出现旧 `#6363e4` / `#4c5efd`。
   - 看图自查：标题栏与状态栏为同一种蓝色，右下角「+」与激活页签/计数为同一种蓝色，白色图标和文字对比清晰；页面无其他品牌蓝紫副色。
6. ✅📸 **用鼠标下拉可以触发刷新**（`06-鼠标下拉刷新.png`）
   - 证据：任务列表 `/lowcode-engine/app/workflow/todo?tab=all` 顶部用鼠标拖动（x=1040，y 从 480 到 560，原始位移 80px > 64px 阈值）：页面顶部出现「松开刷新」；松开鼠标后通过 MutationObserver 捕获到列表重新出现「正在加载列表…」（`loadingSeen=true`），随后恢复卡片列表和 `LNG储罐 T-101`。滚动区计算样式 `overscroll-behavior: contain`、`scrollbar-width: none`。
   - 看图自查：截图顶部「松开刷新」文字居中、无遮挡，页签和卡片正常显示，无横向滚动条；**触控手感（阻尼/阈值/真机触摸滚动）仍需真机确认**。

## verify --full 汇总输出（原文粘贴）

```text
✅ TypeScript（本模块错误 0 个）

✅ Biome lint

⚠️ 界面约定检查
界面约定检查：raw-color 279，modal-width 8，drawer-web 1（含基线）
没有超出基线的新违规

✅ Jest 单元测试
Test Suites: 162 passed, 162 total
Tests:       994 passed, 994 total

✅ 生产构建（max build）

================ 汇总 ================
✅ TypeScript（本模块错误 0 个）
✅ Biome lint
✅ Jest 单元测试
✅ 生产构建（max build）

全部通过
VERIFY_EXIT=0
```

退出码 0。

### antd lint 摘要

`npx antd lint src/pages/lowcode-engine --format json` 退出码 0：`summary: { total: 2, deprecated: 2, a11y: 0, usage: 0, performance: 0 }`。2 条均为既有文件告警（`shell/LowcodeWrapper.tsx:59` 的 `Spin tip`、`workbench/form-designer/properties/index.tsx:186` 的 `Collapse expandIconPosition`），本任务改动/新增文件 0 条 deprecated。

## 与规格的偏差（做了什么不同的决定、原因）

- **StatusTag 未直接修改**：规格第 5 条提到「`StatusTag` 加最大宽度」，但 `feedback-2026-12-18.md` 文件归属表中 UX9 的独占文件只有 `runtime/app/`（含 `PhoneFrame`、`app.css`）和 `shared/workflowList/WorkflowDocCard.tsx`，`shared/workflow/StatusTag.tsx` 不在本任务独占范围。按「越界即停下」要求没有改 `StatusTag.tsx`，改为在 `WorkflowDocCard` 用 `.lc-app-status-wrap` 包裹层 + `app.css` 作用域样式实现等价的限宽省略与 `title` 全名。详见「待 Claude 确认」。
- **WorkflowTabs 未直接修改**：`shared/workflowList/` 归 UX6（不含 `WorkflowDocCard.tsx`），因此没有改 `WorkflowTabs.tsx`；页签 44px 触控高度、均分间距、横向滚动与渐隐提示、自动滚动激活页签，通过 `runtime/app/AppWorkflowTabs.tsx` + `app.css` + 单测实现，属于本任务独占目录。
- **普通台账 FAB 位置调整**：原 `AppLedgerPage` 常规台账把 FAB 放在内容区内 `position: sticky; bottom: 16`，增加 `paddingRight: 72` 后 FAB 也随内容缩进，浏览器实测仍与「更多操作」重叠 1 处；改为与审批台账、任务列表一致的 `PhoneFrame` overlay 层 `absolute right: 16/bottom: 16`，保留底部 88px + 右侧 72px 安全区后重叠实测为 0。
- **页签水平内边距取值**：为让正常计数（3/6/1/0/14）时五个页签全部落在一屏内（不出现第 5 个页签被裁切），页签左右内边距采用 2px，靠 `flex: 1 0 auto` 和整体宽度分配保证间距均匀；注入 999+ 时自然横向溢出并可滚动。
- **下拉刷新阈值口径**：按规格「下拉 64px 左右（按阻尼系数推算）」实现为原始指针位移 64px、阻尼系数 0.5 后可见下拉距离阈值 32px（`PULL_TRIGGER_DISTANCE=64`、`PULL_THRESHOLD=32`）；Pointer 事件仅处理非 touch 指针，触屏继续走原 TouchEvent，避免同一次触摸触发两次逻辑。
- **筛选抽屉选择器适配 antd v6**：antd v6 的 Select 已没有 `.ant-select-selector`（根节点是 `.ant-select`），因此在 drawer 作用域内补了 `.ant-select`、`.ant-select-content/.ant-select-input/.ant-select-placeholder` 的 44px/16px 规则；同时输入框 affix wrapper 固定 44px、内层 input 42px，使外层控件精确为 44px 而清空图标保持 44×44 热区。
- **筛选条件标签文案**：PRD/规格未给条件标签具体格式，采用「筛选字段名：值」的简短形式（见「PRD 之外自拟的文案」）；审批台账与任务列表共用 `filterChipModel.ts`。
- **浏览器走查的 999+ 数据**：演示种子没有超过 999 条的状态计数，按原走查报告同样方式在页面 DOM 临时注入 999+ 验证溢出/滚动/渐隐/自动滚动，刷新即恢复，未写入业务数据；真实计数变化路径由 `ux9-app-tabs.test.tsx` 覆盖。
- **本机开发服务器环境修复（非仓库文件）**：工作区 `node_modules` 带 Low 完整性标签且 `.cache/mfsu` 为中等完整性，导致 `esbuild.exe` 无法写入 `node_modules/.cache/mfsu`（`Access is denied`），dev server 启动失败；用 `icacls node_modules\.cache\mfsu /setintegritylevel "(OI)(CI)L"` 修正该缓存目录完整性标签后 dev server 正常在 8005 端口运行。`node_modules/` 不在 git 跟踪范围，未改仓库文件。

## PRD 之外自拟的文案

- 已选筛选条件标签：`单据名称/编号：{关键词}`、`发起人：{姓名}`、`当前节点：{节点名}`、`流程状态：{状态名}`、`分类：{分类名}`、`{筛选字段名}：{格式化值}`（`formatFilterValue` 支持文本/数值范围 `≥ / ≤ / ~`、日期范围、选项多值用「、」连接）。
- 筛选按钮无障碍文案：`筛选，已选 {n} 项`（激活时替换「筛选」作为 aria-label/tooltip）。
- 其他代码注释与组件说明文字（不进界面）。

## 参考的现有代码

- 未参考（本任务为 APP 走查修复，按规格、反馈原文、DESIGN.md 与现有组件实现；未查阅 `E:\HSE` 现有系统代码）。

## 待 Claude 确认

1. **`StatusTag` 归属冲突**：任务规格第 5 条要求给 `StatusTag` 加最大宽度/省略号/title，但 `feedback-2026-12-18.md` 文件归属表中 UX9 只独占 `runtime/app/`（含 `PhoneFrame`、`app.css`）与 `shared/workflowList/WorkflowDocCard.tsx`，`shared/workflow/StatusTag.tsx` 不在 UX9 独占文件内。为不越界，本次未改 `StatusTag.tsx`，用 `WorkflowDocCard` 包裹层 + `app.css` 的 `.lc-app-status-wrap` 完成同等效果（APP 卡片内有效，Web 端 StatusTag 不受影响）。如果希望把限宽省略能力内置到共享 `StatusTag` 并统一 Web/APP，请确认由后续任务或收回此文件给 UX9 改动。
2. **`WorkflowTabs` 归属**：`shared/workflowList/WorkflowTabs.tsx` 属 UX6 独占范围（不含 `WorkflowDocCard`）。本任务未改它，页签的 44px 触控高度、渐隐提示、自动滚动和 999+ 横向滚动通过 `runtime/app/AppWorkflowTabs.tsx` 包装层与 `app.css` 实现；请确认该实现与 UX6 的列表/筛选改造合并时无冲突。
3. **`raw-color` 基线**：本任务将本任务 5 个文件的 raw-color 从 73 处降到 0，仓库 raw-color 计数由 352 降到 279，`verify --full` 显示「没有超出基线的新违规」；`scripts/lowcode/taste-baseline.json` 未改（按约定基线只由 Claude 刷新），请在合并后刷新基线。
4. **触控手感需真机确认**：下拉刷新改为 pointer 事件 + `overscroll-behavior: contain` + 64px 原始位移（阻尼 0.5 → 32px 可见阈值）的桌面模拟已通过；真实手机上的阻尼/阈值/与原生滚动的配合手感仍需真机确认（规格要求）。
5. **筛选抽屉/页签的视觉验收值**：`03b` 中已选条件标签为自拟文案格式（规格只要求「已选条件标签」未给固定文案）；若需要与 Web 端 UX6 的筛选标签完全一致，请在合并后统一文案或样式。
6. **本机 dev server 环境事项**：`node_modules/.cache/mfsu` 完整性标签问题已在本地修复（非仓库改动），记录在此供后续任务/合并环境参考。

## 提交列表

- `feat(lowcode): 修复 APP 走查问题：卡片/筛选/页签/FAB/主色与下拉刷新（UX9）`
- `docs(lowcode): 补写 UX9 报告与界面验收截图（UX9）`
