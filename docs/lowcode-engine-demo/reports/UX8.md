# UX8 报告

分支：`ydds123/lowcode-UX8`

## 完成情况（逐条对应验收清单：✅ / ⚠️ / ❌ + 一句证据）

- ✅ **节点工具栏竖向排列并显示名称**：`NodeLibrary.tsx` 改为竖向图标 + 名称（开始、审批、条件、结束），工具条实测宽 `96px`（`maxWidth: 96`），每个按钮 `88×34`，悬停后背景由透明浅色变为 `rgb(230, 244, 255)`、边框变 `rgb(145, 202, 255)`、出现阴影；拖拽/点击仍走原 `create.start` 调用（`NodeLibrary.test.tsx` + 浏览器实测）。
- ✅ **节点名称不可单独拖动、不单独选中，始终跟随节点**：`WorkflowRulesProvider` 新增 `elements.move` 规则禁止移动 label 元素；`WorkflowLabelBehavior` 把标签点击/选中归并为宿主节点。浏览器实测拖动条件节点时节点与名称位移完全一致（`+34,+123`），单独拖条件名称/开始名称位移均为 `(0,0)`，点击名称选中的是 `wf-l4-cond` 节点；沿用 UX4 标签避让位置。
- ✅ **鸟瞰图**：新增 `diagram-js-minimap@4.1.0`（精确版本，已 `npm view` 确认存在），编辑器与只读审批进度图均挂载；默认收起，点击展开/收起；在鸟瞰图上拖动视窗可平移画布（编辑器实测节点屏幕位移 `+214,-136`，进度图实测 `+84,-45`）；APP 窄屏查看（`FlowCanvas` 的 `fitWidth`，APP 全流程图入口）不挂载。样式全部改用 antd token CSS 变量。
- ✅ **开始节点标签发糊修复**：只读进度图状态 marker 只加在节点形状上（`lc-state-*` 不再加到 label 元素），`canvas.css` 状态着色选择器限定为 `rect / circle / polygon / path` 首子元素，不命中 label 的 `<text>` / 外置标签 `<g>`。浏览器实测进度弹窗所有节点标签 `stroke: none`、无 filter 重影；`done / active / pending / skipped / dimmed` 五种状态回归（含临时给所有 label 加 marker）文字仍无描边，`dimmed` 仅 `opacity: 0.35`。
- ✅ **流转记录滚动条**：`FlowRecordTable` 去掉固定 `scroll={{ x: 960, y: 360 }}`，仅行数 > 8 时设置 `{ y: 360 }`，并移除多余的 `x: 960`（列宽合计 892px，弹窗内容区 1032px 足够）。4 行记录实测无 `.ant-table-body`、内容 `scrollWidth = clientWidth = 1032`、弹窗 body `scrollHeight = clientHeight = 301`，无竖向/横向滚动条；另加 `overflow: hidden` 包裹层消除 antd Table 容器 1px 溢出。
- ✅ **菜单配置排版**：`MenuConfigTab` 将「是否涉及审批」移到「菜单名称」下一行，形成「菜单名称 / 状态」「是否涉及审批 / 状态字典」两行；原定位锚点 `menu-involve-approval` 保留。
- ✅ **依赖与验收**：`package.json` 仅新增 `"diagram-js-minimap": "4.1.0"` 一项，`package-lock.json` 同步新增该包（+13 行），未新增其它依赖；`verify --full` 退出码 0。
- ✅ **包大小变化**：`node_modules/diagram-js-minimap` 安装体积 213,885 B（约 209 KB，含 UMD 等多份 dist）；打包实际使用的 `dist/index.esm.js` 为 24,393 B（gzip 5,979 B），`assets/diagram-js-minimap.css` 为 1,429 B（gzip 473 B）；其依赖 `hammerjs / min-dash / min-dom / tiny-svg` 均已在现有依赖树中，`npm install` 只新增 1 个包；生产构建中 `dist/5665.c7b17d00.async.js` 等异步 chunk 含入 minimap 代码（构建产物 `dist/5665.c7b17d00.async.js` 39,536 B / gzip 12,721 B，`dist/6199.ab1f507c.async.js` 608,560 B / gzip 177,443 B）。

