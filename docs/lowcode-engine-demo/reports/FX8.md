# FX8 报告

分支：`ydds123/lowcode-FX8`（工作区 `lowcode-FX8`，从 `origin/feat/lowcode-engine` 拉出，`BASE_OK`）

## 完成情况（逐条对应验收清单：✅ / ⚠️ 部分 / ❌ 未做 + 一句证据）

### 自动验收（Jest）

| 验收项 | 结论 | 测试文件与用例名 / 证据 |
|---|---|---|
| 1. 一个被流程（字段权限、审批人员维度、连线条件）和列表同时引用、且没有记录值的字段：删除后，草稿里不再有对它的引用，`validateWorkflowForSave` 不报问题，提示文案里的计数正确 | ✅ | `engine/rules/__tests__/fx8-field-ref-cleanup.test.ts`：›「被流程字段权限、审批人员维度、连线条件和列表列引用的无记录值字段：删除后引用清空、保存校验通过、计数正确」断言字段权限/审批人员 dept formField 维度/连线条件行/列表列全部移除、`validateWorkflowForSave` 返回 `[]`、`summary={workflow:3,list:1,form:0,total:4}`、文案为「已移除「检修设备」，并同步清理 4 处引用：流程 3、列表 1」；另两条用例覆盖条件行删光变 `null`、默认排序回退、分类清空、批量白名单、条件默认、逻辑表单、日期参考字段清理（合计 10 处），以及真实 service `saveDraft` → `publish V2` → 清理删除 → `saveDraft` → `publish V3` 成功。 |
| 2. 同名标签显示为「标签 · 字典名」 | ✅ | `shared/filters/__tests__/statusOptions.test.ts`：›「字典/自定义字典同名标签都用「 · 字典名」区分，避免括号套括号」断言 `待审批 · 流程状态（通用）`、`待审批 · 检修审批状态`（原断言 `待审批（流程状态（通用））` 已更新）。 |
| 3. 种子 L4 的 APP 卡片字段有 3～4 项，不含主标题和状态 | ✅ | `engine/rules/__tests__/fx8-seed-app-columns.test.ts`：›「主标题是检修设备，副标题依次为检修等级、计划日期、创建部门、创建人，不含状态」断言 4 个副标题标题与顺序，状态不在 APP 副标题中；`runtime/app/__tests__/appWorkflowQ05.test.ts` 的原种子断言已同步为 4 项。 |

### 界面验收（Orca 内置浏览器走查）

> 走查入口：`http://localhost:8000`（`node scripts/lowcode/dev.mjs` 实际启动；本机 `node_modules/.cache/mfsu` 写入被拒，走查期间临时在 `config/config.ts` 关闭 MFSU，走查结束后已还原、未提交）。开始前已通过演示面板的「重置演示数据 → 清空并重置」恢复种子（L4 回到 V1、2026-12-10 09:20）。截图保存在 `docs/lowcode-engine-demo/reports/FX8/`。

