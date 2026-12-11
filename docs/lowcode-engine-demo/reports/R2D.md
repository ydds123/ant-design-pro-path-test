# R2D 报告

分支：`ydds123/lowcode-R2D`

任务：APP 模拟器与移动端预览（`tasks/R2D-APP模拟器.md`），问题来源 `research/ux-audit.md` 第 8 节（A-01～A-11）。

## 完成情况

### 问题清单（A-01～A-11）

| 编号 | 级别 | 结论 | 说明与证据 |
|---|---|---|---|
| A-01 | Blocking | 已修 | `AppRecordForm` 新增 `revealValidationErrors()`：校验失败时 `message.error` 提示错误数量，并按画布顺序滚动到第一个出错字段（下一帧定位，兼容校验期间刚更新的配置）。实测：新增表单滚到底部（scrollTop=312）后点保存，提示「有 1 项未通过校验，请按提示修正后重新保存」，scrollTop 回 0，`*巡检点名称` 字段回到内容视口内（top=262，内容区 200～839），字段下显示「请输入巡检点名称」。错误数量与定位的纯函数 `summarizeValidationErrors` 有单测。 |
| A-02 | Should fix | 已修 | `AppFilterDrawer` 用 `getContainer` 挂到手机屏幕层（`PhoneFrame` 新增 `APP_PHONE_SCREEN_ID`），并加 `rootStyle={{position:'absolute',inset:0}}`；只加 `getContainer` 时 antd Drawer 根节点仍是 `position:fixed`、面板仍 1440 宽（实测），加 rootStyle 后实测 1440：root/panel 374×498，1280：374×423，均在 390 宽外框内。 |
| A-03 | Should fix | 已修（批量底栏无法界面验证，见下） | 统一 `touchTargets.ts`（44×44）。实测 1440：返回/筛选/更多操作 44×44、编辑 64×44、保存 48×44、加载更多 88×44、新增 48×48、抽屉重置/取消/确定 64×44；批量底栏与批量面板按钮同用 `BLOCK_BUTTON_STYLE`（44 高）。种子台账 APP 批量白名单为空，界面上进不了批量模式，批量相关尺寸只有类型/lint 校验。 |
| A-04 | Should fix | 已修 | 卡片主体从 `div onClick` 改为原生 `<button>`（`aria-label="查看 …"`，批量模式 `aria-pressed`）；行菜单改为绝对定位的兄弟节点。实测：Tab 序列可到「查看 仓库西侧巡检点」，聚焦后 Enter 跳到 `/lowcode-engine/app/ledger/LDG0001/record/10025`。 |
| A-05 | Should fix | 已修（代码） | 批量模式不渲染行「…」菜单与列表点击打开详情，只保留勾选；`aria-pressed` 表达已选。种子台账 APP 批次白名单为空，批量模式无法在界面进入，未做界面复核。 |
| A-06 | Should fix | 已修（代码） | `AppLedgerPage` 生成 `recordLabels`（记录 ID → 卡片主标题，标题列缺失时退回业务编号）传给 `AppBatchPanel`；结果步失败项显示「卡片标题：失败原因」，取不到标题时退回「记录 {id}」。同样受批量白名单限制，未做界面复核。 |
| A-07 | Nit | 已修 | 内容区为右下角「+」预留 88px（`paddingBottom: canAdd && !batchMode ? 88 : 12`）。实测滑到列表底：加载更多 bottom=564，新增按钮 top=576，不再重叠。 |
| A-08 | Nit | 已修 | 分组标题改 14px/500 主色并带条数（「巡检（1）」）；置灰入口用 `Tooltip`「暂无可用的台账页面」说明原因；入口最小高度 48。种子里没有置灰入口，Tooltip 只有代码层保障。 |
| A-09 | Nit | 已修 | 预览横幅改为 sticky（实测 scrollTop=320 时 bannerTop=200，等于内容区顶部，不再滚走）；「重置」加 `Popconfirm`（标题「重置试填内容？」+ 说明 + 取消/重置）。 |
| A-10 | Nit | 已修 | 详情页区分 `NOT_FOUND` 与其他失败：`NOT_FOUND` 提示 PRD 原文「记录已删除」（PRD 2.5 表）并用 `replace` 回台账列表；其他失败仍保留重新加载。实测删除记录 10025 后直接访问其 URL：toast「记录已删除」，pathname 变回 `/lowcode-engine/app/ledger/LDG0001`。 |
| A-11 | Should fix | 已修 | 未保存确认框改为「继续编辑」（默认焦点，实测 `document.activeElement` = 继续编辑）与「放弃并返回」（`danger`）两键；Esc 关闭确认框且输入保留（实测 modal=0，备注值仍在）。 |

