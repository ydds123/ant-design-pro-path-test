# R6 现有 APP 签字交互调研（只读，单签与多签）

> **2026-12-17 协调者注**：本调研基于提交 `1089d9a8`（当时 FX11 签字运行端尚未按暂缓要求撤回）。集成分支随后以 `30a02425` 撤回 FX11 签字运行端、恢复 FX10 最小适配后的签字行为（`ApprovalForm.signers` 不限签字返回本人、单一签字板、简单签字校验）。本文 §4.4「demo 现状」及差异表中涉及 `workflowSigning.ts`、多签添加/删除、不限签字空 `signers` 的描述属于撤回前状态；FX12 设计请以当前代码（FX10 最小适配）和用户对 R6 的裁定为准。

> 依据：`tasks/R6-签字交互现状调研.md`、`tasks/Q-通用说明.md` 第 0 节、`research/interaction-Q05.md`（签字一行）。
> 调研对象（本机只读，行号为阅读时行号）：
>
> - `APP`：`E:\HSE\welleyao-hse-app`（HEAD `ee8ebae`，分支 `dev_ai_wz_up_v8`）
> - `APP_V10`：`E:\HSE\welleyao-hse-app\.worktrees\fix-v10-924ab8f`（`origin/dev_ai_wz_up_v10`，commit `924ab8f`）。**说明**：当前 `APP` 工作区/HEAD 里 `module_base/.../recognize/act/BaseRecognizeAct.kt` 不存在，但三个识别页都继承它；该基类只在更新的 `dev_ai_wz_up_v10` 工作树里找到（`924ab8f` 新增 830 行），人脸/NFC/密码三页的识别成功、多签、返回、失败处理全部在此基类中，所以下文人脸/NFC/密码三页的公共交互以 `APP_V10:module_base/src/main/java/com/welleyao/moduleBase/ui/recognize/act/BaseRecognizeAct.kt` 为出处。
> - `PLUS`：`E:\HSE\welleyao-hse-plus`
> - `WEB`：`E:\HSE\welleyao-hse-web`
> - `DEMO`：本仓库根目录（`src/pages/lowcode-engine/...`；契约在 `docs/lowcode-engine-demo/contracts/`，运行时副本在 `src/pages/lowcode-engine/engine/`）
>
> 路径缩写：`APP:` / `APP_V10:` / `PLUS:` / `WEB:` / `DEMO:` 后均为各自仓库内相对路径。
> 凡由代码行为推断但未实际运行验证的结论，均标「推测」。

---

## 0. 结论速览

1. 现有系统的节点签字配置是「是否需要签字（`isNeedFaceSign`）→ 是否需要多签（`isMultipleSign`）→ 签字人员类型（`isSign`：指定签字人员 / 与审批人员一致）→ 按人员/部门/岗位/角色指定或引用表单字段」，**没有「不限签字」独立选项**；识别方式（人脸 / 定位卡 / 手签 / 混合）是**全局参数** `WT_SIGNATURE_METHOD`，不是节点配置。
2. 签字发生在**审批人点击业务表单底部「提交审批」之后、保存表单数据和推进流程之前**：先进入独立全屏识别页（人脸/NFC/账号密码），识别到人后确认签字，再回到表单自动保存并提交。未点审批、不是签字节点、退回、终止、转办、暂存都不签字。
3. 单签：识别页识别出人员（若配置了 `targetSigners` 必须在范围内），点「确认签字」回传签字记录；若该人员没有历史签名图，会先提示「还没有签名,去添加?」进入手写签名页 `SignatureAct`（`LinePathView`）。提交时把 `nodeSignRecordId` 传给后端，**单签时后端会优先用签字记录关联的人覆盖本次办理人**（无系统账号则报错拒绝办理）。
4. 多签：**同一台手机轮流向多个人做识别**（人脸/NFC/账号密码），已签人员累积在签字页内存列表 `muchSignList`，界面显示「(已签人员 N): 姓名1,姓名2」，最多 10 人，点「签字完毕」一次性把所有 `signRecordId` 逗号拼接提交。范围外人员提示「不在指定签字人员范围内」，重复人员提示「已经签过了」。**现有客户端/后端没有强制「所有指定签字人都签完」**，只要求至少 1 人；退出签字页（返回）且已有签字时弹「确定不保存签字?」，确认后全部丢弃；不能单独撤销某个人；提交后无撤销入口。
5. 多签和「节点转流方式按比例通过」是**两套独立配置**：前者是一次办理里收集多人签字（`isMultipleSign`），后者是多实例/会签节点（`multiInstanceType` + 通过占比），会签在审批进度里显示「需要 N% 的人审批通过」，多签显示「需要多人签字」。
6. 现有展示：APP 审批/流程记录里普通节点显示节点级最新一张 `taskSignature` 缩略图；多签/会签节点显示人员列表，每人是「姓名(已完成)」+ 签字时间 + 审批意见 + 签字图片。Web 端**通用审批弹窗 `submitVerify.vue` 没有节点签字入口也没有签字展示**；Web 的签字组件（账号密码 `CredentialSignature`、手写板 `VueSignature`/`VueSignaturemult`）只用于作业票/JSA 表单字段；Web 作业票进度/详情显示节点级 `taskSignature` 缩略图。后端另提供打印用的会签签字数据回填。

---

## 1. 配置项对照表

### 1.1 现有配置项（流程设计器 → 节点属性/扩展元素 → 后端取值 → APP 使用）

| 配置项 | 界面/取值 | 含义与组合方式 | 代码出处 |
|---|---|---|---|
| `isNeedFaceSign` | 开关「是否需要签字」，`1` 是 / `0` 否，默认 `0` | 控制当前节点是否需要签字；为 `1` 才显示「是否需要多签」「签字人员类型」和按维度配置行。字段名带 Face，但**实际识别方式不是它决定的**，而是全局 `WT_SIGNATURE_METHOD`。打开本开关时前端会把 `isSign` 强制重置为 `'0'`（与审批人员一致） | `WEB:src/bpmnhdt/panel/TaskPanel.vue:260-283`、`:691-715`（默认值 `:697` `isSign:'0'`、`:699` `isNeedFaceSign:'0'`、`:709` `isMultipleSign:'0'`）、`:1432-1436`；后端读取 `PLUS:welleyao-modules/welleyao-workflow/src/main/java/com/welleyao/workflow/service/impl/ActTaskServiceImpl.java:6240-6242`（`yesOrNoByLabel(taskId,"isNeedFaceSign")`） |
| `isMultipleSign` | 下拉「是否需要多签」，`单签=0` / `多签=1`，默认 `0`；仅当 `isNeedFaceSign=1` 显示 | 单签：一次任务只收一笔签名；多签：一次任务办理里同一台设备轮流收多个人签字后一起提交。与节点会签/比例无关 | `WEB:src/bpmnhdt/panel/TaskPanel.vue:284-292`、`:1437-1439`；后端 `ActTaskServiceImpl.java:6298-6300`；控制器返回 `ActTaskController.java:186`；APP bean `APP:module_ticket/src/main/java/com/welleyao/ticket/ui/comm/baseFlow/bean/IsAssigneeBankBean.kt:14` |
| `isSign` | 下拉「签字人员类型」：`指定签字人员=1` / `与审批人员一致=0`，默认 `0`；仅当 `isNeedFaceSign=1` 显示 | `1` 指定签字人员：按人员/部门/岗位/角色选择或引用表单字段；`0` 与审批人员一致：直接取当前节点实际审批人（忽略签字人配置，且会清空签字人员配置）。后端注释说明属性缺失时按指定签字人员兼容存量流程 | `WEB:src/bpmnhdt/panel/TaskPanel.vue:293-308`、`:1411-1420`（选 0 时清空签字人员字段并写 `flowable:isSign`）；`WEB:src/bpmnhdt/index.vue:670-681`（校验：`isNeedFaceSign='1' && isSign='1'` 时必须配置签字人员）；后端解析 `ActTaskServiceImpl.java:9442-9481`（`isSign=0` 返回审批人，否则解析配置） |
| `extSignUsers` / `extSignPost` / `extSignRole` / `extSignDept` | BPMN 扩展元素（`flowable:extSignUsers` 等），`body` 存 JSON 行数组；同时落节点属性 `signUsers` / `signPost` / `signRole` / `signDept`，岗位+角色+部门合并进 `signGroups` | 设计器「签字人员」四类维度的选中行存储格式，供回显与保存；不是运行端直接读的业务配置（运行端读 `signUsers`/`signGroups`） | moddle 定义 `WEB:src/bpmnhdt/assets/moddle/flowable.ts:75,91,107,123`；保存配置 `WEB:src/bpmnhdt/types.ts:242-268`（`SIGN_PERSONNEL_SELECTION_CONFIG`：`groupField:'signGroups'`，四类 `extType` 与 `field`）；读写 `WEB:src/bpmnhdt/panel/TaskPanel.vue:1139-1242`（`syncTargetExtensionElement`、`persistPersonnelSelection`）；后端读取 `ActTaskServiceImpl.java:9483-9530`（`signUsers` 按 userId 转 personId/contractorId；`signGroups` 依次当角色、部门、岗位 ID 查询） |
| `formquotsignpersonList` / `formquotsigndeptList` | 选择器「引用表单字段」：仅「人员」「部门」维度可选（`allowFormField:true`），岗位/角色只能指定；可选字段来自表单里的人员/部门类选择器字段 | 「指定签字人员」下的人员/部门维度可以不选固定人员，而是引用表单字段的选值作为签字人范围；部门引用值经部门签字人员配置映射成用户 | `WEB:src/bpmnhdt/types.ts:204-208`；`WEB:src/bpmnhdt/panel/TaskPanel.vue:309-369`（人员 `:325-342`、部门 `:343-369`、部门「部门配置」按钮 `:360-368`）、`:964-975`、`:1383-1388`、`:1945-1950`；选择器字段来源 `TaskPanel.vue:1930-1950` 附近；后端解析 `ActTaskServiceImpl.java:9551-9646`（引用人员 `:9591-9609`，引用部门 → `wtDeptSignConfigService.querySignUserIdsByDeptIds` `:9611-9645`） |
| 节点属性 `taskComment` | 设计器默认审批意见 | 签字节点的默认审批意见；APP 审批条 `suggestEdit` 预填 | 后端 `ActTaskServiceImpl.java:6302-6322`（`getDefaultTaskComment` 读 `taskComment` 属性）；控制器 `ActTaskController.java:150`；APP `BaseTkFlowAct.kt:188-260`（`showApprovalStub("3", taskComment=...)` 预填 `suggestEdit`） |
| `isNeedPositionVerify`（相关项） | 开关「是否开启位置校验」，`1/0`；非任务票的作业票流程显示 | 节点级位置校验，要求签字人在作业区域范围内，识别接口返回 `positionVerifyRes`；与是否签字独立 | `WEB:src/bpmnhdt/panel/TaskPanel.vue:374-385`；后端 `ActTaskServiceImpl.java:6293-6295`、`FaceRecognitionController.java:104-111`、`NFCRecognitionController.java:75-105`；APP `IsAssigneeBankBean.kt:13`、`BaseTkFlowAct.kt:667-668`、`:797-801`、`BaseRecognizeAct.kt:501-513` |
| 全局 `WT_SIGNATURE_METHOD` | 全局参数：`0` 人脸识别签字 / `1` 定位卡签字（NFC）/ `2` 手签 / `3` 混合模式；未配置或空按人脸。不是节点配置 | APP 首页加载公共参数后写入 MMKV（`MMKV_RECOGNIZE_TYPE`）。`RecognizeUtil`：`2→PsdRecognizeAct`（账户密码识别页）、`1→NfcRecognizeAct`、`0/其他→FaceRecognizeAct`。后端接口按此开关拦截：人脸接口仅空/0/3 放行，NFC 仅空/1/3 放行，否则抛「未开启人脸识别签字！」/「未开启定位卡签字！」 | 后端常量 `PLUS:welleyao-common/welleyao-common-core/src/main/java/com/welleyao/common/core/constant/GlobalBusinessConstants.java:10,15,20,25,29`；Web 配置界面 `WEB:src/views/jobslipthree/nodeCheckInConfig/index.vue:24`、`:902-911`（`0 人脸识别签字 / 1 定位卡签字 / 2 手签 / 3 混合模式`）；APP 下发与存储 `APP:app/src/main/java/com/welleyao/workticket/ui/main/tab/frg/TabHomeFrg.kt:311-322`；APP 选择识别页 `APP:module_base/src/main/java/com/welleyao/moduleBase/ui/recognize/util/RecognizeUtil.kt:10-24`；后端开关校验 `FaceRecognitionController.java:119-128`、`NFCRecognitionController.java:97-105` |

组合规则小结：
- 未配签字（`isNeedFaceSign=0`）：不需要签字，其余签字配置不显示也不参与。
- `isNeedFaceSign=1` + `isMultipleSign=0` + `isSign=1`：指定签字人员中一人签一笔即可（但后端实际只校验签字人是否在 `targetSigners`、不校验是否所有指定人都签；`BaseTkFlowAct` 侧仅在 `targetSigners` 非空时限制）。
- `isNeedFaceSign=1` + `isMultipleSign=0` + `isSign=0`：签字人范围 = 当前节点审批人（`targetSigners` 返回实际审批人；后端 `getSignPersonIds` 在 `isSign=0` 时直接返回 `getTaskExecutors`）。
- `isNeedFaceSign=1` + `isMultipleSign=1` + `isSign=1/0`：一次办理里同一台设备收集多人签字；`isSign=1` 时范围内不重复，`isSign=0` 时范围为当前节点审批人；最多 10 人，至少 1 人。
- 「指定签字人」四维度交集语义与审批人员一致（人员/部门/岗位/角色按系统规则查询，岗位/角色不可引用表单字段）；现有系统额外有作业票「部门签字人员配置」把引用部门映射到具体签字人。

### 1.2 与契约 v2.3 `sign`（`required / scope / signers / multiple`）逐项对照

契约定义：`DEMO:engine/types.ts:368-381`（说明）与 `DEMO:docs/lowcode-engine-demo/contracts/types.ts:359-372`；`ApprovalForm.signers`、`signatures` 见 `DEMO:engine/serviceContract.ts:363-364`、`:490,499`。