### 自动验收（对应的测试文件与用例名）

- `src/pages/lowcode-engine/shared/workflow/canvas/__tests__/ux8-canvas.test.tsx`
  - `UX8 节点名称标签：不可单独拖动、不单独选中 › 标签元素不可移动到别处，节点本身仍可移动`
  - `UX8 节点名称标签：不可单独拖动、不单独选中 › 点击 / 选中标签时改为选中宿主节点`
  - `UX8 鸟瞰图挂载 › 编辑器 / 只读进度图都挂载，APP 窄屏（fitWidth）不挂载`
  - `UX8 鸟瞰图挂载 › 鸟瞰图模块默认收起，挂载后点一下展开、再点收起`
  - `UX8 状态样式不命中 label 标签 › done / active / pending / skipped 只给节点形状加 marker，标签不挂状态 marker；dimmed 仅整体淡化`
  - `UX8 状态样式不命中 label 标签 › canvas.css 中状态着色选择器只作用于节点形状，不命中 label 的 text / g`
- `src/pages/lowcode-engine/shared/workflow/__tests__/FlowRecordTableScroll.test.tsx`
  - `UX8 流转记录滚动条 › 4 行不设置 scroll.y，超过阈值才设置 y，且不再固定 x`
  - `UX8 流转记录滚动条 › 4 行时表格不出现滚动容器，超过阈值时出现固定高度的滚动区`
- `src/pages/lowcode-engine/workbench/menu/__tests__/MenuConfigTabLayout.test.tsx`
  - `UX8 菜单配置排版：「是否涉及审批」挪到「菜单名称」下一行 › 「是否涉及审批」位于「菜单名称」的下一行，仍在原定位锚点内`
- `src/pages/lowcode-engine/workbench/workflow/__tests__/NodeLibrary.test.tsx`
  - `UX8 节点工具栏：竖向排列 + 图标名称 › 四个节点按竖向排列显示图标和名称，宽度不超过 96px`
  - `UX8 节点工具栏：竖向排列 + 图标名称 › 已有开始节点时开始按钮禁用并保留拖拽/点击行为不变`

### 界面验收（浏览器走查结果；📸 条目附截图文件名）

> 环境说明：本机 Orca 内置浏览器 CDP 截图（`orca screenshot` / `full-screenshot` / `exec screenshot`）在空白 `data:text/html` 页面也持续报 `Screenshot timed out — the browser page did not draw a frame`，无法产出 PNG；Orca 浏览器内仍用 `orca goto/snapshot/eval` 验证了编辑器工具栏 96px、四个按钮文案与 minimap 挂载。全部界面走查与截图改用本机 Chromium 的 `ego-browser` 完成（视口 `1852×991`，与反馈截图同尺寸）。详见「与规格的偏差」「待 Claude 确认」。

1. **✅ 通过 · 📸 竖向工具栏带名称**（`1-竖向工具栏带名称.png`，另见 `3-鸟瞰图-收起.png`）
   - 证据：L4「设备检修申请 → 流程与审批配置」页左侧面板实测 `.lc-wf-palette` 宽 `96px`、`flex-direction: column`；四个按钮依次显示「开始 / 审批 / 条件 / 结束」，按钮尺寸 `88×34`，aria-label 分别为开始节点/审批节点/条件节点/结束节点；悬停「条件」前背景 `color(srgb 1 1 1 / 0.72)`、边框 `rgb(240, 240, 240)`、无阴影，悬停后背景 `rgb(230, 244, 255)`、边框 `rgb(145, 202, 255)`、出现阴影（悬停反馈生效）。
   - 看图自查：工具栏竖向 4 项对齐紧凑，图标与名称清晰无截断；位于画布左上，未遮挡流程节点；画布右下角「展开鸟瞰图」按钮与 BPMN.io 标识之间有间隙。
