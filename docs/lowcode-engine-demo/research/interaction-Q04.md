# Q04 交互对照表：流程审批集中页、审批弹窗与审批进度

> 依据：`tasks/Q-通用说明.md` 第 0 节（交互以现有系统为准；优先级：用户决定 > 附图 > 现有系统交互 > 规格细节）与 `tasks/Q04-Web流程审批.md`。
> 现有系统：`E:\HSE\welleyao-hse-web`（只读），下表中 `web:` 均指该仓库 `src/`，行号为阅读时（2026-12-19）的行号。
> 附图：`mockups/workflow-v2/web-01`、`web-03`、`web-04`、`web-05`。
> 本表随代码同步维护；有差异的行都写明原因。文末「参考的现有代码」列出实际查阅的文件。

## 0. 参考范围与入口

| 项 | 现有系统 | 文件与行号 | 本 demo 做法 | 差异及原因 |
|---|---|---|---|---|
| 审批弹窗 | 业务页/待办页打开 `submitVerify.vue`（`el-dialog`，宽 50%，可拖拽，居中，点遮罩不关） | `web:components/Process/submitVerify.vue:1-2`、`:313-345` | `ApprovalModal` + `ApprovalConfirm`（antd Modal）：先展示按当前节点表单内容渲染的业务表单，点「审批」后进入确认步骤（意见/附件/抄送/签字） | 外壳与步骤按附图 `web-03` 与 Q04 规格第 2 节：左侧/右侧业务表单在现有系统中是单独的业务表单页，审批弹窗里只有意见/附件/抄送；demo 按附图把「表单 + 底部更多/暂存/审批」收进同一弹窗，并在点「审批」后弹 `ApprovalConfirm`（对应现有 `completeTaskAfterConfirm` 的二次确认）。 |
| 审批记录 / 流程进度 | 业务页行操作「流程进度」打开 `approvalRecord.vue`（弹窗标题「审批记录」，宽 70%，两页签「流程图」「审批信息」） | `web:components/Process/approvalRecord.vue:3-8`、`:58-65`、`:70-82`；`web:views/hazardrectification/hazardTreatment/index.vue:462-466`、`:762-765` | 统一入口「进度」打开 `ProgressView`（弹窗标题「审批进度」），两页签改为「流程节点」「流转记录」 | 标题与页签名按用户决定 12（两端统一用词）与附图 `web-04`、`web-05`；内容结构沿用现有「流程图 + 表格」两页签。 |
| 待办/已办/我发起的 | 分散在 `workflow/task/taskWaiting.vue`、`taskFinish.vue`、`myDocument.vue`、`taskCopyList.vue`；业务页内也有「我的待办/我的已办/我发起的/全部记录」页签 | `web:views/workflow/task/*.vue`；`web:views/hazardrectification/hazardTreatment/index.vue:411-416` | 新建集中页「流程审批」，五个页签「我的暂存 / 我发起的 / 我的待办 / 我的已办 / 全部」，默认「我的待办」 | 按用户决定 5 与附图 `web-01`：新增集中页，范围由契约 `WorkflowDocQuery` 定义；现有分散页面不照搬为路由。 |
| 业务列表的审批入口 | 隐患治理列表：`流程进度` 按钮有 `system:hazardTreatment:progress` 权限即显示；`审批` 按钮仅当页签 `handleStatus == '1'`（我的待办）且当前用户有 `approve` 权限时显示 | `web:views/hazardrectification/hazardTreatment/index.vue:462-475`、`:747-750` | 台账列表保留状态列、「待我审批」开关与审批入口；操作列按 `docOps`/实例阶段显示 | 按 Q-通用说明第 3 节与 Q04 规格第 4 节：操作条件统一由 `docOps` 计算，进度要求「审批记录」权限；审批要求有 pending 任务且为办理人（或 `openToAll`）。**v2.1 补充**：流程参与人（发起人、办理人、转办接收人、被抄送人）可只读查看和看进度，不受数据范围和按钮权限限制（`reviews/Q1-Q3-review.md`；Claude 2026-12-16 同步）。 |
| 数据来源 | 后端接口（Flowable + `sys_*` 接口） | `web:api/workflow/task/*`、`web:api/workflow/processInstance/*` | 全部走 demo 契约 `ledgerService`（`listWorkflowDocs`、`getWorkflowDetail`、`getApprovalForm`、`approveTask` 等） | 依据 Q-通用说明第 0 节「后端接口不照搬，数据仍走本 demo 的契约和假后端」。 |