| 契约字段 | 现有系统最接近的配置/行为 | 对应关系 | 需要调整 / 现有有没有 |
|---|---|---|---|
| `sign.required` | `isNeedFaceSign`（是否需要签字） | **一一对应**：`required=true` ⇔ `isNeedFaceSign='1'` | 命名上现有叫 `isNeedFaceSign`，但实际是「需要签字」而非必须人脸；无需调整交互，注意文档口径 |
| `sign.multiple` | `isMultipleSign`（是否需要多签：`0` 单签 / `1` 多签） | **一一对应**：`multiple=true` ⇔ `isMultipleSign='1'` | 现有 `0/1` 字符串，契约为布尔；运行时语义一致：单签一笔 / 多签可多笔（现有是同一设备多人轮流签后一次提交） |
| `sign.scope='designated'` + `sign.signers` | `isSign='1'`（指定签字人员）+ 四维度（`signUsers`/`signGroups`/`extSign*`）+ 人员/部门 `formquotsignpersonList/formquotsigndeptList`（+ 作业票部门签字配置） | **基本对应**：四维度「指定/引用表单字段」与审批人员同一套规则（现有只有人员、部门支持引用表单字段，岗位、角色只能指定，与 demo `AssigneeRulesEditor.tsx:37-40` 一致） | `signers` 契约里是 `AssigneeSpec`；现有四维度分散在多个属性和扩展元素，demo 合并为 `sign.signers` 是契约层的简化；需确认作业票特有的「部门签字人员配置」是否要在 demo 中保留（契约没有这个概念） |
| `sign.scope='any'`（不限签字：不限制签字人，办理人/现场任何人手写） | **没有直接对应**。现有 `isSign='0'` 是「与审批人员一致」（签字人 = 当前节点审批人，不是不限任何人）；`isSign='1'` 是指定人员。运行时只有在 `targetSigners` 为空时才退化为不校验人员范围（`BaseRecognizeAct` 的兜底，不是设计器可选项） | **不对应 / 有歧义** | 需要确认：现有「与审批人员一致」应归到契约 `designated`（signers 自动取审批人，推荐）还是 `any`？契约迁移规则 `sameAsApprover=true → scope any`（`DEMO:engine/types.ts:374`）会把「与审批人员一致」变成「不限签字」，语义改变 |
| 多签签齐规则 | APP：至少 1 人；多签 UI 提示最多 10 人；指定范围时只校验每个签字人在范围内且不重复；**不要求所有指定签字人都签完**。后端：只校验 `nodeSignRecordId` 里每个记录真实存在，不比对 `targetSigners` 是否全部覆盖 | **不一致** | 契约 v2.3：指定签字且多签时，范围内所有人必须签完（范围 > 10 人时至少一笔，提示「签字范围超过 10 人，至少一人签字即可」），实现见 `DEMO:engine/rules/workflowSigning.ts:25-105`、`ApprovalConfirm.tsx:153-166,598-609`。与现有 APP 行为不同，需用户确认采用哪一条 |
| 签字记录结构 | 现有：`sys_face_recognition_signature_record` 签字记录（`signRecordId`、`personId/personName/personId`、`signatureImageId`、`signatureTime` 等）+ 办理任务时写 `act_task_signature_photo`（`taskDefKey/processInstanceId/operator/nodeSignRecordId/businessKey`，节点级最新 URL 与列表分别取用） | 部分对应：demo `WorkflowAction.signatures: Array<{userId,image}>`（`DEMO:engine/types.ts:539`，`contracts/types.ts:504`）只存签字人和 PNG dataURL | 缺少：签字人姓名（不限签字时尤其需要）、签字时间、签字方式（人脸/NFC/密码/手写）、位置校验结果、后端签字记录 ID。demo 展示无法逐人显示时间和方式；是否需要扩展契约请用户确认 |
| 全局识别方式与位置校验 | 现有有 `WT_SIGNATURE_METHOD`（人脸/NFC/密码/混合）与节点 `isNeedPositionVerify` | **现有有、契约无**：契约 `ApprovalNode.sign` 没有「签字方式」和「位置校验」字段 | demo 是浏览器模拟：人脸/NFC/密码/位置都做不了。建议不写入契约，交互层用「签字方式选择 + 手写板模拟」（见第 5、6 节） |

---

## 2. 单签流程（按步骤，含代码出处）

> 单签 = 节点 `isNeedFaceSign=1` 且 `isMultipleSign=0`。APP 入口在业务表单页底部审批条；签字页为独立 Activity（`FaceRecognizeAct` / `NfcRecognizeAct` / `PsdRecognizeAct` 之一，公共逻辑 `BaseRecognizeAct`）。

1. **设计器配置**：节点打开「是否需要签字」，选择「单签」，再选签字人员类型「指定签字人员」并配置四维度/引用表单字段，或选「与审批人员一致」。默认 `isSign='0'`、`isMultipleSign='0'`；关闭签字时 `sign.required=false, scope='any', signers=空, multiple=false` 为 demo 现有清理逻辑（对照）。
   - 出处：`WEB:src/bpmnhdt/panel/TaskPanel.vue:260-373`、`:691-715`、`:1411-1439`；`WEB:src/bpmnhdt/index.vue:657-681`；`DEMO:src/pages/lowcode-engine/workbench/workflow/ApprovalNodePanel.tsx:192-281`。
2. **点击业务表单底部「审批」按钮后先取可办理/签字信息**：
   - 在 `ReqTicketFragment` 的 `saveBtn` 点击分支（非「撤回终止审批/保存修改/认领当前任务」），若 `taskId` 非空，先 `checkDataForRunJob()` 校验表单，再调用 `runJobIsAssignee()`。
     - 出处：`APP:module_ticket/src/main/java/com/welleyao/ticket/ui/home/reqTicket/frgment/ReqTicketFragment.kt:3071-3119`（审批分支 `:3094-3098`）。
   - `runJobIsAssignee()` → `BaseWorkFlowVm.getIsAssignee(taskId)` → `GET workflow/task/isAssigneeAndIsFaceSign/{taskId}`；失败提示接口错误；**这一步还不是签字**，只是取当前节点配置和办理人。
     - 出处：`APP:module_ticket/src/main/java/com/welleyao/ticket/ui/home/reqTicket/act/ReqTaskTicketAct.kt:1279-1282`；`APP:module_ticket/src/main/java/com/welleyao/ticket/ui/comm/baseFlow/vm/BaseWorkFlowVm.kt:44-61`；`APP:module_ticket/src/main/java/com/welleyao/ticket/net/api/TicketApiService.kt:147-148`；
   - 后端 `ActTaskController.isAssigneeAndIsFaceSign` 返回：`assignee`（`isAssignee` = 当前用户能否办理任务）、`needFaceSign`（`isNeedFaceSign`）、`needPositionVerify`、`areApprovalNode`、`areAcceptanceNode`、`taskComment`（默认审批意见）、`handledByIds`（`getCurrentTaskAssignee(taskId, isMultipleSign)`，逗号分隔 personId）、`handledByIdsMap`（personId+personName）、`targetSigners`（`getSignPersonIds(taskId)` 转 personId+personName）、`multipleSign`。
     - 出处：`PLUS:welleyao-modules/welleyao-workflow/src/main/java/com/welleyao/workflow/controller/ActTaskController.java:141-188`；`ActTaskServiceImpl.java:4278-4289`（`isAssignee`：当前用户能查到此任务且未挂起）。
3. **显示审批条（非签字页）**：
   - `isAssigneeState` 观察回调先重置 `isNeedCheckFace=false`、`isNeedPositionVerify=false`、`isSubmitting=false`、`isSigningInProgress=false`、`handledByIds=null`、`tempTargetSigners=null`；若 `data.assignee==true` 且不是点击暂存（`isBackTempSave`），调用 `showApprovalStub("3", taskComment)` 显示底部审批条（按钮「提交审批」，预填默认审批意见；含「更多流程选项」转办/终止/退回和退回/终止按钮）。
     - 出处：`APP:module_ticket/src/main/java/com/welleyao/ticket/ui/comm/baseFlow/baseUi/BaseTkFlowAct.kt:648-688`、`:188-260`、`:462-492`（退回/终止监听，见 §2.11）。
   - 若 `needFaceSign==true`：置 `isNeedCheckFace=true`、`isNeedPositionVerify`、`handledByIds`；若 `handledByIds` 为空则 toast「暂未指定当前任务的办理人」；若 `targetSigners` 非空存到 `tempTargetSigners`。
     - 出处：`BaseTkFlowAct.kt:665-676`。
   - 若不是办理人：toast「您不是当前办理人,暂不可操作」。
     - 出处：`BaseTkFlowAct.kt:678-680`。
   - 注：`isNeedCheckFace`、`handledByIds`、`tempTargetSigners` 字段定义见 `BaseTkFlowAct.kt:83-88`；`IsAssigneeBankBean` 字段见 `APP:module_ticket/src/main/java/com/welleyao/ticket/ui/comm/baseFlow/bean/IsAssigneeBankBean.kt:7-24`。
4. **点击审批条上的「提交审批」触发签字**：
   - `apBtnCommit` 监听：「提交审批/提交」分支先防重复提交（`if (isSubmitting) return`），隐藏审批条；若 `isNeedCheckFace` 为真：
     - 防连点（`isSigningInProgress`）；检查气体分析超时，超时 toast「气体分析超时不可审批」；
     - 置 `isSigningInProgress=true`；调用 `showSelectFlow(...)`（若节点配置了流程分支，弹窗标题「选择流程」，内容「提交审批前,请选择要进入的分支流程」；取消回调 `resetSignState()` 恢复可重签）；
     - 回调里单签分支：若 `handledByIds` 为空 toast「暂未指定当前任务的办理人」并恢复状态；否则 `goSign(false, tempTargetSigners, businessType="1", fieldName=currTaskName)`；启动失败 toast「签字页面打开失败,请重试」。
     - 出处：`BaseTkFlowAct.kt:493-557`（`showSelectFlow` 见 `:604-620`）。
   - **顺序**：签字发生在「提交审批」点击后、`checkSavePara`/保存表单（`:559-571` 的 `saveJob` 分支）之前；表单必填校验在更早的业务页审批按钮点击时已经做过（`ReqTicketFragment.kt:3096`）。
   - 若节点不是签字节点（`isNeedCheckFace=false`）：直接进入 `:559-571` 的 `checkSavePara()` → 选择流程 → `checkSignBeforeSave(null)` → `saveJob()`，无任何签字页或签字元素。
5. **跳转签字页**：
   - `goSign(isMuch=false, targetSigners, businessType, fieldName)` 构造 Intent 指向 `getRecognizeAct()`（按全局 `WT_SIGNATURE_METHOD` 选择 Face/Nfc/Psd 页），带 `isReqFormResult=true`；若 `isNeedPositionVerify` 带 `businessKey/businessType/fieldName`；若 `targetSigners` 非空带 `targetSigners`（`ArrayList<MultipleSignBean>`）；单签 `startActivityForResult(intent, 200)`（多签 `isMuch=true` 时带 `isMuchSign=true` 用 requestCode `300`）。
     - 出处：`BaseTkFlowAct.kt:789-828`；`APP:module_base/src/main/java/com/welleyao/moduleBase/ui/recognize/bean/MultipleSignBean.kt:7-10`。
6. **签字页外观与识别方式**：
   - 识别方式由全局参数 `WT_SIGNATURE_METHOD` 决定（后端常量 `0/1/2/3`，Web 配置界面文案「人脸识别签字/定位卡签字/手签/混合模式」；APP 首页取公共参数写 MMKV `MMKV_RECOGNIZE_TYPE`；`RecognizeUtil` 映射 `2→PsdRecognizeAct`、`1→NfcRecognizeAct`、`0/其他→FaceRecognizeAct`）。
     - 出处：`PLUS:.../GlobalBusinessConstants.java:10,15,20,25,29`；`WEB:src/views/jobslipthree/nodeCheckInConfig/index.vue:902-911`；`APP:.../TabHomeFrg.kt:311-322`；`APP:.../RecognizeUtil.kt:10-24`。
   - **人脸页** `FaceRecognizeAct`：标题「人员识别」（`actTitle`、布局 `act_recognize.xml:23-37`）；取景相机 +「请将人像对准取景框」「单人正脸出镜，并保持静止」；按钮「刷卡识别」「账户密码识别」「镜头切换」「去开启（NFC 打开）」「拍照」；识别类型为 `"3"` 混合模式且不是 `isNotTk` 时显示密码和镜头切换按钮与 NFC 入口，否则隐藏并只用人脸；调 `reqSignImgById`（`system/face/getSignature` 或带位置校验的 `system/face/getSignatureWithNeedPositionVerify`）上传人脸照片换回 `SignBackBean`（含 `signatureImageId/signatureUrl/signatureTime/personId/personName/personUnit/personJobNumber/positionVerifyRes` 等）。
     - 出处：`APP:module_base/src/main/java/com/welleyao/moduleBase/ui/recognize/act/FaceRecognizeAct.kt:68,80-85,96-122,376-419,459-485`；`APP:lib_base/src/main/res/layout/act_recognize.xml:10-435`（标题 `:23-37`、提示 `:117-133`、NFC `:141-186`、拍照 `:197`、镜头切换 `:210-226`、密码入口 `:236-253`）；`APP:module_base/src/main/java/com/welleyao/moduleBase/net/api/ApiService.kt:255-340`；`SignBackBean.kt:9-25`。
   - **NFC 页** `NfcRecognizeAct`：页面类 `actTitle="人脸识别"`（代码里如此），布局 `act_nfc_recognize.xml` 文案「NFC识别人员」「请将手机贴近NFC设备」；NFC 未开启弹「请先开启NFC功能」并弹「去打开NFC功能?」（`initNfc` 见 `:34-60`）；失败/不支持 NFC 有对应 toast。注：布局与类标题不一致（`act_nfc_recognize.xml:31` vs `NfcRecognizeAct.kt:16`），属现网现状。
     - 出处：`APP:module_base/.../recognize/act/NfcRecognizeAct.kt:14-60`；`APP:lib_base/src/main/res/layout/act_nfc_recognize.xml:31,63`；`BaseRecognizeAct.kt:763-791`（NFC 读卡 → `reqSignImgByNfc`）。
   - **密码页** `PsdRecognizeAct`：类注释「账户密码填写识别人员」，标题 `actTitle="账户密码识别"`，布局 `act_psd_recognize.xml` 文案「输入用户名和密码」，输入框 hint「请输入用户名」「请输入密码」，按钮「识别人员」；`handlePsdSubmit` 校验非空 toast「请输入用户名」/「请输入密码」，调 `reqSignImgByPsd`（`system/nfc/checkPassword` 或带位置校验接口）。
     - 出处：`APP:module_base/.../recognize/act/PsdRecognizeAct.kt:13-31`；`APP_V10:.../BaseRecognizeAct.kt:547-562`；`APP:lib_base/src/main/res/layout/act_psd_recognize.xml:35-105`；`ApiService.kt:325-339`。
   - **关于「手写」**：现有 APP 的**节点签字识别方式不是手写板**。手写只出现在：识别出的人**没有历史签名图**时，提示 `<姓名>\n还没有签名,去添加?`（`R.string.go_sign`），按钮「去签字」，跳转 `SignatureAct` 用 `LinePathView` 手写保存为该人员的电子签名（布局按钮「清除」「保存」「返回」，成功 toast「添加签名成功」），之后回到识别页重新识别并用签名图。Web 全局配置把 `WT_SIGNATURE_METHOD=2` 标为「手签」，但 APP `RecognizeUtil.getRecognizeAct` 把 `"2"` 映射到 `PsdRecognizeAct`（账户密码识别）；推测为「手动输入账号密码」的旧命名，需运行确认。（另：Web 表单/作业票有独立手写组件 `VueSignature`/`VueSignaturemult`，见 §4.3，不用于流程节点签字。）
     - 出处：`APP_V10:.../BaseRecognizeAct.kt:318-324,394-399,525-531,658-675`；`APP:lib_base/src/main/res/values/strings.xml:9`（`go_sign=还没有签名,去添加?`）；`APP:module_base/src/main/java/com/welleyao/moduleBase/ui/Signature/act/SignatureAct.kt:59-110`；`APP:lib_base/src/main/res/layout/act_user_signature.xml:11-60`；`RecognizeUtil.kt:10-24`；`WEB:nodeCheckInConfig/index.vue:907`。
   - **位置校验**（仅盘点）：识别结果 `positionVerifyRes == false` 且节点开启位置校验时，`clickGetSign(true)` 显示失败文案：配置允许补拍时 `识别人员: <姓名>\n检测到当前位置未处于作业现场的指定范围内。若在区域内且信号正常，最迟 1 分钟内自动更新数据；\n若需立即完成校验，请现场拍照确认` + 按钮「去拍照」，否则第二段不带补拍提示；补拍可走 `TakePhotoAct` 再上传 `upSignPic` 重新取签字。
     - 出处：`BaseRecognizeAct.kt:498-523,714-735`；`APP:lib_base/src/main/res/values/strings.xml:21,23,25`。
