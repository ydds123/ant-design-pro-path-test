# FX1 W8 走查缺陷修复（来自 T20 报告「待修复」）

> 波次：与 W9（T18+T19）并行的小修复任务。执行流程：`docs/lowcode-engine-demo/WORKER.md`。工作区名 `lowcode-FX1`，报告写 `reports/FX1.md`。
> 前置：W8（T16、T20）已合并。先读 `docs/lowcode-engine-demo/reports/T20.md` 的「4.3 失败注入」表和「待修复」一节，再读 PRD **2.5**。
> 每个缺陷先复现，确认是真缺陷再修；复现不了就在报告里写清步骤和结论，不要凭猜改代码。

## 1. 缺陷与期望

| # | 文件 | 现象（T20 走查） | 期望（PRD 2.5） |
|---|---|---|---|
| 1 | `runtime/web/CategorySider.tsx` | 注入「统计分类／失败」后打开 L1，分类计数全部显示 0，没有失败提示 | 计数读取失败时，侧栏显示「加载失败，请重新加载」和「重新加载」按钮（树仍可点、列表不受影响）；不能把失败显示成 0。用 `useServiceRequest` 的三态 |
| 2 | `workbench/index.tsx`（以及 `workbench/publish/` 中相关代码） | 注入 `saveDraft` 超时、`preparePublish` 或 `publish` 失败后，「保存草稿」「发布」按钮一直显示加载状态 | 失败或超时返回后按钮恢复可点，可以重试。若确认是走查时在过渡动画中重复点击造成的假象，写明复现过程，不改代码 |
| 3 | `engine/service/runtime.ts` | 注入「保存记录／无权限」后保存仍提示「创建成功」，注入没有命中 | `saveRecord` 必须经过 `run('saveRecord', …)`（或在入口调用 `checkFault('saveRecord')` 并应用延迟），注入的失败、超时、冲突、无权限都要生效。同时检查 `deleteRecord`、`getRecord`、`queryRecords`、`getCategoryCounts`、`getRuntimeMeta` 是否都经过 `run`，没有的一并补上 |

第 3 条注意 T10 规格第 4 节的约束：写入只能在一次 `updateState` 里完成，不要在 `updateState` 回调里调用 `run` 或 `checkFault`。`run` 包在最外层即可。

## 2. 交付物

只改上表列出的文件，以及对应的 `__tests__`。不改契约、不新增依赖、不改种子。W9 的 T18 正在改 `shared/FormRenderer.tsx`、`shared/fields/AttachmentField.tsx`、`workbench/form-designer/index.tsx`、`shell/DemoPanel.tsx`、`config/routes.ts`、`runtime/app/**`，这些文件不要碰。

## 3. 验收

### 3.1 自动验收（Jest）

1. 对 `getCategoryCounts`、`saveRecord`、`deleteRecord`、`queryRecords`、`getRuntimeMeta`、`getRecord` 各注入一次「失败」，调用都返回对应的 `ServiceError`；`saveRecord` 注入「无权限」返回 `FORBIDDEN`，且记录数不变。
2. 第 2 条若确认为真缺陷，补一个能复现它的测试（组件测试或把复位逻辑抽成可测函数）。

### 3.2 界面验收（Orca 内置浏览器；📸 截图）

1. 📸 注入「统计分类／失败」后打开 L1：侧栏显示失败态和「重新加载」；取消注入后点「重新加载」，计数恢复。
2. 📸 注入 `saveDraft` 超时后点「保存草稿」：超时提示出现后按钮恢复；注入 `preparePublish` 失败后点「发布」：提示后按钮恢复，取消注入后能正常打开确认框。
3. 注入「保存记录／无权限」后新增：提示「当前无权执行此操作，请返回并刷新列表」，没有新记录。
4. 浏览器控制台无运行时异常；`npx antd lint` 中本任务改动的文件没有 deprecated 项。