## 1. 审批弹窗（`submitVerify.vue`）→ `ApprovalModal` / `ApprovalConfirm`

| 交互点 | 现有系统行为 | 文件与行号 | 本 demo 做法 | 差异及原因 |
|---|---|---|---|---|
| 打开时状态 | 打开后立即置 loading / 按钮禁用，按 `taskId` 拉任务详情，成功后才可操作；重置抄送、附件、意见 | `web:components/Process/submitVerify.vue:313-345` | `ApprovalModal` 打开时 `getApprovalForm(taskId)`，加载中显示 loading，失败显示可重试；加载成功前底部按钮禁用 | 一致（antd 用 `useServiceRequest` 三态）。 |
| 标题 | 弹窗标题由调用方传入，默认「提示」 | `:276-279` | 标题「{台账名称}审批」（`{menu.name}审批`） | 按 Q04 规格第 2 节与附图 `web-03` 的「设备管理审批」；台账名称取 `snapshot.menu.name`（审批表单需补充台账名，见报告「待 Claude 确认」）。 |
| 表单内容 | 表单不在 `submitVerify` 内，而在业务表单页按节点字段权限渲染；`submitVerify` 只收 `taskVariables` | `web:views/hazardrectification/hazardTreatment/components/create/index.vue:1054-1077`、`web:views/workflow/leave/leaveEdit.vue:16-39` | 在 `ApprovalModal` 内按当前节点「表单内容」渲染 `FormRenderer`：可见字段按权限只读/可编辑，必填按节点权限；分组标题沿用附图蓝色竖条样式 | 按 Q04 规格第 2 节与 `web-03`：把业务表单收进审批弹窗；权限规则用 `applyFieldPermissions`（与现有节点 `isShowFlagKey/isEditKey/isRequiredKey` 的可见/可编辑/必填一一对应）。 |
| 审批意见 | `审批意见` 多行文本：`waiting` 或终止流程发起模式下显示 | `submitVerify.vue:23-25` | `ApprovalConfirm` 中「审批意见」文本域（必填），预填节点 `defaultComment`；`ApprovalModal` 底部「审批」先校验表单，再打开确认框，意见在确认框中填写/修改 | 现有系统审批意见在 `submitVerify` 主弹窗中、无预填；demo 按 Q04 规格第 2 节与契约 `ApprovalNode.defaultComment` 预填，并把意见/附件/抄送收进确认步骤（附图 `web-03` 的底部「更多 / 暂存 / 审批」三段式）。 |
| 意见必填校验 | 现有系统未强制审批意见非空（仅写 `pass` 意见时为空默认「同意」） | `web:components/Process/submitVerify.vue:23-25`；后端 `comment` 可空 | 确认时审批意见必填；空则提示「请输入审批意见」并阻止确认 | 按 Q04 规格第 1 节「审批意见（预填节点的默认意见，必填）」。与现有系统差异：现有无前端必填。 |
| 附件 | `waiting` 且非终止流程时显示；限定 `doc/xls/ppt/txt/pdf/xlsx/docx/zip`、20MB，默认最多 10 个 | `submitVerify.vue:11-13`；`web:components/FileUpload/index.vue:81-88` | 确认步骤中「附件」：仅允许 doc/docx/xls/xlsx/ppt/txt/pdf/zip，最多 10 个、单个 20MB；选到 png 等被拒绝并提示「不支持该文件格式，请选择支持的文件」 | 一致（限制逐字按现有 `file-type` 与 `file-size`）。 |
| 抄送 | 非终止流程显示；圆形「+」按钮打开多选人员弹窗，已选人员显示为可关闭标签 | `submitVerify.vue:14-19`、`:69-70`、`:518-535` | 确认步骤中「抄送」多选启用用户（可搜索），显示已选标签 | 一致；控件由 `UserSelect` 弹窗改为 antd Select 多选，候选走 `ledgerService.listUsers`（数据只走 service）。 |
| 退回入口与步骤 | 审批弹窗底部红色「退回」按钮（`waiting` 且非终止流程）；点击打开标题「驳回」的子弹窗：驳回节点下拉（可驳回节点默认选最后一个）、消息提醒、审批意见；确认时 `$modal.confirm('是否确认驳回到申请人？')` 再调 `backProcess`，成功后关闭并刷新 | `submitVerify.vue:58-65`、`:79-103`、`:464-508` | `BackDialog`（独立弹窗，标题「退回」）：退回目标节点下拉（默认选中「发起人」/已完成的审批节点），退回原因（必填），可加附件；确认按钮「确认退回」，调 `backTask` | 按 Q04 规格第 1 节与 G-通用说明决定 4：退回是节点操作，放在审批弹窗「更多」下拉；文案按规格用「退回」「退回原因」而非现有「驳回/驳回节点/审批意见」。差异原因：统一两端用词（决定 12）与规格。现有退回确认文案写死「是否确认驳回到申请人？」与可选任意历史节点不一致，demo 按所选目标提交，不再二次写死申请人文案。 |
| 转办入口与步骤 | 底部「转办」按钮（`waiting` 且非终止流程）打开单选人员弹窗；未选人提示「请选择用户！」；选人后 `$modal.confirm('是否确认提交？')` 调 `transferTask`，把当前审批意见 `form.message` 作为 `comment` 传入 | `submitVerify.vue:35-37`、`:71-72`、`:550-587` | 审批弹窗「更多」→「转办」打开 `TransferDialog`：接收人（启用用户，排除自己）必填 + 转办说明；确认调 `transferTask` | 交互步骤一致（选人→确认→提交、成功后关闭并刷新）；入口按决定 4 收进「更多」，说明字段按 Q04 规格第 1 节。 |
| 终止入口与步骤 | 底部红色「终止」按钮（`waiting` 时显示）；`$modal.confirm('是否确认终止？')` 调 `terminationTask`，把 `form.message` 作为终止原因；发起终止模式下未填意见提示「请填写终止原因」 | `submitVerify.vue:54-57`、`:624-709` | 审批弹窗「更多」→「终止」打开 `TerminateDialog`：终止原因必填，可加附件；确认调 `terminateTask` | 步骤一致；入口按决定 4 收进「更多」；原因字段按 Q04 规格第 1 节独立成弹窗并必填。 |
| 「更多」下拉 | 无；现有为底部平铺一排按钮：提交、委托、转办、加签、减签、终止、撤回、退回、取消 | `submitVerify.vue:27-68` | 底部「更多」下拉，仅列出当前节点开启的「退回 / 终止 / 转办」；三项都关闭时不显示「更多」 | 按 Q04 规格第 2 节与契约 `ApprovalNode.operations`；现有系统没有节点级开关，按钮恒按任务状态平铺。作业票专属的委托、加签、减签、撤回（发起人操作）不移植（决定 4、Q-通用说明第 0 节）。 |
| 「暂存」 | 现有审批弹窗无暂存；业务表单页暂存即保存业务数据 | `web:views/workflow/leave/leaveEdit.vue:6`；`hazardTreatment/components/create/index.vue` 保存/审批分离 | 底部「暂存」调 `saveTaskDraft`，不校验必填、不流转；成功提示「已暂存」且弹窗不关闭 | 按 Q04 规格第 2 节与契约 `saveTaskDraft`；现有系统没有审批暂存接口。 |
| 「审批」主按钮 | 主按钮文案可配（`WT_WORK_TICKET_SUBMIT_TEXT_CONFIG`，默认「提交」）；点击先 `$modal.confirm('是否确认提交？')`，提交中禁用/loading，成功提示「操作成功」并关闭弹窗、触发 `submitCallback` 刷新来源列表 | `submitVerify.vue:29-31`、`:195-198`、`:260-262`、`:383-413` | 主按钮文案「审批」；点击先在前端按当前节点校验必填，再打开 `ApprovalConfirm`；确认后提交，处理中显示「处理中…」并禁用；成功提示「审批成功」并关闭弹窗、刷新来源列表 | 文案按 Q04 规格第 2 节与附图 `web-03`；「先校验表单再进确认」按规格。提示语沿用 PRD 2.5 的提交类按钮「处理中…」。 |
| 冲突/权限/失败 | 后端错误由全局拦截器提示，弹窗保留输入；`getisAssignee` 返回 false 时警告并中止 | `submitVerify.vue:389-412`、`:494-495`、`:575-576` | `CONFLICT/FORBIDDEN/NOT_FOUND`：提示错误、关闭确认弹窗并刷新来源列表；`VALIDATION`：字段错误定位到表单字段，其他问题在弹窗内显示；网络/其他失败保留输入并显示错误 | 沿用现有「失败保留输入、权限失效刷新」的处理，并按 Q02/Q03 既有 `ServiceError` 约定落地。 |
| 签字 | 现有节点「是否需要签字」在配置端有开关；运行端签字/人脸签字在业务表单页内完成，不在 `submitVerify` 弹窗 | `web:bpmnhdt/panel/TaskPanel.vue:260-373`；`workflow-existing.md` 第 4.7 节 | 节点 `sign.required` 时确认步骤显示签字区：从 `ApprovalForm.signers` 选签字人（只有本人时直接显示本人）、canvas 手写签字板（带「清除」）、可加多人签字；未签字不能确认 | 按用户决定 8、契约签字结构与 Q04 规格第 1 节新增；现有签字为业务页人脸/手写照片上传，demo 改为确认弹窗内 canvas 手写，数据写入流转记录 `signatures`。 |
| 手动选择流程节点 | `CHOOSE_FLOW_NODE_BY_HAND=1` 且下一级节点多个选项时，提交后弹「选择流程节点」单选弹窗 | `submitVerify.vue:107-123`、`:415-461` | 不做 | 现有平台作业票参数与人工选路能力，契约 `WorkflowConfig` 无分支人工选路；不移植（Q-通用说明第 0 节作业票专属不搬运）。 |
| 消息提醒 | 顶部「消息提醒」多选：站内信默认选中且禁用，邮件/短信可选 | `submitVerify.vue:4-10`、`:281-288` | 不提供 | demo 契约 `WorkflowAction` 无消息提醒字段；`Q-通用说明` 未列入验收（后台通知能力不照搬）。 |