### 通用验收

- `verify --full` 通过（输出见下）。
- `npx antd lint src/pages/lowcode-engine --format json`：`{"issues":[],"summary":{"total":0,"deprecated":0,"a11y":0,"usage":0,"performance":0}}`。
- 1440×900、1280×800 各截 4 张主要页面（截图见下），PNG 头部实测尺寸分别为 1440×900 与 1280×800；两种宽度下 `document.scrollingElement.scrollWidth` 等于视口宽，无横向滚动。
- 浏览器控制台：除 T01 遗留的 `[React Intl] Missing message: "menu.…"` 回退告警外，没有运行时异常（无 React 报错、无未捕获异常）。
- **图像能力限制**：本执行模型没有图像输入能力，截图只作为证据留人工复核；视觉类结论均用 DOM 度量（`getBoundingClientRect`、`eventFromPoint`、`scrollTop`）得出，与 R1-C 走查报告的限制相同。

### 自动验收（测试文件与用例）

本任务规格没有「自动验收」条目，按 A-01 的关键逻辑补了规则层单测：

- `src/pages/lowcode-engine/runtime/app/__tests__/validationFeedback.test.ts`
  - `没有错误时不提示、不定位`
  - `按画布顺序定位第一个出错字段，而不是按对象键顺序`
  - `第一个出错字段就是锚点 id 对应的表单字段（滚动目标约定）`
  - `错误字段都不在画布上时仍提示数量，只是不滚动`

### 界面验收（浏览器走查）

走查环境：`node scripts/lowcode/dev.mjs`（webpack），`http://localhost:8000`，admin / ant.design，演示身份「张三 · 信息部」，走查后已用演示面板「重置演示数据」恢复（列表回到 10 条）。

截图（`docs/lowcode-engine-demo/reports/R2D/`）：

| 条目 | 文件 | 说明 |
|---|---|---|
| 1440 首页 | `01-app-home-1440.png` | 分组「巡检（1）」、入口 48 高 |
| 1440 卡片列表 | `02-app-list-1440.png` | 卡片为按钮、行「…」44×44、「加载更多」44 |
| 1440 筛选抽屉 | `03-app-filter-drawer-1440.png` | 抽屉在手机外框内 |
| 1440 详情 | `04-app-detail-1440.png` | 「编辑」64×44 |
| 1440 校验失败 | `05-app-form-validation-1440.png` | 提示数量 + 定位到首个必填 |
| 1440 移动端预览 | `06-app-preview-1440.png` | sticky 预览横幅 |
| 1280 首页 | `07-app-home-1280.png` | 无横向滚动 |
| 1280 卡片列表 | `08-app-list-1280.png` | 无横向滚动 |
| 1280 筛选抽屉 | `09-app-filter-drawer-1280.png` | 面板 374 宽 |
| 1280 详情 | `10-app-detail-1280.png` | 无横向滚动 |

改动前后差异（对照 `research/ux-audit.md` 第 8 节：「改动前」取走查报告实测，未截图对照）：

| 页面 | 改动前（R1-A/R1-C 证据） | 改动后（本次实测） |
|---|---|---|
| 首页 | 分组标题 13px/45% 灰；置灰入口无说明 | 标题 14px/500 主色 + 条数；置灰入口 Tooltip |
| 卡片列表 | 卡片 `div onClick`，键盘不可达；「…」24px；「+」压住内容 | 卡片为原生按钮（Tab/Enter）；「…」44×44；底部预留 88px |
| 筛选抽屉 | 渲染到 body，占满整个浏览器宽，控件被拉到上千像素 | 挂到手机屏幕层，root/panel 374 宽（1440 与 1280 均如此） |
| 详情 | 「编辑」「返回」24–32px；已删除记录给必然失败的重试 | 编辑 64×44、返回 44×44；`NOT_FOUND` 提示「记录已删除」并回列表 |

