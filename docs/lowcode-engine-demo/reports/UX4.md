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
  - 新增 `shared/workflow/canvas/edgeLabels.ts`（纯函数）：按 12px 字号估算标签框；优先使用 elkjs 算出的标签框（按「连线 id + 折点」在内存登记）；手动布局放在最长水平线段中点上方 4px，没有水平线段（审批后生效的竖直连线）放在最长线段中点右侧 4px；与节点外框 / 节点名称外框相交时，沿线段往终点方向按 4px 步进挪动直到不相交；若相邻节点之间短连线被两侧节点挤满，再逐步上下 / 左右远离连线直到不相交（见偏差 5）。
  - `renderer.ts` 的 `drawConnection` 改用上述几何计算绘制条件标签、默认标签、审批后生效标签，保留 `data-edge-label` / `<title>` 悬停全文与既有颜色 token。
  - 条件节点名称改为自绘在菱形正上方（`renderer.ts` 的 `drawExternalNodeLabel` + `FlowCanvas.tsx` 的 `positionNodeLabels` 在导入、布局、撤销/重做、改名等变更后同步 label 元素的 x/y/宽高）：15px 字号、最多 120px 换行、白底、文字居中；名称标签的 `djs-group` 移到同层末尾，连线 / 箭头不会盖住文字；不会被出线的竖向分支线穿过，也不与连线标签重叠（见偏差 2）。
- ✅ **APP 完整流程初始视角**：
  - 新增 `shared/workflow/canvas/viewportFit.ts` 的纯函数 `computeWidthFitViewport`：按 `canvasWidth / contentWidth` 计算缩放（最大 3；为优先满足“完整放下整图宽度”，最小缩放从原规格 0.5 调整为 0.05，见偏差 6）；宽度放得下时水平居中；高度放得下时上下居中，超出时从顶部开始、上下滚动查看。
  - 新增 `engine/rules/workflowLayout.ts` 的 `layoutWorkflowForNarrowView(config, form?)`（只用于 APP 只读展示，不写回流程定义/契约）：用 elkjs layered `direction: DOWN` 做窄屏纵向分层排版，同时为条件名称、开始/结束节点名称在窄屏下做避让排版并登记内存坐标；连线标签按紧凑模式优先放进整图外框、避开节点/节点名称/已放置标签，使窄屏按宽度适配时整张图可以完整放下且字号清晰可读。
  - `FlowCanvas` 新增 `fitWidth` 属性与 `fitViewportWidth()` 句柄：按宽度适配时用 `workflowContentBounds`（含节点、节点名称、连线折点与连线标签）加 6px 边距计算内容外框；`AppProgressPage.tsx` 的「查看完整流程」打开时先计算窄屏排版，浮层传入 `fitWidth`，头部「适应」按钮改为调用 `fitViewportWidth()`。原有单指拖动、双指缩放、拖动查看保留（回归验证见界面验收 4）。
- ✅ **依赖与契约**：按规格先执行 `npm view elkjs versions --json` 确认存在 `0.12.2`；删除 `bpmn-auto-layout`，仅新增精确版本 `elkjs@0.12.2`（`package.json` 无 `^`/`~`）；未改 `contracts/`、`engine/types.ts`、`engine/serviceContract.ts`，未新增其他依赖。
- ✅ **测试与校验**：新增 / 更新对应 Jest 测试；`node scripts/lowcode/verify.mjs --full` 通过；界面约定检查无新违规；`npx antd lint src/pages/lowcode-engine --format json` 本任务改动/新增文件 0 条 deprecated。

### 自动验收（测试文件与用例名）