## 2. 审批记录（`approvalRecord.vue`）

| 交互点 | 现有系统行为 | 文件与行号 | 本 demo 做法 | 差异及原因 |
|---|---|---|---|---|
| 弹窗形态 | 标题「审批记录」，默认宽 70%，点遮罩不关闭；打开即切到「流程图」页签并同时拉历史记录与流程图 | `web:components/Process/approvalRecord.vue:3-8`、`:58-65`、`:70-82` | `ProgressView` 弹窗标题「审批进度」，默认页签「流程节点」，两个页签并排；打开加载 `getWorkflowDetail` | 标题按决定 12 / 附图 `web-04`；步骤与两页签结构沿用现有。 |
| 页签名称 | 「流程图」「审批信息」 | `approvalRecord.vue:5-8` | 「流程节点」「流转记录」 | 按用户决定 12 与附图 `web-04`、`web-05`。 |
| 表格列 | 序号、任务名称、办理人（tag）、状态（tag）、审批意见、开始时间、结束时间、运行时长、附件（popover 列出附件名称+下载） | `approvalRecord.vue:10-44` | 表格列：最左状态圆点列 + 序号、节点名称、办理人、办理动作（带图标标签）、办理意见、节点抵达时间、办理完成时间、耗时；附件与签字在行内展开查看 | 列名与列序按 Q04 规格第 1 节与附图 `web-05`；状态圆点、动作标签、行内展开为规格新增展示形态。 |
| 状态圆点与动作标签 | 现有表格无状态圆点；办理状态用 `statusName` 标签；无办理动作图标 | `approvalRecord.vue:18-22` | 最左列：已完成打勾（绿）、进行中实心圆点（蓝）、待办理空心圆点（灰）；动作标签按动作带图标（提交/同意/退回/撤回/终止/转办/抄送） | 按 Q04 规格第 1 节与附图 `web-05`；现有 `statusName` 与动作语义合并到圆点 + 动作标签。 |
| 附件与签字展示 | 附件在单独「附件」列用 popover 展示，可下载；无签字展示 | `approvalRecord.vue:27-43` | 去掉独立附件列；行内展开显示附件列表（文件名、大小）与签字图片缩略图 | 按 Q04 规格第 1 节「有附件和签字时，在行内展开查看」与决定 8。 |
| 排序 | 后端 `getHistoryRecord`：待办排前、已办排后；同节点会签合并为一条（现有合并） | `workflow-existing.md` 第 4.4 节；`web:...` 未重读 | 服务层 `FlowRecordRow` 按抵达时间排序、会签逐人一行、当前实例第一行为发起人「提交」 | 按 Q04 规格与 Q-通用说明第 5 节：现有合并会签/第一行不是提交；demo 按契约与服务层输出展示（服务层 Q03 已实现并测试）。 |
| 空态/失败 | `v-loading` 加载；列表空时无额外说明 | `approvalRecord.vue:8-9` | 加载中 / 空态「暂无流转记录」/ 失败可重试（`useServiceRequest` 三态） | 按 `src/pages/lowcode-engine/AGENTS.md` 统一三态要求。 |