7. **签字人范围校验（单签）**：
   - 识别成功拿到 `SignBackBean` 后（`signImgByIdState` 观察）：
     - 若并非「只校验人员」（`isJustCheck`）且 `isTargetSign`（传入了 `targetSigners`）：`targetSigners` 中没有该 `personId` → 结果面板显示错误「`<姓名>不在指定签字人员范围内`」（`showViewState(2, ...)`，按钮文案默认「重试」）；否则若 `signatureImageId` 为空 → `askToAddSign()`（显示 `<姓名>\n还没有签名,去添加?`，按钮「去签字」）；有签名图 → `clickGetSign()` 显示确认面板。**单签不检查该人是否等于当前登录人**（旧 `handledByIds.contains(personId)` 校验已注释标「已废弃,用节点指点的签字人范围圈定 since@5.3.106」）。
     - 若没有 `targetSigners`：不校验人员范围，识别到谁就用谁；有 `signatureImageId` 直接进入确认面板，无则先提示去添加签名。
     - 另有 `roleIds` 角色匹配校验（指定角色签字，供安全措施/其他业务），流程节点签字不走此分支（未传 `roleIds`）。
     - 出处：`APP_V10:.../BaseRecognizeAct.kt:289-407`（多签分支 `:303-316`；单签指定人员 `:346-366`；无指定 `:394-400`；角色 `:369-392`）；`BaseTkFlowAct.kt:842-847`（旧办理人校验注释）。
   - 「签的是谁」：`isSign=0` 时 `targetSigners` 是当前节点审批人列表 → 只能是审批人中的人识别成功；`isSign=1` 时只能是配置的指定签字人/部门岗位角色范围/引用表单字段值。**不能代签、不能换人签**：必须由该范围中的人用自己的脸/NFC/账号密码识别（同一台设备）；范围外的人会被上述文案拦住。若没有配置/无法解析出 `targetSigners`，则退化为任意通过识别的人可签；此时 `handledByIds` 为空还会在进入前 toast「暂未指定当前任务的办理人」并阻止（`BaseTkFlowAct.kt:539-543`）。
   - **后端办理人覆盖**：`completeTask` 在处理单条 `nodeSignRecordId`（不含逗号）时，用 `sys_face_recognition_signature_record` 查到的 `userId` 覆盖本次办理人；若签字人未关联系统账号（`userId==null`），抛错「签字人【<personName>（工号：<personJobNumber>）】尚未创建系统账号，无法作为流程办理人，请先为该人员创建账号后再办理」。多签（逗号分隔）不覆盖办理人（保持当前登录人）。
     - 出处：`PLUS:welleyao-modules/welleyao-workflow/src/main/java/com/welleyao/workflow/service/impl/ActTaskServiceImpl.java:1523-1536`（单条覆盖）、`:1580-1601`（逗号多条/单条写 `act_task_signature_photo`）。
   - **无签字兜底**：`checkNodeFaceSignature` 在 `completeTask` 校验：节点 `isNeedFaceSign=1` 且非自动办结/免登录代提交时，未带 `nodeSignRecordId` 抛「当前节点需完成人脸识别签字，未获取到有效签字记录，请重新签字后再提交」；带了但查不到记录抛「人脸识别签字记录不存在或已失效，请重新签字后再提交（记录id：<missingIds>）」；格式非法抛「人脸识别签字记录id格式不正确：<id>」。APP 侧对应兜底：`checkSignBeforeSave` 若 `needFaceSign==true` 且 `signRecordId` 空白 toast「当前节点需完成人脸签字后提交」。
     - 出处：`ActTaskServiceImpl.java:6244-6290`；`BaseTkFlowAct.kt:900-907`。
8. **识别结果面板与确认（成功/失败/取消/去签字/去拍照）**：
   - 面板三态（`layout_sign_result.xml`）：加载中「处理中..」+ ProgressBar（`:16-29`）；成功态显示头像占位、`name` 姓名、`dept` 部门+工号、按钮（`okBtn`）；失败态显示错误图+`errTx` 文案+`reAction` 按钮（默认文案「重试」，布局默认「识别失败,请重拍」/「重拍」），右上角 `dialogClose` 关闭面板。
     - 出处：`APP:lib_base/src/main/res/layout/layout_sign_result.xml:16-152`；`APP_V10:.../BaseRecognizeAct.kt:578-619`（`showViewState` 默认 `errStr="识别失败,请重试"`、`reActionStr="重试"`）。
   - 成功态 `okBtn` 文案：
     - 识别人员和签字图已就绪：`clickGetSign()` 设 `okBtn.text="确认签字"`，显示姓名/部门/工号（`:514-522`）；点「确认签字」→ 用 `signatureImageId` 调 `viewModel.getSignImgUrl(signatureImageId)`（资源接口取签字图片 URL）；成功后把 `signatureImageUrl` 写回 `SignBackBean`，单签且 `isReqFormResult==true` 时 `intent.putExtra("signBean", b); setResult(RESULT_OK,intent); finish()`；否则走 `LiveEventBus EVENT_FACE_BACK` 兼容旧版后 finish。若 `signImgUrlState` 返回空列表 toast「签字照片数量为0,请重试或者联系管理员」。
       - 出处：`BaseRecognizeAct.kt:409-451`、`:677-684`（`"确认签字"` 分支）；`ApiService.kt:263-267`。
     - 去签字：`reAction.text == "去签字"` 时启动 `SignatureAct` 传 `faceUserMsg`；若 `isMuchSign || isReqFormResult==true`，隐藏结果面板、`tempSignBean=null`，**保留在识别页**；否则 finish（旧版）。
       - 出处：`BaseRecognizeAct.kt:658-675`；`SignatureAct.kt:31-76,82-110`。
     - 去拍照（位置校验补拍）：`reAction.text == "去拍照"` 时 `openCameraForImg()` 启动 `TakePhotoAct`（requestCode 110），回调上传 `uploadFile` → `ossState` → `upSignPic` 或 `clickGetSign(false)`。
       - 出处：`BaseRecognizeAct.kt:672-674,714-735,211-269`。
   - 失败提示示例：`ApiResult.Fail` 直接 `showViewState(2, it?.error)`（`BaseRecognizeAct.kt:282-285,403-405`）；人脸拍照异常「拍照出现错误」（`FaceRecognizeAct.kt:392-395`）、压缩失败「压缩图片失败,请重试」（`:448-453`）、相机初始化异常「相机初始化异常」（`:330-332`）。
   - 取消/返回：
     - 单签：识别页顶部返回走 `onBackPressed` → 直接 `super.onBackPressed()`（无确认弹窗），返回业务表单；`onActivityResult` 在 `resultCode != RESULT_OK` 且 `isSigningInProgress && (200||300)` 时调用 `resetSignState()`（`isNeedCheckFace=true`, `isSigningInProgress=false`），可不改数据再次点「提交审批」重签。
       - 出处：`BaseRecognizeAct.kt:700-712`；`BaseTkFlowAct.kt:893-913`。
     - 识别失败/超时/取消都不会调用 `saveJob`，表单数据未保存、流程未推进。
9. **签字成功返回表单并自动保存 + 提交**：
   - `BaseTkFlowAct.onActivityResult` requestCode `200`：若当前片段气体分析超时（`isNeedCheckAir`）toast「气体分析超时,签字无效」并 `resetSignState()`；否则取 `signBean`；`isSigningInProgress=false`；`checkSignBeforeSave(b.signRecordId)` 通过后 `isSubmitting=true; saveJob(b.signRecordId)`（把签字记录 id 暂存到 `nodeSignRecordIdNow` 并保存业务表单数据）；无 signBean 则 `resetSignState()`。
     - 出处：`BaseTkFlowAct.kt:830-859`。
   - `ReqTaskTicketAct.saveJob(nodeSignRecordId)`：记录 `nodeSignRecordIdNow = nodeSignRecordId`（注释：签字节点需要存一下签字记录 id，多人签字逗号隔开），母票走 `transTaskSavedData`，单票/子票走 `saveTableData(data)`。
     - 出处：`APP:module_ticket/src/main/java/com/welleyao/ticket/ui/home/reqTicket/act/ReqTaskTicketAct.kt:1284-1292`；`ReqTicketFragment.kt:3231-3234`；`ReqTicketFragment.kt:440-447`（`saveDataState` 成功 → `runJob(d)`）。
   - `ReqTaskTicketAct.runJob(bean)`：用保存返回的 `taskId`/`paramObj` 等调 `viewModel.runSlip(BaseWorkFlowReq(... nodeSignRecordId = nodeSignRecordIdNow ...))`；`BaseWorkFlowVm.runSlip` 调 `repository.runSlip`，成功后 `_runJobState`。
     - 出处：`ReqTaskTicketAct.kt:1294-1314`；`BaseWorkFlowVm.kt:28-41`。
   - 后端 `completeTask`：验签兜底 → 按 `nodeSignRecordId` 写 `act_task_signature_photo`（单条带 `nodeSignRecordId`，`operator` 用覆盖后的办理人 userId，`taskDefKey`、`businessKey`）→ 完成 Flowable 任务、记审批意见（`completeTaskBo.message` 为空时默认「同意」）→ 返回流程推进结果。`CompleteTaskBo.nodeSignRecordId` 定义见 `PLUS:welleyao-modules/welleyao-workflow/src/main/java/com/welleyao/workflow/domain/bo/CompleteTaskBo.java:61`；表实体 `ActTaskSignaturePhoto` 字段见 `PLUS:.../domain/ActTaskSignaturePhoto.java:18-52`（`taskDefKey/processInstanceId/operator/operatorSignatureUrl/nodeSignRecordId/businessKey/remark/delFlag`）。
     - 出处：`ActTaskServiceImpl.java:1514-1601`（`checkNodeFaceSignature` `:1579`、写签字照片 `:1580-1601`、`addComment` 默认「同意」 `:1626`）。
   - 成功后：
     - 办理流程成功回调 `runJobState` → `clearRunJobTempParam()`（清 `nodeSignRecordIdNow/selectFlowId/isSubmitting`）→ `runJobOk(it.data)`；
     - `runJobOk`：单票/子票刷新当前数据并 toast「提交成功」；任务票/申请阶段调 `askToNextNode`：若下一节点办理人包含当前账号（`CompleteTaskBackBean.handleByIds` 含当前人），弹确认弹窗标题「提交成功,是否继续办理」、内容「您是下一个节点的办理人,是否去办理?」，取消 finish，确定 `intentSelf` 重新进入；否则 toast「提交成功」并 finish。
     - 出处：`BaseTkFlowAct.kt:623-645`、`:1036-1039`；`ReqTaskTicketAct.kt:1317-1375`。
   - 失败：
     - 流程提交失败 `runJobState` Fail → 释放提交锁，toast「提交失败:<error>」，停留在当前页（如 `ReqTaskTicketAct` 可滚动）；`saveDataState` 失败 → toast 接口错误。
     - 出处：`BaseTkFlowAct.kt:639-643`；`ReqTicketFragment.kt:449-452`。
     - 失败后 `isNeedCheckFace` 仍为 true（`clearRunJobTempParam` 不改它），再次点「提交审批」会重新走签字页（推测：需重新签字，签字记录未落节点）。