2. **✅ 通过 · 📸 拖动条件节点名称跟着走；单独拖动名称拖不动**（`2-拖动条件节点名称跟随.png`）
   - 证据：L4 流程画布中拖动条件节点（菱形）`+34,+123`，其名称「是否重大检修」位移同为 `+34,+123`；随后单独拖动条件名称、开始名称的位移均为 `(0,0)`；点击条件名称时 `.djs-element.selected` 为 `wf-l4-cond`（不是 `wf-l4-cond_label`）；点击「撤销」后节点与名称恢复原位。
   - 看图自查：拖动后条件节点位于下方空白区，名称紧贴菱形上方跟随，无错位/遮挡；连线与连线标签自动绕行，文字可读；截图时已取消选中，无快捷菜单遮挡。
3. **✅ 通过 · 📸 鸟瞰图展开和收起；在鸟瞰图上拖动视窗，画布跟着平移**（`3-鸟瞰图-收起.png`、`3-鸟瞰图-展开.png`、`3-鸟瞰图-拖动视窗后画布平移.png`；进度图另见 `3-进度图-鸟瞰图展开.png`）
   - 证据：编辑器默认 `className="djs-minimap"`（无 `open`）、`map display: none`、标题「展开鸟瞰图」、`aria-expanded=false`；点击后变为 `class="djs-minimap open"`、`map display: block`、标题「收起鸟瞰图」、`aria-expanded=true`；拖动视窗后节点屏幕坐标变化 `+214,-136`（视窗位置同步移动）；再点按钮恢复收起。进度弹窗打开后同样挂载鸟瞰图，展开→拖动视窗→节点位移 `+84,-45`→收起成功；按钮已补 `role=button`、`tabindex=0`、`aria-label=鸟瞰图` 与 Enter/Space 支持。
   - 看图自查：展开后视窗蓝框四边完整（补充顶部 6px 内边距后不再被圆角裁掉顶边），地图缩略内容与「收起鸟瞰图」按钮无重叠；收起按钮位于右下角且在 BPMN.io 标识上方留有空隙；进度弹窗中鸟瞰图不遮挡流程节点与图例。
4. **✅ 通过 · 📸 进度图的开始节点标签清晰（局部放大截图）**（`4-进度图-开始节点标签清晰.png`、`4-进度图-开始节点标签清晰-局部放大.png`）
   - 证据：L4「LNG储罐 T-101」审批进度弹窗中，开始节点标记 `lc-state-done` 后标签「申请阶段」计算样式 `stroke: none`、`filter: none`、填充为常规文字色，无绿色描边/重影；当前流程同时包含 `done / active / pending / skipped / dimmed` 五种节点状态，所有标签文字均为 `stroke: none`。对全部 label 临时套用 `lc-state-done/active/pending/skipped/lc-node-dimmed` 回归：文字与标签外框均无描边，`dimmed` 仅整体 `opacity: 0.35`。
   - 看图自查：局部 4× 放大图中「申请阶段」四字笔画清晰锐利，无描边、无重影、无颜色发糊；开始节点绿色圆环与文字不重叠。
5. **✅ 通过 · 📸 流转记录只有 4 行时没有滚动条**（`5-流转记录4行无滚动条.png`）
   - 证据：流程审批集中页「全部 → 3号装车泵（王五）」审批进度 →「流转记录」共 4 行；DOM 中 `.ant-table-body` 不存在，表格内容 `scrollWidth=1032 / clientWidth=1032`（无横向溢出），弹窗 body `scrollHeight=301 / clientHeight=301`（无竖向溢出），无任何滚动条。
   - 看图自查：4 行记录与全部 9 列（状态点/序号/节点名称/办理人/办理动作/办理意见/节点抵达时间/办理完成时间/耗时）完整显示，无滚动条、无截断/遮挡。
6. **✅ 通过 · 📸 菜单配置里「是否涉及审批」在「菜单名称」下面一行**（`6-菜单配置-是否涉及审批在菜单名称下方.png`）
   - 证据：L4「设备检修申请 → 菜单配置」基础信息区：第一行「菜单名称 / 状态」行 top=281.3px，第二行「是否涉及审批 / 状态字典」行 top=359.3px，两行同列（col 宽 719.6px）上下对齐；`#menu-involve-approval` 定位锚点仍在。
   - 看图自查：第一行显示菜单名称（设备检修申请）与状态（正常/停用），下一行显示是否涉及审批（是/否）并右邻状态字典（流程状态（通用）），字段与选项完整、无重叠、无退回/撤回/终止后状态字段。

