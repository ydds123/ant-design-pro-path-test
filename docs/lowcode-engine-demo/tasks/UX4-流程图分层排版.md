# UX4 流程图排版改用 elkjs 分层布局，标签不压节点

> 单任务。执行流程：`docs/lowcode-engine-demo/WORKER.md`。工作区名 `lowcode-UX4`，报告 `reports/UX4.md`。
> 基于已合并 FX13 的 `feat/lowcode-engine`。先读 `reports/UX3.md` 和 `reviews/batch-2026-12-17.md`（UX3 一节）。
>
> **为什么做**：UX3 的「一键整理」用 `bpmn-auto-layout`，隐患治理（两条路径、多个分支汇合）整理后仍有交叉的长连线，条件标签压在节点上，比如「整改上报」被挡成「改上报」。见 `reports/UX3/02-隐患治理-整理后.png`。
> UX3 验收第 2 条要求「没有重叠和穿线」，实际没达到，这次补上。
>
> 依赖：新增 **`elkjs@0.12.2`**（精确版本）。安装前先 `npm view elkjs versions --json`，确认有 0.12.2；没有就停下报告，不要自己换版本。
> 删除 `bpmn-auto-layout`，删掉后要能构建。

## 1. 排版（`engine/rules/workflowLayout.ts`）

- `autoLayoutWorkflow` 改用 elkjs 的 `layered` 算法，参数：
  - 从左到右（`elk.direction: RIGHT`）；
  - 正交走线（`elk.edgeRouting: ORTHOGONAL`）；
  - 尽量减少交叉（`crossingMinimization.semiInteractive: false` 加默认策略）；
  - 层间距 80px，节点间距 48px；
  - 连线标签放在连线中间（`edgeLabels.placement: CENTER`），标签尺寸参与排版。标签宽度按 12px 字号算出文字宽度后传进去，超过 12 个字的截断。
- 条件节点的出线按出线顺序排，默认出线放在最下面。
- 审批后生效的目标节点：沿用 UX3 的规则，放在发起节点正下方，连线是虚线。
- 用 `elkjs/lib/elk.bundled.js`，不开 web worker。整理是异步的，期间按钮显示 loading。
- 结果写回节点的 `position` 和连线的 `waypoints`，用 modeling 一次性批量更新，可以撤销。这部分沿用 UX3 的实现。

## 2. 标签不压节点（`shared/workflow/canvas/modules/renderer.ts`）

- 条件标签、默认标签、审批后生效标签：
  - 优先放在 elk 算出的标签位置；
  - 手动布局时，放在最长那段水平线段的中点上方 4px；
  - 和节点外框相交时，沿线段往终点方向挪，直到不相交。
- 条件节点的名称（如「C1 现场是否处理」）放在菱形上方，和出线标签不重叠。

## 3. APP 完整流程的初始视角

- 打开时按宽度适配：缩放到画布宽度刚好放下整张图，缩放最小 0.5。
- 超过高度的部分上下滚动；双指缩放、拖动都保留。
- 「适应」按钮回到这个视角。

## 4. 测试

- `autoLayoutWorkflow` 用 L4 和隐患治理（新导出的 fixture）测：
  - 节点外框不重叠；
  - 连线不穿过非端点节点；
  - 交叉数比 UX3 少（在报告里写出两种算法的交叉数对比）；
  - 标签框和节点框不相交；
  - 整理两次，结果相同。
- `workflowLayoutLint` 在整理后的两张图上都没有问题。

## 可改文件

- `package.json` 和 lock 文件：加 `elkjs@0.12.2`，删 `bpmn-auto-layout`；
- `engine/rules/workflowLayout.ts`，以及同目录的类型声明；
- `shared/workflow/canvas/`；
- `runtime/app/AppProgressPage.tsx`；
- 对应的测试文件。

## 界面验收（📸 必截图，和 UX3 的同场景截图并排放）

1. 📸 隐患治理（验证）一键整理：两条路径分层清楚，没有穿过节点的线，标签不压节点，节点名完整可读。
2. 📸 L4（含终止审批）一键整理：终止审批在部门负责人审批正下方，是虚线。
3. 📸 撤销后回到整理前。
4. 📸 APP「查看完整流程」打开时按宽度适配，字能看清。

## 验收

- `verify --full` 通过；界面约定检查没有新违规。
- 报告写明包大小的变化（加 elkjs、删 bpmn-auto-layout），最后写「待 Claude 确认」。
