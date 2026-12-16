# FX9 报告

分支：`ydds123/lowcode-FX9`（工作区 `lowcode-FX9`，从 `origin/feat/lowcode-engine` 拉出，`BASE_OK`）

> 环境说明：开工时 `git fetch origin feat/lowcode-engine` 写 worktree 的 `FETCH_HEAD` 被工作区外权限拒绝，但本地已有 `origin/feat/lowcode-engine`，`git merge-base --is-ancestor` 输出 `BASE_OK`，初始 `git status` 干净；未自行 merge/rebase。

## 完成情况（逐条对应验收清单：✅ / ⚠️ 部分 / ❌ 未做 + 一句证据）

### 自动验收（Jest）

| 验收项 | 结论 | 测试文件与用例名 / 证据 |
|---|---|---|
| 1. `grep -rn "function buildStatusFilterOptions\|function trimSpec\|function trimDimension" src/pages/lowcode-engine` 每个函数只出现一处定义 | ✅ | 最终检索仅三行：`engine/rules/fieldRefCleanup.ts:55:function trimDimension(`、`engine/rules/fieldRefCleanup.ts:76:function trimSpec(`、`shared/filters/statusOptions.ts:125:export function buildStatusFilterOptions(`；`workflow-center/query.ts` 与 `publishApply.ts` 中的重复定义已删除。 |
| 2. 新增测试：同一份草稿分别经过「删除字段时清理」和「发布时裁剪」，得到的流程与列表引用一致 | ✅ | `engine/rules/__tests__/fx9-cleanup-consistency.test.ts` ›「同一份草稿分别经过删除字段清理与发布裁剪，流程与列表引用一致」：构造同时被流程字段权限、审批人员维度、连线条件、文档字段、列表列/默认排序/分类/批量白名单与表单规则引用的草稿，分别走 `deleteFieldWithRefCleanup` 与 `applyPublish`，断言 `workflow`、`list`、`form` 深相等且不残留已删字段引用、仍保留其它字段引用。 |
| 3. 集中页筛选里，同名标签的显示格式和台账列表一致（📸） | ✅ | 见下方「界面验收」。集中页与台账列表均显示「待审批 · 流程状态（通用）」「待审批 · 检修审批状态」。 |
| 4. `verify --full` 通过，界面约定检查没有新违规 | ✅ | 最终 `node scripts/lowcode/verify.mjs --full` 退出码 0，Jest 116 套件 / 754 用例全部通过；界面约定检查「raw-color 367，modal-width 9，drawer-web 1（含基线）」「没有超出基线的新违规」。 |

#### 既有测试同步与通过情况

- 发布、迁移、删除字段相关既有测试全部通过（含 `publish.test.ts`、`selectValidation.test.ts`、`workflow-publish.test.ts`、`category.test.ts`、`fx8-field-ref-cleanup.test.ts` 等）。
- `workflow-center/__tests__/query.test.ts` 仅按合并后的统一格式调整断言写法：同名标签后缀由「（字典名）」改为「 · 字典名」，断言结论（同名标签按所属字典名区分、不同字典选项分别保留）保持不变；该测试改为从共享模块 `shared/filters/statusOptions` 引入唯一的 `buildStatusFilterOptions`。
- `shared/filters/__tests__/statusOptions.test.ts` 原断言保持通过（台账列表用法仍返回「待审批 · 流程状态（通用）」并保留默认七项回退）。

### 界面验收（Orca 内置浏览器走查）

> 走查入口：`http://localhost:8000`（`node scripts/lowcode/dev.mjs` 实际启动，`orca ports --json` 确认端口 8000）。开始前用演示面板「重置演示数据 → 清空并重置」恢复种子（L4 V1、7 个选项来源、238 条记录）。因种子只有一个状态字典、正常展示不到同名标签，走查时临时在浏览器 `localStorage` 的演示数据中新增同名标签状态字典「检修审批状态」（选项「待审批」）并把 L4 一条记录的状态改为该选项，刷新后进行截图对照；走查结束后再次用演示面板「清空并重置」恢复演示数据（已核对：选项来源 7 个、L4 V1、记录 10029 状态回到 `oi-wf-pending`）。截图保存在 `docs/lowcode-engine-demo/reports/FX9/`。