## 3. 审批进度流程图（`BpmnView/index.vue`）→ `ProgressView`「流程节点」

| 交互点 | 现有系统行为 | 文件与行号 | 本 demo 做法 | 差异及原因 |
|---|---|---|---|---|
| 渲染组件 | `bpmn-js` 的 `BpmnViewer` + 禁用滚轮缩放（`zoomScroll: ['value','']`）+ 拖动画布模块 | `web:components/BpmnView/index.vue:36-69` | 复用 Q02 的 `FlowCanvas mode="view"`（`NavigatedViewer` + 只读模块） | 一致（都是 bpmn-js 只读查看器）。Q04 仅做只读所需最小改动（补节点悬浮回调与状态样式），见报告。 |
| 工具条 | 左上角三个图标按钮：自适应屏幕（`Rank`）、放大（`ZoomIn`）、缩小（`ZoomOut`），带 tooltip；无「重置」 | `BpmnView/index.vue:5-15`、`:140-162` | 左上角工具条：适应、放大、缩小、重置四个按钮 | 按 Q04 规格第 1 节「工具条有适应、放大、缩小、重置」；现有无重置按钮，demo 增加重置（fit + 初始缩放）。缩放步长沿用现有 ±0.1；适应沿用现有 `fit-viewport` 后居中。 |
| 图例 | 右上角三个图例块：未完成（白底黑框）、进行中（浅橙底虚线橙框）、已完成（浅绿底绿框） | `BpmnView/index.vue:17-21`、`:280-298` | 右上角图例：未完成、进行中、已完成，并增加「未经过」（灰色虚线框） | 按 Q-通用说明第 5 节「条件分支没走到的节点显示未经过（灰色虚线框）」与 Q04 规格第 1 节；图例样式沿用现有三色并在画布 CSS 中补 skipped 灰色虚线。 |
| 节点着色 | 已完成的 `UserTask` 加 `highlight`（绿色填充/描边透明度 0.2、绿色连线），进行中的加 `highlight-todo`（橙色虚线动画）；开始节点加 `startEvent` 绿 `#77df6d`、结束节点 `endEvent` 红 `#ee7b77`；网关按下游任务状态着色 | `BpmnView/index.vue:163-262`、`:343-395` | 按服务层 `ProgressNode.state` 加 bpmn-js marker：`done` 绿、`active` 橙、`pending` 灰、`skipped` 灰虚线；走过的连线加绿 | 一致的着色思路（绿/橙/灰）；现有只画「已完成/进行中」，demo 增加「未完成」与「未经过」。附图 `web-04` 用浅绿/浅橙底与绿色连线，按附图调整按钮/标记样式。 |
| 节点悬浮 | 鼠标悬浮 `UserTask` 且有历史数据时，用 bpmn-js overlays 显示深色浮层：审批人员、节点状态、开始时间、结束时间、审批耗时、流程版本；移出清除 | `BpmnView/index.vue:112-139`、`:397-410` | 节点悬浮显示办理人、动作、时间；待办节点显示「可参与审批人员 N 人」（`openToAll` 时显示「所有人可办理」） | 悬浮交互沿用现有 overlay 形式；字段按 Q04 规格第 1 节与 Q-通用说明第 5 节（可参与审批人员去重、openToAll 不列名单）。现有「流程版本」不在规格内，不显示。 |
| 自适应/缩放 | 自适应时 `zoom('fit-viewport')` 后重设 viewbox 居中；缩放 ±0.1 | `BpmnView/index.vue:140-162` | 与 Q02 `FlowCanvas` 的 `fitViewport/zoomIn/zoomOut` 一致（±0.1，含上下限；重置回适应） | 一致。 |
| 未提交记录 | 业务页 `流程进度` 按钮仅当 `form.id && form.status !== 'draft'` 显示 | `leaveEdit.vue:9`；`hazardTreatment/index.vue:464` | 从未提交的记录也能看进度（全部节点显示「未完成」） | 按 Q-通用说明第 3 节「进度：从未提交的记录也能看（全部节点显示未完成）」与 Q04 规格；现有对草稿隐藏进度入口，demo 按用户决定放开。 |