### 键盘走查（Tab / Enter / Esc）

- 列表页从 body 起 8 次 Tab：菜单 → 「台账配置引擎」→ OpenAPI 菜单 → 「返回」→「筛选」→ 卡片「查看 FX2 附件预览检查点」→「更多操作」，顺序与视觉顺序一致。
- 聚焦卡片后 Enter 打开详情（记录 10025）。
- 「筛选」打开抽屉后 Esc 关闭抽屉。
- 未保存确认框默认焦点在「继续编辑」，Esc 关闭确认框且不丢输入。
- 已知未覆盖：表单字段的 `label` 关联在 `shared/FormRenderer.tsx`，属 R2-C；APP 内复用该渲染器，本轮未改。

## verify --full 汇总输出

```
✅ TypeScript（本模块错误 0 个）

✅ Biome lint

✅ Jest 单元测试
Test Suites: 58 passed, 58 total
Tests:       375 passed, 375 total

✅ 生产构建（max build）

================ 汇总 ================
✅ TypeScript（本模块错误 0 个）
✅ Biome lint
✅ Jest 单元测试
✅ 生产构建（max build）

全部通过
```

## 与规格的偏差

1. 规格「可改文件」是 `runtime/app/**`，因此新增的两个纯函数/常量文件放在 `runtime/app/` 内（`validationFeedback.ts`、`touchTargets.ts`），未动 `engine/rules/`；单测同样放在 `runtime/app/__tests__/`。
2. A-02 除了 `getContainer` 还加了 Drawer `rootStyle`：antd v6 的 Drawer 根节点固定 `position:fixed`，只改挂载容器时面板仍按浏览器视口铺满（实测 1440 宽），必须同时改成绝对定位才真正留在外框内。
3. A-11 把「放弃并返回」放在主按钮并标 `danger`，「继续编辑」放取消位且默认聚焦；Esc 只关确认框，不再丢弃输入。
4. A-01 的滚动定位放在下一帧执行，避免服务端校验失败触发表单按新版配置重渲染时锚点还不存在。
5. 批量相关（A-03 批量底栏、A-05、A-06）代码已改；种子台账 `batchWhitelist.app` 均为空，界面上没有「批量」入口，无法做界面复核，未额外改种子（种子属 T18/契约范围）。
6. A-08 置灰入口说明只有代码层保障：种子数据里所有 APP 入口都能解析出功能编码，界面上没有置灰态可走查。

## PRD 之外自拟的文案

- `有 N 项未通过校验，请按提示修正后重新保存`（A-01 提示）
- `返回后本次填写的内容将丢失。`（未保存确认框说明）
- `记录已删除，正在返回台账列表…`（A-10 跳转过渡）
- `暂无可用的台账页面`（A-08 置灰入口 Tooltip）
- `重置试填内容？` / `将清空本次试填，恢复为表单默认值。`（A-09）
- `编辑记录`（详情「编辑」按钮 Tooltip；按钮文字沿用「编辑」）
- 分组标题的条数写作 `（N）`（A-08）

PRD 原文沿用：「记录已删除」（2.5 表）、「本次填写尚未保存」（既有）。

## 待 Claude 确认

1. A-06 结果文案采用「卡片标题：失败原因」；若希望同时显示业务编号或记录 ID 作为副标题，请给格式。
2. 是否需要给种子台账补 APP 批量白名单（`app: [...]`），让 A-05/A-06 与批量底栏能在界面上验证？该改动在种子数据（T18 范围），本任务未动。
3. 筛选抽屉的关闭按钮仍是 antd 默认 24×24（A-03 未点名，Drawer 无 close 语义位）；需要时可以按 token 或自定义 `closeIcon` 放大。
4. `shared/` 内还有 24–32px 的 APP 内控件：自定义表格「查看明细」72×24、附件「上传文件」110×32、`FormRenderer` 字段 label 未与控件关联。按任务分工属 R2-C，未改。

## 参考的现有代码

未参考（R2D 规格未要求对照 `E:\HSE` 现有系统）。

## 提交列表

- `feat(lowcode): 优化 APP 模拟器校验定位与触控可达（R2D）`
- `docs(lowcode): 补 R2D 报告与走查截图（R2D）`
