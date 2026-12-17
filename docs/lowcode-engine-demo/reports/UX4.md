# UX4 报告

分支：`ydds123/lowcode-UX4`（工作区 `lowcode-UX4`，基于 `feat/lowcode-engine` `8b96f441`）
日期：2026-12-18

## 完成情况（逐条对应规格）

- ✅ **一键整理改用 elkjs 分层布局**：
  - `autoLayoutWorkflow(config, form?)` 改用 `elkjs@0.12.2` 的 `elk.bundled.js`（不开 web worker，异步返回 Promise），`ELK` 参数为：`elk.algorithm: layered`、`elk.direction: RIGHT`、`elk.edgeRouting: ORTHOGONAL`、`elk.layered.crossingMinimization.semiInteractive: false`（交叉最小化策略保持默认 `LAYER_SWEEP`）、`elk.layered.spacing.nodeNodeBetweenLayers: 80`、`elk.spacing.nodeNode: 48`、`elk.edgeLabels.placement: CENTER`；为满足「条件出线按出线顺序、默认出线在最下面」另加 `elk.layered.considerModelOrder.strategy: NODES_AND_EDGES`（见偏差 4）。
  - 条件节点的出线先在输入图里按配置 `edges` 顺序排列、默认出线排最后；再把条件出线标签（条件摘要 / 「默认」，按 `edgeDisplayOf` 截断到 12 字）尺寸按 12px 字号算好（中文 12px、其他 7px，另加 10px 内边距，高 18px）传给 elk，标签尺寸参与排版。
  - 审批后生效目标节点沿用 UX3 规则：不参与主线排版，放在发起节点正下方 120px、水平居中，连线从发起节点底部垂直向下且渲染为虚线。
  - 结果写回节点 `position` 与连线 `waypoints`，仍通过自定义 `workflow.layout` 命令在 `preExecute` 中批量 `modeling.moveElements` + `modeling.updateWaypoints`，一次撤销 / 重做整体还原（沿用 UX3）。整理按钮调用异步 `autoLayoutWorkflow`，期间 `loading` 状态沿用既有 `layouting`。
  - 布局参数与结果在 `engine/rules/workflowLayout.ts`；删除了 `bpmn-auto-layout.d.ts`。
- ✅ **标签不压节点**：
  - 新增 `shared/workflow/canvas/edgeLabels.ts`（纯函数）：按 12px 字号估算标签框；优先使用 elkjs 算出的标签框（按「连线 id + 折点」在内存登记）；手动布局放在最长水平线段中点上方 4px，没有水平线段（审批后生效的竖直连线）放在最长线段中点右侧 4px；与节点外框 / 条件节点名称外框相交时，沿线段往终点方向按 4px 步进挪动直到不相交；若相邻节点之间短连线被两侧节点挤满，再逐步上下 / 左右远离连线直到不相交（见偏差 5）。
  - `renderer.ts` 的 `drawConnection` 改用上述几何计算绘制条件标签、默认标签、审批后生效标签，保留 `data-edge-label` / `<title>` 悬停全文与既有颜色 token。
  - 条件节点名称改为自绘在菱形正上方（`renderer.ts` 的 `drawConditionLabel` + `FlowCanvas.tsx` 的 `positionConditionLabels` 在导入、布局、撤销/重做、改名等变更后同步 label 元素的 x/y/宽高）：15px 字号、最多 120px 换行、白底、文字居中；不会被出线的竖向分支线穿过，也不与连线标签重叠（见偏差 2）。
- ✅ **APP 完整流程初始视角**：
  - 新增 `shared/workflow/canvas/viewportFit.ts` 的纯函数 `computeWidthFitViewport`：按 `canvasWidth / contentWidth` 计算缩放并夹在 `[0.5, 3]`；宽度放得下时水平居中，放不下（被最小 0.5 夹住）时从最左侧开始；高度放得下时上下居中，超出时从顶部开始、上下滚动查看。
  - `FlowCanvas` 新增 `fitWidth` 属性与 `fitViewportWidth()` 句柄；`AppProgressPage.tsx` 的「查看完整流程」浮层传入 `fitWidth`，头部「适应」按钮改为调用 `fitViewportWidth()`。原有单指拖动、双指缩放、拖动查看保留（回归验证见界面验收 4）。
