# T18+T19 APP 台账（手机外框）与扫码预览（PRD 4.2、3.3「桌面预览与扫码预览」）

> 波次：W9（单任务，最后一波）。执行流程：`docs/lowcode-engine-demo/WORKER.md`。工作区名 `lowcode-T18`，报告写 `reports/T18.md`。
> 前置：W8 已合并（T16 批量、T20 权限都在）。
> 先读：PRD **4.2 全节**、**3.3「桌面预览与扫码预览」**、**5.7 中 APP 卡片列表一行**、**3.4「列与显示」中 APP 列表样式一行**。
> 参考原型：`prd/images/rId175.jpg`（卡片）、`rId179.jpg`（筛选抽屉）、`rId184.jpg`（详情）、`rId189.jpg`（批量模式）、`rId118.jpg`（手机外框素材，只参考外观）。
> **参考现有系统**（2026-12-09 补充）：本机 `E:\HSE` 下 `welleyao-hse` 开头的项目里有现成实现，涉及APP 端的台账卡片、筛选抽屉、详情分组、批量模式、强制拍照、扫码预览。规格没写清的细节先去那里查（只读），规则见 `src/pages/lowcode-engine/AGENTS.md`「参考现有系统代码」。规格写明的以规格为准。

## 0. 范围

演示环境没有真实 APP，用 Web 页面里的**手机外框**模拟：所有 APP 页面都渲染在一个约 390×844 的外框里，外框外是模糊背景。

**做**：
- APP 外壳：首页（本端可见的台账入口）、台账卡片列表、筛选抽屉、新增、编辑、详情、删除、批量模式、明细；
- 表单渲染器的 APP 布局；附件「强制拍照」；
- 工作台「移动端预览」：预览码卡片 + 手机外框里的试填页。

**不做**：真实扫码、真实相机（「强制拍照」用浏览器的 `capture` 属性模拟）。

## 1. 交付物

```
src/pages/lowcode-engine/runtime/app/
├─ PhoneFrame.tsx         手机外框与模糊背景（标题栏显示当前页标题）
├─ AppHome.tsx            首页：本端可见的台账入口（按上级菜单分组，带图标）
├─ AppLedgerPage.tsx      卡片列表、加载更多、批量模式（第 3 节）
├─ AppFilterDrawer.tsx    筛选抽屉（第 4 节）
├─ AppRecordForm.tsx      新增／编辑（第 5 节）
├─ AppRecordDetail.tsx    详情（第 6 节）
├─ AppBatchPanel.tsx      批量修改（第 7 节）
└─ AppPreviewPage.tsx     扫码预览试填页（第 8 节）
src/pages/lowcode-engine/engine/rules/appCard.ts   卡片主副标题（第 3 节）
src/pages/lowcode-engine/engine/rules/__tests__/
src/pages/lowcode-engine/shared/FormRenderer.tsx    改：新增可选 layout: 'web' | 'app'
src/pages/lowcode-engine/shared/fields/AttachmentField.tsx   改：terminal 为 app 且 forcePhoto 时只允许拍照
src/pages/lowcode-engine/workbench/form-designer/index.tsx   改：「移动端预览」按钮（第 8 节）
src/pages/lowcode-engine/workbench/form-designer/preview/MobilePreviewCard.tsx   新
src/pages/lowcode-engine/shell/DemoPanel.tsx        改：加按钮「打开 APP 模拟器」
config/routes.ts   改：在 /lowcode-engine 父路由下加子路由（hideInMenu）：
                   /lowcode-engine/app、/lowcode-engine/app/ledger/:code、
                   /lowcode-engine/app/ledger/:code/record/:recordId、/lowcode-engine/app/preview/:ledgerId
docs/lowcode-engine-demo/reports/T18.md 与 reports/T18/
```

数据只走 `ledgerService`，所有调用 `terminal: 'app'`。不改契约，不新增依赖（不要装 antd-mobile，用 antd 组件按手机尺寸排版）。

## 2. 外壳

- `PhoneFrame`：居中的手机外框（圆角、刘海可省略），顶部标题栏（左返回、中标题、右操作位），内容区可滚动。外框外用当前页面内容的模糊背景或纯色渐变即可。页面仍在 Ant Design Pro 布局内，用 `PageContainer` 包一层，标题「APP 模拟器」。
- `AppHome`：调用 `listVisibleMenus('app')`，列出由引擎注册的台账菜单（`maintainedBy='engine'`），按上级菜单分组，每项显示图标（`MenuIcon`）和名称，点击进入 `/lowcode-engine/app/ledger/{code}`。没有可见台账：「暂无可用台账」（自拟）。
- 进入台账先 `getRuntimeMeta(code, 'app')`；台账未启用 APP、没有 APP 菜单权限等，按 T10 的错误文案整页提示。