| 验收项 | 结论与证据 | 截图 / 并排对比 |
|---|---|---|
| 1. 给 L4 新增一个字段，把它加进开始节点的表单内容并加为列表列，发布；然后删除它：不弹确认，提示里写明清理了哪些引用；保存草稿成功，再发布也成功 | ✅ 在表单设计器字段组件库点击「单行文本」新增「临时字段」；开始节点「申请阶段 → 配置表单内容」勾选显示/编辑后显示「可见 6 · 可编辑 5 · 必填 2」；列表设置「添加字段」勾选后列与显示「已勾选 10/30」，面板确认后提示「草稿已保存」；发布确认弹窗确认后提示「已发布 V2」。切回表单页签点击「删除字段：临时字段」：未出现任何确认弹窗，字段立即从画布和列表列消失，顶部提示「已移除「临时字段」，并同步清理 2 处引用：流程 1、列表 1」；点击「保存草稿」显示「草稿已保存」，再点击「发布」并确认显示「已发布 V3」。为截到 3 秒提示条，删除前用同一路径再造了一个被开始节点和列表列引用的临时字段并截图，提示为「已移除「清理引用演示字段」，并同步清理 2 处引用：流程 1、列表 1」。 | `1-删除字段-提示清理引用.png`（workflow-v2 附图未覆盖工作台字段删除交互，无对应附图可并排） |
| 2. APP 任务列表里 L4 的卡片显示 3～4 行 | ✅ 打开 `/lowcode-engine/app/workflow/todo?tab=todo`，「我的待办」页签显示 L4 记录卡片：主标题「LNG储罐 T-101」，节点/状态标签「部门负责人审批」「待审批」，下方 4 行副标题「检修等级：一般」「计划日期：2026-12-22」「创建部门：示例化工有限公司」「创建人：张三」。与附图 `mockups/workflow-v2/app-01-任务列表.png` 并排对比：附图卡片为主标题 + 节点/状态标签 + 3～5 行副标题；本 demo 为同结构主标题 + 标签 + 4 行副标题。 | `2-APP任务列表.png`；并排对比：`并排-2-APP任务列表-vs-app-01.png` |
| 3. `verify --full` 通过，界面约定检查没有新违规 | ✅ 最终 `node scripts/lowcode/verify.mjs --full` 退出码 0（见下）；界面约定检查 `raw-color 367，modal-width 9，drawer-web 1（含基线）`，输出「没有超出基线的新违规」。 | — |

## verify --full 汇总输出（原文粘贴）

命令：`node scripts/lowcode/verify.mjs --full`（退出码 0）

```text
✅ TypeScript（本模块错误 0 个）

✅ Biome lint

⚠️ 界面约定检查
界面约定检查：raw-color 367，modal-width 9，drawer-web 1（含基线）
没有超出基线的新违规

✅ Jest 单元测试
Test Suites: 115 passed, 115 total
Tests:       753 passed, 753 total

✅ 生产构建（max build）

================ 汇总 ================
✅ TypeScript（本模块错误 0 个）
✅ Biome lint
✅ Jest 单元测试
✅ 生产构建（max build）

全部通过
```

### antd lint 摘要

`npx antd lint src/pages/lowcode-engine --format json`：

- `summary: { total: 3, deprecated: 3, a11y: 0, usage: 0, performance: 0 }`
- 3 条均为存量文件、非本任务改动文件：`shell/LowcodeWrapper.tsx:59`（Spin `tip`）、`workbench/form-designer/properties/ConditionalDefaultsEditor.tsx:561`（Alert `message`）、`workbench/form-designer/properties/index.tsx:186`（Collapse `expandIconPosition`）。本任务改动/新建文件 deprecated 0 条。

## 与规格的偏差（做了什么不同的决定、原因）

1. **未直接改 `publishApply.ts` 复用发布裁剪逻辑**：发布写入的裁剪函数 `clearPendingDeleteFields` / `trimWorkflowPendingDelete` 是 `publishApply.ts` 内部函数，且该文件不在本任务「可改文件」列表内。因此在新建的 `engine/rules/fieldRefCleanup.ts` 中按其相同裁剪规则实现纯函数（流程字段权限、审批/签字/抄送人员维度、连线条件、文档字段、列表列/默认排序/分类来源/批量白名单、条件默认/逻辑表单），并复用了 `listColumns.normalizeSort`。额外清理了日期比较 `refFieldId`（清空并回到 `logic: 'normal'`），避免移除字段后发布校验提示参考字段不可用。
2. **提示文案分类与计数**：按「处引用」计数，分类顺序为「流程、列表、表单规则」；没有引用时沿用原提示「字段「X」已删除」并用 `message.success`，有引用时用 `message.info` 显示清理结果。
3. **种子 L4 的创建部门/创建人字段**：L4 实际有「创建部门」字段记录（`fld-l4-create-dept`）；「创建人」由 v2.1 常驻系统字段补齐（`fld-sys-createBy`）。列表列使用系统字段引用 `createDept`、`createBy`，这样 APP/Web 列按 `record.sys` 正确显示部门名和姓名；没有替换成其他业务字段。原状态列在列表中保留（仍可筛选），APP 端改为不展示，使副标题顺序严格为检修等级、计划日期、创建部门、创建人。
4. **既有测试同步**：`runtime/app/__tests__/appWorkflowQ05.test.ts` 原来断言旧种子 L4 的 APP 卡片只有「检修等级」一项，FX8 调整种子列后已更新为新的 4 项断言（不是删除或跳过测试）。
5. **走查环境临时关闭 MFSU**：`node_modules/.cache/mfsu` 在本机提示 Access is denied；按 UX1 同样做法临时在 `config/config.ts` 加 `mfsu: false` 启动开发服务器，走查后已还原，`git diff` 中无 `config/config.ts`。