10. **签完之后能不能重签**：
    - 单签在识别页确认前：可点 `dialogClose` 隐藏结果面板重新识别/重拍/去签字（`BaseRecognizeAct.kt:654-656,658-675`；`SignatureAct` 可重新保存签名，多次保存会新增签字记录）；但点「确认签字」后立即回传并在 `onActivityResult` 自动 `saveJob` 提交，任务完成，**没有完成后的重签入口**。若提交失败（流程/保存失败），可再次点击「提交审批」重新签字（`isNeedCheckFace` 仍为 true；`isSigningInProgress` 已释放；推测）。
    - 多签另有整体放弃确认，见 §3.8。
11. **退回、终止、转办、暂存是否要签**：
    - **退回**：`apBtnBack` → `showSpinnerUi()` + `viewModel.getBackNodeList`；`apBtnCommit` 文案「确定退回」时直接 `viewModel.backProcess(...)`（选退回节点校验），不经过 `isNeedCheckFace`/`goSign`，无签字。
      - 出处：`BaseTkFlowAct.kt:446-455,464-481,694-717,746-763`。
    - **终止**：`apBtnStop` 二次确认「终止」→「再按一次终止」→ `viewModel.stopSlip(FinishTaskReq(...))`；开启终止审批开关时走 `startTerminateFlow` 发审批流程（后续终止审批节点的审批走 `runTerminateTask`/`stopTerminateTask` 的输入意见弹窗，不涉及签字）；不经过 `isNeedCheckFace`。无签字。
      - 出处：`BaseTkFlowAct.kt:361-441,719-744,1067-1094`。
    - **转办**：`apBtnDelegate` 选人 → `transferTask(CommPeopleBean)`（选自己 toast「不能转办给自己!」，弹「确定交予<姓名>办理?」→ `delegateTask`），不经过签字。
      - 出处：`BaseTkFlowAct.kt:103-119,136-139`；`showApprovalStub` 中转办按钮 `:225-243`（见 Q05 表）。
    - **暂存**：业务页点 `tempSave`（`R.id.tempSave`）时调用 `runJobIsAssignee(isTempSave=true)`（不是直接保存）；`BaseWorkFlowVm.getIsAssignee` 把 `isBackTempSave=true` 写回响应；`isAssigneeState` 观察到 `isBackTempSave==true` 走 `transTaskSavedData(1)`，**不显示审批条、不进入签字流程**。申请阶段的底部「暂存」按钮则是切 `showApprovalStub("1")`（`XsFireJobFrg.kt:1003-1010`），此时 `isNeedCheckFace` 仍为 false。
      - 出处：`ReqTicketFragment.kt:3063-3069`；`BaseWorkFlowVm.kt:48-60`；`BaseTkFlowAct.kt:661-662`；`XsFireJobFrg.kt:1003-1010`。
    - **不是签字节点时界面上有没有签字元素**：APP 审批条与业务表单没有签字区，只有审批意见 `suggestEdit` 和「提交审批」；只有 `needFaceSign=true` 才会在点提交后跳识别页。Web 端 `submitVerify.vue` 完全没有签字输入（见 §4.3）。
      - 出处：`BaseTkFlowAct.kt:648-676,493-571`；`APP:lib_base/src/main/res/layout/layout_approval_stub_base.xml`（Q05 已盘点，审批条只有意见/更多按钮）。

---

## 3. 多签流程（按步骤，含代码出处）

> 多签 = 节点 `isNeedFaceSign=1` 且 `isMultipleSign=1`。与单签共用取数、审批条、`onActivityResult` 后半段；区别在点击提交后走 `goSign(true,...)`（requestCode `300`）、签字页保留并累积多人、最后「签字完毕」一次回传列表。

1. **后端返回多签信息**：`isAssigneeAndIsFaceSign` 返回 `multipleSign: true`、`handledByIds`（`getCurrentTaskAssignee(taskId, isMultipleSign=true)`：先取任务候选人 `getTaskExecutors`，再查 `act_task_signature_photo`（同 `taskDefKey`+`businessKey` 且 `nodeSignRecordId` 非空）对应签字记录的人员 `personId`，把这些已签人从候选人里排除）、`handledByIdsMap`（personId+personName）、`targetSigners`（`getSignPersonIds(taskId)` 范围）。
   - 出处：`PLUS:.../ActTaskController.java:151-186`；`ActTaskServiceImpl.java:6326-6385`（排除逻辑 `:6330-6356`）；`:9258-9345`（`getTaskExecutors`）；`:9442-9541`（`getSignPersonIds`）。
   - 注：`getCurrentTaskAssignee` 对 `personIds` 先按候选人 userId 转 personId、后又调用 `queryByUserIdCommon(personIds)`，存在 personId/userId 混用，若为空会回退返回 `taskCandidateUsers`；这会影响 `handledByIds` 在真实场景的取值（推测，需接口抓包或运行验证）。
2. **进入审批条**：`isAssigneeState` 观察到 `needFaceSign=true` 同样设置 `isNeedCheckFace=true`、`handledByIds`、`tempTargetSigners`（`BaseTkFlowAct.kt:648-688`）。`handledByIds` 为空时只 toast「暂未指定当前任务的办理人」不阻断显示；进入提交后多签分支**不检查** `handledByIds` 是否为空（空的检查只在单签分支 `:539-543`；多签 `handledByIdsMap` 检查被注释 `:527-537`）。
3. **点「提交审批」**：`isNeedCheckFace` 为真 → `showSelectFlow` 选分支（若有）→ `currIsAssigneeBankBean.multipleSign == true` → `goSign(true, tempTargetSigners, businessType="1", fieldName=currTaskName)`；`goSign` 加 `isMuchSign=true`，`startActivityForResult(intent,300)`。启动失败 toast「签字页面打开失败,请重试」并恢复状态。
   - 出处：`BaseTkFlowAct.kt:504-557,789-818`。
4. **多签签字页外观**：`BaseRecognizeAct.showMuchSignUI()` 读取 `targetSigners`，设置 `isTargetSign`；`isMuchSign || isTargetSign` 时显示公共多签布局 `layout_much_sign.xml`（`<include android:id="@+id/muchSignLay">`，位于三个 `act_*_recognize.xml` 中）。文案按组合变化：
   - 多签 + 无指定范围（`isMuchSign=true, isTargetSign=false`）：`tips` 保持布局默认「该任务可多人签字(最多10人)」；`muchSignYes` 显示；目标人员区隐藏；`查看所有可签字人员` 隐藏；`签字完毕` 按钮初始隐藏（`showMuchTx` 首次签字后显示）。
   - 多签 + 指定范围（两者都真）：`tips="该任务只能由以下多人签字"`；`targetPersonsLay` 显示 `personsTx`：人数 > 10 时显示前 10 人姓名（逗号连接）并显示「查看所有可签字人员」，否则显示全部且隐藏该按钮；点击「查看所有可签字人员」/「收起人员列表」切换（`:635-652`）；`muchSignYes` 显示。
   - 单签 + 指定范围（`isTargetSign=true` 但非多签）：`tips="该任务只能由以下人员签字"`；隐藏 `muchSignYes`；显示目标人员区（此分支也会显示「签字完毕」按钮但单签不会用它返回列表，单签结果走 `signBean`；推测为复用布局的现状）。
   - 出处：`APP_V10:.../BaseRecognizeAct.kt:454-496`；`APP:lib_base/src/main/res/layout/layout_much_sign.xml:18-108`（`:24` 默认提示、`:38` 默认「已签人员 0」、`:56`「签字完毕」、`:77`「签字人员」、`:91`「查看所有可签字人员」）。
5. **同一台手机轮流签（依次识别多个人）**：
   - 页面不因识别人成功而关闭（仅 `isMuchSign` 为真时）：`signImgUrlState` 成功取到图片 URL 后，把该 `SignBackBean` 加入 `muchSignList`，调用 `showMuchTx()`，隐藏结果面板（`signResult.root.goneVisible()`）。
     - 出处：`BaseRecognizeAct.kt:409-451`（多签分支 `:420-423`）。
   - 每个候选人在同一设备上再次进行人脸识别/NFC/密码识别。识别成功后按以下规则校验（在 `signImgByIdState`）：
     - 多签 + 指定范围：`targetSigners` 不含该 `personId` → 错误「`<姓名>不在指定签字人员范围内`」；已存在于 `muchSignList` → 错误「`<姓名>已经签过了`」；`signatureImageId` 为空 → `askToAddSign()`「`<姓名>\n还没有签名,去添加?`」+ 按钮「去签字」进入手写签名页，否则 `clickGetSign()` 显示确认面板。
     - 多签 + 无指定范围：仅检查重复「`<姓名>已经签过了`」；无签名图同样先去添加签名；不限制必须是审批人/指定人。
     - 出处：`BaseRecognizeAct.kt:289-367`；`strings.xml:9`。
   - 每加一人 `showMuchTx()`：显示「签字完毕」按钮；把 `muchSignYes.text` 设为 `"(已签人员 N): 张三,李四,..."`；若 `muchSignList.size == 10`：toast「已添加10个签字人员」，隐藏结果面板，并回调 `onMuchSignReachedMax()`（`FaceRecognizeAct` 覆盖为 `isCanTakePhoto=false`，即满 10 人后禁止继续拍照；NFC/密码页未覆盖该钩子，是否还能继续签未在代码中拦截——**现状/推测**，需运行确认）。
     - 出处：`APP_V10:.../BaseRecognizeAct.kt:533-545`；`FaceRecognizeAct.kt:135-137,374-387`；`NfcRecognizeAct.kt:14-60`、`PsdRecognizeAct.kt:13-31`（无覆盖）。`layout_much_sign.xml:24` 文案「最多10人」。
   - 签字人列表显示（签字过程中）：只显示已签人员名单（`muchSignYes`）与目标范围名单（`personsTx`，最多显示前 10 个姓名，可展开全部）；**不显示签字时间**，也**没有每人的「未签」独立列表**（仅目标范围名单，且不区分已签/未签）。签字时间与签字图在提交后的审批进度记录里展示（见 §4）。
     - 出处：`BaseRecognizeAct.kt:454-496,533-545,635-652`；`layout_much_sign.xml:32-108`。
   - 轮换没有每人独立「清除/重签」入口；只有右上角关闭结果面板、返回放弃整批。
6. **凑齐/签齐规则与数量从哪里来**：
   - 客户端：
     - 必须至少 1 人：点「签字完毕」时 `muchSignList.isNotEmpty()` 校验，否则 toast「还未添加签字人员」。
     - 最多 10 人：文案硬编码「该任务可多人签字(最多10人)」（`layout_much_sign.xml:24`）；`showMuchTx` 在 `size==10` 时 toast「已添加10个签字人员」并隐藏结果面板，人脸页禁止再拍照（`BaseRecognizeAct.kt:539-543`；`FaceRecognizeAct.kt:135-137`）；无后端/配置项控制数量。
     - 指定范围时：只校验每个签字人在 `targetSigners` 且不重复；**没有「所有 targetSigners 必须都签完」的检查**（遍历代码仅 `BaseRecognizeAct.kt:303-316,328-343,346-366,454-496,622-652`；全文未出现 targetSigners 人数比对）。
   - 后端：
     - 不校验人数和签齐：`completeTask` 只在 `checkNodeFaceSignature` 校验提供的 `nodeSignRecordId` 列表每个记录真实存在（`parseSignRecordIds` 逗号拆分，查 `sys_face_recognition_signature_record` 数量一致），没有读取 `getSignPersonIds`/`targetSigners` 做覆盖比对。
     - `isMultipleSign` 的注释写明「需要签完再提交」（`IsAssigneeBankBean.kt:14`），但实现方式是**同一办理人在一次提交里收集多人签字后一起提交**，而不是分次落库后判断凑齐；`act_task_signature_photo` 只在 `completeTask` 时写入，所以没有「部分人已签」的节点级持久状态。
     - `getCurrentTaskAssignee(taskId, isMulti)` 的「排除已签字人员」逻辑依赖 `act_task_signature_photo`+签字记录（`ActTaskServiceImpl.java:6330-6356`），用于同节点多实例/已有签字时的候选人过滤；对单任务多签，已收集的签字尚未提交，不会出现在该表里。
     - 结论：**现有实现只要求至少 1 人、最多 10 人（UI 约束）、范围内不重复；不够数（未全部签完）也能点「签字完毕」提交**。若业务要求「所有指定人都签完」，现有代码未见强制（推测业务上靠操作人自觉点完名单）。
   - 与契约差异：契约 v2.3 指定多签要求范围内全签完（>10 至少一笔）见 §1.2；demo 当前按契约实现（`workflowSigning.ts:87-105`）。
7. **点「签字完毕」提交**：
   - `BaseRecognizeAct.onClick` 的 `R.id.muchOkBtn`：`muchSignList` 非空 → `Intent` 放 `ArrayList<SignBackBean>("list")`，`setResult(RESULT_OK,i)`、`finish()`；为空 toast「还未添加签字人员」。
     - 出处：`BaseRecognizeAct.kt:624-633`。
   - `BaseTkFlowAct.onActivityResult` requestCode `300`：气体分析超时检查（「气体分析超时,签字无效」+重置）；取 `data.getParcelableArrayListExtra<SignBackBean>("list")`；为空则 `resetSignState()`；否则把每人的 `signRecordId` 用逗号 `joinToString(",")` 得 `signIds`；`isSigningInProgress=false`；`checkSignBeforeSave(signIds)` 通过后 `isSubmitting=true; saveJob(signIds)`。
     - 出处：`BaseTkFlowAct.kt:861-889`。
   - `saveJob(signIds)` → `nodeSignRecordIdNow = signIds` → `saveTableData` → `saveDataState` → `runJob` → `runSlip(nodeSignRecordId=signIds)`；后端 `completeTask` 收到含逗号的 `nodeSignRecordId`：**不覆盖办理人**（`1523` 只在单条时执行），按逗号拆分为每条记录写一条 `act_task_signature_photo`（`taskDefKey`、`businessKey`、`operator=当前登录 userId`、`nodeSignRecordId=单个记录 ID`）。
     - 出处：`ReqTaskTicketAct.kt:1284-1314`；`ReqTicketFragment.kt:440-447,3231-3234`；`ActTaskServiceImpl.java:1523-1536,1580-1591`。
   - 成功返回与提示同单签 §2.9（`提交成功` / `提交成功,是否继续办理` / `您是下一个节点的办理人,是否去办理?`）；失败「提交失败:<error>」，停留在页面。多签失败后若要重试需重新走签字页收集签字（签字未落节点，`isNeedCheckFace` 仍为 true；推测）。