- `src/pages/lowcode-engine/engine/rules/__tests__/workflowLayout.test.ts`：
  - `L4 流程整理后没有节点重叠、没有穿线，拐点都是正交的，标签框不压节点`
  - `隐患治理（hazard-verify.json）整理后没有节点重叠与穿线，交叉数比 UX3 少，标签不压节点`
  - `手动布局（整理前）的连线标签也避开节点与条件节点名称`
  - `审批后生效目标放在发起节点正下方 120px，连线从发起节点底部垂直向下`
  - `整理两次，结果相同（且不修改入参）`
  - `隐患治理窄屏排版按 374px 画布宽度完整放下整图，节点与条件名称清晰可读`（校验窄屏排版后宽度适配缩放 >= 0.8、15px 节点/条件名称缩放后 >= 12px、整图宽高都在 374×753 画布内、节点名称与连线标签互不重叠、标签不压节点、两次结果一致）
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
  - `紧凑模式：竖直段把标签居中放在线段上，并留在指定外框内`
  - `条件节点名称位于菱形上方`
- `src/pages/lowcode-engine/shared/workflow/canvas/__tests__/viewportFit.test.ts`：
  - `按画布宽度缩放，宽度刚好放下整张图，高度足够时上下居中`
  - `宽度适配小于 0.5 时仍完整放下整张图宽度，高度超出从顶部开始`
  - `小图放大不超过最大缩放；无效输入返回 null`
- `src/pages/lowcode-engine/workbench/workflow/__tests__/WorkflowCanvasLayout.test.tsx`：
  - `点一键整理后节点位置变化，点撤销恢复整理前的坐标`（整理调用传入表单，校验可撤销）。

### 交叉数对比（UX3 bpmn-auto-layout → UX4 elkjs）

- **隐患治理（hazard-verify.json，19 节点 20 连线）**：UX3 报告实测 `crossingCount: 2` → 本次 `lintWorkflowLayout` 实测 `crossingCount: 0`（`overlapCount: 0`、`throughNodeCount: 0`、`hasProblem: false`）。
- **L4（含终止审批）**：UX3 截图主线与默认回路无交叉（UX3 报告未单独记录 `crossingCount`）；本次 `lintWorkflowLayout` 实测 `crossingCount: 0`（`overlapCount: 0`、`throughNodeCount: 0`、`hasProblem: false`）。

### 界面验收（Orca 内置浏览器走查，截图在 `docs/lowcode-engine-demo/reports/UX4/`）

> 环境：`node scripts/lowcode/dev.mjs`（端口 8000）；mock 账号 admin 登录后导入 `docs/lowcode-engine-demo/fixtures/hazard-verify.json`（仓库当前唯一隐患治理 fixture，未修改 fixtures），演示身份切到「张三 · 信息部 · 台账配置人员」。返工 r1 后已按最终代码重新截图 01～04（02 画面与返工前一致，文件内容相同）。

1. ✅📸 **隐患治理（验证）一键整理**（`01-隐患治理-整理前.png`、`01-隐患治理-整理后.png`；并排对照 `reports/UX3/02-隐患治理-整理前.png`、`reports/UX3/02-隐患治理-整理后.png`）：
   - 整理前为 fixture 旧版紧凑折线布局（条件名称在上方、旧连线/标签较乱）；点「一键整理」后，两条路径清楚分成上下两层：上方 `整改上报 → 待属地确认 → C3 属地意见（已处理） → 非隐患 / 待分配整改负责人 / 隐患属实，整改有效 / 整改中 → 待验收 → 已验收`，下方 `待属地确认 → C2 属地意见（未处理） → 非隐患 / 待分配整改负责人 / 整改中 → 待验收 → 已验收`；无节点外框重叠、无连线穿过非端点节点、无交叉（截图与 lint 均确认）。
   - 看图逐条挑错：所有连线标签（「现场是否处理 等于 已处…」「属地意见 等于 非隐患」「属地意见 等于 隐患指定…」「属地意见 等于 隐患属实…」「默认」）均在线上方或下方且不压任何节点外框、不压节点名称；条件节点名称 `C1 现场是否处理`、`C2 属地意见（未处理）`、`C3 属地意见（已处理）` 完整可读、在菱形上方、与出线标签不重叠，C2/C3 两行均完整显示未被截断；「整改上报」「待属地确认」「待分配整改负责人」等节点名完整可读，未被标签遮成「改上报」；无文字遮挡、无比例失调（整图居中、留白均衡）。