## 3. 卡片列表（`AppLedgerPage.tsx`，原型 rId175）

`rules/appCard.ts`：

```ts
/** 主标题：正式列表中 appStyle='title' 且来源有效的列；副标题：appStyle='subtitle' 且有效的列，按列序。来源停用或不存在的列跳过 */
export function appCardColumns(list: ListConfig, form: FormConfig): { title: ListColumn | null; subtitles: ListColumn[] };
```

- 每张卡片：主标题一行，超出省略；副标题逐行「字段名：值」，值用 `formatFieldValue`／`formatSystemValue`，超过 20 个字符显示前 20 个字符加「…」，点击该行在卡片内展开全文；「版本」显示标签。空值「—」。
- 首批用正式默认排序，每批 `APP_BATCH_SIZE` 条；滚动到底自动加载下一批（也可以用底部「加载更多」按钮实现），已有卡片保留，没有更多时显示「没有更多了」（自拟）。
- 状态（4.2 原文）：首批「正在加载台账…」；首批失败「卡片加载失败，请重试」；空「暂无台账记录」或「未找到符合条件的记录」；追加失败末尾「加载更多失败，请重试」，点击只重读这一批。
- 标题栏右侧：筛选图标（有可筛选字段或启用分类时才显示），以及批量入口（第 7 节）。
- 右下角圆形「+」：有 `add` 权限时显示。
- 点卡片：有 `view` 权限时进入详情。卡片右上「⋯」：有 `edit`、`delete` 权限时列出「编辑」「删除」。删除确认文案与 Web 相同（4.1 原文），成功后刷新卡片。

## 4. 筛选抽屉（`AppFilterDrawer.tsx`，原型 rId179）

- 从底部弹出的抽屉（`Drawer placement="bottom"`，高度约 75%）。顶部：启用分类时为分类选择（树，含「全部」「未分类」，不显示计数也可以）。下面按正式列序排列字段条件，用 T07 的 `FilterControl`。
- 回显上次已应用的条件。「重置」清空字段条件、保留分类。「确定」才应用，重新加载首批。关闭放弃未应用的改动。
- 数值、起止校验文案同 4.1「查询与重置」。

## 5. 新增、编辑（`AppRecordForm.tsx`）

- 全屏页（在外框内），标题「新增」「编辑」。`FormRenderer layout="app"`：单列排版，忽略字段占比，分组为卡片。
- 保存逻辑、错误处理、提示同 T10 的 `RecordFormDrawer`（包括「。」结尾原样显示、业务编号未生成的提示、编辑期间新版发布的处理）——直接复用它导出的处理函数，或把公共部分抽到 `runtime/web/` 之外的新文件后两边都用（选后者时 Web 端行为不能变，报告里说明）。
- 有未保存输入时点返回：`Modal.confirm`「本次填写尚未保存」（4.2 原文），按钮「继续编辑」「放弃」。
- **强制拍照**：`AttachmentField` 在 `terminal='app'` 且 `forcePhoto=true` 时，选择入口只接受图片并设置 `capture="environment"`（手机浏览器会直接打开相机），按钮文字「拍照」；`forcePhoto=false` 时与 Web 相同。为此 `FieldEditProps` 增加可选的 `terminal`，由 `FormRenderer` 透传（`FormRendererProps` 增加可选 `terminal`，默认 `web`）。
- 已存附件在编辑时保留，按当前规则校验（5.1）。

## 6. 详情（`AppRecordDetail.tsx`，原型 rId184）

`FormRenderer mode="view" layout="app"`，分组用 `Collapse`，默认全部展开。自定义表格的「查看明细」打开 T15 的 `DetailTableDrawer`（在外框内全屏显示，`terminal='app'`）；返回时回到详情。标题栏右侧有编辑权限时显示「编辑」。

## 7. 批量模式（`AppBatchPanel.tsx`，原型 rId189）