8. **部分人签了之后退出，再进来时是否保留；撤销**：
   - 签字页顶部返回（`onBackPressed`）：若 `isMuchSign` 且 `muchSignList.size > 0`，弹确认弹窗 `showMakeSureDialog("提示", "确定不保存签字?")`，确定后 `finish()` 丢弃全部已收集签字；为空则 `super.onBackPressed()` 直接返回。单签返回直接 finish，无确认。
     - 出处：`BaseRecognizeAct.kt:700-712`。
   - `muchSignList` 是 Activity 内的 `lazy` 内存列表（`:72-74`），退出即销毁；`onActivityResult` 的取消/非 OK 分支只 `resetSignState()`（`BaseTkFlowAct.kt:893-896`），没有把已签人员写回任务或本地存储。**结论：部分人签了退出后再进来，已签列表不保留，需要从头重新收集**。识别时后端可能已产生 `sys_face_recognition_signature_record` 历史记录（人脸/NFC/密码识别保存的），但未关联到任务节点（`act_task_signature_photo` 只在 completeTask 写入）；再次识别会重新生成签字记录（推测：签到记录表保存每次识别，旧记录不会被复用）。
   - 撤销某个人：签字页没有删除已签人员的入口；只有「确定不保存签字?」整体放弃。提交后现有流程模块无撤销节点签字业务接口（后台存在通用 `ActTaskSignaturePhotoController` 的删改接口，权限 `workflow:taskSignaturePhoto:*`，未见流程界面调用；推测为管理数据维护用）。
     - 出处：`APP_V10:.../BaseRecognizeAct.kt:454-545,624-652,700-712`；`PLUS:.../controller/ActTaskSignaturePhotoController.java:34-104`。
9. **`targetSigners` 与 `handledByIds` 在多签中的作用**：
   - `targetSigners`（由 `getSignPersonIds` 解析）：节点指定签字人员范围（`isSign=1` 时的配置人员/部门/岗位/角色/引用表单字段，`isSign=0` 时为当前节点审批人）。APP 把它通过 Intent 传给签字页，签字页用 `isTargetSign` 控制提示文案、目标名单展示、以及识别后人员必须在范围内；同时用于已签去重。`targetSigners` 为空时多签不限制签字人范围（仍去重、最多 10 人）。
     - 出处：`BaseTkFlowAct.kt:673-675,802-804,515-518,544-548`；`BaseRecognizeAct.kt:455-460,304-316,328-343`；后端 `ActTaskController.java:169-184`、`ActTaskServiceImpl.java:9442-9541`。
   - `handledByIds`（由 `getCurrentTaskAssignee` 解析）：当前节点的办理人（候选人）personId 列表，多签时排除已签字人员；APP 仅用于单签的「有没有办理人」门禁与 `handledByIdsMap`（多签人员姓名映射，相关检查/使用代码已被注释），不用于限制多签签字人（限制由 `targetSigners` 做）。`handledByIdsMap` 字段存在但多签请求里没有使用（`BaseTkFlowAct.kt:527-537` 注释）。
     - 出处：`ActTaskController.java:151-167`；`ActTaskServiceImpl.java:6326-6385`；`BaseTkFlowAct.kt:87,527-537,539-543,657-675`。
10. **多签与「节点转流方式按比例通过」的关系**：
    - 设计器里是两个独立配置区：签字区 `name="sign"`（是否需要签字 / 是否需要多签 / 签字人员类型）与「节点流转方式」`name="countersign"`（`multiInstanceType`：`任意一人审批通过` / `指定比例人数审批通过`，比例 `completionConditionSimple` 1–100%，并显示预估通过人数）。
      - 出处：`WEB:src/bpmnhdt/panel/TaskPanel.vue:260-373`（签字区）与 `:386-411`（流转方式，`completionConditionSimple` 见 `:394-410`）。
    - 后端与 APP 区分：`isMultipleSign` 是节点属性（是否多人签字）；`isCounterSign` 来自 Flowable 多实例（`loopCharacteristics`），`counterSignFactor` 来自 `completionCondition`（通过百分比）。审批进度/流程记录里：`isCounterSign=="1"` 显示「需要<N>的人审批通过」（会签/比例），否则 `isMultipleSign=="1"` 显示「需要多人签字」；会签未完成时按多实例剩余任务判断。
      - 出处：`ActTaskServiceImpl.java:5033-5058`、`:5097-5108`、`:3497-3545`、`:4357-4368`；APP `APP:module_ticket/src/main/java/com/welleyao/ticket/ui/home/reqTicket/adapter/TkApprovalAdapter.kt:235-260`、`:369`；`APP:module_ticket/src/main/java/com/welleyao/ticket/ui/working/process/adapter/JobRecordsAdapter.kt:109-117,194`。
    - **关系结论**：多签（`isMultipleSign`）是「一次审批任务办理里在同一设备上收集多人签字，然后一起提交」，**不是**按比例通过；按比例通过（会签/多实例）是「每个审批人各有任务、各自办理，达到配置比例即节点完成」；两者可同时配置但逻辑独立，互不换算。（推测：若同一节点同时配置，每个会签实例的办理人各自触发一次签字流程，按各自任务收集签字；现有代码没有把比例与签字人数关联。）
11. **多签失败/取消/重置细节**：识别/校验错误文案与单签一致（范围外「`<姓名>不在指定签字人员范围内`」、重复「`<姓名>已经签过了`」、空签「还未添加签字人员」、签名图为 0「签字照片数量为0,请重试或者联系管理员」、最多 10「已添加10个签字人员」）；`onBackPressed` 确认文案「确定不保存签字?」（弹窗标题「提示」）。`onActivityResult` 非 OK 时重置签字状态允许重来。`resetSignState()` 把 `isNeedCheckFace` 置回 true。
    - 出处：`BaseRecognizeAct.kt:303-343,443,533-545,624-633,700-712`；`BaseTkFlowAct.kt:893-913`。

---

## 4. 签字的展示

### 4.1 APP 签字页（进行中）

- 布局/文案（见 §3.4）：多签提示「该任务可多人签字(最多10人)」/「该任务只能由以下多人签字」/「该任务只能由以下人员签字」；已签名单「(已签人员 N): 姓名1,姓名2…」；目标名单（>10 折叠，按钮「查看所有可签字人员」/「收起人员列表」）；「签字完毕」按钮；结果面板三态「处理中..」/姓名+部门工号+「确认签字」/错误+「重试」「重拍」「去签字」「去拍照」；返回确认「确定不保存签字?」。
- 出处：`APP:lib_base/src/main/res/layout/layout_much_sign.xml:18-108`；`APP:lib_base/src/main/res/layout/layout_sign_result.xml:16-152`；`BaseRecognizeAct.kt:455-496,500-545,578-619,622-712`。

### 4.2 APP 提交后：审批进度 / 流程记录 / 详情

- 普通签字节点（`isCounterSign != "1" && isMultipleSign != "1"`）：
  - `TkApprovalAdapter` 绑定 `holder.v.allowSignImg.load(item.taskSignature)`，即只展示**节点级最新一张签字图片**（布局 `APP:module_ticket/src/main/res/layout/item_job_records.xml` 的 `allowSignImg`）配合办理人/时间/意见；`item.taskSignature` 来自后端 `ActTaskServiceImpl` 传 `taskSignature`（见下）。
  - 出处：`APP:module_ticket/src/main/java/com/welleyao/ticket/ui/home/reqTicket/adapter/TkApprovalAdapter.kt:167`（另有状态/办理人展示 `:120-166`）；`TkApprovalBean.kt:17`。
- 多签/会签节点（`isCounterSign=="1" || isMultipleSign=="1"`，`TkApprovalAdapter` 使用 TYPE_TXT_COUNTER 类型）：
  - 未完成时标题区显示：会签 →「需要<N>的人审批通过」，多签 →「需要多人签字」；待签字人员列表（`signImgNoList` 非空）显示 `xxx, yyy(待签字)`（`TkApprovalBean.muchSignWaitStr`）；已完成（`signImgYesList` 非空）用 `JobCounterSignAdapter` 逐人显示：
    - 人员文案 `"${personName}(已完成)"`、右侧 `signTime`、下方意见（空时默认「同意」）、签字图片 `personSignUrl`（布局 `item_countersign_ok.xml` 含 `allowSignImg` 80×30、`allow_time` 等）。
  - 出处：`TkApprovalAdapter.kt:235-314,369`；`APP:module_ticket/src/main/java/com/welleyao/ticket/ui/home/reqTicket/bean/TkApprovalBean.kt:25-55`；`APP:module_ticket/src/main/java/com/welleyao/ticket/ui/working/process/adapter/JobCounterSignAdapter.kt:13-31`；`APP:module_ticket/src/main/res/layout/item_countersign_ok.xml:10-126`。
  - **注意**：后端 `getFormNode`/`getAllFormNode` 组装 `signImgYesList = queryCounterSignBeans(...)`（已有签字，超过 10 条截前 10），同时把 `signImgNoList` 固定设为 `new ArrayList<>()`（空）；因此当前上述「待签字」名单在由该接口返回的数据里恒为空，APP 实际只能显示已签人员；会签节点另有 `counterSignNoList` 用于「待确认」名单（`TkApprovalBean.counterSignWaitStr6`）。
    - 出处：`PLUS:.../ActTaskServiceImpl.java:4352-4368`、`:5046-5058`、`:5097-5108`；`TkApprovalBean.kt:44-55`。
- 流程节点页（APP 旧「流程节点」时间线 `ProgressNodeAdapter`）：只显示节点名、完成时间、办理人、意见、状态名，**不显示签字**。
  - 出处：`APP:app/src/main/java/com/welleyao/workticket/ui/ticket/working/process/adpter/ProgressNodeAdapter.kt:11-31`；`APP:lib_base/src/main/res/layout/item_progress_node.xml`（Q05 已盘点）。
- 作业概览/记录（`JobRecordsAdapter`）：与 `TkApprovalAdapter` 类似：普通节点显示 `taskSignature`；多签/会签节点显示「需要多人签字」/「需要N的人审批通过」和 `signImgYesList`/`counterSignYesList` 适配器；`signImgNoList` 显示待签字文案（同样受后端 `signImgNoList` 为空影响）。
  - 出处：`APP:module_ticket/src/main/java/com/welleyao/ticket/ui/working/process/adapter/JobRecordsAdapter.kt:43-180,194`。
- 后端数据来源：
  - `queryTaskSignatureUrlByTaskDefKeyAndBusinessKey(taskDefKey,businessKey)`：按 `act_task_signature_photo` 同 `taskDefKey`+`businessKey` 按创建时间倒序取最新一条，优先 `nodeSignRecordId` → `sys_face_recognition_signature_record.signatureImageUrl`，空则用 `operatorSignatureUrl` 查 OSS；`queryTaskSignatureUrlListByTaskDefKeyAndBusinessKey` 返回所有 `nodeSignRecordId` 对应签图 URL 列表。`ActTaskServiceImpl.setTaskSignature` 把单张 URL 与列表写入 `FlowElementDTO.taskSignature/taskSignatureList`。
    - 出处：`PLUS:.../service/impl/ActTaskSignaturePhotoServiceImpl.java:97-109`（新增）、`:145-171`、`:174-195`；`ActTaskServiceImpl.java:7117-7120`。
  - 多签已完成人员明细：`queryCounterSignBeans(businessKey,taskDefKey)` 查同节点 `act_task_signature_photo`（`nodeSignRecordId` 非空）→ 签字记录 → OSS 图片 URL，输出 `CounterSignBean{personName, personSignUrl, signTime, ...}`；组装到 `FlowElementDTO.signImgYesList`（`getFormNode`/`getAllFormNode` 截取前 10 条）。会签节点在流程进度聚合里还会匹配办理人 userId 与签字记录取 `personSignUrl`。
    - 出处：`ActTaskServiceImpl.java:2755-2807`、`:4357-4368`、`:5290-5360`、`:7098-7120`。
  - 打印用会签数据：`getCurrentCounterSignNodeInfo`（注释：供打印等只需会签数据的场景使用）只取会签节点已完成实例，按 `taskDefKey` 批量回填 `personName/personSignUrl`（`fillCounterSignSignature`）；按人匹配不到时回落到节点级 `queryTaskSignatureUrlByTaskDefKeyAndBusinessKey`（注释：否则打印签字位会错位，实测相当比例的签字照片没有 `node_sign_record_id`）。
    - 出处：`ActTaskServiceImpl.java:5673-5687`、`:5775-5790`、`:5806-5866`。
  - 打印模板本体未在本仓库 Web 端检索到使用签字列表的页面（推测打印模板在后端/服务端生成，Web 端仅能看到进度/详情缩略图）。

### 4.3 Web 端

- **审批弹窗没有节点签字**：`WEB:src/components/Process/submitVerify.vue` 的模板只有消息提醒、附件、抄送、终止原因、审批意见和按钮（提交/委托/转办/加签/减签/终止/撤回/退回/取消），`completeTaskAfterConfirm` 只调 `getisAssignee(form.taskId)`（注意是 `/workflow/task/isAssignee/{taskId}`，不是 `isAssigneeAndIsFaceSign`）后保存业务数据并调 `completeTaskFun(buildCompleteTaskParams(...))`；脚本里没有 `isNeedFaceSign`、`nodeSignRecordId`、`signature`、`签字/签名` 相关逻辑。全仓库除设计器 `bpmnhdt` 与节点签到配置页外未检索到 `isNeedFaceSign`/`nodeSignRecordId`/`isAssigneeAndIsFaceSign` 使用。
  - 出处：`WEB:src/components/Process/submitVerify.vue:1-68`（模板）、`:358-460`（脚本流程）；`WEB:src/api/hazardrectification/hazardTreatment/index.ts:49-52`（`getisAssignee` 调 `/workflow/task/isAssignee/`）。