- ✅ **依赖与契约**：按规格先执行 `npm view elkjs versions --json` 确认存在 `0.12.2`；删除 `bpmn-auto-layout`，仅新增精确版本 `elkjs@0.12.2`（`package.json` 无 `^`/`~`）；未改 `contracts/`、`engine/types.ts`、`engine/serviceContract.ts`，未新增其他依赖。
- ✅ **测试与校验**：新增 / 更新对应 Jest 测试；`node scripts/lowcode/verify.mjs --full` 通过；界面约定检查无新违规；`npx antd lint src/pages/lowcode-engine --format json` 本任务改动/新增文件 0 条 deprecated。

### 自动验收（测试文件与用例名）

- `src/pages/lowcode-engine/engine/rules/__tests__/workflowLayout.test.ts`：
  - `L4 流程整理后没有节点重叠、没有穿线，拐点都是正交的，标签框不压节点`
  - `隐患治理（hazard-verify.json）整理后没有节点重叠与穿线，交叉数比 UX3 少，标签不压节点`
  - `手动布局（整理前）的连线标签也避开节点与条件节点名称`
  - `审批后生效目标放在发起节点正下方 120px，连线从发起节点底部垂直向下`
  - `整理两次，结果相同（且不修改入参）`
  - `所有节点都在 (0, 0) 时为真；任一节点有坐标时为假`
  - 另在用例内断言：条件节点出线按出线顺序自上而下、默认出线在最下面；条件节点名称位于菱形上方且不与连线标签相交；整理后 `lintWorkflowLayout` 无问题（重叠 0、穿线 0、`hasProblem: false`）。
- `src/pages/lowcode-engine/engine/rules/__tests__/workflowLayoutLint.test.ts`：
  - `节点重叠：叠在一起时计数为正并给出提示；分开时为 0`
  - `连线穿过非端点节点：穿过时为 1，绕开时为 0`
  - `连线交叉数超过节点数：交叉超过节点数时提示；不交叉时不提示`
  - `提示文案按规格逐字输出`
  - `整理后的 L4 与隐患治理流程图都没有布局问题`
- `src/pages/lowcode-engine/shared/workflow/canvas/__tests__/edgeLabels.test.ts`：
  - `标签尺寸按 12px 字号估算：中文 12px、其他 7px，加 10px 横向内边距，高 18px`
  - `手动布局：放在最长水平线段的中点上方 4px`
  - `标签框与节点外框相交时，沿线段往终点方向挪到不相交`
  - `优先使用 elkjs 算出的标签位置；折点变化后缓存失效`
  - `没有水平线段（审批后生效的竖直连线）时，标签放在最长线段中点右侧 4px`
  - `条件节点名称位于菱形上方`
- `src/pages/lowcode-engine/shared/workflow/canvas/__tests__/viewportFit.test.ts`：
  - `按画布宽度缩放，宽度刚好放下整张图，高度足够时上下居中`
  - `按宽度适配小于 0.5 时取 0.5，宽度超出从最左侧开始，高度超出从顶部开始`
  - `小图放大不超过最大缩放；无效输入返回 null`
- `src/pages/lowcode-engine/workbench/workflow/__tests__/WorkflowCanvasLayout.test.tsx`：
  - `点一键整理后节点位置变化，点撤销恢复整理前的坐标`（整理调用传入表单，校验可撤销）。

### 交叉数对比（UX3 bpmn-auto-layout → UX4 elkjs）

- **隐患治理（hazard-verify.json，19 节点 20 连线）**：UX3 报告实测 `crossingCount: 2` → 本次 `lintWorkflowLayout` 实测 `crossingCount: 0`（`overlapCount: 0`、`throughNodeCount: 0`、`hasProblem: false`）。
- **L4（含终止审批）**：UX3 截图主线与默认回路无交叉（UX3 报告未单独记录 `crossingCount`）；本次 `lintWorkflowLayout` 实测 `crossingCount: 0`（`overlapCount: 0`、`throughNodeCount: 0`、`hasProblem: false`）。

### 界面验收（Orca 内置浏览器走查，截图在 `docs/lowcode-engine-demo/reports/UX4/`）