- 入口：`allowedOps` 含 `batchEdit` 且 `effectiveBatchFields(…, 'app')`（T16）不为空时，标题栏显示「批量」。
- 批量模式：卡片左侧出现勾选框，顶部「已选 {n} 条」和「全选」（只选已加载、有编辑权限的卡片，之后加载的默认不选）；底部固定栏「取消」「批量修改」。退出或改变筛选、分类时清空选择。
- 「批量修改」后的选字段、填值、确认、结果与重试同 T16 的 Web 流程，文案相同，提交 `batchUpdateRecords({ terminal: 'app', … })`。可复用 T16 的 `BatchEditModal` 内部组件。

## 8. 移动端预览（3.3「桌面预览与扫码预览」，原 T19）

- 工作台表单设计器的「移动端预览」按钮：打开 `MobilePreviewCard`（`Popover` 或小 `Modal`），内容为 antd `QRCode`（值为 `{origin}/lowcode-engine/app/preview/{ledgerId}`）和文字「请使用钥安全 APP 扫码预览」（3.3 原文）。下方链接「在 APP 模拟器中打开」（自拟，演示环境替代扫码），新标签页打开同一地址。
- 台账还没有首次保存（无 `ledgerId`）时按钮禁用，`Tooltip`「请先保存草稿」（自拟）。当前有未保存修改时，卡片里加一行灰字「预览使用已保存的草稿，未保存的修改不会出现」（自拟）。
- `AppPreviewPage`（在手机外框内）：`openWorkbench({ mode: 'edit', ledgerId })` 取已保存的草稿或正式配置，顶部醒目横幅「预览模式 · 不保存数据」（自拟，3.3「页面显著标明预览用途」），下面是 `FormRenderer mode="create" layout="app" terminal="app"`。底部「模拟提交」「重置」。模拟提交只做前端校验，文案同 T06 桌面预览；试填值存 `sessionStorage`（key `lowcode-app-preview:{ledgerId}`，try/catch），刷新页面后仍在，点「重置」清空。不调用任何写入类 service。
- 读取失败：「加载失败，请重新加载」。

## 9. 验收

### 9.1 自动验收（Jest）

1. `appCardColumns`：L1 主标题为「巡检点名称」，副标题顺序与列序一致，含「版本」；把主标题字段停用后 `title` 为 `null`；`appStyle='hidden'` 的列不出现。
2. `FormRenderer` 在 `layout="app"` 下所有字段为整行（`span=24`）——用 React Testing Library 或渲染结果断言（仓库 Jest 已支持 jsdom 时）；不支持时改为对布局计算函数做断言，并在报告说明。
3. `queryRecords({ terminal: 'app', page, pageSize: APP_BATCH_SIZE })` 连续三批拼起来与一次查全部的顺序一致（追加加载不重不漏）。

### 9.2 界面验收（Orca 内置浏览器；📸 截图）

走查前启动并登录，重置演示数据。L1 支持 APP。

1. 📸 演示面板「打开 APP 模拟器」：手机外框内首页显示「巡检点台账」入口和图标。
2. 📸 进入台账：卡片主标题为巡检点名称，副标题为配置的字段名＋值，「版本」显示标签；每批 10 条，滚到底追加，最后显示「没有更多了」。
3. 📸 筛选抽屉：顶部分类，下面字段条件；选「LNG罐区」并填名称关键词，点「确定」后卡片只剩符合的；「重置」后字段条件清空、分类保留；不点确定关闭抽屉不生效。
4. 「+」新增：单列表单，保存成功后卡片刷新；填了内容点返回 →「本次填写尚未保存」。
5. 📸 点卡片进入详情：分组可折叠；「编辑」保存后返回。卡片「⋯ → 删除」确认文案与 Web 相同。
6. 📸 批量：L1 的 APP 白名单勾一个字段并发布后，标题栏出现「批量」；全选只选已加载的卡片；批量修改成功后显示结果。
7. 强制拍照：附件字段开启「强制拍照」并发布，APP 新增时附件按钮为「拍照」、只接受图片；关闭后恢复普通选择。
8. 王五切到 APP：只看到本部门记录，没有「+」、编辑、删除、批量。
9. 📸 工作台「移动端预览」：卡片显示二维码和「请使用钥安全 APP 扫码预览」；「在 APP 模拟器中打开」进入预览页，顶部有预览横幅；必填为空模拟提交报错，填好后提示通过；刷新后试填值还在；控制台中该台账没有新增记录。
10. 浏览器控制台无运行时异常；`npx antd lint` 中本任务改动或新建的文件没有 deprecated 项。

## 10. 不要做的事

- 不改 Web 端行为；不新增依赖；不改契约。
- 预览页不调用任何写入类 service。
