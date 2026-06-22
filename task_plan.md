# Task Plan

## Goal
优化 `emergency-plan` 的 PRD 原型预览体验，重点处理：
1. 将“新增预案”从列表工具栏调整为平铺在列表下方的入口区。
2. 为列表页与浮层表单窗口增加一级标题，用于明确菜单入口或触发入口来源。

## Scope
- 预览场景优先：`/prd-preview/emergency-plan`
- 业务页同步评估：`/emergency-plan`
- 主要涉及文件：
  - `src/pages/emergency-plan/index.tsx`
  - `src/pages/emergency-plan/components/PlanEditModal.tsx`
  - 如有必要，补充局部样式文件或复用现有样式工具

## Phases
- [completed] Phase 1: 梳理当前列表页与弹窗结构，明确标题和入口的放置位置
- [completed] Phase 2: 设计列表页优化方案，确定“新增预案”下移后的布局形式
- [completed] Phase 3: 设计浮层标题方案，梳理不同入口对应的文案规则
- [completed] Phase 4: 实现 emergency-plan 预览区的列表标题、下方入口区与默认展开表单
- [in_progress] Phase 5: 进行预览验收，确认平铺 modal 的实际呈现是否符合预期

## Decisions
- 先做规划，不直接改代码实现。
- 规划优先服务 PRD 预览场景，同时尽量兼容正式页面。
- 标题不是功能说明文案，而是“入口来源提示”，应贴近菜单路径和触发动作。

## Open Questions
- 预览态下的表单“平铺”当前采用 inline modal 方案，需确认视觉效果是否足够接近设计预期。
- 列表页一级标题和表单入口标题的文案长度是否还需要进一步压缩。

## Errors Encountered
- 暂无