## verify --full 汇总输出（原文粘贴）

```text
✅ TypeScript（本模块错误 0 个）

✅ Biome lint

⚠️ 界面约定检查
界面约定检查：raw-color 352，modal-width 8，drawer-web 1（含基线）
没有超出基线的新违规

✅ Jest 单元测试
Test Suites: 160 passed, 160 total
Tests:       989 passed, 989 total

✅ 生产构建（max build）

================ 汇总 ================
✅ TypeScript（本模块错误 0 个）
✅ Biome lint
✅ Jest 单元测试
✅ 生产构建（max build）

全部通过
```

## antd lint 输出摘要

`npx antd lint src/pages/lowcode-engine --format json` 退出码 0：`summary: { total: 2, deprecated: 2, a11y: 0, usage: 0, performance: 0 }`。两条均为既有文件告警：`shell/LowcodeWrapper.tsx:59` 的 `Spin tip` 与 `workbench/form-designer/properties/index.tsx:186` 的 `Collapse expandIconPosition`；本任务改动/新建文件 0 条。

## 与规格的偏差（做了什么不同的决定、原因）

- **Orca 内置浏览器截图超时**：`orca screenshot` 在本机持续失败（连 `data:text/html,<h1>Hello</h1>` 也报 `CDP error (Page.captureScreenshot): Screenshot timed out — the browser page did not draw a frame`，`orca pdf` 正常）；为避免阻断走查，界面走查与截图改用 `ego-browser`（本机 Chromium，`1852×991`）完成；Orca 浏览器内已通过 `orca eval` 验证编辑器工具栏宽度 96px、四项文案、鸟瞰图挂载与按钮 title/role。
- **APP 不显示鸟瞰图通过 `fitWidth` 判断**：只读流程图的 APP 入口（`runtime/app/AppProgressPage.tsx`）原本就向 `FlowCanvas` 传 `fitWidth`，因此在 `FlowCanvas` 内用 `shouldMountMinimap({ fitWidth })` 跳过鸟瞰图模块；`runtime/app/` 不在本任务独占文件表，未改动。Web 端只读进度图（`ProgressView`）保持挂载。
- **`package-lock.json` 同步更新**：`npm install --save-exact diagram-js-minimap@4.1.0` 自动同步 lockfile（+13 行，仅 minimap 条目及根 dependencies）；否则 `npm ci` 与 `package.json` 不一致。
- **`FlowRecordTable` 增加 `overflow: hidden` 包裹层**：去掉 `scroll.y` 后，antd Table 的 `.ant-table-container` 仍有 1px 水平溢出，导致 `ProgressView` 弹窗 `overflow-y: auto` 的 body 出现一条竖向滚动条（`scrollHeight 302 > clientHeight 301`）；在 FlowRecordTable 内部包一层 `overflow: hidden` 后恢复 `301 = 301`，未改 `ProgressView.tsx`（不在归属表）。
- **节点名称规则作用于全部节点标签**：`elements.move` 禁止所有 label 元素单独移动、点击标签归并宿主节点；因此除开始/条件/结束外，审批节点名称也不能单独拖动，符合原文反馈 §五（图5 包含「整改上报」「待属地确认」）。
- **工具栏布局样式写在 `NodeLibrary.tsx` 内联样式**：`workbench/workflow/workflow.css` 不在本任务独占文件表，未修改；沿用其已有的 `.lc-wf-palette` / `.lc-wf-lib-item` 悬停与 `.lc-wf-lib-label` 样式，仅用内联样式覆盖为竖向名称布局。
- **新测试文件位置**：按 WORKER 第 3 节新增 `shared/workflow/canvas/__tests__/ux8-canvas.test.tsx`、`shared/workflow/__tests__/FlowRecordTableScroll.test.tsx`、`workbench/menu/__tests__/MenuConfigTabLayout.test.tsx`、`workbench/workflow/__tests__/NodeLibrary.test.tsx`，未修改任何他人负责的既有文件。
- **`WorkflowCanvas.tsx` 未改**：本任务所需能力均在 `shared/workflow/canvas/` 与 `NodeLibrary.tsx` 完成，未产生对 `WorkflowCanvas.tsx` 的改动。

