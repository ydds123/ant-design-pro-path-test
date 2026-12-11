# R1A 报告

分支：`ydds123/lowcode-R1A`
任务：`docs/lowcode-engine-demo/tasks/R1A-体验修正.md`（体验优化第 1 轮，只做 R1A）

## 完成情况（逐条对应验收清单）

### 自动验收（Jest）

| 验收项 | 测试文件 · 用例 | 结果 |
|---|---|---|
| 组件拖到分组 → 成为该分组后面的独立节点 | `engine/rules/__tests__/canvasOps.test.ts` · `11. 自定义表格拖到分组上：放进该分组之后的独立节点，并返回 componentStandalone` | ✅ |
| 组件在组间移动同理 | 同上 · `12. 组件在分组之间移动：仍作为目标分组之后的独立节点，不属于任何分组` | ✅ |
| 旧数据中组件在分组里 → `normalizeCanvas` 后移出 | 同上 · `13. normalizeCanvas：旧数据里组件在分组 fieldIds 中 → 移出为分组之后的独立节点`（含幂等断言） | ✅ |
| 普通字段原有行为不变 | 同文件原有 3/4/5/8/9/10 等用例全部保留并通过（只把返回值改为 `.form`，断言未改）；`formDesigner.integration.test.ts` 同步取 `.form` | ✅ |
| 提示内容含 png 图片时 `isRichTextEmpty` 为 false，清洗后保留图片、去掉非 data URL 图片 | `engine/rules/__tests__/richTextImage.test.ts` · `2. 提示内容（R1-A）：含 png 图片时不算空，保留本地图片并去掉非 data URL 图片`（原有 1/2 组用例同样覆盖） | ✅ |

Jest 汇总：`Test Suites: 57 passed, 57 total` / `Tests: 371 passed, 371 total`。

### 界面验收（Orca 内置浏览器）

走查前用演示面板把身份切到「张三 · 信息部 · 台账配置人员」，并「重置演示数据」；走查结束再次重置演示数据。

1. 📸 **控制台默认全部展开** — ✅
   - 打开 `/lowcode-engine/console` 后 `expanded=8 / collapsed=0`，21 行树表里 8 个有下级的节点全部展开，包括第二层「作业安全 → 作业许可管理」「设备完整性 → 设备管理 → 设备点检」（第三层可见）。
   - 手动点「平台底座」的收起按钮后为 `expanded=7 / collapsed=1`，状态保持；点「搜索」重新加载后回到 `expanded=8 / collapsed=0`。
   - 截图：`reports/R1A/01-console-expand-all.png`。
2. 📸 **属性面板标题去重** — ✅
   - 选中「所属区域」，面板首行为「所属区域 / 选择器」，第二行为「ID：fld-l1-area」，随后直接是「基础属性」；面板内「选择器」只出现 1 次（另一个 Tag 是高级属性里有业务含义的「数据字典」「单选」）。
   - 从组件库拖入新「选择器」（默认名「选择器」）后，首行为「选择器（名称）/ 选择器（唯一类型 Tag）」+「ID：fld-…」，类型标签只出现一次。
   - 选中分组「基本信息」：首行为「分组 / 基本信息」+「ID：grp-l1-basic」。
   - 截图：`reports/R1A/02-property-panel-title.png`、`reports/R1A/02b-property-panel-new-select.png`。
3. 📸 **组件只能独立放置** — ✅
   - 把「自定义表格」从组件库拖到「基本信息」分组上：拖拽经过分组时分组底色为 `rgba(0,0,0,0)`（无「可放入」高亮）；放开后出现提示「组件需独立放置，已放在分组下方」，画布顺序为「基本信息分组 → 自定义表格独立节点」。
   - 再把该组件从独立节点拖回分组：分组仍不高亮，仍然出现同一提示，组件再次落在分组之后，`inGroup=false`。
   - 截图：`reports/R1A/03-component-standalone.png`（提示条与分组下方的独立组件同屏）。
4. 📸 **提示内容支持插图 + 富文本画布外观** — ✅
   - 给「巡检点名称」的提示内容用「插入图片」上传 png（70 B data URL），画布字段旁的提示气泡内含该 `<img>`，气泡容器 `max-width: 360px`；保存草稿后再发布（V3），Web 台账「新增巡检点台账」表单中该字段的提示图标气泡同样显示图片。
   - 画布上的「富文本」组件显示 6 个置灰图标（加粗、斜体、下划线、有序列表、无序列表、插入图片）与占位文字「支持文字和图片」，6 个按钮均 `disabled=true`。
   - 截图：`reports/R1A/04-tip-bubble-image.png`、`reports/R1A/04b-canvas-richtext-toolbar.png`、`reports/R1A/04c-ledger-tip-image.png`。