> 环境：`node scripts/lowcode/dev.mjs`（端口 8000）；mock 账号 admin 登录后导入 `docs/lowcode-engine-demo/fixtures/hazard-verify.json`（仓库当前唯一隐患治理 fixture，未修改 fixtures），演示身份切到「张三 · 信息部 · 台账配置人员」。

1. ✅📸 **隐患治理（验证）一键整理**（`01-隐患治理-整理前.png`、`01-隐患治理-整理后.png`；并排对照 `reports/UX3/02-隐患治理-整理前.png`、`reports/UX3/02-隐患治理-整理后.png`）：
   - 整理前为 fixture 旧版紧凑折线布局（条件名称在上方、旧连线/标签较乱）；点「一键整理」后，两条路径清楚分成上下两层：上方 `整改上报 → 待属地确认 → C3 属地意见（已处理） → 非隐患 / 待分配整改负责人 / 隐患属实，整改有效 / 整改中 → 待验收 → 已验收`，下方 `待属地确认 → C2 属地意见（未处理） → 非隐患 / 待分配整改负责人 / 整改中 → 待验收 → 已验收`；无节点外框重叠、无连线穿过非端点节点、无交叉（截图与 lint 均确认）。
   - 看图逐条挑错：所有连线标签（「现场是否处理 等于 已处…」「属地意见 等于 非隐患」「属地意见 等于 隐患指定…」「属地意见 等于 隐患属实…」「默认」）均在线上方或下方且不压任何节点外框、不压节点名称；条件节点名称 `C1 现场是否处理`、`C2 属地意见（未处理）`、`C3 属地意见（已处理）` 完整可读、在菱形上方、与出线标签不重叠，C2/C3 两行均完整显示未被截断；「整改上报」「待属地确认」「待分配整改负责人」等节点名完整可读，未被标签遮成「改上报」；无文字遮挡、无比例失调（整图居中、留白均衡）。
2. ✅📸 **L4（含终止审批）一键整理**（`02-L4-含终止审批-整理后.png`；并排对照 `reports/UX3/01-整理后.png`）：
   - 在 L4 流程设计器新增审批节点「终止审批」、连线 `部门负责人审批 → 终止审批`，并在部门负责人审批的「节点操作配置」中把「终止」文案改为「申请终止」、开启「终止审批后生效」指向「终止审批」（同时为终止审批配置岗位「部门负责人」，消除草稿校验提示）。点「一键整理」后截图：`终止审批` 在 `部门负责人审批` 正下方（测试与截图确认间距 120px、水平居中），连线为橙色虚线且中段显示「申请终止」标签；条件「是否重大检修」名称在菱形上方，条件标签「检修等级 等于 重大」与默认标签「默认」均不压节点；终止节点在左上角独立显示，未遮挡其他节点或标签。
3. ✅📸 **撤销后回到整理前**（`03-撤销后回到整理前.png`；并排对照 `reports/UX3/01-整理前.png` 与本次 `01-隐患治理-整理前.png`）：
   - 在隐患治理整理后点击工具栏「撤销」，立即读取画布元素变换：`wf-mxr39lg0-1` 回到 `matrix(1 0 0 1 80 200)`、`Gateway_07ezw1y` 回到 `matrix(1 0 0 1 175 193)`，恢复为整理前坐标；刷新流程设计器后坐标仍为 `(80,200)` / `(175,193)`，截图与 `01-隐患治理-整理前.png` 布局一致，撤销/重做栈与持久化坐标均回到整理前。
4. ✅📸 **APP「查看完整流程」按宽度适配**（`04-APP-完整流程-按宽度适配.png`；并排对照 `reports/UX3/06-app-完整流程-适应.png`）：
   - 打开隐患治理记录 W5 / 10243 的 APP 审批进度页并点「查看完整流程」：画布 CSS 宽 374px，读取画布 `viewport` 变换为 `matrix(0.5 0 0 0.5 -40 184.5)`，缩放为 0.5（该 fixture 保存的旧定义内容宽 1108px，`374 / 1108 = 0.337` 小于最小缩放 0.5，因此按规格夹到最小 0.5；宽度超出部分可从最左侧拖动、双指缩放查看）；相比 UX3 的 `0.327` 整图缩放，文字有效字号从约 4.9px 提升到约 7.5px，节点名称与条件名称（含白底名称）清晰可读；高度 412px×0.5=206px 在画布内居中，超出高度时按实现从顶部开始可上下滚动。
   - 用合成 TouchEvent 验证保留交互：双指捏合后 viewport 变换从 `matrix(0.5 0 0 0.5 -40 184.5)` 变为 `matrix(1 0 0 1 -280 69)`（缩放 1.0）；点击「适应」后恢复为 `matrix(0.5 0 0 0.5 -40 184.5)`，即回到按宽度适配的初始视角。