## 4. 待办 / 已办 / 我发起的列表（`src/views/workflow/task/*`）→ 流程审批集中页

| 交互点 | 现有系统行为 | 文件与行号 | 本 demo 做法 | 差异及原因 |
|---|---|---|---|---|
| 页面拆分 | 待办、已办、我发起的、抄送分别是独立菜单/页面；业务页也有「我的待办/我的已办/我发起的/全部记录」卡片页签 | `web:views/workflow/task/taskWaiting.vue`、`taskFinish.vue`、`myDocument.vue`、`taskCopyList.vue`；`hazardTreatment/index.vue:411-416` | 单一集中页「流程审批」（`/lowcode-engine/workflow`），五个页签：我的暂存、我发起的、我的待办、我的已办、全部，默认「我的待办」 | 按用户决定 5 与附图 `web-01`；现有业务页已有类似页签（我的待办/我的已办/我发起的/全部记录），但没有「我的暂存」，且分散在独立任务页。 |
| 查询条件 | 待办/已办：任务名称、流程定义名称、流程定义 KEY；我发起的：流程分类树 + 流程定义名称 | `taskWaiting.vue:6-20`、`taskFinish.vue:6-20`、`myDocument.vue:3-34` | 查询区：单据名称/编号（输入）、发起人（选择）、当前节点（选择）、流程状态（多选下拉），「查询」「重置」按钮 | 按附图 `web-01` 与 Q04 规格第 3 节；候选来自 `listWorkflowDocFilters`。现有是流程定义维度筛选，demo 按集中页需求改为单据/发起人/节点/状态。 |
| 列表列 | 待办/已办：流程定义名称+版本、流程定义 KEY、任务名称、办理人、流程状态、创建时间、操作；我发起的：流程定义名称、KEY、版本号、流程状态、启动时间、结束时间、操作 | `taskWaiting.vue:31-66`、`taskFinish.vue:31-54`、`myDocument.vue:45-95` | 列：单据名称（「名称 编号」合并为链接）、发起人、所属部门/区域、当前节点、流程状态（`StatusTag`）、发起时间、更新时间、操作 | 按附图 `web-01` 与 Q04 规格第 3 节；现有列是流程定义视角，demo 按集中页业务单据视角展示。 |
| 状态展示 | 流程状态用 `dict-tag` 显示 `wf_business_status` 字典 | `taskWaiting.vue:55-59`、`myDocument.vue:64-68` | 状态用 `StatusTag`：字典值 + 左侧圆点 + 浅底标签，颜色取字典项 `color` | 按用户决定 1（状态用字典值）与附图 `web-01`；现有 `dict-tag` 为纯色标签，demo 改为圆点 + 浅底。 |
| 操作 · 我的待办 | 只显示「办理」按钮，点击带 `type='approval'`、`taskId`、`businessKey` 跳转到业务表单页 | `taskWaiting.vue:61-65`、`:139-148` | 按 `row.ops` 显示查看、编辑、提交、审批、进度、撤回、删除；审批打开 `ApprovalModal` | 按 Q04 规格第 3 节与 Q-通用说明第 3 节：操作列集中为 `ops`；现有跳转业务页，demo 弹窗办理。 |
| 操作 · 我的已办 / 抄送 | 只显示「查看」，`type='view'` 跳业务页 | `taskFinish.vue:49-53`、`:122-131`；`taskCopyList.vue:60-64`、`:136-145` | 按 `row.ops` 显示应可用操作；查看打开记录详情 | 跳转方式由业务页改为集中页内抽屉/详情；操作条件按 `docOps`。 |
| 操作 · 我发起的 | 行内图标按钮：`draft/cancel/back` 可「修改」「删除」；始终可「查看」；`waiting` 可「撤销」 | `myDocument.vue:71-94` | 编辑、提交、删除仅创建人且阶段为无实例/已撤回/退回发起人；撤回仅发起人且 running；删除二次确认 | 按 Q-通用说明第 3 节与契约 `docOps`；现有按业务状态字段判断，demo 按内部阶段 `WorkflowInstance.status`（决定 1）。 |
| 删除确认 | `$modal.confirm('是否确认删除业务id为【' + businessKey + '】的数据项？')` | `myDocument.vue:221-231` | 删除按钮红色，点击弹二次确认；确认后调 `deleteRecord` | 按 Q04 规格第 3 节与验收 6.1.2「删除需要二次确认」；确认文案按 demo 页面现有「删除记录」风格。 |
| 撤回确认 | `$modal.confirm('是否确认撤销当前单据？')`，成功后刷新 | `myDocument.vue:233-242` | 撤回按钮打开撤回确认，确认后调 `withdrawInstance`；成功刷新 | 一致（按钮文案按 demo 统一为「撤回」；用户决定 12 已驳回/已撤回用语）。 |
| 新增入口 | 业务页各自「新增」，无集中页选择台账 | 无对应 | 页签下方「+ 新增」：先弹出选择台账（只列涉及审批且当前用户有新增权限的台账），选好后打开该台账的新增抽屉 | 按 Q04 规格第 3 节；现有无集中页，无对应实现。 |
| 页签数量 | 现有业务页页签无数量角标；现有菜单/首页待办数另有角标 | `hazardTreatment/index.vue:411-416`；`workflow-existing.md` 第 4.7 节 | 每个页签显示数量（`tabCounts`） | 按 Q04 规格第 3 节与附图 `web-01`。 |
| 分页 | `pagination` 组件展示总条数、每页条数、页码 | `taskWaiting.vue:67-73`；`myDocument.vue:96-102` | 显示「共 N 条」、每页条数选择、页码与「前往 [ ] 页」 | 按附图 `web-01` 与 Q04 规格第 3 节。 |
| 面包屑 | 现有为各系统菜单层级 | — | 顶部面包屑「首页 / 业务配置 / 流程审批」 | 按 Q04 规格第 3 节与附图 `web-01`。 |
| 跳转方式 | 待办点击「办理/查看」通过 `workflowCommon.routerJump` 跳到业务表单页，带 `id/businessKey/taskId/type` | `taskWaiting.vue:139-148`；`myDocument.vue:245-254` | 审批 → `ApprovalModal`；进度 → `ProgressView`；编辑 → 该台账 `RecordFormDrawer`；查看 → 记录详情抽屉/页面 | 按 Q04 规格第 3 节：集中页内完成，不跳转业务端路由；查看沿用运行端记录详情能力。 |