5. 📸 **表头 / 内容配置浮窗一次展示完整** — ✅
   - 「表头配置」新增 6～7 列：1280px 窗口弹窗宽 1216px，表格 `scrollWidth = clientWidth = 1153`，无横向滚动；1024px 窗口弹窗宽 973px，表格 `scrollWidth = clientWidth = 910`，也没有横向滚动、没有单元格溢出（`bad=0`）。
   - 「内容配置」在 1024px、7 列时同样 `scrollWidth = clientWidth = 910`；列多于 6 列时单元格控件用 `size="small"`（DOM 上 14 个 `*-sm` 控件）。
   - 「新增列」「新增行」在弹窗底部左侧：`新增行(x=56,y=285)` 与 `取消(x=1089)/确定(x=1160)` 同一行。
   - 截图：`reports/R1A/05-header-1280.png`、`reports/R1A/05b-header-1024.png`、`reports/R1A/05c-preset-1024.png`。
6. **控制台异常 / antd lint / verify --full** — ✅
   - 浏览器控制台最近 300 条日志里没有 `Uncaught`、`TypeError`、`Maximum update`、`validateDOMNesting` 等运行时异常；288 条为仓库既有的 `[React Intl] Missing message: "menu.…"` 日志（菜单名未加 i18n key，与本任务无关）。
   - `npx antd lint src/pages/lowcode-engine --format json`：`issues: []`，`deprecated 0 / a11y 0 / usage 0 / performance 0`。
   - `node scripts/lowcode/verify.mjs --full` 退出码 0。

## verify --full 汇总输出（原文）

```
✅ TypeScript（本模块错误 0 个）

✅ Biome lint

✅ Jest 单元测试
Test Suites: 57 passed, 57 total
Tests:       371 passed, 371 total

✅ 生产构建（max build）

================ 汇总 ================
✅ TypeScript（本模块错误 0 个）
✅ Biome lint
✅ Jest 单元测试
✅ 生产构建（max build）

全部通过
```

`npx antd lint src/pages/lowcode-engine --format json` 输出摘要：

```json
{
  "issues": [],
  "summary": { "total": 0, "deprecated": 0, "a11y": 0, "usage": 0, "performance": 0 }
}
```

## 与规格的偏差

1. **`insertField` / `moveField` 返回类型改为 `FieldPlaceResult`**（`{ form, componentStandalone }`）。规格要求「通过返回值让页面提示」，这是最直接的做法；同步更新了表单设计器的两处调用与既有测试的取值方式（`.form`），断言内容未改。
2. **`normalizeCanvas` 的调用点放在表单设计器载入时**（`form-designer/index.tsx` 的 mount effect，只跑一次，不改 service）。原载入路径确实没有调用过 `normalizeCanvas`。副作用：只有「旧数据里组件混在分组中」时才会把 snapshot 改成 normalized，从而显示「有未保存改动」；正常数据无变化、不会 dirty。
3. **表头列宽用百分比**（列名 19% / 列类型 13% / 选项来源 18% / APP 对应位置 14% / 必填 9% / 可编辑 9% / 可批量修改 9% / 操作 9%）。最初分配的操作列 8% 在 1024px 下列内三个图标按钮溢出单元格 7px，改成 9% 后 `scrollWidth = clientWidth`。
4. **内容配置无表头时不渲染表格**，直接在弹窗内显示居中空态「暂无表头，请先在表头配置中添加列」，避免只有一个 6% 操作列时空态文字被挤成竖排。
5. **气泡最大高度 240px**（规格只给最大宽度 360px 与「内容过长可滚动」），超出纵向滚动。

## PRD 之外自拟的文案

- 「组件需独立放置，已放在分组下方」（规格给出方向，文字自拟）
- 「暂无预置内容」
- 「暂无表头，请先在表头配置中添加列」
- 属性面板系统默认字段的类型 Tag 新文案：「系统默认字段 · 单行文本 / 日期时间 / 部门选择器 / 人员选择器 / 版本标签」（按 PRD 3.3 表的类型描述归纳）

## 待 Claude 确认

1. **系统默认字段 Tag 的「枚举」细分**：PRD 3.3 表把「状态」写成「系统默认字段 · 枚举选择器」，但契约 `SYSTEM_FIELDS` 的 `widget` 只有 `text`，没有「枚举选择器」。当前按 widget 映射，会把「状态」显示成「系统默认字段 · 单行文本」。要不要按 `systemKey` 特判（不改契约、只在界面层加一个 key→文案映射）？
2. **载入旧草稿时的 dirty**：第 2 条偏差会让「旧数据含分组内组件」的台账一打开就 dirty，离开工作台会提示未保存。若希望静默归一（不置 dirty），需要 service 或 WorkbenchContext 提供「同步 savedSnapshot」的能力，超出 R1A 允许改的范围。
3. 提示气泡 `max-height: 240px` 是自拟值，若原型/PRD 有指定值请给出。

## 参考的现有代码

未参考（本任务为体验修正，规格未要求对照 `E:\HSE` 现有系统，沙箱内也未读取该目录）。

## 提交列表

- `feat(lowcode): 控制台全展开、属性标题去重、组件独立放置、提示插图、明细浮窗自适应（R1A）`
- `docs(lowcode): R1A 走查报告与截图（R1A）`
