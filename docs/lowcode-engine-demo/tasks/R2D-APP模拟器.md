# R2-D APP 模拟器与移动端预览

> 先读 `tasks/R2-通用说明.md`。工作区名 `lowcode-R2D`，报告 `reports/R2D.md`。与 R2-A、R2-B、R2-C 并行。
> 分给你的问题：`research/ux-audit.md` **第 8 节（A-*）**。

## 可改文件

`runtime/app/**`。不改 `shared/**`（`FormRenderer` 等的通用修复归 R2-C；APP 需要的 shared 改动写进报告「属于 R2-C」，由 Claude 另行安排）。

## 重点（必须做到）

1. **A-01**：APP 保存校验失败时滚动到第一个错误并提示错误数量（参照 `AppPreviewPage.tsx` 已有做法）。
2. 触控规则（44px 点击区等）只在 APP 页面执行，按 `emil-mobile-native`、`emil-touch-and-accessibility`。

## 验收（📸）

1. APP 新增表单 6 个以上字段、首个必填在视口上方时保存：自动滚到该字段并提示。
2. APP 首页、卡片列表、筛选抽屉、详情各截一张，标出改动前后的差异。