## 5. 台账列表与抽屉适配（运行端 Web）

| 交互点 | 现有系统行为 | 文件与行号 | 本 demo 做法 | 差异及原因 |
|---|---|---|---|---|
| 业务页审批入口 | 隐患治理页只有 `handleStatus == '1'`（我的待办）时显示「审批」按钮，且有 `approve` 权限；「流程进度」只要有 `progress` 权限就显示 | `hazardTreatment/index.vue:462-475`、`:767-776` | 台账列表保留状态列、`待我审批`开关和审批/进度入口；审批和进度分别打开 `ApprovalModal` / `ProgressView` | 按 Q04 规格第 4 节与 Q-通用说明第 3 节：保留原有入口与开关，统一操作条件 `docOps`。现有待我审批是卡片页签，demo 保留开关（PRD 既有）。 |
| 抽屉底部按钮 | 业务页「暂存」「提交」「审批」按钮按 `saveType`/状态显示；`leaveEdit` 创建/草稿/撤回/退回时可「暂存」「提交」 | `web:views/workflow/leave/leaveEdit.vue:6-9`、`:225-238`；`hazardTreatment/components/create/index.vue:1054-1060` | 涉及审批的台账新增/编辑抽屉底部为「暂存」「提交」；「提交」只给创建人（新增时当前用户即创建人）；提交时按开始节点校验必填，前端先校验一次 | 按 Q04 规格第 4 节与决定 11「只有创建人能提交」；现有业务页按状态控制按钮，demo 按按钮权限 + 是否创建人控制。 |
| 字段显示/编辑/必填 | 运行端按 `getCustomFieldConfig(taskId)` 返回的当前节点字段权限渲染 | `workflow-existing.md` 第 4.6 节；`hazardTreatment/components/create/index.vue:1043-1077` | 新增/编辑按开始节点权限；审批按当前审批节点权限；分类来源字段强制可见必填 | 按决定 3 与 Q03 服务 `getRuntimeMeta` 返回的开始节点表单；现有按节点 `isShowFlagKey` 等配置，契约结构相同。 |
| 不涉及审批的台账 | 普通台账无审批操作 | `web:views/inspection/...`（无流程） | 保持原样（状态列显示—，无审批/进度按钮，无待审批开关） | 按 Q04 规格第 4 节。 |