- **Web 审批进度/详情里的签字展示**：作业票审批/详情时间线里显示节点级 `activity.taskSignature` / `comitem.taskSignature` 缩略图（`w-[100px] h-[34px]`，点击预览），旁边是办理人和「（待审批）」/通过意见；作业过程弹窗显示 `item.taskSignature`（`w-[80px] h-[30px]`）。未检索到 Web 端消费 `signImgYesList` 的多签人员列表界面。
  - 出处：`WEB:src/views/jobslipthree/workReserve/components/approval/index.vue:3313-3360`；`WEB:src/views/jobslipthree/worktmanagement/components/processDialog/index.vue:121-135`；`WEB:src/views/jobslipthree/worktmanagement/components/details/details.vue:2173-2208`（以及 workReserve/details、workTemplate/details、jobsliptwo 等同类模板）。
- **Web 表单里的签字（非流程节点签字）**：
  - `CredentialSignature`：身份验证签名组件（弹窗标题「身份验证签名」，账号/密码输入，按钮「确认」「取消」；调 `checkPasswordPc` → `/system/nfc/checkPasswordPc` 返回 `signRecordId/signatureImageUrl`）；单签按钮「点击签名」/已签显示图片+「重新签名」；多签（`maxSignatures>1`）显示多张图+「签名(1)」/「+ 添加签名」/每张「清除」；回显通过 `listByRecordIds`；用于作业票表单签字字段 `fieldType == '8'` 和 JSA 分析/交底/告知签字（如 `workReserve/components/approval/index.vue:2904,3037,3071,3110,3202`、`create/index.vue:1098,1159...`）。
    - 出处：`WEB:src/components/CredentialSignature/index.vue:1-185`；`WEB:src/api/system/nfc/index.ts:7-33`；`PLUS:.../controller/system/NFCRecognitionController.java:140-146`（`checkPasswordPc`）。
  - `VueSignature` / `VueSignaturemult`：手写签名板组件（`vue3-signature`，`Vue3Signature` 画布；弹窗标题「签名板」，按钮「保存」「清空」「撤销」；保存时把 PNG 上传 `/resource/oss/upload` 后调 `/system/signature/signOnWeb` 换 `signRecordId`（`needRecordId`）或直接用 ossId；单签显示「暂无签名」+「签名」/「重新签名」+「删除」，多签最多 `maxSignatures` 张并支持清除）；用于 JSA/作业票模板表单（如 `jobslipthree/workReserve/components/updateJsa.vue`、`jobslipthree/jsaTemplate` 等），**未用于通用流程审批弹窗**。
    - 出处：`WEB:src/components/VueSignature/index.vue:71,113-165,200-235`；`WEB:src/components/VueSignaturemult/index.vue:123-200`；`WEB:src/api/system/oss/index.ts:51-58`；`DEMO` 无关。
- **后端识别开关**：Web 配置页「签字方式配置」`WT_SIGNATURE_METHOD`（4 选项）是全局配置；后端 `FaceRecognitionController` 的 `getSignatureWithNeedPositionVerify` 等只在该参数空/0/3 放行，`NFCRecognitionController` 的 NFC 与 `checkPassword*` 只在空/1/3（密码接口无开关校验？`checkPassword` 未见 `checkFaceSignatureEnabled/checkCardSignatureEnabled` 调用，需注意）运行。此处仅盘点，不移植。
  - 出处：`WEB:src/views/jobslipthree/nodeCheckInConfig/index.vue:902-911`；`PLUS:.../controller/system/FaceRecognitionController.java:104-128`；`PLUS:.../controller/system/NFCRecognitionController.java:75-105,116-146`。

### 4.4 demo 现状（对照基线）

- `SignaturePad.tsx`：自有 canvas（520×140，pointer 事件，`touchAction:'none'`），无外部依赖；底部左侧状态文案「已签字」/「请在此处手写签字」，右侧按钮「清除」；支持外部 `value`（PNG dataURL）回显，`clear` 清空并 `onChange(null)`，笔迹结束 `onChange(dataURL)`。
  - 出处：`DEMO:src/pages/lowcode-engine/shared/workflow/SignaturePad.tsx:9-15,24-228`（重点 `:17-18,185-227`、`:180-183` 清除）。
- `ApprovalConfirm.tsx`：审批确认弹窗（标题「审批确认」，按钮「取消」/「确认」，loading 文案「处理中…」），内容依次为必填审批意见（预填默认意见）、附件、抄送、需要签字时的签字区：
  - 需求 `sign.required` 才显示签字区；`scope==='any'` 为「不限签字」：每个签字块有「签字人姓名」输入（默认当前用户姓名，`UnlimitedSignatureBlock.name` 只存在弹窗本地不存储）+ 手写板；`multiple` 时显示删除（至少保留一块）和「添加签字」按钮；`multiple=false` 只有一块。所有不限签字块的签名写入 `{ userId: currentUserId, image }`。
  - `scope==='designated'`：`signers` 解析结果（来自 `ApprovalForm.signers`）：若 ≤1 人显示一个蓝色姓名 `Tag`（无签人显示「暂无可用签字人」）；若多人显示「签字人」下拉可选择，`multiple=false` 切换人清空签名；下方一个 `SignaturePad`；`multiple` 时显示「已签 x / y 人」以及未齐时追加「，需全部签完才能确定」；范围 >10 人（且多签）显示提示「签字范围超过 10 人，至少一人签字即可」。
  - 校验：`validateSignatures`（`engine/rules/workflowSigning.ts`）统一失败文案「请完成签字」；未满足时底部显示错误并禁用「确认」按钮；提交中禁用；服务端 `approveTask` 返回 `VALIDATION` 含「请完成签字」时定位到签字错误。
  - 每次打开/切换 taskId/节点时 `useEffect` 重置全部签字状态（签名为空、单块）；取消弹窗/关闭后已签不保留。
  - 出处：`DEMO:src/pages/lowcode-engine/shared/workflow/ApprovalConfirm.tsx:39-168,194-269,271-632`；`DEMO:src/pages/lowcode-engine/engine/rules/workflowSigning.ts:25-105`；`DEMO:src/pages/lowcode-engine/engine/service/workflow.ts:259-286,1361-1371,2478,1509`。
- `AppApprovalForm.tsx`：只负责 APP 审批表单（按当前节点字段权限渲染 `FormRenderer`、分组可折叠 `Collapse`、独立字段 `Card`），**不包含任何签字界面/签字状态**；APP 审批页的签字入口在共享 `ApprovalActionDialogs` → `ApprovalConfirm`（APP 审批页使用 `useApprovalTask(terminal:'app')` + `ApprovalActionDialogs`，传入手机外框容器 `getPhoneContainer`）。
  - 出处：`DEMO:src/pages/lowcode-engine/runtime/app/AppApprovalForm.tsx:57-139`；`DEMO:src/pages/lowcode-engine/runtime/app/AppApprovalPage.tsx:25-26,113-116,488`。
- 展示：
  - Web/APP 流转记录表格 `FlowRecordTable`：行可展开时显示「附件」和「签字」两区，签字区仅渲染 `<img src={signature.image} alt="签字" height=52>` 缩略图（带边框），不显示签字人姓名/时间。
  - APP 审批进度 `AppProgressPage`：流程节点卡片（`step.signatures`）和流转记录卡片（`row.signatures`）都显示「签字」+ 缩略图（高 40、最大宽 120），点击打开外框内全屏预览（`aria-label="签字预览"`，关闭按钮）；同样不显示签字人姓名/时间。
  - 出处：`DEMO:src/pages/lowcode-engine/shared/workflow/FlowRecordTable.tsx:232-294`；`DEMO:src/pages/lowcode-engine/shared/workflow/progress.ts:153-159,177-189,257-259`；`DEMO:src/pages/lowcode-engine/runtime/app/AppProgressPage.tsx:279-320,740-782,937-976`；`DEMO:src/pages/lowcode-engine/runtime/app/appWorkflow.ts:345-375`。
- 配置端 demo（`ApprovalNodePanel`）：「签字人员」区有「需要签字」开关；开启后显示「签字方式」单选（不限签字/指定签字；tooltip「不限签字：不限制签字人；指定签字：签字人须在范围内。」）与「单签/多签」（tooltip「单签：一笔签名即可；多签：不限签字时可以签多笔，指定签字时范围内的人都要签。」）；指定签字显示四维度 `AssigneeRulesEditor`（只能指定/引用表单字段能力与现有 Web 相同）；节点转流方式在同一面板下方独立区。
  - 出处：`DEMO:src/pages/lowcode-engine/workbench/workflow/ApprovalNodePanel.tsx:192-281`（签字区）、`:285-335`（节点转流方式）；`DEMO:src/pages/lowcode-engine/workbench/workflow/AssigneeRulesEditor.tsx:37-40`。

---

## 5. 差异与建议表

> 现有 = `E:\HSE\welleyao-hse-app` / `welleyao-hse-plus` / `welleyao-hse-web` 的现状；demo = 当前 `lowcode-R6` 基线。建议以「浏览器内可演示、不引入真实人脸/NFC/定位/后端」为前提。

