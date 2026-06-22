# Findings

## 2026-05-14 Emergency Plan PRD Preview

- `src/pages/emergency-plan/index.tsx`
  - 当前筛选区是一个独立白底块，表格由 `CommonTable` 直接承接。
  - “新增预案”当前位于 `CommonTable.toolBarRender()` 里，和表格标题“应急预案列表”同一行。
  - 列表页当前没有额外一级标题；在 preview 模式中也只是一个外层 `div` 包裹筛选区和表格。

- `src/pages/emergency-plan/components/PlanEditModal.tsx`
  - 预案表单使用 `Modal` + `Tabs`。
  - 当前 Modal 标题未体现“入口来源”，更偏向通用编辑窗口。
  - 现有交互入口至少包括：列表页“新增预案”、操作列“查看”、操作列“编辑”。

## Planning Notes

- 列表页“新增预案”如果下移到底部，视觉上会更像“主操作入口区”，也能减轻表格标题栏拥挤感。
- 一级标题建议采用“路径 / 入口说明”风格，而不是重复业务名。
- 浮层标题需要能根据入口场景动态切换，最自然的切入点是在 `openCreate` / `openEdit` 这一层补充上下文。

## Implementation Notes

- `src/pages/emergency-plan/index.tsx`
  - 预览态新增一级标题：`菜单入口：平台功能 / 应急预案`
  - 预览态移除表格工具栏中的“新增预案”，改为表格下方独立行动区
  - 预览态首次进入时默认触发 `openCreate()`，让表单窗口默认展开
  - 查看 / 编辑 / 新增三个入口分别写入不同的入口标题文案

- `src/pages/emergency-plan/components/PlanEditModal.tsx`
  - 增加 `previewMode` 和 `entryTitle` 两个入参
  - 预览态使用入口标题作为 modal 标题
  - 初版尝试通过 `rootClassName + getContainer={false} + mask={false}` 切换为 inline modal 模式，但仍表现为弹出层
  - 后续改为真正的条件渲染：preview 态直接输出页面内联容器，不再复用 `Modal` 外壳定位

- `src/pages/emergency-plan/index.less`
  - 提供 `prd-preview-inline-modal` 的内联 modal 样式，取消遮罩并改为页面内自然排布