## 6. 其他边界

| 项 | 现有系统 | 本 demo | 差异及原因 |
|---|---|---|---|
| 附件类型白名单 | `submitVerify.vue` 传 `file-type="['doc','xls','ppt','txt','pdf','xlsx','docx','zip']"`、`file-size="20"` | 共享审批确认/退回/终止附件统一使用同一白名单，扩展名转小写比较，服务端 `ensureAttachmentsAllowed` 同样校验 | 一致；现有默认最多 10 个（`FileUpload` limit 默认 10）。 |
| 数据存储 | Flowable BPMN XML + 业务表 + `ACT_HI_*` | 契约 `WorkflowAction` / `WorkflowTask` / `WorkflowInstance`，存 localStorage 假后端 | 契约 v2.0 与 Q-通用说明第 0 节：不照搬后端接口与 XML 存储。 |
| 审批进度流程图数据 | `getHistoryImage` / `getHistoryList` 返回高亮 PNG 或 XML | `getWorkflowDetail` 返回定义、节点状态、走过的连线、流转记录 | 契约 v2.0；图形仍用 bpmn-js 只读画布绘制，按节点状态 marker 着色。 |
| APP 适配 | APP 审批在原生页面 | 共享弹窗/组件均接受可选 `getContainer`，Web 不传、APP 传手机外框容器（Q05 使用） | 按 Q04 规格第 1 节与 Q-通用说明第 6 节（FX6 条目）。 |

