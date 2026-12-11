# R2-B 工作台外框、菜单配置、控制台、列表配置、发布确认框

> 先读 `tasks/R2-通用说明.md`。工作区名 `lowcode-R2B`，报告 `reports/R2B.md`。与 R2-A、R2-C、R2-D 并行。
> 分给你的问题：`research/ux-audit.md` **第 1 节（C-*）、第 2 节（W-*）、第 4 节（L-*）、第 5 节（P-*）**，以及 `form-designer-layout.md` 第 5 节第 12 条（列表配置左栏改 240，与表单设计器一致）。

## 可改文件

`console/**`、`workbench/index.tsx`、`workbench/WorkbenchContext.tsx`、`workbench/menu/**`、`workbench/list-config/**`、`workbench/publish/**`、`shared/format.ts`（仅时间精度相关）。不改 `form-designer/**`、`runtime/**`、`shared/` 其他文件。

## 重点（必须做到）

1. **W-01**：保存或发布冲突的确认框改成自定义 `Modal`：`keyboard={false}`、`maskClosable={false}`；「继续编辑」为默认按钮，「载入最新草稿」为单独的 danger 按钮，点它再二次确认「载入后将丢弃本地未保存的修改，是否继续？」（自拟）。
2. **W-02**：工作台 `dirty` 时注册 `beforeunload`，保存、发布成功或确认离开后移除。
3. **旧草稿静默规范化**：载入时对快照和已保存快照同时 `normalizeCanvas`，不置 dirty（通用说明裁定）。
4. 保存草稿与发布按钮按跨页按钮规则调整间距和主次。
5. 版本说明等时间统一到分钟。
6. 列表配置左栏 260 → 240。

## 验收（📸）

1. 制造保存冲突后按 Esc：本地输入不丢；点「载入最新草稿」需二次确认。
2. 改动后按 F5：浏览器弹出离开确认；保存后再刷新不弹。
3. 打开含「分组内组件」的旧草稿（测试里构造）：不显示未保存。
4. 控制台、工作台、列表配置在 1280 下无横向滚动（控制台树表数据列多时允许表格内横向滚动，但页面本身不滚）。