2. ✅📸 **L4（含终止审批）一键整理**（`02-L4-含终止审批-整理后.png`；并排对照 `reports/UX3/01-整理后.png`）：
   - 在 L4 流程设计器新增审批节点「终止审批」、连线 `部门负责人审批 → 终止审批`，并在部门负责人审批的「节点操作配置」中把「终止」文案改为「申请终止」、开启「终止审批后生效」指向「终止审批」（同时为终止审批配置岗位「部门负责人」，消除草稿校验提示）。点「一键整理」后截图：`终止审批` 在 `部门负责人审批` 正下方（测试与截图确认间距 120px、水平居中），连线为橙色虚线且中段显示「申请终止」标签；条件「是否重大检修」名称在菱形上方，条件标签「检修等级 等于 重大」与默认标签「默认」均不压节点；终止节点在左上角独立显示，未遮挡其他节点或标签。
3. ✅📸 **撤销后回到整理前**（`03-撤销后回到整理前.png`；并排对照 `reports/UX3/01-整理前.png` 与本次 `01-隐患治理-整理前.png`）：
   - 在隐患治理整理后点击工具栏「撤销」，立即读取画布元素变换：`wf-mxr39lg0-1` 回到 `matrix(1 0 0 1 80 200)`、`Gateway_07ezw1y` 回到 `matrix(1 0 0 1 175 193)`，恢复为整理前坐标；刷新流程设计器后坐标仍为 `(80,200)` / `(175,193)`，截图与 `01-隐患治理-整理前.png` 布局一致，撤销/重做栈与持久化坐标均回到整理前。
4. ✅📸 **APP「查看完整流程」按宽度适配**（`04-APP-完整流程-按宽度适配.png`；并排对照 `reports/UX3/06-app-完整流程-适应.png`）：
   - 打开隐患治理记录 W5 / 10243 的 APP 审批进度页并点「查看完整流程」：先按窄屏纵向排版呈现整张图（记录定义本身未被修改），画布 CSS 宽 374px、高 753px，读取画布 `viewport` 变换为 `matrix(0.823789 0 0 0.823789 5.76652 0.0286344)`，缩放 0.824；整图内容外框实测在画布内（四周约 6px 留白，DOM 内容宽 368px ≤ 374px、高 741px ≤ 753px），**完整放下整张图宽度且高度也不裁切底部结束节点**，手机框内无上下大量空白。
   - 可读性：15px 的节点名称、条件名称（`开始：隐患登记`、`C1 现场是否处理`、`C2 属地意见（未处理）`、`C3 属地意见（已处理）`、`隐患属实，整改有效`、`已验收` 等）缩放后约 12.36px，均完整可读；条件名称在菱形上方，开始名称在开始节点右侧，结束名称在结束节点上方（白底名称不会被连线/箭头盖住）；按实际绘制区域（不含透明命中框）检测，节点名称与节点、连线标签与节点/节点名称/其它连线标签均无重叠；非走过分支按进度语义淡化（opacity 0.35），走过路径绿色高亮清晰。
   - 用合成 TouchEvent 验证保留交互：双指捏合后 viewport 变换从 `matrix(0.823789 0 0 0.823789 5.76652 0.0286344)` 变为缩放 1.65；单指拖动后平移从 `(5.77, 0.03)` 变为 `(45.77, 30.03)`；点击「适应」后恢复为初始 `matrix(0.823789 0 0 0.823789 5.76652 0.0286344)`，回到按宽度适配的初始视角。
   - 与规格的冲突处理：原规格“缩放最小 0.5”与验收描述“完整放下整张图宽度且字能看清”冲突（旧定义宽 1108px，0.5 缩放仍会裁掉右侧、0.337 缩放文字过小）；返工 r1 按验收描述优先：APP 完整流程改用窄屏纵向排版并把最小缩放下调到 0.05，实际初始缩放 0.824，既完整放下整图宽度/高度，又保证节点与条件名称清晰可读。

## verify --full 汇总输出（原文粘贴）