## 参考的现有代码（只读）

- `E:\HSE\welleyao-hse-web\src\components\Process\submitVerify.vue`：审批弹窗结构、意见/附件/抄送字段、底部按钮按任务状态显示规则、退回/转办/终止步骤与确认文案。
- `E:\HSE\welleyao-hse-web\src\components\Process\approvalRecord.vue`：审批记录弹窗两页签、表格列与附件展示。
- `E:\HSE\welleyao-hse-web\src\components\BpmnView\index.vue`：流程进度 bpmn-js 只读画布、工具条（自适应/放大/缩小）、图例、节点/连线着色（highlight/highlight-todo）、节点悬浮详情浮层。
- `E:\HSE\welleyao-hse-web\src\views\workflow\task\taskWaiting.vue`、`taskFinish.vue`、`myDocument.vue`、`taskCopyList.vue`、`allTaskWaiting.vue`：查询条件、列表列、操作按钮显示条件、跳转方式与删除/撤回确认。
- `E:\HSE\welleyao-hse-web\src\views\workflow\leave\leaveEdit.vue`：业务页「暂存/提交/审批/流程进度」按钮显示条件与提交审批交互。
- `E:\HSE\welleyao-hse-web\src\views\hazardrectification\hazardTreatment\index.vue`：业务列表页签（我的待办/我的已办/我发起的/全部记录）与行操作「流程进度」「审批」的权限及 `handleStatus == '1'` 条件。
- `E:\HSE\welleyao-hse-web\src\components\UserSelect\index.vue`：选人弹窗（部门树 + 搜索 + 多选/单选 + 标签）。
- `E:\HSE\welleyao-hse-web\src\components\FileUpload\index.vue`：附件限制提示（大小、格式、数量）。
- `E:\HSE\welleyao-hse-plus\welleyao-modules\welleyao-workflow\src\main\java\com\welleyao\workflow\service\impl\ActTaskServiceImpl.java`（参考 `workflow-existing.md` 已盘点条款）：审批动作与流转记录语义（转办/退回/终止/抄送）。
