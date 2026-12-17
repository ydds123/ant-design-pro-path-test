# UX3 流程图：一键整理、连线语义、布局提示、进度可读性（Web + APP）

> 单任务。执行流程：`docs/lowcode-engine-demo/WORKER.md`。工作区名 `lowcode-UX3`，报告 `reports/UX3.md`。
> 基于已合并 UX2 的 `feat/lowcode-engine`。先读 `src/pages/lowcode-engine/DESIGN.md`（流程设计器一节）、`AGENTS.md`、`reports/FX10.md`、`reports/FX11.md`。
>
> **用户 2026-12-17 反馈**：画流程时节点和连线很容易缠在一起，看图的人看不清整体进展。用户提供的截图里有这些问题：
> - 节点是手摆的，没有主线方向；
> - 连线保存了拖拽时的旧拐点，例如「抄送安环部 → 通过」从顶上绕了一大圈；
> - 有一条线从节点连回节点自己；
> - 正常流转线和审批后生效的旁路（终止审批）长得一样。
>
> 用户确认的方案：配置端帮人画整齐、不同性质的线一眼可分、运行端突出实际走过的路径。
> 不改契约。新依赖只允许 **`bpmn-auto-layout@1.3.0`**（bpmn.io 官方，精确版本）。

## 1. 一键整理（配置端流程设计器）

- 画布工具栏加一个按钮「一键整理」（图标加 Tooltip，和现有工具栏按钮同一组），可以撤销和重做。
- **实现**：
  1. 用 `canvas/convert.ts` 现有的 `buildBpmnXml` 生成 XML；
  2. 交给 `bpmn-auto-layout` 的 `layoutProcess` 排版；
  3. 从结果 XML 读回每个节点的位置和每条连线的拐点，写回节点 `position` 和连线 `waypoints`；
  4. 通过 bpmn-js 的 modeling 一次性批量移动，这样能撤销。
  - 写成纯函数 `engine/rules/workflowLayout.ts` 里的 `autoLayoutWorkflow(config): Promise<WorkflowConfig>`，配单测；
  - 不要直接 `importXML` 替换整张图，那样会丢掉撤销栈和我们自定义的节点渲染。
- **排版要求**：
  - 主线从左到右，分支上下展开，连线横平竖直；
  - 审批后生效的目标节点（FX10 `NodeOperation.effectAfterNodeId` 指向的节点）不参与主线排版。整理后把它放在发起节点正下方，间距 120px，连线从发起节点底部垂直向下。
- **安装**：`npm i bpmn-auto-layout@1.3.0 --save-exact`。
  - 这个库的命令行工具要求 Node 22.12 及以上，我们只在浏览器里用它的库，不受影响；
  - 安装后跑 `verify --full`，在报告里写明包大小的变化。
  - 装不上，或者打包失败，就停下来写进报告，**不要换别的库**。
- 新建的台账：首次进入流程设计器时，如果流程里所有节点都没有位置（种子数据或迁移来的），就自动整理一次。

## 2. 画的时候少出乱子

- **追加节点自动摆位**：从节点快捷面板追加节点时，用 bpmn-js 的 AutoPlace，新节点放在右侧，不重叠。先确认现有 `modules/contextPad.ts` 是不是已经这样，是的话只在报告里说明。
- **对齐 / 等距**：框选多个节点后，快捷面板出现对齐和等距按钮，用 bpmn-js 自带的 align-elements、distribute-elements 模块。先 `npx` 核对 bpmn-js 16.4.0 里这两个模块的路径。
- **拖动节点后重新走线**：节点移动后，连在它上面的连线丢掉旧拐点，按正交方式重新走线（bpmn-js 的 layoutConnection）。保存时写入新的拐点。
- **禁止自环**：`connectionRules.ts` 禁止起点和终点是同一个节点，拖出这种连线时不允许落下。发布校验同样要报「节点「X」不能连回自己；退回请用节点操作配置里的「退回」」。迁移不需要处理已有的自环，发布校验会拦下来。

## 3. 连线语义（配置端和只读视图都要，`canvas/modules/renderer.ts`）

| 连线 | 样式 |
|---|---|
| 正常流转 | 实线，colorTextSecondary |
| 条件出线 | 实线；线的中段显示条件摘要标签，如「是否重大检修 = 是」，超过 12 个字截断，悬停显示全文 |
| 默认出线 | 实线，起点处画 BPMN 标准的斜杠标记；标签「默认」 |
| 审批后生效 | **虚线**（colorWarning），标签为操作的按钮文案，如「申请终止」 |

- 颜色一律用 antd token，不写原始颜色（界面约定检查会拦）。
- 标签用 12px 字号，背景用 colorBgContainer 白底，避免压在线上看不清。