| # | 交互点 | 现有系统怎么做（出处） | demo 现在怎么做（出处） | 建议 demo 怎么做 |
|---|---|---|---|---|
| 1 | 配置项：是否需要签字 | `isNeedFaceSign` 开关；打开后出现多签/签字人员类型（`WEB:TaskPanel.vue:260-308`） | `sign.required` 开关；打开后显示 scope/multiple（`DEMO:ApprovalNodePanel.tsx:192-281`） | 保持契约 `sign.required`；节点面板「需要签字」与现有文案一致；可把字段说明改为「是否需要签字」（现有字段名 Face 只是历史命名） |
| 2 | 配置项：签字方式（不限/指定） | 没有「不限签字」；`isSign=1` 指定签字人员、`isSign=0` 与审批人员一致（`WEB:TaskPanel.vue:293-308`；`PLUS:ActTaskServiceImpl.java:9469-9481`） | `scope: 'any' \| 'designated'`，`designated` 配 `signers`（四维度）；`any` 不校验人员（`DEMO:ApprovalNodePanel.tsx:224-256`；`workflowSigning.ts:83-100`） | 保留契约的「不限签字 / 指定签字」二选一（用户 2026-12-17 配置要求）；在「指定签字」中增加一个快捷操作「带入当前审批人员（等同现有『与审批人员一致』）」或明确由用户选择；不要把旧 `isSign=0` 直接当 `any`（见 §6 Q1） |
| 3 | 配置项：签字人员四维度/引用表单字段 | 人员/部门/岗位/角色可按 `signUsers`、`signGroups`、扩展元素 `extSign*` 配置；人员/部门可引用表单字段 `formquotsignpersonList/deptList`；校验 `isNeedFaceSign=1 && isSign=1` 必填（`WEB:TaskPanel.vue:309-369,1139-1242,1945-1950`；`WEB:index.vue:657-681`） | `sign.signers` 四个维度 `AssigneeSpec`，`AssigneeRulesEditor` 中人员/部门可指定或引用表单字段，岗位/角色只可指定；发布校验「节点「xxx」为需要签字的节点，请指定签字人员」（`DEMO:AssigneeRulesEditor.tsx:37-40`；`workflowValidate.ts:696-716`） | 维持现有四维度规则；校验文案与现有一致；是否支持「部门签字人员配置」不纳入（现有作业票专用，契约无对应，见 §6 Q10） |
| 4 | 配置项：签字方式（识别手段） | 全局 `WT_SIGNATURE_METHOD`：0 人脸 / 1 定位卡 / 2 手签（APP 落到账号密码页）/ 3 混合；不是节点配置，Web 全局设置页配置（`WEB:nodeCheckInConfig/index.vue:902-911`；`APP:RecognizeUtil.kt:10-24`） | 无配置项，只有手写板；`SignaturePad` canvas 自绘（`DEMO:SignaturePad.tsx`） | 增加「签字方式」选择 + 手写板模拟（建议方案，见下）：签字步骤先选/展示「手写（默认）/ 模拟人脸 / 模拟定位卡 / 账号密码」，点「模拟识别」后展示识别成功卡片（姓名/部门/岗位）再进入手写板或直接确认；不写入契约（仅交互演示），如需配置端可配再议（见 §6 Q4） |
| 5 | 触发时机与载体 | 点业务表单审批按钮 → 取 `getIsAssignee` → 显示底部审批条；点「提交审批」→（可选选流程分支）→ 跳转独立全屏识别页签字 → 返回自动保存并提交；不签时不显示签字界面；不在进页面时签（`APP:ReqTicketFragment.kt:3094-3098`；`BaseTkFlowAct.kt:493-557,789-828,830-859`） | 点主按钮「审批」→ 打开「审批确认」弹窗（意见/附件/抄送与签字区同屏）→ 点「确认」时提交；签字在确认弹窗内，不独立成步（`DEMO:ApprovalConfirm.tsx`；`ApprovalModal.tsx:60-70`；`ApprovalActionDialogs.tsx`） | 保留现有 Web/APP 统一的「审批确认」弹窗结构（符合用户 2026-12-16 流程图/现有 Web 交互优先），但在弹窗内把签字做成清晰步骤块：审批意见/附件/抄送 → 需要签字时显示签字区（签字方式 + 签字人列表 + 手写板）→ 点「确认」提交。不要在打开审批弹窗时自动弹签字页；取消审批弹窗/取消签字不提交；意见/附件在签字前保留（见 §6 Q9） |
| 6 | 单签：识别与确认 | 独立识别页（人脸/ NFC/ 密码），显示「人员识别」等标题；识别成功结果面板显示姓名/部门/工号，按钮「确认签字」；无历史签名时提示「还没有签名,去添加?」→「去签字」进入手写签名页（`BaseRecognizeAct.kt:289-407,500-523,525-531,578-619,677-684`；`layout_sign_result.xml`；`SignatureAct.kt`） | 指定签字：`signers` ≤1 显示姓名 Tag，>1 显示「签字人」下拉；下方直接 `SignaturePad`（提示「请在此处手写签字」/「已签字」、按钮「清除」），底部「确认」在未签时禁用并显示「请完成签字」（`DEMO:ApprovalConfirm.tsx:520-628`） | 单签改为「先确认签字人（范围/本人）→ 选择模拟签字方式 → 手写板签名 → 点『确认签字』」的步骤：指定签字人选择用现有 Tag/Select；不限签字默认显示当前办理人姓名（可改为现场人员姓名，说明演示不校验）；手写板保留（可加「清除/重写」）；识别成功/失败/取消的提示文案按 §6 Q12 取 APP 原文（如「确认签字」「识别失败，请重试」「重试」）；用按钮「确认签字」替代/包装现有立即提交 |
| 7 | 多签：同设备轮流签 | 同一页保留，依次识别多人，累积 `muchSignList`；已签显示「(已签人员 N): 姓名…」；目标名单 >10 可展开；点「签字完毕」一次性提交全部 `signRecordId`（`BaseRecognizeAct.kt:420-423,455-496,533-545,624-633`；`BaseTkFlowAct.kt:515-521,861-889`） | 指定签字多签：一个「签字人」下拉切换不同人后在同一块手写板分别签（state `signatures[userId]`）；下方显示「已签 x / y 人，需全部签完才能确定」，未齐禁用确认（`DEMO:ApprovalConfirm.tsx:520-612`；`workflowSigning.ts:87-105`）。不限签字多签：多块手写板可「添加签字」/删除（`ApprovalConfirm.tsx:434-519`） | 按 APP 改为「同一台设备轮流签」的列表式交互：签区显示签字人列表（指定签字时列出范围内全部人：已签/未签状态；不限签字时列出已添加签字人），点击某人/「添加签字」进入其签字步骤；已签显示姓名（已完成）+ 可点击重签（提交前）；按钮文案可用「签字完毕」或保持弹窗「确认」但需在多签区显式展示「签字完毕」按钮/校验；保留「最多 10 人」提示与「还未添加签字人员」校验；「已经签过了」「不在指定签字人员范围内」提示对齐 APP；是否要删除单个签字人见 §6 Q6 |
| 8 | 多签：签齐与提交规则 | 现有客户端/后端只要求至少 1 人、最多 10 人（人脸页硬限制）、范围内不重复；**不要求所有指定签字人都签完**；提交后无重签（`BaseRecognizeAct.kt:533-545,624-633`；`ActTaskServiceImpl.java:6252-6270` 未比对 targetSigners） | 契约 v2.3：指定签字多签必须范围内全签完才可提交；范围 >10 只要求至少一笔并提示「签字范围超过 10 人，至少一人签字即可」；服务端 `approveTask` 同样校验（`DEMO:workflowSigning.ts:25-105`；`ApprovalConfirm.tsx:153-166,598-609`；`workflow.ts:1361-1371`） | **需用户确认**（§6 Q2）：建议保持契约「指定签字多签全部签完」（demo 现有逻辑/测试不要退化）；若用户要求严格照 APP，则改为「至少 1 人、最多 10 人、点签字完毕即可提交」，并同步改 `workflowSigning` 测试与后端假接口校验。无论哪种，都要把 APP 的「最多 10 人」文案/上限和「至少一人」提示带进 demo |
| 9 | 签字方式：人脸/NFC/密码/手写 | 人脸/ NFC/ 密码真识别，手写只在「该人员没有历史签名图」时补录电子签名；位置校验另做（`BaseRecognizeAct.kt:498-531,658-675`；`SignatureAct.kt`） | 只有手写 canvas；无识别方式选择、无身份校验、无位置校验；所有签名只存 `{userId: 当前用户或指定人, image}` | 浏览器模拟替代方案建议：a) 签字方式选择（手写默认、模拟人脸、模拟定位卡、账号密码）；b) 选「模拟人脸/刷卡」时弹轻量结果面板（从 `platform.users` 取当前/选定签字人姓名、部门、岗位，按钮「确认签字」/「重新识别」/「取消」）；c) 选「账号密码」时输入演示账号（或直接填当前用户）模拟校验，错误提示「识别失败，请重试」；d) 位置校验不做，可在弹窗说明中标注「演示环境不做位置校验」；e) 最终仍落手写板 PNG 到 `signatures`（这样数据结构和展示无需大改）。 |
| 10 | 签字人范围与 `targetSigners`/`handledByIds` | `targetSigners` 限制签字人范围（指定或与审批人员一致）；`handledByIds` 单签门禁（空提示「暂未指定当前任务的办理人」），多签排除已签人员（`ActTaskController.java:151-186`；`ActTaskServiceImpl.java:6326-6385,9442-9541`；`BaseTkFlowAct.kt:539-543,665-676,802-804`） | 指定签字：`ApprovalForm.signers` 由 `signerCandidatesOf` 按 `signers` 解析；范围为空显示「暂无可用签字人」并无法签；不限签字：`signers=[]`，用一个默认块/当前用户姓名，可改姓名；无 `handledByIds` 概念（`DEMO:workflow.ts:259-286`；`ApprovalConfirm.tsx:523-559`） | 保留 `signers` 解析与空范围提示；多签列表直接用 `signers` 生成「未签/已签」名单；不限签字时可把默认签字人设为当前登录用户（而不是空）；若坚持「与审批人员一致」语义，在配置端补一个预设（不改契约）或把 `designated` 的 signers 初始化为审批人员（需契约/配置端设计确认） |
| 11 | 退出/重进、撤销、重签 | 多签部分签后返回会弹「确定不保存签字?」，退出即丢弃；重进需从头签；不能单独撤销某人；提交后无撤销；单签确认即提交，失败可重试（`BaseRecognizeAct.kt:700-712`；`BaseTkFlowAct.kt:639-643,893-913`） | 每次打开/切换节点重置全部签字（`ApprovalConfirm.tsx:110-127`）；取消/关闭弹窗不保留；提交失败弹窗不关闭并保留已签状态（state 未重置，`ApprovalConfirm.tsx:231-268`）；不限多签可删除单个签字块（`:480-497`）；指定多签可切换签字人重签/清除（`:549-594`）；提交成功后任务完成 | 建议：提交前保留已签（包括失败重试不丢签字）；关闭/取消审批确认时若已有签字弹确认「确定不保存签字?」，确认后清空；重开弹窗重置（不持久化草稿签字，与 APP 一致）；提交后不可撤销；保留「清除」和（多签）删除单个签字块作为演示便利，但需在报告/§6 Q6 确认是否违背 APP 行为；不要做「签字草稿」服务端持久化（APP 也没有） |
| 12 | 签字展示：审批进度/流转记录 | 普通节点：节点级最新一张 `taskSignature` 图（`TkApprovalAdapter.kt:167`）；多签/会签：`姓名(已完成)` + 签字时间 + 意见 + `personSignUrl` 图（`JobCounterSignAdapter.kt:17-25`；`item_countersign_ok.xml`）；Web 端 `taskSignature` 缩略图（`WEB:.../approval/index.vue:3313-3360`）；APP 旧流程节点页不显示签字（`ProgressNodeAdapter.kt`）；打印用后端会签数据回填（`ActTaskServiceImpl.java:5673-5866`） | 流转记录表格展开显示签字图片缩略图（无姓名/时间）；APP 进度页节点卡与流转记录卡显示签字缩略图 + 点击全屏预览（无姓名/时间、无方式）（`FlowRecordTable.tsx:269-294`；`AppProgressPage.tsx:279-320,740-782,937-976`） | 在现有展示上补充：签字图旁显示签字人姓名（用 `signature.userId` 查 `platform.users`，未知则显示 userId 或「现场签字」），多签按人逐条展示（姓名 + 图，可加 `已签`）；时间可用所在流转记录/节点完成时间代替（不要伪造个人签字时间）；如要逐人显示真实签字时间/方式需扩展契约（§6 Q5）。APP 进度页保持现有缩略图+放大，并把多签名单做成与现有 `JobCounterSignAdapter` 类似的列表 |
| 13 | 退回/终止/转办/暂存 | 全部不签；暂存走 `isBackTempSave` 不显示审批条（`BaseTkFlowAct.kt:661-662,446-481,361-441,136-139`；`BaseWorkFlowVm.kt:44-61`） | 只有点主按钮「审批」→ `ApprovalConfirm` 里才有签字；暂存/退回/终止/转办弹窗都不含签字（`ApprovalModal.tsx:60-110`；`ApprovalActionDialogs.tsx`） | 保持「仅审批（同意）需要签字」；暂存不签、不保留签字草稿；退回/终止/转办不签；如节点配置签字的审批被退回后重新审批，重新走签字（与现有一致） |
| 14 | 文案（逐字） | 现有文案：`人员识别`、`账户密码识别`、`NFC识别人员`、`请将人像对准取景框`、`单人正脸出镜，并保持静止`、`请将手机贴近NFC设备`、`处理中..`、`确认签字`、`重试`、`重拍`、`识别失败,请重拍`、`去签字`、`去拍照`、`还没有签名,去添加?`、`该任务可多人签字(最多10人)`、`该任务只能由以下多人签字`、`该任务只能由以下人员签字`、`已签人员 0`、`(已签人员 N): ...`、`签字完毕`、`还未添加签字人员`、`已经签过了`、`不在指定签字人员范围内`、`确定不保存签字?`、`已添加10个签字人员`、`签字照片数量为0,请重试或者联系管理员`；提交：「提交成功」「提交成功,是否继续办理」「您是下一个节点的办理人,是否去办理?」「提交失败:<error>」；不能办理「您不是当前办理人,暂不可操作」「暂未指定当前任务的办理人」 | 现有 demo 文案：「审批确认」「审批意见」「请输入审批意见」「附件」「抄送」「请选择抄送人员」「签字」「签字人姓名」「请输入签字人姓名」「添加签字」「删除签字」「至少保留一块签字」「签字人」「暂无可用签字人」「请完成签字」「已签字」「请在此处手写签字」「清除」「已签 x / y 人」「，需全部签完才能确定」「签字范围超过 10 人，至少一人签字即可」「确认」「取消」「处理中…」 | 参照 APP 文案调整签字区关键文案（`签字完毕`/`已签人员 N`/`该任务可多人签字(最多10人)`/`还未添加签字人员`/`已经签过了`/`不在指定签字人员范围内`/`确定不保存签字?`/`确认签字`/`识别失败，请重试` 等）；提交成功/失败/冲突提示保留现有服务端/契约文案；不要改 PRD 中已有的其他文案；具体替换清单待用户确认（§6 Q12）。注意 README 要求 PRD 引号文案逐字保留，APP 文案优先需用户拍板 |
| 15 | `AppApprovalForm` 范围 | 现有 APP 审批逻辑与业务表单混合；签字在业务表单审批条触发 | 只渲染 APP 表单，不处理签字；签字在共享 `ApprovalActionDialogs`/`ApprovalConfirm`（`AppApprovalPage.tsx:488`） | 不需要把签字逻辑塞进 `AppApprovalForm`；继续复用共享 `ApprovalConfirm`，如需「独立签字步骤页」，可在共享弹窗里做步骤内切换（Web 与 APP 一致），或新增共享步骤组件供两端复用 |

---

## 6. 需要用户确认的问题（每条附建议）

1. **「不限签字」与现有「与审批人员一致」的关系**：现有设计器只有「指定签字人员 / 与审批人员一致」，后者是「签字人 = 当前节点审批人」，不是不限任何人；契约 v2.3 的 `scope=any` 是「不限签字 / 现场任何人、不校验签字人」，且迁移规则把旧 `sameAsApprover=true` → `scope=any`，会把两者混为一谈。
   - **建议**：保留契约二选一「不限签字 / 指定签字」；把旧「与审批人员一致」映射到「指定签字 + 签字人员自动取当前审批人员（或提供一个『同审批人员』快捷按钮）」，不要自动变成 `any`；如果用户认为现有业务其实就是「不限签字」，则按契约保持 `any`。
2. **指定签字 + 多签的签齐规则**：现有 APP/后端只要求至少 1 人、最多 10 人（人脸页限制）、范围内不重复，**不校验所有指定人都签完**；契约 v2.3 要求范围内所有人签完才能提交（>10 人至少一笔）。
   - **建议**：以契约为准（范围内全签完、>10 人至少一笔），因为「指定签字+多签」语义更完整且已有规则/测试；若用户明确要求严格按 APP 放宽，则改为「至少 1 人 + 最多 10 人，点签字完毕即可」，并修改 `workflowSigning` 与测试/假后端。请拍板。
3. **多签的操作方式与数量上限**：APP 是同一台手机按顺序识别多人，最多 10 人，累积后一次提交；demo 当前是弹窗内切换签字人（指定）或多块手写板（不限）。
   - **建议**：demo 改为「同一设备轮流签」的列表式交互，指定签字展示范围内全部人员（已签/未签）、点人签字，不限签字可「添加签字」追加，保留最多 10 人上限和「已签人员 N」计数；不实现「各自用自己的手机签」（浏览器单人演示无法模拟）。
4. **签字方式（人脸/NFC/账号密码/手写）怎么在 demo 模拟，以及要不要做成可配置**：现有识别方式由全局 `WT_SIGNATURE_METHOD` 决定，手写只用于补录人员历史签名；契约没有签字方式字段。
   - **建议**：不设真实识别，采用「签字方式选择 + 手写板模拟」：在签字步骤显示方式单选（手写默认/模拟人脸/模拟定位卡/账号密码），选后显示模拟识别结果卡片（姓名/部门/岗位，来自演示平台数据）与「确认签字/重新识别/取消」，最终仍生成手写板 PNG 签名；不新增契约字段、不放到配置端（如需要配置端可配，需另加任务/改契约）。位置校验不做，在签字区提示「演示环境不校验位置」。
5. **签字记录结构与展示是否需要扩展**：契约 `signatures` 只有 `{userId, image}`，现有 APP 展示有 `姓名(已完成)`、`签字时间`、意见、签字方式；demo 目前只显示图片。
   - **建议**：demo 展示时用 `userId` 映射姓名（未找到显示「现场签字」），多签逐人显示姓名+签名图；签字时间用所在流转记录/节点时间代替；如用户要求逐人显示真实签字时间/签字方式/位置校验，需扩展契约（增加 `signerName`/`signedAt`/`method` 等），请确认是否授权改契约。
6. **多签提交前能否单独撤销/删除某个人的签字**：APP 不能单独撤销，只能返回整体放弃（「确定不保存签字?」）；demo 现在不限签字多签可删除单个签字块。
   - **建议**：保留「提交前可清除/重签、可删除单个签字块（多签）」作为演示交互，但关闭/返回时若有签字需确认「确定不保存签字?」；提交后不可撤销。
