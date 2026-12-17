# FX9 合并两处重复实现

> 单任务。执行流程：`WORKER.md`。工作区名 `lowcode-FX9`，报告 `reports/FX9.md`。
> 来源：`reports/FX8.md` 待确认第 1、2 条。原因是 FX8 的可改文件范围划得太窄，worker 只能另写一份，不能改原有的那份。本任务只合并实现，**不改行为**。

## 1. 状态筛选选项只保留一份

- `workflow-center/query.ts` 里的 `buildStatusFilterOptions` 删掉，改为调用 `shared/filters/statusOptions.ts` 里的同名函数。如果两边的参数或返回结构不同，就扩展共享版本来覆盖两种用法。
- 结果：集中页「流程状态」筛选里的同名标签也显示成「待审批 · 流程状态（通用）」。

## 2. 字段引用清理只保留一份

- `engine/rules/publishApply.ts` 里的发布裁剪（`trimDimension`、`trimSpec`、`trimWorkflowPendingDelete` 等）改为调用 `engine/rules/fieldRefCleanup.ts` 的 `cleanupFieldReferences`：先把待删除字段收集成集合，再一次清理。
- `fieldRefCleanup.ts` 如果还缺发布裁剪需要的部分，就补进去，不要在 `publishApply.ts` 里留第二份。
- 现有发布、迁移、删除字段的测试全部保持通过；如果有断言因为实现换了而需要改，只能改断言的写法，不能改断言的结论。

## 3. 可改文件

- `workflow-center/query.ts`、`workflow-center/index.tsx`
- `shared/filters/statusOptions.ts`
- `engine/rules/publishApply.ts`、`engine/rules/fieldRefCleanup.ts`
- 对应测试

## 4. 验收

1. 用 `grep -rn "function buildStatusFilterOptions\|function trimSpec\|function trimDimension" src/pages/lowcode-engine` 检查，每个函数只出现一处定义。
2. 新增一条测试：同一份草稿，分别经过「删除字段时清理」和「发布时裁剪」，得到的流程与列表引用一致。
3. 集中页筛选里，同名标签的显示格式和台账列表一致（📸）。
4. `verify --full` 通过，界面约定检查没有新违规。