## 4. 发布前的布局提示（不阻断发布）

- 新增纯函数 `engine/rules/workflowLayoutLint.ts`，检测：
  - 节点外框重叠；
  - 连线穿过非端点节点；
  - 连线交叉数超过节点数。
- 有问题时，在发布问题清单里加一条**提示级**（不是错误）：「流程图布局较乱（节点重叠 N 处、连线穿过节点 N 处），建议点「一键整理」」。点它执行一键整理。
  - `PublishIssues` 已有提示级的话就沿用；没有就加一个级别，图标和颜色用 colorWarning，不改错误级的样式。

## 5. 运行端：看清流程走到哪了

### 5.1 Web 审批进度图（`shared/workflow/ProgressView.tsx`、FlowCanvas 只读模式）

- 已完成的节点和走过的连线：colorSuccess。
- 当前节点：colorPrimary 高亮外框，外加一圈淡色外发光，不要动画闪烁。
- **没走到的节点和连线**（`ProgressNode.state` 为 pending 或 skipped，连线 `traversed` 为假）：整体透明度降到 0.35。但从当前节点出发、还可能走到的后续节点不淡化，只是保持默认样式。
  - 写成纯函数 `progress.ts` 里的 `reachableFrom(definition, currentNodeId)`，配单测。
- 审批后生效的旁路：没触发就和未走到的一样淡化；触发过就按实际状态着色。
- 只读视图一律用保存的布局，不在查看时自动整理，以免和配置人员看到的图不一致。

### 5.2 APP 审批进度（`runtime/app/AppProgressPage.tsx`）

- 竖向步骤条**只列实际走过的节点**，加上当前节点：
  - 按到达时间排序，同一节点被退回后重走的话出现两次；
  - 每步写处理人、动作、意见、时间。
  - 现在是按配置列出所有开始节点和审批节点，像隐患治理这种两条路径的流程，会混进大量没走到的节点。
- 流程结束后，最后一步显示结束节点名称和结果。
- 步骤条下方加一个链接「查看完整流程」，打开全屏浮层，里面是只读流程图，规则同 5.1，可以双指缩放和拖动。
  - APP 里现在没有流程图，复用 FlowCanvas 的只读模式，放进 APP 的手机框里。
  - 先确认它在 390px 宽度下的触控缩放能用，不能用就改成「适应宽度 + 上下滚动」，写进报告。

## 6. 测试

- `autoLayoutWorkflow`：
  - 用 L4 和隐患治理（`fixtures/hazard-verify.json`）各整理一次，没有节点重叠；
  - 审批后生效的目标在发起节点正下方；
  - 拐点都是正交的；
  - 整理两次，结果相同。
- `workflowLayoutLint`：三类问题各一个正例、一个反例。
- `reachableFrom`；自环在连线规则和发布校验里都被拦下。
- 组件：一键整理可以撤销；APP 步骤条只列走过的节点。

## 可改文件

- `package.json` 和 lock 文件：只加 `bpmn-auto-layout@1.3.0`；
- `shared/workflow/canvas/`、`shared/workflow/ProgressView.tsx`、`shared/workflow/progress.ts`、`shared/workflow/timeline.ts`；
- `workbench/workflow/`、`workbench/publish/PublishIssues.tsx`；
- `engine/rules/`；
- `runtime/app/AppProgressPage.tsx`、`runtime/app/app.css`；
- 对应的测试文件。

## 界面验收（📸 必截图，整理前后并排放）

1. 📸 L4 流程（含 FX10 验收时加的「终止审批」）：整理前，然后一键整理后。主线从左到右，终止审批在部门负责人审批正下方并且是虚线，条件线有标签，默认线有斜杠；撤销后回到整理前。
2. 📸 导入 `fixtures/hazard-verify.json`，隐患治理（验证）流程一键整理：两条路径上下分开，没有重叠和穿线。
3. 📸 故意把两个节点叠在一起后点发布，提示里出现「布局较乱」，点它完成整理。拖一条连回自己的线，落不下去。
4. 📸 框选 3 个节点后对齐、等距；拖动节点后连线重新走线，不再绕远。
5. 📸 Web 审批进度：隐患台账一条走「已处理 + 整改有效」的记录，走过的路径是绿色，未处理那条路径整体变淡；另一条进行中的记录，当前节点高亮，它后面可能走到的节点不变淡。
6. 📸 APP 审批进度：同一条记录的步骤条只列走过的节点；「查看完整流程」浮层可以缩放和拖动。

## 验收

- `verify --full` 通过；界面约定检查没有新违规。
- 报告：写明包大小变化，最后写「待 Claude 确认」。