7. **部分人签了退出/再次进入是否保留**：APP 不保留（签字只在内存，返回确认后丢弃，重进从头来）；demo 重开弹窗也重置。
   - **建议**：保持一致：不保留已签草稿、不做签字暂存；退出/关闭有签字时提示「确定不保存签字?」，确认丢弃；只有提交失败重试时保留当前弹窗内已签内容。
8. **签字发生在什么操作、在哪一步校验**：APP 只在审批节点点「提交审批」时签（前置表单校验已在点击业务审批按钮做过）；退回/终止/转办/暂存不签；签字页取消返回表单不丢表单数据。demo 现在是审批确认弹窗内意见/附件/抄送/签字同页，点确认提交。
   - **建议**：保持「仅审批确认需要签字」；顺序为「表单必填校验（打开确认前）→ 审批确认弹窗（意见/附件/抄送）→ 签字步骤（若需要）→ 确认提交」；签字未完成时禁用确认并提示「请完成签字」；签字取消回到审批确认且保留意见/附件；暂存/退回/终止/转办不签。
9. **签字前是否要单独的识别/身份步骤（人脸/账号密码结果面板）**：现有是独立全屏页，有「处理中.. / 识别成功(姓名、部门、工号) / 识别失败(重试/重拍)」三态；demo 现在直接把签字人姓名/下拉和手写板放在弹窗里。
   - **建议**：在签字步骤内嵌一个「模拟识别」小步骤（选方式 → 显示结果卡 → 确认签字），不必做全屏页，但保留结果卡信息和失败重试/取消文案，符合现有「先识别人再确认签字」的交互顺序；单签确认后才允许提交。
10. **位置校验与作业票专属能力是否纳入**：现有有节点 `isNeedPositionVerify`、作业票部门签字人员配置、人脸/NFC/现场拍照补拍等；demo 是浏览器模拟。
    - **建议**：按 Q05 只盘点不实现：位置校验、人脸/NFC 真实识别、拍照补拍、部门签字配置均不做；在 demo 签字区注明「浏览器演示：手写模拟签字，不做真实人脸/NFC/定位校验」；如用户希望保留配置端位置校验开关作展示，需要契约加字段，另行确认。
11. **多签与节点转流方式按比例通过是否要联动**：现有两套独立配置；按住建比例通过是多实例会签（每个审批人各自任务），多签是一次办理里多人签。
    - **建议**：保持独立、不联动；按比例节点仍按每个办理人各自的审批任务签字（若该节点需要签字，每个办理人都需要在各自审批时完成签字）；在一次审批里收集多人签字只由 `sign.multiple` 控制，不由 `mode=ratio` 触发。
12. **文案替换与测试断言**：现有 APP 签字文案与 demo 现有文案有差异（详见 §5 #14），且现有测试断言了「请完成签字」「请在此处手写签字」「已签字」「签字人姓名」「添加签字」「删除签字」等。
    - **建议**：签字交互文案以 APP 原文为准（如「签字完毕」「已签人员 N」「该任务可多人签字(最多10人)」「还未添加签字人员」「已经签过了」「不在指定签字人员范围内」「确定不保存签字?」「确认签字」「识别失败，请重试」「重试」），保留 PRD 既有的「请完成签字」等已约定文案；改动会同步更新测试断言。请确认可以改这些已存在文案及测试。

---

## 附录：本次查阅文件清单（只读）

### APP（`E:\HSE\welleyao-hse-app`）

- `module_ticket/src/main/java/com/welleyao/ticket/ui/comm/baseFlow/baseUi/BaseTkFlowAct.kt`（签字标志、审批条、提交与签字触发、返回结果、暂存/退回/终止/转办）
- `module_ticket/src/main/java/com/welleyao/ticket/ui/comm/baseFlow/bean/IsAssigneeBankBean.kt`、`module_base/src/main/java/com/welleyao/moduleBase/ui/recognize/bean/SignBackBean.kt`、`MultipleSignBean.kt`、`RecognizeUtil.kt`、`FaceRecognizeVm.kt`
- `module_base/src/main/java/com/welleyao/moduleBase/ui/recognize/act/FaceRecognizeAct.kt`、`NfcRecognizeAct.kt`、`PsdRecognizeAct.kt`；`APP_V10` 中同目录 `BaseRecognizeAct.kt`
- `module_base/src/main/java/com/welleyao/moduleBase/ui/Signature/act/SignatureAct.kt`、`vm/SignatureVm.kt`
- `module_base/src/main/java/com/welleyao/moduleBase/net/api/ApiService.kt`；`module_ticket/src/main/java/com/welleyao/ticket/net/api/TicketApiService.kt`、`net/TicketNetWork.kt`、`net/TicketRepository.kt`
- `module_ticket/src/main/java/com/welleyao/ticket/ui/home/reqTicket/act/ReqTaskTicketAct.kt`、`frgment/ReqTicketFragment.kt`、`base/BaseReqFrg.kt`、`adapter/TkApprovalAdapter.kt`、`bean/TkApprovalBean.kt`、`bean/TicketTableSaveDataBean.kt`
- `module_ticket/src/main/java/com/welleyao/ticket/ui/working/process/adapter/JobRecordsAdapter.kt`、`JobCounterSignAdapter.kt`；`module_ticket/src/main/java/com/welleyao/ticket/ui/working/notice/act/NoticeBookAct.kt`（其他业务签字参考文本/协议）
- `module_ticket/src/main/java/com/welleyao/ticket/ui/comm/baseFlow/vm/BaseWorkFlowVm.kt`
- `app/src/main/java/com/welleyao/workticket/ui/main/tab/frg/TabHomeFrg.kt`、`ui/main/vm/MainVm.kt`、`ui/ticket/working/workType/xshg/fire/frg/XsFireJobFrg.kt`、`ui/ticket/working/workType/yhkq/fire/frg/YhFireJobFrg.kt`、`ui/ticket/home/create/adapter/SignBackAdapter.kt`、`ui/ticket/working/process/adpter/ProgressNodeAdapter.kt`
- `lib_base/src/main/res/layout/act_recognize.xml`、`act_nfc_recognize.xml`、`act_psd_recognize.xml`、`layout_much_sign.xml`、`layout_sign_result.xml`、`act_user_signature.xml`；`module_ticket/src/main/res/layout/item_job_records.xml`、`item_rc_countersign.xml`、`item_tk_allow_counter.xml`、`item_countersign_ok.xml`；`lib_base/src/main/res/values/strings.xml`

### 后端（`E:\HSE\welleyao-hse-plus`）

- `welleyao-modules/welleyao-workflow/src/main/java/com/welleyao/workflow/controller/ActTaskController.java`、`ActTaskSignaturePhotoController.java`
- `welleyao-modules/welleyao-workflow/src/main/java/com/welleyao/workflow/service/impl/ActTaskServiceImpl.java`（`completeTask`、`checkNodeFaceSignature`、`isNeedFaceSign/isMultipleSign`、`getSignPersonIds`、`resolveSignExtAttributePersonIds`、`getCurrentTaskAssignee`、`getAllFormNode`、`queryCounterSignBeans`、`getCurrentCounterSignNodeInfo`、`fillCounterSignSignature` 等）
- `welleyao-modules/welleyao-workflow/src/main/java/com/welleyao/workflow/service/impl/ActTaskSignaturePhotoServiceImpl.java`、`TaskServiceImpl.java`（`isNeedFaceSign` 代理）
- `welleyao-modules/welleyao-workflow/src/main/java/com/welleyao/workflow/domain/ActTaskSignaturePhoto.java`、`vo/ActTaskSignaturePhotoVo.java`、`bo/ActTaskSignaturePhotoBo.java`、`bo/CompleteTaskBo.java`、`domain/dto/IsAssigneeAndIsFaceSign.java`（`welleyao-common/.../domain/dto/IsAssigneeAndIsFaceSign.java`）
- `welleyao-common/welleyao-common-core/src/main/java/com/welleyao/common/core/constant/GlobalBusinessConstants.java`、`domain/dto/FlowElementDTO.java`、`domain/dto/IsAssigneeAndIsFaceSign.java`
- `welleyao-modules/welleyao-system/src/main/java/com/welleyao/system/controller/system/FaceRecognitionController.java`、`NFCRecognitionController.java`
- `welleyao-modules/welleyao-workflow/src/main/java/com/welleyao/workflow/listener/TaskSignaturePhotoListener.java`、`mapper/ActTaskSignaturePhotoMapper.java`、`service/IActTaskSignatureService`/`IActTaskService.java` 等

### Web（`E:\HSE\welleyao-hse-web`）

- `src/bpmnhdt/panel/TaskPanel.vue`、`src/bpmnhdt/index.vue`、`src/bpmnhdt/types.ts`、`src/bpmnhdt/assets/moddle/flowable.ts`
- `src/views/jobslipthree/nodeCheckInConfig/index.vue`
- `src/components/Process/submitVerify.vue`、`approvalRecord.vue`、`multiInstanceUser.vue`
- `src/components/CredentialSignature/index.vue`、`src/components/VueSignature/index.vue`、`src/components/VueSignaturemult/index.vue`
- `src/api/system/nfc/index.ts`、`src/api/system/oss/index.ts`、`src/api/workflow/task/index.ts`、`src/api/homeworkTicket/workflow/index.ts`
- `src/views/jobslipthree/workReserve/components/approval/index.vue`、`details/details.vue`、`processDialog/index.vue`、`create/index.vue`；`src/views/jobslipthree/worktmanagement/components/...` 等签字展示模板

### demo（本仓库）

- `src/pages/lowcode-engine/shared/workflow/SignaturePad.tsx`、`ApprovalConfirm.tsx`、`ApprovalModal.tsx`、`ApprovalActionDialogs.tsx`、`useApprovalTask.ts`、`FlowRecordTable.tsx`、`ProgressView.tsx`、`progress.ts`
- `src/pages/lowcode-engine/runtime/app/AppApprovalForm.tsx`、`AppApprovalPage.tsx`、`AppProgressPage.tsx`、`appWorkflow.ts`
- `src/pages/lowcode-engine/engine/rules/workflowSigning.ts`、`workflowValidate.ts`、`workflow.ts`；`engine/service/workflow.ts`；`engine/types.ts`、`serviceContract.ts`；`workbench/workflow/ApprovalNodePanel.tsx`、`AssigneeRulesEditor.tsx`；`shared/workflow/__tests__/ApprovalConfirm.test.tsx`、`engine/rules/__tests__/fx11-operations-signing.test.ts`
- `docs/lowcode-engine-demo/contracts/types.ts`、`service.ts`

## 不确定的地方（汇总）

1. `BaseRecognizeAct.kt` 在当前 `APP` HEAD（`ee8ebae`）不存在（虽然三个识别子类都继承它），只在更新的 `origin/dev_ai_wz_up_v10`（`924ab8f`）工作树中找到；实际打包/发版用的是否为此版本无法从当前仓库确认。
2. `WT_SIGNATURE_METHOD=2` 在 Web 文案为「手签」，但 APP `RecognizeUtil` 启动 `PsdRecognizeAct`（账户密码识别页）；「手签」真实含义需与业务/运行确认。
3. `WT_SIGNATURE_METHOD=3` 混合模式下各端点可用性依赖运行时全局参数；`checkPassword`/`checkPasswordPc` 是否受 `WT_SIGNATURE_METHOD` 限制在代码中未看到与人脸/NFC 相同的 gating（需确认）。
4. 多签是否真的「不需要全部签完」：当前 APP 客户端与 `ActTaskServiceImpl.completeTask` 未见 `targetSigners` 覆盖校验，但可能存在未检索到的业务层/其他模块校验；如业务实际要求必须全部签完，需以产品口径为准。
5. `getCurrentTaskAssignee` 中 personId/userId 转换疑似混用，实际 `handledByIds` 返回内容可能与注释不完全一致，需接口实测。
6. 满 10 人后 NFC/密码识别页是否仍能继续添加签字（仅人脸页设置了 `isCanTakePhoto=false`）未在代码中拦截，需运行验证。
7. 打印模板具体在何处使用 `taskSignatureList`/`getCurrentCounterSignNodeInfo` 未在 Web 仓库中找到对应页面（推测在后端/服务端打印模板）。
8. 现有 APP 是否还有其他入口直接调用签字（如安全交底/JSA/气体分析/GPS 定位确认等业务表单签名），本次按任务范围聚焦**流程节点签字**（`isNeedFaceSign/isMultipleSign`），其他业务签字仅作为对照文本/组件参考，未逐一展开。

---

## 用户确认结果（2026-12-17，用户回复「可以的」，全部按 Claude 建议）

| 问题 | 决定 |
|---|---|
| 签齐规则 | **照现有 APP**：至少 1 人、最多 10 人、不重复；指定签字时须在范围内；**不要求范围内的人全部签完**（推翻契约 v2.3 的「全签完」，契约 v2.5 已改） |
| 交互 | 照现有 APP：审批确认 → 签字步骤（按全局识别方式模拟识别 → 结果卡「确认签字」）→ 单签自动提交 / 多签「签字完毕」提交；文案用 APP 原文 |
| 识别与签名 | 不做真实人脸/NFC/密码识别，用「模拟识别」选人；签名取人员电子签名库，没有时「还没有签名,去添加?」手写补录（契约 v2.5 `platform.userSignatures`、`saveUserSignature`） |
| 全局识别方式 | 新增 `platform.signatureMethod`（人脸/定位卡/账号密码/混合），演示面板可切换，对应现有 `WT_SIGNATURE_METHOD` |
| 签字记录 | 逐笔记签字人、签名图、签字时间、识别方式（契约 v2.5 `WorkflowAction.signatures`）；进度与流转记录逐人显示 |
| 不限签字 | 保留用户 12-17 定的「不限签字 / 指定签字」，不改成现有的「与审批人员一致」 |
| 退出与撤销 | 多签中途返回弹「确定不保存签字?」，丢弃；不保留草稿；提交前不能单独撤销某人 |
| 触发 | 只在「审批」时签；暂存、退回、终止、转办不签 |
| 位置校验、部门签字配置、会签联动 | 不做 |

执行：`tasks/FX13-签字照现有APP.md`。