## PRD 之外自拟的文案

- 鸟瞰图按钮文案：「展开鸟瞰图」「收起鸟瞰图」（`modules/translate.ts` 为 `diagram-js-minimap` 默认英文 `Open minimap / Close minimap` 提供的中文翻译），按钮 `aria-label="鸟瞰图"`。
- 其余仅为按规格显示的名称「开始 / 审批 / 条件 / 结束」及沿用原 aria-label / Tooltip「开始节点 / 审批节点 / 条件节点 / 结束节点」「只能有一个开始节点」。

## 参考的现有代码

- `E:\HSE\welleyao-hse-web\src\bpmnhdt\assets\module\Renderer\CustomRenderer.ts`（只读）：现有系统 `canRender` 通过 `!element.labelTarget` 跳过标签渲染分支；未实现节点名称锁定/标签点击归并宿主节点，本次按用户反馈新增。
- `E:\HSE\welleyao-hse-web\src\bpmnhdt\assets\module\Palette\CustomPaletteProvider.ts`（只读）：现有系统左侧 Palette 以图标 + Tooltip 展示节点，无右侧名称文字；本次按反馈图 4/规格改为竖向图标 + 名称。
- `E:\HSE\welleyao-hse-web\src\bpmnhdt`（目录检索，只读）：未找到 minimap/鸟瞰图实现；本任务按用户确认新增 `diagram-js-minimap@4.1.0`，未从 `E:\HSE` 复制任何代码或依赖。

## 提交列表

- `43c5ba8c feat(lowcode): 流程画布竖向工具栏、节点名称跟随与鸟瞰图（UX8）`
- `docs(lowcode): 补写 UX8 报告与界面验收截图（UX8）`

## 待 Claude 确认

1. **文件归属/新建测试文件**：`package-lock.json` 是新增依赖的同步结果（+13 行）；新增的 4 个测试文件位于 `shared/workflow/__tests__/`、`workbench/menu/__tests__/`、`workbench/workflow/__tests__/`（`shared/workflow/canvas/` 内的测试在独占目录内），未修改任何他人归属的既有文件。请确认这些测试文件与 lockfile 变更可接受。
2. **Orca 内置浏览器截图超时**：本机 Orca 内置浏览器的 CDP 截图在任意页面（含 data URL）均超时，未能产出 Orca 截图；界面验收截图改用 `ego-browser`（本机 Chromium，`1852×991`）完成，Orca 浏览器内已做 DOM/交互核对。请确认该环境规避方式是否可接受。
3. **鸟瞰图窄桌面视口表现**：`diagram-js-minimap@4.1.0` 与 `diagram-js@13.4.0` 组合下，当画布较窄（如 1440px 宽桌面窗口时编辑画布仅 722px 宽）时，当前视窗框会超出 200×130 的地图范围被容器圆角裁剪；`1852×991` 下已完整显示（并补充 6px 顶部余量）。功能正常、未自行升级或更换依赖版本；如需窄视口也完整显示视窗框，请确认是否接受现状或允许调整方案。
4. **`FlowRecordTable` 的 `overflow: hidden` 包裹层**：用于消除 antd Table 容器 1px 溢出在 `ProgressView` 弹窗 body 上产生的竖向滚动条（4 行时实测无滚动条）。该处理在 FlowRecordTable 内部，未改 `ProgressView.tsx`，请确认是否认可。
5. **APP 鸟瞰图隐藏方式**：通过 `FlowCanvas` 已有 `fitWidth` 属性（APP 全流程查看入口传入）跳过鸟瞰图挂载，未改 `runtime/app/`；请确认是否满足「APP 上不显示鸟瞰图」。