## PRD 之外自拟的文案

- 删除字段并清理引用时的提示：`已移除「{字段名}」，并同步清理 {总数} 处引用：流程 {n}、列表 {n}、表单规则 {n}`（只列出计数大于 0 的分类，分类之间用「、」分隔；无引用时沿用原有「字段「{字段名}」已删除」）。

## 待 Claude 确认

1. **`workflow-center/query.ts` 的同名标签后缀未改**：该文件也有一份 `buildStatusFilterOptions`，同名标签仍拼成「标签（字典名）」，且其既有测试 `workflow-center/__tests__/query.test.ts` 仍断言括号形式。它不在本任务「可改文件」列表内，因此本任务只改了 `shared/filters/statusOptions.ts` 及其测试；是否需要在后续任务中统一改为「标签 · 字典名」并同步更新该测试，请确认。
2. **发布裁剪与直接删除清理逻辑目前是两份实现**：`publishApply.ts` 的待删除字段裁剪逻辑与新建的 `engine/rules/fieldRefCleanup.ts` 规则一致，但受可改文件范围限制未合并；如允许后续把 `publishApply.ts` 的裁剪函数改为复用 `fieldRefCleanup.ts`，可在下一任务统一。

## 参考的现有代码

按 `AGENTS.md` 只读查阅，未修改、未复制依赖或接口地址：

- `E:\HSE\welleyao-hse-web\src\views\jobslipthree\jobTicketConfig\index.vue`：现有平台字段列表的 `deleteField` 通过 `$modal.confirm('您确定要删除该数据?')` 后调用 `delCustomFieldConfig`；本 demo 按用户决定保留「无记录值字段直接删除、不弹确认」，仅在其后追加草稿引用清理与 `message.info` 提示。
- `E:\HSE\welleyao-hse-web\src\views\jobslipthree\jobTicketConfig\components\new\index.vue`：字段配置保存时先收集 `deleteIds`，保存后再调用 `delCustomFieldConfig(deleteIds)`，确认现有系统字段删除为直接按字段 id 删除、未做配置引用清理；本次 demo 的引用清理是在客户端草稿层补齐的必要逻辑。
- `E:\HSE\welleyao-hse-web\src\views\jobslipthree\jobTicketConfig\components\create\index.vue`：核对现有表单配置中逻辑规则、字段配置的保存交互与提示风格，保持本次仅修改删除后清理，不改配置面板交互。
- `E:\HSE\welleyao-hse-plus\welleyao-modules\welleyao-system\src\main\java\com\welleyao\system\service\impl\SysCustomFieldConfigServiceImpl.java` 与 `...\controller\system\SysCustomFieldConfigController.java`：查看 `deleteWithValidByIds` / `@DeleteMapping` 的现有字段删除实现（按 ids 删除，无级联配置清理），用于确认本次清理范围属于 demo 侧补齐行为，不照搬后端接口。

## 提交列表

- `12deaf6d` feat(lowcode): 直接删除字段同步清理引用并调整状态标签与 L4 种子列（FX8）
- 本报告与 `reports/FX8/` 截图及并排对比图为 docs(lowcode) 提交（FX8）
