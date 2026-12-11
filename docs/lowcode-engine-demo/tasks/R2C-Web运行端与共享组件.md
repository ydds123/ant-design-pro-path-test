# R2-C Web 运行端、明细、重复清理、角色授权、演示面板、共享组件

> 先读 `tasks/R2-通用说明.md`。工作区名 `lowcode-R2C`，报告 `reports/R2C.md`。与 R2-A、R2-B、R2-D 并行。
> 分给你的问题：`research/ux-audit.md` **第 6 节（R-*）、第 7 节（D-*）**，以及第 9 节中落在 `shared/` 的部分（表单语义、空态、图标按钮）。

## 可改文件

`runtime/web/**`、`shared/**`（`shared/format.ts` 的时间精度除外，归 R2-B）、`dedupe/**`、`roles/**`、`shell/**`。不改 `workbench/**`、`console/**`、`runtime/app/**`。

注意：`shared/FormRenderer.tsx`、`shared/fields/**`、`shared/detail/**` 同时被桌面预览和 APP 使用。改动后桌面预览（工作台）和 APP 模拟器里的表单、明细抽屉行为要保持正常；`FormRenderer` 的 `layout="app"` 分支只做通用修复（label 关联、错误提示），不做 APP 专属改动（APP 专属归 R2-D）。

## 重点（必须做到）

1. **R-23**：明细抽屉加载中或失败时，「新增行」「批量修改」禁用。
2. `FormRenderer` 的表单项与控件关联 label（`htmlFor`／`id`），错误用 `aria-invalid` + 关联说明；新增、编辑保存校验失败时滚动到第一个错误并提示错误数量。
3. 图标按钮补中文 `aria-label`（含页面返回按钮、演示面板悬浮球）。
4. 演示面板：若遮挡页面右下角的操作按钮，改为可收起（通用说明裁定）。

## 验收（📸）

1. 注入明细读取失败：「新增行」「批量修改」禁用，「重新加载」可用。
2. Web 新增表单只用键盘填写并保存；校验失败时焦点或视口到达第一个错误。
3. 桌面预览、APP 模拟器的表单和明细抽屉回归正常（各截一张）。