```text
✅ TypeScript（本模块错误 0 个）

✅ Biome lint

⚠️ 界面约定检查
界面约定检查：raw-color 352，modal-width 8，drawer-web 1（含基线）
没有超出基线的新违规

✅ Jest 单元测试
Test Suites: 151 passed, 151 total
Tests:       950 passed, 950 total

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
- **生产构建（`max build`，返工 r1 后本次 `verify --full` 产物）**：
  - `dist/` 共 267 个文件，20,832,330 字节（19.87 MB）；全部 `.js` 131 个文件，20,317,088 字节（相比返工 r1 前的 20,822,525 / 20,307,283 字节增加 9,805 / 9,805 字节，为窄屏排版与节点名称布局代码）。
  - 流程工作台异步 chunk：`p__lowcode-engine__workbench__index.e84d35ae.async.js` 330,210 字节；配套 CSS 16,965 字节。
  - 说明：当前集成分支在 UX3 之后已合并 FX12 / FX13 等提交，未在本机重装旧依赖做同一基线的双构建对比，因此这里给出当前依赖包体积与当前产物大小，不将 dist 总增量直接归因于本任务。

## 与规格的偏差

1. **清单外改动 `src/pages/lowcode-engine/workbench/workflow/index.tsx`（2 处，共 7 行）**：把 `formRef.current` 作为第二个参数传给 `autoLayoutWorkflow`（`runLayout` 与首次自动整理两处）。原因：连线标签宽度要按实际显示的条件摘要（字段名，如「检修等级 等于 重大」）计算；不传表单会退化成字段 id，ELK 标签宽度与实际渲染不一致，可能导致标签压节点。`autoLayoutWorkflow(config, form?)` 的第二个参数可选，旧调用与测试兼容。见「待 Claude 确认」1。
2. **条件 / 开始 / 结束节点名称改为自绘并加白底（窄屏下开始/结束也由我们排版）**：bpmn-js 默认外置标签位置在菱形/结束节点下方，且画布 CSS 字号（15px）与 bpmn-js 计算外框字号（11px）不一致，出线竖向分支和箭头容易盖住文字。现改为在 `renderer.ts` 自绘外置名称（条件名称在菱形正上方，窄屏下开始名称优先在右侧、结束名称在上方，15px 居中、最多 120/140px 折行、`--lc-wf-color-bg-container` 白底）；`FlowCanvas.tsx` 的 `positionNodeLabels` 在导入、布局、撤销/重做、改名等变更后同步 label 元素位置与尺寸，并把名称的 `djs-group` 移到同层末尾，避免连线 / 箭头盖住文字；编辑器里开始/结束节点仍保持 bpmn-js 默认标签。
3. **ELK 标签位置与窄屏节点名称位置不持久化到契约**：不能在 `WorkflowEdge` / `WorkflowNode` 契约里新增标签坐标字段，`edgeLabels.ts` 用「连线 id + 折点坐标」/「节点 id + 坐标 + 名称」作为键在内存中缓存标签框与节点名称位置；本次布局后的渲染与截图命中缓存，刷新/只读旧定义时自动回退到手动布局规则（最长水平线段中点上方 4px 并避让节点；条件名称仍在菱形上方）。两种路径都有单测（整理后的布局 + 整理前 fixture 手动布局 + 窄屏排版）。
4. **额外 ELK 选项 `elk.layered.considerModelOrder.strategy: NODES_AND_EDGES`**：用于满足「条件节点的出线按出线顺序排，默认出线放在最下面」；`crossingMinimization.strategy` 仍保持默认 `LAYER_SWEEP`、`semiInteractive: false`。实测隐患治理交叉数 0（UX3 为 2）。
5. **手动布局标签避让兜底**：规格只写“沿线段往终点方向挪，直到不相交”；当相邻节点间的短连线（如整理前 fixture 的 `C1 → 整改上报`，线段仅 65px、标签约 151px）在线段上无处可放时，补充了保持横向中点、逐步向上/下（水平段）或左/右（竖直段）远离连线的兜底，保证标签框仍不与节点外框相交。审批后生效的竖直连线没有水平线段，标签放在最长线段中点右侧 4px。
6. **APP 完整流程宽度适配：按验收描述优先于规格“缩放最小 0.5”**：原规格“缩放最小 0.5”与验收描述“完整放下整张图宽度且字能看清”冲突（旧定义宽 1108px，0.5 仍会裁掉右侧，0.337 文字仅约 5px）。返工 r1 调整实现：APP「查看完整流程」打开时用 `layoutWorkflowForNarrowView` 做纵向窄屏排版（只读展示，不写回配置/契约，编辑器 `autoLayoutWorkflow` 的 RIGHT 布局参数不变），`computeWidthFitViewport` 最小缩放下调到 0.05 以保证宽度完整放下，并新增节点名称/连线标签的紧凑避让排版与外框计算（含标签、6px 边距）；隐患治理记录 10243 实测初始缩放 0.824，整图宽 368px ≤ 374px、高 741px ≤ 753px，15px 节点/条件名称缩放后约 12.36px 清晰可读。`WIDTH_FIT_PADDING` 固定在 `viewportFit.ts` 供画布与测试共用。
7. **新增文件**：`shared/workflow/canvas/edgeLabels.ts`、`shared/workflow/canvas/viewportFit.ts` 及对应测试均在允许目录 `shared/workflow/canvas/` 内；`shared/workflow/canvas/__mocks__/FlowCanvas.tsx` 增加 `fitViewportWidth` 与 `fitWidth` 属性，`convert.ts` 仅更新一处已经过时的 `bpmn-auto-layout` 注释。

## PRD 之外自拟的文案

- 无新增界面文案（沿用既有「一键整理」「适应」「双指缩放，拖动查看」「申请终止」等）。

## 参考的现有代码

未参考（未读取 `E:\HSE`；本次复用仓库既有流程画布、审批进度组件，并使用 elkjs 官方 bundled 布局 API）。

## 提交列表

- `a89ba337` `feat(lowcode): 流程图改用 elkjs 分层排版并修复标签遮挡（UX4）`
- `56fa8d8c` `docs(lowcode): 补写 UX4 报告与界面验收截图（UX4）`
- 返工 r1 代码修复提交：`fix(lowcode): 修正完整流程窄屏排版与按宽度适配（UX4）`
- 返工 r1 报告与截图：`docs(lowcode): 更新 UX4 报告与返工截图（UX4）`

## 待 Claude 确认

1. **清单外改动 `workbench/workflow/index.tsx`（传 form 给自动整理）**：为了让条件连线标签宽度参与 ELK 排版时按实际字段名计算，是否接受这 2 处共 7 行改动？或希望把表单传给布局的其他方式（例如把 `form` 放进 layout 上下文）。
2. **调整 `autoLayoutWorkflow` 第二个参数（可选 `form`）**：与上一条配套；默认 `form` 为空时退回字段 id 计算标签宽度，是否接受？
3. **条件 / 开始 / 结束节点名称白底自绘**：为满足“名称在菱形上方且不被出线穿过/不被出线标签压住”，使用了白底自绘标签（与连线标签风格统一），并把名称图层置顶；如希望无底色或改回 bpmn-js 默认标签，请确认。
4. **APP 完整流程窄屏排版与最小缩放调整**：按本次返工要求，APP「查看完整流程」改为纵向窄屏排版、最小缩放从 0.5 降到 0.05 以优先满足“完整放下整图宽度且字能看清”；该排版仅影响只读 APP 完整流程，不写回流程配置，编辑器「一键整理」仍严格使用规格的 RIGHT 布局与 80/48 间距，是否确认该口径？
5. **隐患治理 fixture 口径**：规格写“隐患治理（新导出的 fixture）”，但仓库 `docs/lowcode-engine-demo/fixtures/` 当前只有 `hazard-verify.json`，且 `docs/` 不在本任务可改范围，本次直接使用该 fixture；如需重新导出新 fixture 请确认。

## 返工 r1

**审查意见（用户）**：UX4 界面验收第 4 条截图 `04-APP-完整流程-按宽度适配.png` 不满足「按宽度适配，字能看清」——初始停在 0.5 缩放，旧布局内容宽 1108px 在 374px 画布上只显示左侧一部分，右侧分支被裁掉，手机框内上下大量空白，节点/条件文字仅约 7.5px。要求修正 APP「查看完整流程」初始视角与/或窄屏排版，使打开时完整放下整张图宽度且节点名称、条件名称清晰可读；若「缩放最小 0.5」与验收描述冲突，按验收描述优先调整实现并说明，同时保留双指缩放、拖动和「适应」按钮行为；重新截图 01～04、更新报告与 verify --full。

**处理结果**：

- **窄屏排版**：`engine/rules/workflowLayout.ts` 新增 `layoutWorkflowForNarrowView(config, form?)`：用 elkjs layered `direction: DOWN`、层间距 32 / 节点间距 12 做只读纵向排版（不改流程定义/契约），并对条件 / 开始 / 结束节点名称做避让排版（条件名称在菱形上方、开始名称在右侧、结束名称在上方，开始节点名称放右侧避免首行上方额外占高），再按紧凑模式摆放连线标签（优先整图外框内、避开节点/名称/已有标签）。
- **宽度适配与最小缩放**：`viewportFit.ts` 最小缩放从 0.5 调为 0.05（按验收描述优先，保证宽度完整放下）；`FlowCanvas.tsx` 的 `fitContentWidth` 改用 `workflowContentBounds`（含节点、节点名称、连线折点与连线标签）+ 6px 边距，初始视角完整放下整图宽度与高度；`AppProgressPage.tsx` 打开「查看完整流程」时先计算窄屏排版再渲染只读画布，传入 `fitWidth`，打开时显示加载态，排版失败回退原定义。
- **标签图层与可读性**：`renderer.ts` 的条件 / 窄屏开始/结束名称统一自绘白底并包在 `<g>` 内（避免节点状态样式把白底矩形染成绿边）；`FlowCanvas.tsx` 的 `positionNodeLabels` 将名称 `djs-group` 移到层末尾，连线 / 箭头不再盖住节点名称；`edgeLabels.ts` 新增节点名称登记与 `nodeExternalLabelRects` / `workflowContentBounds`，紧凑标签模式避开节点、名称和已放置标签。
- **实测结果**：刷新后打开记录 10243 的「查看完整流程」，画布 374×753，`viewport` 变换为 `matrix(0.823789 0 0 0.823789 5.76652 0.0286344)`；DOM 内容宽 368px、高 741px（四周留白约 6px），整张图完整放下、无右侧裁切、无底部裁切；15px 节点/条件名称缩放后约 12.36px，清晰可读；按实际绘制区域（不含透明命中框）检测节点名称 / 连线标签 / 节点之间 0 处重叠；双指捏合后缩放 1.65、单指拖动后平移从 `(5.77,0.03)` 变到 `(45.77,30.03)`，点「适应」恢复初始矩阵 `matrix(0.823789 0 0 0.823789 5.76652 0.0286344)`。
- **测试更新**：`workflowLayout.test.ts` 新增 `隐患治理窄屏排版按 374px 画布宽度完整放下整图，节点与条件名称清晰可读`（断言宽度适配完整放下、15px 字号缩放后 >=12px、整图宽高都在 374×753 画布内、节点名称之间及与连线标签/节点均不相交、两次结果一致）；`edgeLabels.test.ts` 新增紧凑模式标签定位用例；`viewportFit.test.ts` 更新为“宽度适配小于 0.5 时仍完整放下整张图宽度”。
- **最终校验**：`node scripts/lowcode/verify.mjs --full` 退出码 0（151 套 / 950 个测试全过，界面约定检查无新违规）；`npx antd lint src/pages/lowcode-engine --format json` 仍为 2 条既有文件告警、本任务文件 0 条；已按最终代码重新截图 01～04（`reports/UX4/`）。