| 验收项 | 结论与证据 | 截图 |
|---|---|---|
| 3. 集中页筛选里，同名标签的显示格式和台账列表一致 | ✅ 打开 `/lowcode-engine/workflow`，展开「流程状态」筛选，下拉同时显示「待审批 · 流程状态（通用）」与「待审批 · 检修审批状态」；打开 `/lowcode-engine/ledger/LDG0004`，展开「状态」筛选并滚动查看，同样显示「待审批 · 流程状态（通用）」与「待审批 · 检修审批状态」，格式与集中页一致。 | `3-集中页-流程状态筛选同名标签.png`、`3-台账列表-状态筛选同名标签.png` |

### antd lint 摘要

`npx antd lint src/pages/lowcode-engine --format json`：

- `summary: { total: 3, deprecated: 3, a11y: 0, usage: 0, performance: 0 }`
- 3 条均为存量文件、非本任务改动文件：`shell/LowcodeWrapper.tsx:59`（Spin `tip`）、`workbench/form-designer/properties/ConditionalDefaultsEditor.tsx:561`（Alert `message`）、`workbench/form-designer/properties/index.tsx:186`（Collapse `expandIconPosition`）。本任务改动/新建文件 deprecated 0 条。

## verify --full 汇总输出（原文粘贴）

命令：`node scripts/lowcode/verify.mjs --full`（退出码 0）

```text
✅ TypeScript（本模块错误 0 个）

✅ Biome lint

⚠️ 界面约定检查
界面约定检查：raw-color 367，modal-width 9，drawer-web 1（含基线）
没有超出基线的新违规

✅ Jest 单元测试
Test Suites: 116 passed, 116 total
Tests:       754 passed, 754 total

✅ 生产构建（max build）

================ 汇总 ================
✅ TypeScript（本模块错误 0 个）
✅ Biome lint
✅ Jest 单元测试
✅ 生产构建（max build）

全部通过
```

## 与规格的偏差（做了什么不同的决定、原因）

1. **共享 `buildStatusFilterOptions` 用一个函数覆盖两种调用方式**：按调用时第二个参数是否为选项来源数组区分用法——`(optionSources, statusSourceId?)` 用于台账列表，`(statuses, optionSources)` 用于流程审批集中页；没有保留重载声明，以保证验收 grep 中 `function buildStatusFilterOptions` 只出现一行。集中页直接由 `workflow-center/index.tsx` 从 `shared/filters/statusOptions` 引入；`workflow-center/query.ts` 不再导出该函数。
2. **`cleanupFieldReferences` 扩展为支持字段集合与可选删除字段**：第二个参数接受 `ID | ReadonlySet<ID>`，新增可选 `{ deleteFields?: boolean }`；发布写入收集 `pendingDelete` 字段集合后调用 `cleanupFieldReferences(snapshot, deleted, { deleteFields: true }).snapshot`，字段配置、画布、流程/列表/表单引用与默认排序回退统一由 `fieldRefCleanup.ts` 处理；`deleteFieldWithRefCleanup` 复用同一路径。
3. **发布写入顺带覆盖了字段引用清理已有的裁剪项**：合并后发布也会清掉引用待删除字段的日期比较 `refFieldId`、分类来源与批量白名单等（此前 `publishPreview` 已把这些列进待删除影响，删除字段清理也已清掉）。现有发布、迁移、删除字段测试均通过，未改变测试结论。
4. **同名标签走查数据**：种子只有一个状态字典，为使同名标签在界面上可见，走查时临时在浏览器 localStorage 注入同名状态字典并修改一条记录状态，截图后已重置演示数据；未改动种子代码与任何业务配置。

## PRD 之外自拟的文案

- 无新增界面文案（沿用既有「 · 字典名」与删除清理提示文案）。

## 待 Claude 确认

- 无。

## 参考的现有代码

未参考。

## 提交列表

- `feat(lowcode): 合并状态筛选与字段引用清理重复实现（FX9）`
- `docs(lowcode): 补充 FX9 报告与走查截图（FX9）`
