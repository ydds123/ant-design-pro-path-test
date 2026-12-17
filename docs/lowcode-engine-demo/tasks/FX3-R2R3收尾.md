# FX3 R2、R3 收尾修复

> 单任务。执行流程：`docs/lowcode-engine-demo/WORKER.md`。工作区名 `lowcode-FX3`，报告 `reports/FX3.md`。
> 来源：`reviews/R1-R3-review.md`。先读 `reports/R2A.md`、`R2C.md`、`R2D.md`、`R3.md` 的待确认项，以及 `research/ux-audit.md` 中的 F-17、F-22。

## 1. 选择器服务端补全（R3 第 1、3 条）

- `engine/service/runtime.ts`、`service/batch.ts`、`service/publish.ts`：组装完整的 `SelectSourceCtx`（字典、业务数据、用户、部门、角色）传给规则层，让 `validateFormValues`、批量校验、发布校验对 17 种来源都按 `selectCandidates` 判断选项是否有效。
- 运行端（Web 新增抽屉、APP 新增、桌面预览、移动端预览）计算 `initialValues` 时拿到业务数据，分析对象、分析单元、管控措施的默认选项能正常带入。

## 2. 逻辑表单目标待删除不拦截发布（R3 第 2 条）

- 发布校验不再因「逻辑表单目标字段待删除」报错；`publishApply` 发布时从规则里移除该目标，规则没有目标就整条删除（R3 已实现裁剪，只需放开校验）。
- 目标字段**停用**或**不在画布**仍按原文案拦截。
- `pendingDeleteImpacts`：被逻辑表单指向的待删除字段，影响清单含「联动」。

## 3. 种子开启批量白名单（R2-C 第 3 条、R2-D 第 2 条）

`seed.ts` 中 L1「巡检点台账」：工具栏开启「表单批量操作」，并在正式版 V2 快照与按钮注册里补齐（Web、APP 的 `ledger:LDG0001:batchEdit` 按钮，授予「台账配置人员」「业务用户（全部数据）」）；Web、APP 白名单都勾「巡检周期」「启用日期」。`schemaVersion` 不变（结构没变），报告里提醒演示前重置数据。

## 4. APP 触控尺寸（R2-D 第 3、4 条）

- APP 筛选抽屉关闭按钮点击区 ≥44×44（自定义 `closeIcon` 或样式）。
- 在 `terminal='app'` 时，自定义表格「查看明细」按钮、附件「上传文件／拍照」按钮高度 ≥44px。Web 端外观不变。

## 5. 工作台问题定位（F-17、F-22）

按 `research/ux-audit.md` 对应条目实现：发布问题清单每条带「定位」按钮，点击切到对应页签并选中对应字段或打开对应设置；阻塞提示里的跳转可用。

## 6. 可改文件

`engine/service/runtime.ts`、`batch.ts`、`publish.ts`、`engine/rules/publishValidation.ts`、`publishPreview.ts`、`fieldProps.ts`、`engine/seed.ts`、`runtime/web/RecordFormDrawer.tsx`、`runtime/app/**`、`workbench/form-designer/preview/DesktopPreview.tsx`、`workbench/publish/**`、`workbench/index.tsx`、`shared/fields/CustomTableField.tsx`、`shared/fields/AttachmentField.tsx`、对应测试。不改契约，不新增依赖。

## 7. 验收

### 7.1 Jest
1. `saveRecord` 提交一个「承包商公司」来源的已停用（或不存在）选项 → `VALIDATION`；有效选项通过。
2. 分析对象来源的默认选项在 `initialValues` 中带入。
3. 逻辑表单目标字段标记删除后发布成功，V 快照中该规则已裁剪；目标停用时仍被拦截。
4. 种子 L1 的 `allowedOps` 对张三含 `batchEdit`（Web、APP）。

### 7.2 界面（📸，先重置演示数据）
1. Web「巡检点台账」直接出现「表单批量操作」，批量修改 3 条成功；APP 标题栏出现「批量」。
2. 新建分析对象来源的选择器并设默认选项、发布，Web 新增时默认值已带入。
3. L3 删除「挂牌督办单位」后发布：确认框影响清单含「联动」，发布成功；再看「隐患等级」的逻辑表单规则已移除。
4. 发布校验失败时，问题清单「定位」能跳到对应字段。
5. APP 筛选抽屉关闭按钮、明细与上传按钮在 APP 下达到 44px。
6. `verify --full` 通过；antd lint 改动文件无 deprecated；控制台无运行时异常。