## verify --full 汇总输出（原文粘贴）

```text
✅ TypeScript（本模块错误 0 个）

✅ Biome lint

⚠️ 界面约定检查
界面约定检查：raw-color 352，modal-width 8，drawer-web 1（含基线）
没有超出基线的新违规

✅ Jest 单元测试
Test Suites: 151 passed, 151 total
Tests:       948 passed, 948 total

✅ 生产构建（max build）

================ 汇总 ================
✅ TypeScript（本模块错误 0 个）
✅ Biome lint
✅ Jest 单元测试
✅ 生产构建（max build）

全部通过
```

退出码 0。

### antd lint 摘要

`npx antd lint src/pages/lowcode-engine --format json`：
`summary: { total: 2, deprecated: 2, a11y: 0, usage: 0, performance: 0 }`；2 条均为既有文件告警（`shell/LowcodeWrapper.tsx:59` Spin `tip`、`workbench/form-designer/properties/index.tsx:186` Collapse `expandIconPosition`），本任务改动/新增文件 0 条 deprecated。

## 包大小变化

- **依赖（package.json / package-lock.json）**：
  - 删除 `bpmn-auto-layout@1.3.0`：按 UX3 报告 `node_modules/bpmn-auto-layout` 为 1,122,471 字节 / 68 个文件；本次 `npm uninstall` 一并移除其嵌套依赖（共移除 7 个包）。
  - 新增精确版本 `elkjs@0.12.2`：`node_modules/elkjs` 为 8,246,066 字节 / 12 个文件，其中实际打包进浏览器的 `lib/elk.bundled.js` 为 1,649,276 字节（`elk-worker.js` 4,909,338 字节、`elk-worker.min.js` 1,634,903 字节未在构建中使用）；`package-lock.json` 仅移除旧包并增加 `elkjs@0.12.2` 一条及其依赖解析。
- **生产构建（`max build`，本次 `verify --full` 产物）**：
  - `dist/` 共 267 个文件，20,822,525 字节（19.86 MB）；全部 `.js` 131 个文件，20,307,283 字节。
  - 流程工作台异步 chunk：`p__lowcode-engine__workbench__index.e84d35ae.async.js` 330,210 字节；配套 CSS 16,965 字节。
  - 说明：当前集成分支在 UX3 之后已合并 FX12 / FX13 等提交，未在本机重装旧依赖做同一基线的双构建对比，因此这里给出当前依赖包体积与当前产物大小，不将 dist 总增量直接归因于本任务。

## 与规格的偏差

