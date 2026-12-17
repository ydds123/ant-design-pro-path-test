> **2026-12-16 取消**：用户按附图重做流程与审批（`tasks/Q-通用说明.md`），本任务各条已并入 Q01、Q03、Q04、Q05，见 Q-通用说明第 6 节。不要单独执行。

# FX6 流程与审批收尾

> 单任务。执行流程：`docs/lowcode-engine-demo/WORKER.md`。工作区名 `lowcode-FX6`，报告 `reports/FX6.md`。
> 来源：`reviews/P3-P5-review.md`。先读 `tasks/P-通用说明.md`。
> 契约 v1.4.1：Claude 已更新 `contracts/`，本任务同步到 `engine/types.ts`、`engine/serviceContract.ts`。结构版本仍为 4，不需要迁移。

## 1. 契约同步

- 照抄 v1.4.1。`CategoryTreeField.logicRules?`、`ConsoleRow.hasUnpublishedDraft?` 已经写进契约，删除引擎副本里「契约 v1.3 文本暂缺，待 Claude 确认」的注释。
- `getWorkflowDetail(ledgerId, recordId, terminal)`：服务端只看传入端的 `approvalRecord` 按钮权限，同时要求记录在数据范围内，否则返回 `FORBIDDEN`「当前无权查看该记录的审批记录」。调用方都传入当前端：`shared/workflow/operations.ts`、`WorkflowTimeline.tsx`，以及 Web 和 APP 的调用处。

## 2. 只有创建人能提交

- `submitRecord`：当前用户不是 `sys.createBy` 时，返回 `FORBIDDEN`「只有创建人可以提交该记录」。退回后重新提交也按这个规则。
- Web 和 APP 只给创建人显示「提交」「保存并提交」。「保存并提交」只出现在编辑场景：新增时当前用户就是创建人，照常显示。
- 撤回按钮继续用 `createBy` 判断（服务端 `withdrawInstance` 按实例 `startedBy` 判断；有了上面的规则，两者一定一致）。

## 3. 审批附件类型

`ApprovalPanel` 的审批附件只允许 doc、docx、xls、xlsx、ppt、txt、pdf、zip，最多 10 个，单个 20 MB。上传其他类型时，提示用附件控件已有的文案格式。字段附件的类型列表不变。

## 4. APP 弹窗留在手机外框内

`SubmitDialog`、`ApprovalPanel` 增加可选属性 `getContainer?: () => HTMLElement`，透传给其中所有 `Modal` 和确认框（退回、终止、提交确认）。APP 端传手机外框容器（和 FX2 详情抽屉用同一个容器），Web 端不传，行为不变。

## 5. L5 只读角色

种子里「业务用户（本部门只读）」获得 L5「隐患治理」Web、APP 的查看按钮权限和菜单，写法照 L1。`ensureDemoBundles` 的隐患治理包同步这一点。已迁移过的数据不补（结构版本不变）。

## 6. 演示面板

失败注入「操作」下拉改为按中文标签搜索：`showSearch={{ optionFilterProp: 'label' }}`，用法先用 `npx antd info Select` 核对。

## 7. 可改文件

- `engine/types.ts`、`engine/serviceContract.ts`（只照抄契约）
- `engine/service/workflow.ts`、`engine/seed.ts`、`engine/seedHazard.ts`、`engine/migrations.ts`
- `shared/workflow/**`、`runtime/web/**`、`runtime/app/**`、`shell/DemoPanel.tsx`
- 以上文件对应的测试

不新增依赖。

## 8. 验收

### 8.1 Jest

1. 只有 APP 端有「审批记录」权限的角色：`getWorkflowDetail(..., 'web')` 返回 `FORBIDDEN`，`'app'` 成功。超出数据范围时，两端都返回 `FORBIDDEN`。
2. 非创建人调 `submitRecord` 返回 `FORBIDDEN` 和指定文案；创建人可以提交。
3. 审批附件传 `.png` 被拒，传 `.pdf` 通过。
4. 种子里只读角色能打开 L5 两端的列表。
5. 引擎副本与契约逐字一致（类型层面能编译即可），不再有「待 Claude 确认」注释。

### 8.2 界面（📸，先在工作区开发服务器上重置演示数据）

1. 李四打开张三创建的 L4 草稿记录：没有「提交」；张三有。
2. APP 中退回、终止、提交的确认框都出现在手机外框里。
3. 审批时上传 png 被拦截，上传 pdf 成功。
4. 演示面板失败注入「操作」输入「审批」能搜到对应操作。
5. `verify --full` 通过；antd lint 改动文件无 deprecated；控制台无运行时异常。