1. **清单外改动 `src/pages/lowcode-engine/workbench/workflow/index.tsx`（2 处，共 7 行）**：把 `formRef.current` 作为第二个参数传给 `autoLayoutWorkflow`（`runLayout` 与首次自动整理两处）。原因：连线标签宽度要按实际显示的条件摘要（字段名，如「检修等级 等于 重大」）计算；不传表单会退化成字段 id，ELK 标签宽度与实际渲染不一致，可能导致标签压节点。`autoLayoutWorkflow(config, form?)` 的第二个参数可选，旧调用与测试兼容。见「待 Claude 确认」1。
2. **条件节点名称改为自绘并加白底**：bpmn-js 默认外置标签位置在菱形下方，且画布 CSS 字号（15px）与 bpmn-js 计算外框字号（11px）不一致，出线竖向分支容易穿过文字。现改为在 `renderer.ts` 自绘条件名称：位于菱形正上方、15px 居中、最多 120px 折行、`--lc-wf-color-bg-container` 白底（与连线标签一致），由 `FlowCanvas.tsx` 的 `positionConditionLabels` 同步 label 元素位置与尺寸。
3. **ELK 标签位置不持久化到契约**：不能在 `WorkflowEdge` 契约里新增标签坐标字段，`edgeLabels.ts` 用「连线 id + 折点坐标」作为键在内存中缓存 ELK 标签框；本次布局后的渲染与截图命中缓存，刷新/只读旧定义时自动回退到手动布局规则（最长水平线段中点上方 4px 并避让节点）。两种路径都有单测（整理后的布局 + 整理前 fixture 手动布局）。
4. **额外 ELK 选项 `elk.layered.considerModelOrder.strategy: NODES_AND_EDGES`**：用于满足「条件节点的出线按出线顺序排，默认出线放在最下面」；`crossingMinimization.strategy` 仍保持默认 `LAYER_SWEEP`、`semiInteractive: false`。实测隐患治理交叉数 0（UX3 为 2）。
5. **手动布局标签避让兜底**：规格只写“沿线段往终点方向挪，直到不相交”；当相邻节点间的短连线（如整理前 fixture 的 `C1 → 整改上报`，线段仅 65px、标签约 151px）在线段上无处可放时，补充了保持横向中点、逐步向上/下（水平段）或左/右（竖直段）远离连线的兜底，保证标签框仍不与节点外框相交。审批后生效的竖直连线没有水平线段，标签放在最长线段中点右侧 4px。
6. **APP 完整流程宽度适配的最小缩放**：按规格缩到画布宽度刚好放下整图，但最小 0.5；隐患治理 fixture 旧定义内容宽 1108px（374/1108≈0.337），因此被夹到 0.5，初始可见左侧部分、宽度方向可拖动/双指缩放查看。若后续希望整图完整可见，需要调低最小缩放或改“适应宽度 + 上下滚动”的交互口径（见「待 Claude 确认」4）。
7. **新增文件**：`shared/workflow/canvas/edgeLabels.ts`、`shared/workflow/canvas/viewportFit.ts` 及对应测试均在允许目录 `shared/workflow/canvas/` 内；`shared/workflow/canvas/__mocks__/FlowCanvas.tsx` 增加 `fitViewportWidth` 与 `fitWidth` 属性，`convert.ts` 仅更新一处已经过时的 `bpmn-auto-layout` 注释。

## PRD 之外自拟的文案

- 无新增界面文案（沿用既有「一键整理」「适应」「双指缩放，拖动查看」「申请终止」等）。

## 参考的现有代码

未参考（未读取 `E:\HSE`；本次复用仓库既有流程画布、审批进度组件，并使用 elkjs 官方 bundled 布局 API）。

## 提交列表

- `a89ba337` `feat(lowcode): 流程图改用 elkjs 分层排版并修复标签遮挡（UX4）`
- 本报告与 `docs/lowcode-engine-demo/reports/UX4/` 截图：`docs(lowcode): 补写 UX4 报告与界面验收截图（UX4）`

## 待 Claude 确认

1. **清单外改动 `workbench/workflow/index.tsx`（传 form 给自动整理）**：为了让条件连线标签宽度参与 ELK 排版时按实际字段名计算，是否接受这 2 处共 7 行改动？或希望把表单传给布局的其他方式（例如把 `form` 放进 layout 上下文）。
2. **调整 `autoLayoutWorkflow` 第二个参数（可选 `form`）**：与上一条配套；默认 `form` 为空时退回字段 id 计算标签宽度，是否接受？
3. **条件节点名称白底自绘**：为满足“名称在菱形上方且不被出线穿过/不被出线标签压住”，使用了白底自绘标签（与连线标签风格统一）；如希望无底色或改回 bpmn-js 默认标签，请确认。
4. **APP 完整流程最小缩放 0.5 与整图可见性的取舍**：当前按规格缩放最小 0.5，旧定义 1108px 宽在 374px 画布上初始只能看到左侧（但文字清晰可读，可双指缩放/拖动查看）；是否接受，或希望最小缩放降到约 0.33 以整图显示（文字会明显变小）？
5. **隐患治理 fixture 口径**：规格写“隐患治理（新导出的 fixture）”，但仓库 `docs/lowcode-engine-demo/fixtures/` 当前只有 `hazard-verify.json`，且 `docs/` 不在本任务可改范围，本次直接使用该 fixture；如需重新导出新 fixture 请确认。
