# 调研：现有平台的「流程与审批配置」（只读）

> 任务：R4 产出二之一。来源：用户 2026-12-14——低代码要补「流程与审批配置」，先摸清现有平台 `E:\HSE\welleyao-hse-plus` 与 `E:\HSE\welleyao-hse-web` 的实现。
> 本文只如实记录现有系统，不与 PRD 对比、不提修改建议（对比与接入方案见 `workflow-integration.md`）。
> 调研方式：静态阅读本机代码与 SQL（未运行现有系统），因此只写代码能确认的事实；每条事实带 `文件:行`。行号取阅读时的主工作树（2026-12-14），未读 `.worktrees/` 下分支副本。

## 0. 路径基准

| 简称 | 实际路径 |
|---|---|
| `plus:` | `E:\HSE\welleyao-hse-plus`（后端：Java 17 + Spring Boot + MyBatis-Plus，多模块 Maven） |
| `flow:` | `plus:welleyao-modules/welleyao-workflow/src/main/java/com/welleyao/workflow` |
| `web:` | `E:\HSE\welleyao-hse-web`（前端：Vue 3 + Element Plus + TypeScript，RuoYi-Vue-Plus 风格） |
| `webf:` | `web:src` |
| `app:` | `E:\HSE\welleyao-hse-app`（Android，Kotlin + MVVM）；`appk:` = `app:app/src/main/java/com/welleyao/workticket` |

本文涉及的两个「流程设计器」目录：

| 目录 | 页面/场景 |
|---|---|
| `web:src/bpmn/**` + `web:src/components/BpmnDesign/index.vue` | 通用流程设计器，`workflow/model` 模型管理页打开（`web:src/views/workflow/model/index.vue:150`、`:319`） |
| `web:src/bpmnhdt/**` + `web:src/components/BpmnDesignhdt/index.vue` | 扩展版设计器（含作业票/隐患/终止/预约等业务专属面板），票据配置「流程设计」页签与隐患配置使用（`web:src/views/jobslipthree/jobTicketConfig/index.vue:373-400`、`web:src/views/hazardrectification/hdmangeconfig/index.vue:175-180`） |

另有 `web:src/logicflow/**` 与 `views/LiteFlow/**`（LiteFlow 规则编排），属于业务规则/组件编排，不是审批流；`welleyao-liteflow` 模块与本文审批流无关（仅在业务保存链路里用 LiteFlow 编排保存步骤，例如 `plus:welleyao-modules/welleyao-system/.../hazardtreatment/SysHazardTreatmentSaveExecute.java:1700`）。

---

## 1. 总体

### 1.1 流程引擎

| 项 | 事实 | 依据 |
|---|---|---|
| 审批流程引擎 | **Flowable 7.0.1**（`flowable-bom`） | `plus:pom.xml:52`、`:137-139` |
| 引擎接入方式 | `flowable-spring-boot-autoconfigure`、`flowable-spring-configurator`、`flowable-spring-boot-starter-actuator`、`flowable-image-generator`、`flowable-json-converter`（6.8.0）、`batik-all`（SVG→PNG） | `plus:welleyao-modules/welleyao-workflow/pom.xml:22-73` |
| 引擎配置 | `FlowableConfig` 注入自定义 ID 生成器、注册 `GlobalFlowableListener` 事件监听、注册 `TaskTimeoutJobHandler` 超时任务处理器 | `flow:flowable/config/FlowableConfig.java:26-31` |
| 应用配置 | `flowable.enabled=true`、`flowable.process.enabled`、`flowable.eventregistry.enabled`、`async-executor-activate: false`、`database-schema-update: false` | `plus:welleyao-hse/src/main/resources/application.yml:337-345` |
| 是否自研 | 否，基于 Flowable 的 BPMN 2.0；业务扩展通过 `flowable:*` 扩展属性、扩展表（`wf_*` / `act_*`）与 Java 服务实现 | 见第 2、3 节 |
| 另一套 LiteFlow | 2.15.3（`plus:pom.xml:53`），模块 `welleyao-liteflow`，用于业务逻辑链编排（含脚本），**不承担审批/待办** | `plus:welleyao-modules/welleyao-liteflow/...`；业务示例 `SysHazardTreatmentSaveExecute.java:1700` |

### 1.2 模块与包

- 后端审批流集中在 `welleyao-modules/welleyao-workflow`，包 `com.welleyao.workflow`：
  - `controller/`：`ActModelController`（`/workflow/model`）、`ActProcessDefinitionController`（`/workflow/processDefinition`）、`ActProcessInstanceController`（`/workflow/processInstance`）、`ActTaskController`（`/workflow/task`）、`WfFormManageController`（`/workflow/formManage`）、`WfCategoryController`（`/workflow/category`）、`WfDefinitionConfigController`（`/workflow/definitionConfig`）、`WfFieldVisibilityControlController`（`/workflow/fieldVisibilityControl`）、`ActTaskOperationLogController`（`/workflow/taskOperationLog`）、`ActTaskSignaturePhotoController`（`/workflow/taskSignaturePhoto`）。
  - `service/impl/`：`ActModelServiceImpl`、`ActProcessDefinitionServiceImpl`、`ActProcessInstanceServiceImpl`、`ActTaskServiceImpl`（10,194 行，审批与业务回写主实现）、`TaskServiceImpl`（字段权限与跨模块适配）、`WfFormManageServiceImpl`、`WfNodeConfigServiceImpl`、`WfDefinitionConfigServiceImpl`、`WfFieldVisibilityControlServiceImpl`、`WfTaskBackNodeServiceImpl`、`WfFormNodeLaunchConfigServiceImpl`、`WfFormNodeServiceImpl` 等。
  - 对外（给业务模块调用的）接口在 `welleyao-common-core`：`com.welleyao.common.core.service.wockerflow` 下的 `TaskService`、`WorkflowService`、`ActModelService`、`ActProcessInstanceService`、`FormManageService`、`WfFieldVisibilityControlService`、`TaskAssigneeService`（见第 6 节）。
- 业务侧接入在 `welleyao-modules/welleyao-system`（作业票保存/查询/隐患保存）、`welleyao-workticket`（`WtJobTicketType` 票据类型）、`welleyao-jobslip`（旧作业票）、`welleyao-dualprophylaxis`（隐患）等。

### 1.3 前端流程设计器

| 项 | 事实 | 依据 |
|---|---|---|
| 组件库 | **bpmn-js 16.4.0**（`bpmn-js` `Modeler` + `moddleExtensions.flowable` + 自定义 module/ContextPad/Palette/Renderer/Translate） | `web:package.json`（`"bpmn-js": "16.4.0"`）；`web:src/bpmnhdt/index.vue:90-107`、`:182-195`；`web:src/bpmnhdt/assets/module/Palette/CustomPaletteProvider.ts:1-11` |
| 页面结构 | 顶部工具栏（自适应/放大/缩小/撤销/重做/保存/预览 XML·SVG/下载 XML·SVG）+ 中间画布 + 右侧属性面板（可收起） | `web:src/bpmnhdt/index.vue:14-71` |
| 属性面板分派 | 按 BPMN 元素类型：开始/中间/结束 → `StartEndPanel`；各种任务 → `TaskPanel`；连线 → `SequenceFlowPanel`；网关 → `GatewayPanel`；Process → `ProcessPanel`；Pool → `ParticipantPanel`；SubProcess → `SubProcessPanel` | `web:src/bpmnhdt/panel/index.vue:26-54`；`web:src/bpmn/panel/index.vue` 同结构 |
| 左侧 Palette | 在 bpmn-js 默认 Palette 基础上追加：**并行网关、事件网关、创建用户任务、创建多实例用户任务**（`bpmn:UserTask` + `MultiInstanceLoopCharacteristics`），其余为 bpmn-js 默认项（开始/结束事件、互斥网关、任务、子流程、边界事件、连接线等） | `web:src/bpmnhdt/assets/module/Palette/CustomPaletteProvider.ts:36-104`；中文词条 `web:src/bpmnhdt/assets/lang/zh.ts:1-126` |
| 两个设计器差异 | `bpmnhdt` 面向业务配置：带作业票/隐患/终止/预约专属面板、字段显隐配置弹窗、人员选择、签字/领用/多签、节点类型、子票联动、条件分支（逻辑流程）；`bpmn` 为通用版（节点面板有「表单地址」formKey、字段显隐只读配置等） | `web:src/bpmnhdt/panel/TaskPanel.vue:1-549`；`web:src/bpmn/panel/TaskPanel.vue:24-33`、`:75-120` |
| 保存/部署 | 设计器「保存」→ `PUT /workflow/model/editModelXml`；页面「流程发布/流程部署」→ `POST /workflow/model/intermediateCodedeploy/{id}` 或 `modelDeploy/{id}` | `web:src/bpmnhdt/index.vue:649-714`；`web:src/components/BpmnDesignhdt/index.vue:35-52`；`web:src/views/jobslipthree/jobTicketConfig/index.vue:1180-1195`；`web:src/views/workflow/model/index.vue:376-382` |

---

## 2. 核心数据结构

### 2.1 对象层级图

```
流程分类 wf_category (树: parent_id / ancestors)
 ├─ 流程表单 wf_form_manage (form_name / form_type / router / app_key / category_id)
 │    ├─ 表单节点 wf_form_node (node_key / node_name / order_num)          ← 自定义表单自身的分段节点，非 BPMN 节点
 │    └─ 发起节点读写配置 wf_form_node_launch_config (node_id, config_type 0只读/1读写) ← APP 表单分段权限
 └─ 流程定义（Flowable：ACT_RE_PROCDEF / 版本号=部署序号）
      ├─ BPMN XML 资源（ACT_GE_BYTEARRAY）+ 模型 ACT_RE_MODEL（xml/svg，编辑一次 model.version+1）
      ├─ wf_definition_config (table_name ↔ process_key ↔ definition_id ↔ version) ← 业务表名绑定的最新流程定义
      ├─ wf_node_config (definition_id + node_id + form_type + form_id + apply_user_task) ← 从 UserTask.formKey 写入
      └─ wf_field_visibility_control (category 业务模块 + field_id → is_visible/is_editable/is_required/module) ← 独立于 BPMN 的字段显隐配置
      
流程实例（Flowable ACT_HI_PROCINST / ACT_RU_EXECUTION；business_key = 业务主键；business_status_ = draft/waiting/back/cancel/finish/invalid/termination）
 ├─ 任务（运行时 ACT_RU_TASK；历史 ACT_HI_TASKINST；会签子任务 parent_task_id_；抄送 scope_type_='copy'）
 │    ├─ 审批意见/附件（Flowable ACT_HI_COMMENT / ACT_HI_ATTACHMENT，按 task_id_ 关联）
 │    ├─ 任务操作日志 act_task_operation_log（转办/委托；operator → target_user）
 │    ├─ 签字照片 act_task_signature_photo（task_def_key / operator / node_sign_record_id / operator_signature_url）
 │    ├─ 领用中间表 act_task_config_info（下一节点需签收时记录 task_id/is_claim）
 │    └─ 执行历史 wf_task_back_node（本实例已执行节点 + 办理人 + order_no，用于「可驳回节点」列表）
 ├─ 人工选路记录 wt_flow_node_choose_record（互斥网关人工选路时记录 flow_id / gateway_key / choose_variables）
 └─ 业务表（如 wt_fire_work_permit / dp_hazard_treatment）
      ├─ work_status / hazard_status ← 审批推进时按「当前停留节点」的 flowable:WorkTicketStatus 回写
      └─ next_task_assigne（隐患：下一节点审批人 personId 逗号串）
```

### 2.2 扩展表清单

> 说明：`wf_*` 表的建表 DDL 不在本仓库 `script/sql` 中（仅在 `5.3.31_5.3.4.sql:4934` 起有 `INSERT INTO wf_category / wf_definition_config` 等数据），因此字段以实体类、Mapper XML 为准；Flowable 自带表由 Flowable 创建/外部 SQL 管理（`database-schema-update: false`，`application.yml:345`）。

| 表 | 实体/DDL 位置 | 关键字段 | 关系与说明 |
|---|---|---|---|
| `wf_category` | `flow:domain/WfCategory.java:19-54` | `id`、`category_name`(:34)、`category_code`(:39)、`parent_id`(:44)、`sort_num`(:49)、`ancestors`(:54) | 流程分类树；`wf_form_manage.category_id` 引用；流程定义的 `category` 也存分类编码（`ActModelServiceImpl.java:439`、`ActProcessDefinitionServiceImpl.java:90`） |
| `wf_form_manage` | `flow:domain/WfFormManage.java:18-58` | `id`、`form_name`(:33)、`form_type`(:38, static/dynamic)、`router`(:43)、`remark`(:48)、`app_key`(:53)、`category_id`(:58) | 流程表单定义；前端表单管理页维护（`web:src/views/workflow/formManage/index.vue:186-263`）；节点通过 `formKey=formType:formId` 绑定（`web:src/bpmn/panel/TaskPanel.vue:24-32`；部署解析 `ActModelServiceImpl.java:482-493`） |
| `wf_form_node` | `flow:domain/WfFormNode.java:24-59`；Mapper `WfFormNodeMapper.xml` | `node_id`(:34)、`form_id`(:39)、`node_name`(:44)、`node_key`(:49)、`order_num`(:54)、`remark`(:59) | 表单管理里的「节点」列表（表单分段），随 `WfFormManageServiceImpl` 保存（`:244-247`） |
| `wf_form_node_launch_config` | `flow:domain/WfFormNodeLaunchConfig.java:24-49`；Mapper `WfFormNodeLaunchConfigMapper.xml` | `id`、`form_id`(:39)、`node_id`(:44)、`config_type`(:49, 0只读/1读写) | 发起节点读写权限；`WfFormNodeServiceImpl.queryNodeListByFormId` 按节点合成 `permission`（`:165-180`）；接口 `GET/POST /workflow/formManage/launchConfig/**`（`WfFormManageController.java:68-90`） |
| `wf_definition_config` | `flow:domain/WfDefinitionConfig.java:18-53`；示例数据 `5.3.31_5.3.4.sql:4936-4972` | `id`、`table_name`(:33)、`definition_id`(:38)、`process_key`(:43)、`version`(:48)、`remark`(:53) | **业务表名 → 流程定义（最新版本）的绑定**。`getByTableNameLastVersion` 按 version 倒序取第一条（`WfDefinitionConfigServiceImpl.java:46-53`）；`saveOrUpdate` 按 tableName 先删后插（同文件 `:112-125`） |
| `wf_node_config` | `flow:domain/WfNodeConfig.java:18-58` | `id`、`form_id`(:33)、`form_type`(:38)、`node_name`(:43)、`node_id`(:48)、`definition_id`(:53)、`apply_user_task`(:58) | 部署时从 BPMN `UserTask.formKey` 生成（`ActModelServiceImpl.java:478-497`）；`apply_user_task` 标识申请人节点（首个人工节点，`FlowConstant.TRUE='0'`） |
| `wf_field_visibility_control` | `flow:domain/WfFieldVisibilityControl.java:20-60` | `id`、`category`(:35, 业务模块 id)、`field_id`(:40)、`is_visible`(:45)、`is_required`(:50)、`is_editable`(:55)、`module`(:60) | 另一套「字段显隐/必填/可编辑」配置（按业务模块维度，与 BPMN 节点上的 `isShowFlagKey` 并存）。`addOrEdits` 按 category 整体替换（`WfFieldVisibilityControlServiceImpl.java:179-215`）；前端页 `web:src/views/hazardrectification/processconfig/index.vue`（按 `business_module` 配置） |
| `wf_task_back_node` | `flow:domain/WfTaskBackNode.java:19-59` | `id`、`instance_id`(:34)、`node_id`(:39)、`node_name`(:44)、`order_no`(:49)、`task_type`(:54, userTask/multiInstance)、`assignee`(:59) | 每完成一个任务写一条（`WfTaskBackNodeServiceImpl.java:43-80`），驳回时按 orderNo 截断（`:89-119`）；`GET /workflow/task/getTaskNodeList/{processInstanceId}` 返回可驳回节点 |
| `wt_flow_node_choose_record` | `flow:domain/WtFlowNodeChooseRecord.java:21-117` | `business_key`(:36)、`process_instance_id`(:41)、`process_definition_key`(:46)、`task_id`(:51)、`task_definition_key`(:56)、`gateway_key`(:66)、`flow_id`(:76)、`condition_expression`(:86)、`target_node_key`(:91)、`choose_variables`(:101)、`operator_id`(:106) | 全局参数 `CHOOSE_FLOW_NODE_BY_HAND=1` 时互斥网关人工选路留痕（`ActTaskServiceImpl.java:6908-7010` 一带；`SubmitVerify` 弹窗选路 `web:src/components/Process/multiInstanceUser.vue` 之外的 `web:src/components/Process/submitVerify.vue:107-123`） |
| `act_task_operation_log` | `flow:domain/ActTaskOperationLog.java:20-75`；DDL `plus:script/sql/upsql/5.3.31_5.3.4UP/5.3.31_5.3.4.sql:3-23` | `task_id`、`task_def_key`、`task_name`、`process_instance_id`、`operator`、`business_key`、`target_user`、`operation_type`、`operation_time`、`remark` | 目前仅「转办/委托」落库（`flow:listener/TaskOperationEventListener.java:14-20`；写入点 `ActTaskServiceImpl.java:7511-7516`、`:8410-8425`）；查询接口有权限 `workflow:taskOperationLog:list`（`ActTaskOperationLogController.java:42-43`） |
| `act_task_signature_photo` | `flow:domain/ActTaskSignaturePhoto.java:18-66`；DDL `5.3.31_5.3.4.sql:25-42` | `task_def_key`(:33)、`process_instance_id`(:38)、`operator`(:43)、`operator_signature_url`(:47)、`node_sign_record_id`(:51)、`business_key`(:55)、`remark`(:60)、`del_flag`(:66) | 任务办理的人脸签字照片；`completeTask` 里按 `nodeSignRecordId`（可逗号多个）或 `operatorSignatureUrl` 写入（`ActTaskServiceImpl.java:1580-1601`）；节点回显取签字记录（`:4360-4368`） |
| `act_task_config_info` | `flow:domain/ActTaskConfigInfo.java:18-54`；DDL `plus:script/sql/upsql/5.3.75_5.3.8UP/5.3.75_5.3.8.sql:3-20` | `act_task_config_info_id`、`process_instance_id`(:33)、`task_definition_key`(:38)、`is_claim`(:43)、`task_id`(:48) | 下一节点是否「领用（签收）」的中间记录，`completeTask` 写入（`ActTaskServiceImpl.java:1981-2016`） |

### 2.3 BPMN 元素上的扩展属性（流程配置真正的存储位置）

流程定义本体是 BPMN 2.0 XML，节点、连线、办理人、字段权限等配置都以 `flowable:*` 扩展属性/子元素写在 XML 里，随 Flowable 的 `ACT_RE_MODEL`（编辑器模型）与 `ACT_GE_BYTEARRAY`（部署后的 BPMN 资源）保存，而不是独立的节点表。常见属性：

| 配置项 | XML 位置/属性 | 依据 |
|---|---|---|
| 节点状态（审批通过本节点后业务单据状态） | `flowable:WorkTicketStatus`（作业票/预约/隐患共用槽位） | `web:src/bpmnhdt/panel/StartEndPanel.vue:57-103`；`TaskPanel.vue:26-45`；读取 `ActTaskServiceImpl.java:2313`、`:2226` |
| 节点业务类型 | `flowable:approverInfo` / `flowable:workProcess` / `flowable:completion` / `flowable:isOperation`（赋值 `1/0`） | `TaskPanel.vue:46-58`、`:597-604`、`:2003-2030` |
| 审批人（指定） | `candidateUsers`、`candidateDept`、`candidatePost`；角色用 `extensionElements` 下 `flowable:extCandidateUsers/Post/Role/Dept` | `web:src/bpmnhdt/types.ts:211-240`；`TaskPanel.vue:1139-1273`；读取 `ActTaskServiceImpl.java:1849-1893` |
| 审批人（引用表单字段） | `flowable:formquotpersonList` / `flowable:formquotdeptList` | `web:src/bpmnhdt/types.ts:211-240`；`TaskPanel.vue:177-220`；解析 `ActTaskServiceImpl.java:1660-1840` |
| 签字人员 | `flowable:extSignUsers/Post/Role/Dept`、`flowable:formquotsignpersonList`、`formquotsigndeptList`；控制位 `flowable:isNeedFaceSign`、`isSign`、`isMultipleSign` | `types.ts:242-271`；`TaskPanel.vue:260-373`、`:1437-1438` |
| 节点字段权限（可见/可编辑/必填） | `flowable:isShowFlagKey` / `isEditKey` / `isRequiredKey`（值为自定义字段 ID 的逗号串）；子票另有 `isFireShowFlagKey` 等 8 种固定前缀 + `isShowFlagKey{票种id}` 动态前缀 | `web:src/bpmnhdt/types.ts:69-111`；`TaskPanel.vue:477-530`、`:844-888`；后端解析 `TaskServiceImpl.java:529-587`、`:646-746` |
| 会签/或签与通过比例 | `MultiInstanceLoopCharacteristics`（`collection=${...}`、`elementVariable`、`completionCondition=${nrOfCompletedInstances/nrOfInstances >= x}`） | `TaskPanel.vue:386-440`、`:1440-1508`；`SubProcessPanel.vue:79-192`；创建多实例节点 `CustomPaletteProvider.ts:63-77` |
| 到期时间 | `flowable:dueDate`（ISO 8601 duration，如 `PT8H`、`P1D`、`P1W`、`P1M`） | `web:src/bpmnhdt/panel/property/DueDate.vue:1-103`；`TaskPanel.vue:225-231`、`:1512`；超时处理 `TaskTimeoutJobHandler.java:17-34` |
| 优先级/默认审批意见/领用/区域审批/位置校验/子票联动 | `flowable:priority`、`flowable:taskComment`、`flowable:isClaim`、`flowable:isAreaApprover`、`flowable:isNeedPositionVerify`、`flowable:isSubTicketEnabled`、`flowable:isSingleTicketStart` | `TaskPanel.vue:16-18`、`:235-258`、`:374-385`、`:59-110`、`:1411-1436` |
| 连线条件 | `bpmn:conditionExpression`，形如 `${entity.dbField=="值" && entity.other=="值2"}`；终止流程专用出线另标 `flowable:isTerminateCategoryConfig=1` | `web:src/bpmnhdt/panel/SequenceFlowPanel.vue:21-27`、`:53-132`、`:297`、`:344-394`、`:454-530` |
| 表单绑定 | `UserTask.formKey = formType:formId`（通用设计器「表单地址」下拉） | `web:src/bpmn/panel/TaskPanel.vue:24-33`；部署解析 `ActModelServiceImpl.java:482-493` |
| 监听器 | `extensionElements`：`ExecutionListener`、`TaskListener` | `web:src/bpmnhdt/panel/TaskPanel.vue:441-456`；`web:src/bpmnhdt/panel/property/ExecutionListener.vue`、`TaskListener.vue` |

### 2.4 流程定义与业务表的绑定

1. **模型 key 自动生成并挂在票据类型上**：新建作业票类型时后端自动生成 `flowModelKey`、`applyFlowModelKey`（以及模板流程 key），并调用 `createModel` 建模型（`plus:welleyao-modules/welleyao-workticket/src/main/java/com/welleyao/workticket/service/impl/WtJobTicketTypeServiceImpl.java:372-387`；字段 `WtJobTicketType.java:63`、`:68`、`:73`）。前端票据配置左侧树点击票据类型时把 `flowModelKey`/`applyFlowModelKey` 存入 `CurrentModelKey`/`CurrentApplyModelKey`（`web:src/views/jobslipthree/jobTicketConfig/index.vue:911-921`），流程设计页签用 `getModelByKey` 按 key 取模型 XML（`:1009-1026`）。
2. **业务表名 → 流程定义**：`wf_definition_config.table_name` 存业务表名（如 `job_slip_fire`、`job_slip`、`hazard_record`，见 `script/sql/upsql/5.3.31_5.3.4UP/5.3.31_5.3.4.sql:4944-4972`），`process_key` 与 `wf_definition_config`/`ACT_RE_PROCDEF` 的 key 对应。启动流程时 `startWorkFlow` 用 `tableName` 查最新版本流程定义（`ActTaskServiceImpl.java:309-312`；查询 `WfDefinitionConfigServiceImpl.java:46-53`）。
3. 流程定义页也可手工「绑定业务」改 `table_name`（`web:src/views/workflow/processDefinition/index.vue:244-255`、`:405-431`；保存前检查表名是否被其它定义占用并确认，`:432-455`）。
4. 隐患治理：`views/hazardrectification/hdmangeconfig` 页签 1 直接嵌 `bpmn-designhdt flow-type="hazardManage" category-type="1"`（`index.vue:175-180`），隐患流程 key `hazard_record`（`ActTaskServiceImpl.java:2134`）。

---

## 3. 配置端

### 3.1 入口

| 入口 | 页面/组件 | 依据 |
|---|---|---|
| 票据配置 →「流程设计」页签（`activeTab==2`） | 左树选票据类型；页签内再分「预约流程」（`flow-type="workTicketReserve"`，key=applyFlowModelKey）与「作业流程」（`flow-type="workTicket"`，key=flowModelKey）；右上角「流程发布」按钮 | `web:src/views/jobslipthree/jobTicketConfig/index.vue:69-72`、`:373-400`、`:701-709` |
| 隐患治理配置 → 页签 1 | `bpmn-designhdt flow-type="hazardManage" category-type="1"` | `web:src/views/hazardrectification/hdmangeconfig/index.vue:175-180` |
| 流程管理 → 模型管理 | 模型列表（新增/修改/删除/复制/导出 zip/设计流程/流程部署）→ 弹窗设计器（通用 `bpmn`） | `web:src/views/workflow/model/index.vue`；路由由 `sys_menu` 下发（`5.3.7_5.3.8.sql:5045`） |
| 流程管理 → 流程定义 | 列表/挂起激活/历史版本/删除/转换模型/绑定业务/部署流程文件（zip/bpmn/xml） | `web:src/views/workflow/processDefinition/index.vue`；菜单 `5.3.7_5.3.8.sql:5046` |
| 流程管理 → 流程表单 | 表单 CRUD、分类、表单内节点列表；节点读写配置接口在后端 | `web:src/views/workflow/formManage/index.vue` |
| 流程管理 → 流程分类 | 分类树 CRUD | `web:src/views/workflow/category/index.vue`；`WfCategoryController.java` |
| 流程配置（字段显隐） | 按业务模块批量配置字段可见/可编辑/必填 | `web:src/views/hazardrectification/processconfig/index.vue` |

### 3.2 设计器能力清单

#### 3.2.1 节点类型

| 类别 | 界面文字/元素 | 控件/可选值 | 存储位置 | 代码位置 |
|---|---|---|---|---|
| 开始 | 开始事件（默认包 `Create startEvent`=开始节点） | Palette 拖拽，单流程仅允许一个；第一个后续节点必须是用户任务 | BPMN `startEvent` | `web:src/bpmn/assets/lang/zh.ts:109-126`；校验 `ModelUtils.java:206-249` |
| 审批/任务 | 用户任务 / 多实例用户任务（Palette）；业务面板标「流程节点配置」 | 节点 ID（只读）、节点名称、默认审批意见、节点状态/票据状态/预约状态/隐患状态 | BPMN `userTask` 及 `flowable:*` | `web:src/bpmnhdt/panel/TaskPanel.vue:5-111`；`CustomPaletteProvider.ts:87-101` |
| 业务节点类型 | 「节点类型」：许可审批节点 / 作业中节点 / 完工验收节点（单票）；作业中节点 / 作业任务许可审批（任务票） | 单选；单票非自定义流程要求三类至少各 1 个 | `flowable:approverInfo/workProcess/completion/isOperation` | `TaskPanel.vue:46-58`、`:597-604`；校验 `web:src/bpmnhdt/index.vue:428-480` |
| 条件分支 | 互斥网关 / 相容网关 / 复杂网关 / 并行网关 / 事件网关（bpmn-js 默认 Palette + 自定义追加并行/事件网关） | 网关面板仅配 ID、名称、执行监听器；分支条件配在**出线**上 | BPMN `exclusiveGateway` 等 + `sequenceFlow.conditionExpression` | `web:src/bpmnhdt/panel/GatewayPanel.vue:1-68`；`CustomPaletteProvider.ts:79-86`；`SequenceFlowPanel.vue:21-51` |
| 结束 | 结束事件（含终止边界事件等 bpmn 默认项） | 可配「节点状态/作业票状态」（结束时的业务状态） | BPMN `endEvent` + `flowable:WorkTicketStatus` | `StartEndPanel.vue:1-146`；`web:src/bpmnhdt/index.vue:586-600`（预约流程要求所有结束节点绑定预约已完成=14） |
| 子流程 | 可折叠/可展开子流程、事件子流程 | 面板：ID/名称/执行监听器/多实例（串行/并行、集合、元素变量、完成条件；此处为表达式输入） | BPMN `subProcess` + `loopCharacteristics` | `SubProcessPanel.vue:1-193`；校验 `ModelUtils.java:144-165` |
| 其他默认元素 | 发送任务、接收任务、手工任务、业务规则任务、服务任务、脚本任务、边界事件（定时/条件/消息/信号等） | 由 bpmn-js 默认 Palette/ContextPad 提供；TaskPanel 对服务任务等显示「是否为补偿/服务任务可触发/自动存储变量/输入变量/排除/类」等 | BPMN 元素及 `flowable:async/skipExpression/class/...` | `web:src/bpmnhdt/assets/showConfig.ts:1-50`；`TaskPanel.vue:457-474` |

#### 3.2.2 办理人来源

| 界面文字 | 控件与可选值 | 存储位置 | 代码位置 |
|---|---|---|---|
| 按人员 / 按部门 / 按岗位 / 按角色 | 四行；每行「指定X / 引用表单字段」（岗位、角色不支持引用表单字段，`allowFormField:false`）；指定人员/部门/岗位/角色点击按钮弹 `UserSelectTransfer` 选人（分页/搜索/多选）；「已选 N」 | `candidateUsers`/`candidateDept`/`candidatePost` + `extensionElements` 的 `flowable:extCandidate*` | `web:src/bpmnhdt/types.ts:202-271`；`TaskPanel.vue:156-224`；选人组件 `web:src/components/UserSelectTransfer/index.vue` |
| 引用表单字段（人员/部门） | 下拉多选，候选来自当前票据类型下的选择器字段（来源 `3/10/11/13/14/15` 为人，`4/12/16` 为部门） | `flowable:formquotpersonList` / `formquotdeptList`（部门引用另有「部门配置」按钮） | `TaskPanel.vue:177-221`、`:952-976`；候选查询 `:1932-1945` |
| 是否领用节点 | 开关（是=`1`/否=`0`）；开启后审批人员区域隐藏，适用于无需指定审批人的领取/签收场景；隐患流程禁用 | `flowable:isClaim` | `TaskPanel.vue:128-155`、`:1397-1410` |
| 区域审批层级 | 仅任务票显示，开关「启用/停用」；开启后按任务票下子票票种/级别匹配区域审批矩阵并与节点人员取并集 | `flowable:isAreaApprover` | `TaskPanel.vue:235-258`；后端 `ActTaskServiceImpl.java:1883-1886`、`:1301-1352` |
| 到期时间 | 弹窗选择 4/8/12/24 小时、1-4 天/周/月或自定义；输入框只读 | `flowable:dueDate` | `TaskPanel.vue:225-231`、`:976-1040`；`DueDate.vue:1-103` |
| 优先级 | 数字输入（min 0） | `flowable:priority` | `TaskPanel.vue:232-234` |
| 签字人员 | 折叠区：是否需要签字（开关）；是→「是否需要多签」（单签=`0`/多签=`1`）、「签字人员类型」（指定签字人员=`1`/与审批人员一致=`0`）；指定时与审批人员同样的四类来源 | `flowable:isNeedFaceSign`/`isMultipleSign`/`isSign` + `extSign*` / `formquotsign*` | `TaskPanel.vue:260-373` |

#### 3.2.3 节点上的表单字段权限

| 项 | 内容 | 依据 |
|---|---|---|
| 入口 | 节点面板「表单内容」折叠区 →「配置」→ 弹窗「配置表单内容」 | `TaskPanel.vue:112-127`、`:477-530` |
| 弹窗形态 | 按票据类型分页签（当前票 + 各子票类型），页签标「已配置/未配置」；表格按字段树（组件/字段两级）列出「字段名称 / 字段类型 / 是否显示 / 是否编辑 / 是否必填」四个复选框列 | `TaskPanel.vue:477-530`、`:1878-1940` |
| 联动规则 | 勾选「是否必填」→ 自动勾选显示与编辑；取消「是否显示」→ 取消编辑与必填；取消「是否编辑」→ 取消必填；模块行与子字段联动汇总 | `TaskPanel.vue:1596-1854` |
| 存储 | 每个分组的字段 ID 逗号串写入 `flowable:isShowFlagKey` / `isEditKey` / `isRequiredKey`（子票用 `isFire*` 等前缀） | `TaskPanel.vue:844-888`；`usePanel.ts:105-140` |
| 运行态读取 | `TaskService.getCustomFieldConfig(taskId)` 解析当前节点扩展属性，返回 `FieldPermissionScopeDTO{fieldId, isShowFlag, isEdit, isRequired}`；子票按 `workType` 取对应前缀 | `TaskServiceImpl.java:529-587`、`:646-746`；接口 `TaskService.java:143-172` |
| 另一套按模块的配置 | `wf_field_visibility_control`（`/workflow/fieldVisibilityControl`）按 `category=业务模块` 配置字段可见/可编辑/必填，`queryByModule`/`queryListCommon` 供业务使用 | `WfFieldVisibilityControlServiceImpl.java:178-239`；`WfFieldVisibilityControlController.java:42-110`；页面 `web:src/views/hazardrectification/processconfig/index.vue` |

#### 3.2.4 条件分支、会签、超时、退回、转办、加签

| 能力 | 配置位置与形态 | 存储 | 依据 |
|---|---|---|---|
| 条件分支（逻辑流程） | 连线面板「逻辑流程 → 点击配置」弹窗：逐行「表单字段 + 判断方式（仅 `==`）+ 值（按字段选项来源渲染）」，相邻行间「并且/或者」，最多 10 条；生成 `${entity.dbField=="值" && ...}`；另有「不设置逻辑条件」清空 | 连线 `conditionExpression`（`bpmn:FormalExpression.body`），部门/承包商选择器类型另存 `flowable:deptOrContractorList` | `SequenceFlowPanel.vue:44-132`、`:314-394`、`:540-542`；`ActTaskServiceImpl.java:5663-5686`（条件求值） |
| 终止流程条件 | `terminationApproval` 场景连线面板「作业票类型条件配置」：选票种+等级或「全选作业票级别」生成兜底表达式，并存 `flowable:isTerminateCategoryConfig=1`；保存时校验带标记连线条件不重复 | 同上 + `flowable:isTerminateCategoryConfig` | `SequenceFlowPanel.vue:48-51`、`:133-162`、`:279-337`；`web:src/bpmnhdt/index.vue:556-584` |
| 人工选路（互斥网关） | 全局参数 `CHOOSE_FLOW_NODE_BY_HAND=1` 时，办理弹窗弹出「选择流程节点」单选，提交带 `selectFlowId`，后端直接移动执行流并落 `wt_flow_node_choose_record` | 参数表 + `wt_flow_node_choose_record` | `web:src/components/Process/submitVerify.vue:107-123`、`:268-274`、`:383-425`；`ActTaskServiceImpl.java:6908-7013` |
| 或签 / 会签 / 比例通过 | 节点「节点流转方式」：`任意一人审批通过`（无多实例，默认）或 `指定比例人数审批通过`（多实例并行 +「审批通过占比」0-100，存 `${nrOfCompletedInstances/nrOfInstances >= x}`；另有「预估通过需要 N 人 / 查询更新」） | `MultiInstanceLoopCharacteristics` + `completionCondition` | `TaskPanel.vue:386-440`、`:1440-1508`；`ActTaskServiceImpl.java:1914-1927`、`:3746-3837`、`:3865-3984` |
| 超时 | 节点配「到期时间」（`flowable:dueDate`）；`GlobalFlowableListener` 在任务创建/到期时间变更时创建定时 job；`TaskTimeoutJobHandler` 到期后写 `timeout` 意见「超时自动审批!」并 `taskService.complete` | Flowable 定时 Job | `GlobalFlowableListener.java:57-92`；`TaskTimeoutJobHandler.java:17-34`；注意 `async-executor-activate:false`（`application.yml:343`） |
| 退回（驳回） | **不在节点上预配**，运行时由审批弹窗「退回」选择可驳回节点（来自 `wf_task_back_node` 已执行节点列表） | `wf_task_back_node` + Flowable 历史任务/意见（type=back） | `submitVerify.vue:58-65`、`:79-103`；`ActTaskController.java:364-367`、`:408-411`；`ActTaskServiceImpl.java:8650-9046` |
| 转办 / 委托 | 运行时审批弹窗按钮，选择目标用户；转办改当前任务 `assignee` 并记 `transfer` 意见；委托 `delegateTask` 记 `pending` 意见，被委托人办理时 `resolveTask` | Flowable 任务/意见 + `act_task_operation_log` | `submitVerify.vue:32-37`；`ActTaskServiceImpl.java:8397-8502`、`:7493-7522`；`TaskOperationEventListener.java:14-20` |
| 加签 / 减签 | 仅多实例任务显示按钮，弹窗选择加减签人员 | `ACT_RU_TASK` 多实例执行 + 意见 `sign/sign_off` | `submitVerify.vue:38-53`；`ActTaskServiceImpl.java:8510-8601`；`web:src/components/Process/multiInstanceUser.vue` |
| 抄送 | 运行时审批弹窗「抄送」选择用户（`wfCopyList`），提交时写一条 `copy` 意见并 `createCopyTask` 生成 `scope_type_='copy'` 的历史任务 | `ACT_HI_TASKINST(scope_type_='copy')` | `submitVerify.vue:14-19`；`ActTaskServiceImpl.java:2038-2044`；抄送列表 SQL `ActTaskMapper.xml`（`getTaskCopyByPage`） |
| 认领 / 归还 | 节点可配「是否领用节点」；运行时 `claim`/`returnTask` 接口 | Flowable identity link / assignee；`act_task_config_info` | `ActTaskController.java:241-295`；`ActTaskServiceImpl.java:7403-7483`、`:9238` |

### 3.3 保存、发布、改版与老实例

| 环节 | 现有做法 | 依据 |
|---|---|---|
| 保存流程模型 | 设计器保存 → `editModelXml`：解析校验 BPMN（`ModelUtils.checkBpmnModel`）、KEY 规范 `^[a-zA-Z][a-zA-Z0-9_]{0,254}$`、`model.version = model.version + 1`、覆盖 `ACT_RE_MODEL` 的 XML 与 PNG 缩略图。**没有草稿/正式版双份，保存即改模型** | `ActModelServiceImpl.java:238-285`；`FlowConstant.java:121` |
| 部署（发布） | `intermediateCodedeploy`：读取模型 XML（兼容 BPMN JSON）→ 校验 → `repositoryService.createDeployment().addBytes().deploy()` → Flowable 生成**新版本 ProcessDefinition** → 更新 `model.deploymentId` → 把 `wf_definition_config` 的 `table_name` 绑定从旧 definition 迁到新 definition（删旧插新，version=新版本）→ 从 `UserTask.formKey` 重建 `wf_node_config` → 复制上一版本的部门审批人/签字人配置到新版本 | `ActModelServiceImpl.java:406-511`（绑定更新 `:452-473`；节点配置 `:478-497`；部门审批人复制 `:498-505`） |
| 改版后老实例 | Flowable 的流程实例固定引用启动时的 `processDefinitionId`；部署新版本不改变运行中实例；新发起按 `wf_definition_config` 最新版本的 `definitionId` 启动（`getByTableNameLastVersion`） | `ActTaskServiceImpl.java:309-325`；`WfDefinitionConfigServiceImpl.java:46-53` |
| 实例迁移 | 后端有 `migrationDefinition(currentDefinitionId, fromDefinitionId)`：先 `validateMigrationOfProcessInstances` 再 `migrateProcessInstances`；前端 `web:src/api/workflow/processDefinition/index.ts` 有 `migrationDefinition` 函数，但 `processDefinition/index.vue` 未见调用入口（未能确认线上是否使用） | `ActProcessDefinitionServiceImpl.java:255-275`；`web:src/api/workflow/processDefinition/index.ts:102-108` |
| 表单发布独立 | 票据配置里「基础配置发布」「表单发布」（`updateVersion`）「流程发布」是三个独立动作/按钮，各自单独生效 | `web:src/views/jobslipthree/jobTicketConfig/index.vue:63-76`、`:1119-1195` |
| 挂起/激活 | 流程定义可挂起/激活（级联实例） | `ActProcessDefinitionServiceImpl.java:229-246` |
| 模型模板 | 新建模型生成只含开始事件的 XML；无模型 key 时 `getInfoByModelKey` 会自动建模型（优先用已部署 BPMN 内容） | `web:src/views/workflow/model/index.vue:342-360`；`web:src/bpmnhdt/assets/defaultXML.ts:1-24`；`ActModelServiceImpl.java:758-777` |

---

## 4. 运行端

### 4.1 发起（提交）

1. 业务模块保存业务数据后调用 `TaskService.startWorkFlow(StartProcessDTOBo)`（业务表名 `tableName` + `businessKey` + `variables{entity: 字段map}`）。
2. `ActTaskServiceImpl.startWorkFlow`（`:288-377`）：
   - 必须带 `businessKey`（`:290-292`）；同一 businessKey 已有运行实例时按 `BusinessStatusEnum.checkStartStatus` 拦截或复用（`:294-308`；`BusinessStatusEnum.java:142-154`）。
   - 用 `tableName` 查最新 `wf_definition_config`，取 `definitionId`（`:309-312`）。
   - 以 `variables.entity` 作为流程变量、`initiator=当前用户` 启动 `runtimeService.startProcessInstanceByKey(processKey, businessKey, variables)`（`:318-358`）；并行/串行会签的 collection 变量在启动前预置（`:326-349`）。
   - 首节点任务要求是唯一一个任务（否则抛「请检查流程第一个环节是否为申请人！」`:365-368`）；实例 `business_status` 置 `draft`（`:370`）；首任务 `assignee=发起人`（`:371`）。
3. 提交后业务模块通常紧接着 `autoCompleteTask`（自动办结申请人节点），进入首个审批节点；`TaskServiceImpl.autoCompleteTask` / `doAutoCompleteTask`（`:137-228`）按节点配置判断是否自动办结。作业票示例见 `WorkTicketSubmissionServiceImpl.java:361-378`（保存票→启动流程）；`SysHazardTreatmentSaveExecute.java:1676-1694`（子票启动+`autoCompleteTask`）。
4. 首节点完成（`completeTask`）时 `business_status` 置 `waiting`（`:1621`），记录 `pass` 意见（`:1626`）。

### 4.2 待办、已办、我发起的、抄送

| 列表 | 接口/前端页 | 过滤规则（事实） | 依据 |
|---|---|---|---|
| 我的待办 | `GET /workflow/task/getPageByTaskWait`；`web:src/views/workflow/task/taskWaiting.vue` | 只查 `business_status_='waiting'`，且任务 `assignee_=当前用户` 或（`assignee_` 为空且 `ACT_RU_IDENTITYLINK` 中 `TYPE_='candidate'`，`USER_ID_=当前用户` 或 `GROUP_ID_ in (角色id/岗位id/部门id串)`）；支持按任务名/流程名/流程 key 查 | `ActTaskServiceImpl.java:7194-7249`；`ActTaskMapper.xml:41-57`；前端 `taskWaiting.vue:130-148` |
| 全部待办（租户） | `GET /workflow/task/getPageByAllTaskWait`；`web:src/views/workflow/task/allTaskWaiting.vue` | 租户内全部运行任务；行操作有「修改办理人」 | `ActTaskServiceImpl.java:7257-7306`；`allTaskWaiting.vue:36`、`:233` |
| 我的已办 | `GET /workflow/task/getPageByTaskFinish`；`taskFinish.vue` | `ACT_HI_TASKINST` `assignee_=当前用户` 且 `END_TIME_ IS NOT NULL`、`PARENT_TASK_ID_ IS NULL` | `ActTaskServiceImpl.java:7314-7336`；`ActTaskMapper.xml:59-71` |
| 我发起的 | `GET /workflow/processInstance/getPageByCurrent`；`web:src/views/workflow/task/myDocument.vue` | 历史实例 `startedBy=当前用户`；行操作：`draft/cancel/back` 可修改/删除，`waiting` 可撤销，所有状态可查看 | `ActProcessInstanceServiceImpl.java:761-810`；`myDocument.vue:74-91`、`:227-236` |
| 我的抄送 | `GET /workflow/task/getPageByTaskCopy`；`taskCopyList.vue` | `ACT_HI_TASKINST` `scope_type_='copy'` 且 `assignee_=当前用户` | `ActTaskServiceImpl.java:7344-7372`；`ActTaskMapper.xml:73-86` |
| 待办点击办理 | 根据待办行里的 `wfNodeConfigVo.wfFormManageVo.router` 跳转到业务表单页，携带 `id=businessKey&type=approval&taskId=...` | 若节点无表单配置报「请到模型配置菜单！」 | `web:src/api/workflow/workflowCommon/index.ts:4-33`；`taskWaiting.vue:139-148` |

### 4.3 审批动作

| 动作 | 入口/接口 | 行为要点 | 依据 |
|---|---|---|---|
| 同意/办理 | `POST /workflow/task/completeTask`；审批弹窗主按钮（文案可配 `WT_WORK_TICKET_SUBMIT_TEXT_CONFIG`） | 校验任务归属当前用户/未挂起；委托态先 `resolveTask`；写附件 `AttachmentCmd`；`business_status=waiting`；写 `pass` 意见（空默认「同意」）；推进任务（普通/多实例/人工选路）；回写业务状态；隐患写 `next_task_assigne`；抄送；写 `wf_task_back_node`；若实例结束 `business_status=finish` 并发布流程事件 | `ActTaskController.java:94-123`；`ActTaskServiceImpl.java:1514-2057`；`submitVerify.vue:23-31`、`:260-262`、`:384-426` |
| 驳回/退回 | `POST /workflow/task/backProcess`（或 `backProcessStart` 退回发起节点） | 选目标节点（历史已执行节点），`changeActivityState` 跳回目标节点；`business_status=back`（退到首节点时）或保持流转；意见 `back`；删除目标之后 `wf_task_back_node` 记录；同步业务状态；隐患写目标节点审批人 | `submitVerify.vue:79-103`；`ActTaskServiceImpl.java:8777-9046`（`backProcessStart` `:8650-8768`）；`ActTaskController.java:364-367` |
| 撤回（撤销申请） | `POST /workflow/processInstance/cancelProcessApply/{businessKey}` | 仅发起人；`checkCancelStatus`；把所有当前任务改回上一个已办理节点并恢复办理人，`business_status=cancel`，意见 `cancel`「撤销申请」 | `ActTaskServiceImpl` 不涉及；`ActProcessInstanceServiceImpl.java:710-753`；`myDocument.vue:90-91`、`:234-241` |
| 终止 | `POST /workflow/task/terminationTask`；另有作业票终止审批流程（`/workticket/terminateFlow/**`） | 按业务类型终止当前流程/子票并置业务状态；`business_status=termination`；意见 `termination` | `submitVerify.vue:54-57`、`:626+`；`ActTaskServiceImpl.java:7693-7987`；`web:src/api/workflow/task/index.ts:230-265` |
| 作废 | `POST /workflow/processInstance/deleteRunInstance` | 写 `invalid` 意见并删除运行实例、`business_status=invalid` | `ActProcessInstanceServiceImpl.java:609-638` |
| 转办 | `POST /workflow/task/transferTask` | 写 `transfer` 意见、改任务 `assignee` 为目标用户、记操作日志、隐患更新下一节点审批人、发站内信 | `ActTaskServiceImpl.java:8397-8502` |
| 委托 | `POST /workflow/task/delegateTask` | `delegateTask` 给目标用户并写 `pending` 意见、记操作日志；被委托人办理时 `resolveTask` | `ActTaskServiceImpl.java:7493-7522`、`:1603-1612` |
| 加签/减签 | `POST /workflow/task/addMultiInstanceExecution`、`/deleteMultiInstanceExecution` | 仅多实例任务；增减执行实例与办理人，写 `sign/sign_off` 意见 | `ActTaskServiceImpl.java:8510-8601`；`multiInstanceUser.vue` |
| 认领/归还 | `POST /workflow/task/claim/{taskId}`、`/returnTask/{taskId}` | 候选任务签收/归还（节点配 `isClaim=1` 时） | `ActTaskServiceImpl.java:7403-7483`、`:9238` |
| 修改办理人 | `PUT /workflow/task/updateAssignee/{taskIds}/{userId}` | 管理员在「待办任务」页批量修改办理人 | `ActTaskServiceImpl.java:9048-9066`；`allTaskWaiting.vue:36`、`:251` |
| 抄送 | `completeTask` 入参 `wfCopyList` | 写 `copy` 意见 + `createCopyTask` 生成抄送历史任务；我的抄送列表可查看 | `ActTaskServiceImpl.java:2038-2044`；`submitVerify.vue:14-19`、`:360-371` |

审批弹窗（`submitVerify.vue`）字段：消息提醒（站内信默认选中且禁用，可加邮件/短信）、附件（办理中且非终止流程时，`fileUpload` 限 `doc/xls/ppt/txt/pdf/xlsx/docx/zip` ≤20MB）、抄送、终止原因（终止流程时只读）、审批意见；底部按钮按任务状态显示：提交、委托、转办、加签、减签、终止、撤回、退回、取消（`:4-68`）。

### 4.4 审批记录

| 项 | 事实 | 依据 |
|---|---|---|
| 前端组件 | 「审批记录」弹窗：两个页签「流程图」（`BpmnView` 高亮历史节点/当前节点）与「审批信息」表格：序号、任务名称、办理人（多候选用 tag）、状态、审批意见、开始时间、结束时间、运行时长、附件（popover 列表 + 下载） | `web:src/components/Process/approvalRecord.vue:3-47`、`:70-87` |
| 后端接口 | `GET /workflow/processInstance/getHistoryRecord/{businessKey}` 返回 `List<ActHistoryInfoVo>`；按 `ACT_HI_TASKINST` 查询该 businessKey 的任务历史，合并 Flowable `getProcessInstanceComments`（填 `comment`、`status`/`statusName`）与 `getProcessInstanceAttachments`（按 taskId 归到 `attachmentList`）；未结束任务状态 `waiting`，已结束按意见类型译中文（`TaskStatusEnum.findByStatus`）；同一节点多任务（会签）合并为一条；待办排前、已办排后 | `ActProcessInstanceServiceImpl.java:487-573`；`TaskStatusEnum.java:17-92`；`ActProcessInstanceController.java:85` |
| 流程图 | `GET /workflow/processInstance/getHistoryImage/{businessKey}` 生成高亮 PNG（Base64）；`GET /getHistoryList/{businessKey}` 返回 XML+节点完成态+历史列表 | `ActProcessInstanceServiceImpl.java:283-384` |
| 业务页入口 | 如隐患治理列表行操作「流程进度」（`v-hasPermi="['system:hazardTreatment:progress']"`）打开审批记录弹窗；「审批」按钮权限 `system:hazardTreatment:approve` | `web:src/views/hazardrectification/hazardTreatment/index.vue:462-495`、`:763-776` |
| APP | `GET /workflow/processInstance/getHistoryRecord/{businessKey}` → `getProgressNodeList` | `appk:net/api/ApiService.kt:485-488` |

### 4.5 业务记录上的状态、当前节点、当前办理人写回

| 数据 | 写回位置与时机 | 依据 |
|---|---|---|
| 流程实例业务状态 | Flowable `ACT_HI_PROCINST.BUSINESS_STATUS_`：启动=`draft`、提交完成首节点=`waiting`、退回=`back`、撤销=`cancel`、完成=`finish`、作废=`invalid`、终止=`termination`；前端字典 `wf_business_status` 展示 | `ActTaskServiceImpl.java:370`、`:1621`、`:2022-2025`；`BusinessStatusEnum.java:22-58`；`taskWaiting.vue:55-59` |
| 作业票业务状态 `work_status` | `completeTask`/退回/委托办结后同一事务内 `syncWorkTicketStatusAfterComplete`：取当前停留人工节点的 `flowable:WorkTicketStatus`（流程已结束取实际执行到的结束节点配置；未配置按票种给终态；已验收按有效期判断是否超期验收 5），更新业务表 `work_status`；停留节点未配置状态时抛「节点未配置作业票状态，审批节点或者结束节点！」 | `ActTaskServiceImpl.java:1936-1939`、`:2069-2118`、`:2261-2354`、`:1610`、`:8761`、`:8949` |
| 隐患状态 `hazard_status` | 仅 `processDefinitionKey='hazard_record'`：每次办理/退回后按停留节点（或实际结束节点）的 `WorkTicketStatus` 槽位值（按 `hazard_status` 字典解释）直接 `UPDATE dp_hazard_treatment` | `ActTaskServiceImpl.java:2133-2177`、`:2187-2248` |
| 隐患「下一节点审批人」 `next_task_assigne` | 办理后（`fillHazardNextTaskAssignee`）、退回后（`fillHazardBackProcessAssignee`）、转办后（转办目标人）把下一节点解析出的审批人 personId 逗号串写入隐患表；列表查询时把这串翻译成姓名 | `ActTaskServiceImpl.java:1374-1433`、`:1941-1949`、`:8439-8451`；`ListDemo.java:163-183` |
| 作业票当前节点名称/办理人 | 业务表未持久化「当前节点名称/办理人」字段；查询票详情/列表时实时向流程取：`getTaskNodeName(workId)` 取当前任务名或按状态取结束/停留节点名，任务办理人从 Flowable 任务/候选人取 | `WorkTicketQueryServiceImpl.java:586-604`、`:1005-1046`；`ActTaskServiceImpl.java:4216-4256`（`getCurrentApprovalInfo`）、`:6326-6386`（`getCurrentTaskAssignee`） |
| 列表展示用的 `taskName`/`isAssignee` | 业务配置 DTO 返回 `taskName`、`taskId`、`isAssignee`（当前用户是否可办理）、`isClaim` 等 | `WorkTicketQueryServiceImpl.java:588-604`、`:1005-1030` |

### 4.6 审批中能否编辑业务表单

- **按节点字段权限控制**：节点上配了 `isEditKey` 的字段可编辑、`isShowFlagKey` 可见、`isRequiredKey` 必填；未在任一集合里的字段不可见；后端接口 `getCustomFieldConfig(taskId)` 提供权限（`TaskServiceImpl.java:529-587`），业务表单按此渲染可编辑态。
- **按流程状态限制入口**：`myDocument` 只允许 `draft/cancel/back` 状态修改/删除，`waiting` 只允许撤销（`myDocument.vue:74-91`）；审批办理入口只在任务待办与审批按钮出现（如隐患：`handleStatus=1` 且 `isAssignee` 为真才显示审批，`hazardTreatment/index.vue:467-475`、`:767-776`、`hazardTreatment/components/create/index.vue:1640`）。
- **审批中（waiting）**：只有当前任务办理人从待办/审批入口打开表单，按该节点的字段权限编辑，再通过 `completeTask` 推进；非办理人只能查看。工作票保存链路 `getOperationButtonsByWorkStatus(sonContext)` 按状态返回可执行操作（`WorkTicketQueryServiceImpl.java:605-607`）。
- 实际后端保存接口是否再按节点字段权限做强校验：本次未逐接口核对（业务保存接口在 `system`/`workticket` 模块，各自校验），列为不确定项（第 7 节）。

### 4.7 APP 端怎么审批

| 项 | 事实 | 依据 |
|---|---|---|
| 入口 | 首页菜单「审批作业」「预约审批」进入审批列表；消息页有「全部 / 审批待办」两个页签（角标 `审批待办(N)`，消息分类 `msgCategory="审批待办"`） | `appk:ui/main/tab/frg/TabHomeFrg.kt:147`、`:182`；`TabMsgFrg.kt:35`、`:79`、`:101`、`:215` |
| 列表 | `ApprovalFrg`（`approvalType=0` 待办 / `1` 我发起）：待办 `GET jobslip/workflowtask/getPageByTaskWait`，发起 `GET jobslip/workflowtask/getPageByJobSlipStart`；点击行带 `slipId/taskId/type=approval/appKey/status/jobSlipType` 打开 `BaseJobAct`（业务表单页） | `appk:ui/ticket/home/approval/frg/ApprovalFrg.kt:19-63`；`appk:net/api/ApiService.kt:401-450` |
| 表单与提交 | 业务表单页（各票种 Fragment 复用 `BaseJobFrg`/`BaseJobVm`）按 `saveType`（0 暂存 / 1 提交或审批 / 3 审批）切换按钮文案（如「提交审批」），审批时校验必填后调 `POST workflow/task/completeTask`；首次提交调 `POST workflow/task/startWorkFlow` | `appk:ui/ticket/working/base/frg/BaseJobFrg.kt:37`、`:84`、`:125`、`:212`；`appk:ui/ticket/working/base/vm/BaseJobVm.kt`；`ApiService.kt:368-399` |
| 是否可办理 | `GET workflow/task/isAssignee/{taskId}` | `ApiService.kt:493-494`；`BaseJobVm.kt:96-104` |
| 审批动作 | 终止 `terminationTask`；驳回 `backProcess`（先 `getTaskById` 取 processInstanceId 再 `getTaskNodeList/{processInstanceId}` 取可驳回节点）；转办 `transferTask` | `ApiService.kt:499-534`；`BaseJobVm.kt:150-210` |
| 流程进度 | `GET workflow/processInstance/getHistoryRecord/{businessKey}` 展示节点进度 | `ApiService.kt:485-488` |
| 签字/人脸 | 业务页内含人脸签字与位置校验（`getIsAssignee` 结果、`getNodeInfoByModelKey` 返回 `needPositionVerify/needFaceSign`） | `TaskServiceImpl.java:846-875`；`ApiService.kt:493` |

---

## 5. 权限

| 维度 | 事实 | 依据 |
|---|---|---|
| 谁能配置流程 | 配置端是独立菜单/页面：流程模型/定义/表单/分类菜单由 `sys_menu` 下发（`5.3.7_5.3.8.sql:5045-5061`）；票据配置页入口与按钮通过 `v-hasPermi`（表单设计按钮 `system:customFieldConfig:*`、基础配置发布 `workticket:jobTicketRuleConfig:edit`），**「流程发布」按钮未见 `v-hasPermi`**；隐患配置页签也未见按钮权限 | `jobTicketConfig/index.vue:63-72`、`:178-195`；`hdmangeconfig/index.vue:175-180` |
| 后端配置接口鉴权 | `WfCategoryController`、`WfFormManageController`、`WfFieldVisibilityControlController`、`ActTaskOperationLogController`、`ActTaskSignaturePhotoController`、`TestLeaveController` 方法带 `@SaCheckPermission`；**`ActModelController`、`ActProcessDefinitionController`、`ActProcessInstanceController`、`ActTaskController`、`WfDefinitionConfigController` 未带 `@SaCheckPermission`**（可能由网关/菜单鉴权，本次未确认） | 各 Controller 源码，见第 1.2 节路径 |
| 谁能看审批记录 | 审批记录组件本身无权限判断，权限在业务页按钮上（如隐患 `system:hazardTreatment:progress`）；后端 `getHistoryRecord` 无 `@SaCheckPermission`，按 businessKey 即可查 | `approvalRecord.vue`；`ActProcessInstanceController.java:85`；`hazardTreatment/index.vue:464` |
| 数据权限与审批的关系 | 待办/已办/抄送/我发起的均按「当前用户与任务的直接关系」（办理人/候选人[用户/角色/岗位/部门]/发起人/抄送人）过滤；**未叠加业务模块的数据范围（Role.dataScope 等）**；租户隔离由 `TenantHelper` 做。待办候选组把当前用户角色 id、岗位 id、部门 id 都拼进 `GROUP_ID_ IN (...)` | `ActTaskServiceImpl.java:7194-7249`、`:7314-7372`、`:761-810`；`ActProcessInstanceServiceImpl.java:763-764`；`BusinessStatusEnum` 之外无 dataScope 引用 |
| 配置者可见全量待办/流程实例 | 提供租户级「待办任务/已办任务/运行中实例/已完成实例」列表（`getPageByAllTaskWait/Finish`、`getPageByRunning/Finish`），无附加权限注解 | `ActTaskServiceImpl.java:7257-7306`；`ActProcessInstanceServiceImpl.java:168-274`；`allTaskWaiting.vue` |
| 按钮权限项 | 流程/任务页自身操作按钮基本未用 `v-hasPermi`（待办「办理」、模型「设计/部署/删除」、流程定义「挂起/历史/删除/绑定」、任务办理弹窗按钮都无 `v-hasPermi`）；业务页审批按钮有（隐患 `system:hazardTreatment:approve/progress`；作业票终止相关 `workticket:...`） | `taskWaiting.vue:61-65`；`model/index.vue`；`processDefinition/index.vue`；`submitVerify.vue`；`hazardTreatment/index.vue:462-476` |
| 操作日志/签字照片管理页权限 | `workflow:taskOperationLog:list/query/add/edit/remove/export`、`workflow:taskSignaturePhoto:*` | `ActTaskOperationLogController.java:42-100`；`ActTaskSignaturePhotoController.java:42-100` |
| 认领/候选人校验 | `getTaskByCurrentUser(taskId)` 校验当前用户是办理人或候选人；`addMultiInstanceExecution` 对非超管/租户管理员追加 `taskCandidateOrAssigned(当前用户)` | `ActTaskServiceImpl.java:8510-8516`；`WorkflowUtils.java`（`getTaskByCurrentUser*`） |

---

## 6. 对外接口

### 6.1 HTTP 接口一览（均为 `/workflow` 前缀）

| 分组 | 接口（方法 + 路径） | 依据 |
|---|---|---|
| 模型 | `GET /model/list`、`POST /model/save`、`GET /model/getInfo/{id}`、`GET /model/getInfoByModelKey/{key}`、`PUT /model/update`、`PUT /model/editModelXml`、`DELETE /model/{ids}`、`POST /model/modelDeploy/{id}`、`POST /model/intermediateCodedeploy/{id}`、`GET /model/export/zip/{modelIds}`、`POST /model/copyModel` | `ActModelController.java:51-171` |
| 流程定义 | `GET /processDefinition/list`、`GET /processDefinition/getListByKey/{key}`、`GET /processDefinition/definitionImage/{id}`、`GET /processDefinition/definitionXml/{id}`、`DELETE /processDefinition/{deploymentIds}/{processDefinitionIds}`、`PUT /processDefinition/updateDefinitionState/{id}`、`PUT /processDefinition/migrationDefinition/{current}/{from}`、`PUT /processDefinition/convertToModel/{id}`、`POST /processDefinition/deployByFile` | `ActProcessDefinitionController.java:45-142` |
| 流程实例 | `GET /processInstance/getPageByRunning`、`getPageByFinish`、`getHistoryImage/{businessKey}`、`getHistoryList/{businessKey}`、`getHistoryRecord/{businessKey}`、`getPageByCurrent`、`POST deleteRunInstance`、`POST cancelProcessApply/{businessKey}`、`POST taskUrging`、`DELETE deleteRunAndHisInstance/{businessKeys}`、`DELETE deleteFinishAndHisInstance/{businessKeys}` | `ActProcessInstanceController.java:45-155` |
| 任务 | `POST /task/startWorkFlow`、`POST /task/completeTask`、`GET /task/getFormNodeInfo/{taskId}`、`GET /task/isAssignee/{taskId}`、`GET /task/isAssigneeAndIsFaceSign/{taskId}`、`GET /task/getPageByTaskWait`、`getPageByAllTaskWait`、`getPageByTaskFinish`、`getPageByTaskCopy`、`getPageByAllTaskFinish`、`POST /task/claim/{taskId}`、`claimNoUserId/{taskId}`、`returnTask/{taskId}`、`delegateTask`、`terminationTask`、`transferTask`、`addMultiInstanceExecution`、`deleteMultiInstanceExecution`、`backProcess`、`GET /task/getTaskById/{taskId}`、`PUT /task/updateAssignee/{taskIds}/{userId}`、`GET /task/getInstanceVariable/{taskId}`、`GET /task/getTaskNodeList/{processInstanceId}`、`GET /task/getTaskUserIdsByAddMultiInstance/{taskId}`、`GET /task/getListByDeleteMultiInstance/{taskId}` | `ActTaskController.java:68-431` |
| 表单 | `GET /formManage/list`、`list/selectList`、`/formManage/{id}`、`POST/PUT/DELETE`、`GET /formManage/launchConfig/{formId}`、`POST /formManage/launchConfig/addOrEdit`、`GET /formManage/nodelist/{formId}` | `WfFormManageController.java`（`web:src/api/workflow/formManage/index.ts`） |
| 分类 | `GET /category/list`、`list/exclude/{id}`、`GET /category/{id}`、`POST/PUT/DELETE` | `WfCategoryController.java`（`web:src/api/workflow/category/index.ts`） |
| 定义绑定 | `GET /definitionConfig/getByDefId/{definitionId}`、`POST /definitionConfig/saveOrUpdate`、`DELETE /definitionConfig/{ids}`、`GET /definitionConfig/getByTableNameNotDefId/{tableName}/{definitionId}` | `WfDefinitionConfigController.java` |
| 字段显隐 | `/fieldVisibilityControl/list`、`/export`、`/query`、`/getInfo/{id}`、`/add`、`/addOrEdits` 等 | `WfFieldVisibilityControlController.java:42-110` |

### 6.2 跨模块服务接口（`com.welleyao.common.core.service.wockerflow`）

| 接口 | 主要方法 | 依据 |
|---|---|---|
| `TaskService` | `startWorkFlow(StartProcessDTOBo)`、`autoCompleteTask(taskId, loginUser, signature)`、`completeTaskCommon`、`getFormNode(taskId, appkey, tenantId)`、`getCustomFieldConfig(taskId/ (businessKey,nodeKey)/ ...)`、`isAssignee(taskId)`、`isClaim`、`isNeedFaceSign`、`isNeedPositionVerify`、`getTaskNameByTaskId`、`getCurrentApprovalInfo`、`getProcessRecordByBusinessKey`、`terminationTaskComment`、`terminateByBusinessKey`、`getTaskAssignee` 等 | `plus:welleyao-common/welleyao-common-core/src/main/java/com/welleyao/common/core/service/wockerflow/TaskService.java:13-412` |
| `WorkflowService` | `deleteRunAndHisInstance`、`getBusinessStatusByTaskId`、`getBusinessStatus`、`getIdOrStatus`、`setVariable(s)/setVariableLocal(s)`、`getInstanceIdByBusinessKey` | `.../WorkflowService.java`（实现 `WorkflowServiceImpl.java:31-144`） |
| `ActModelService` | `saveNewModel(ModelComBo)`、`modelDeploy`、`intermediateCodedeploy`、`getModelInfoByKey`、`deleteModelByKey`、`syncModelByDefinition` 等 | `.../ActModelService.java:23-53`；实现 `ActModelServiceImpl.java` |
| `ActProcessInstanceService` | `deleteRunAndHisInstance(businessKeys, tenantId)`、`deleteFinishAndHisInstance` | `.../ActProcessInstanceService.java` |
| `FormManageService` | `queryDTOByIds/ById`、`queryAppById`、`queryNodeByAppKey`、`queryIdByName` | `.../FormManageService.java:16-21` |
| `WfFieldVisibilityControlService` | `queryByModule`、`queryListCommon` | `.../WfFieldVisibilityControlService.java` |
| `TaskAssigneeService` | 按角色/岗位/部门/人员分页查询办理人候选 | `.../TaskAssigneeService.java:19-43` |

### 6.3 已接入业务示例

#### 6.3.1 作业票（welleyao-workticket + welleyao-system）

1. **配置**：票据类型（`wt_job_ticket_type`）持有 `flow_model_key`/`apply_flow_model_key`/`terminate_flow_model_key`（`WtJobTicketType.java:63-73`），新建类型时自动建对应流程模型（`WtJobTicketTypeServiceImpl.java:372-387`）；票据配置页「流程设计」页签按 key 读模型 XML、设计器内保存到模型、点「流程发布」调 `intermediateCodedeploy`（`jobTicketConfig/index.vue:1009-1026`、`:1180-1195`、`:1296-1321`）。
2. **保存并启动**：`WorkTicketSubmissionServiceImpl` 落业务表后 `startWorkflow(contextBean, id, typeDto.getFlowModelKey(), fieldValueMap)`（`:375-378`、`:464-465`），流程变量把整张票字段放进 `entity`，供连线条件 `${entity.xxx=="yyy"}` 求值；首节点自动办结由业务侧 `autoCompleteTask` 完成（`SysHazardTreatmentSaveExecute.java:1687-1689` 同类做法）。
3. **审批**：业务详情页嵌入 `submitVerify` 审批弹窗（`hazardTreatment/components/create/index.vue:1059-1061`），提交 `completeTask`；节点权限与按钮由业务配置 DTO 返回（`WorkTicketQueryServiceImpl.java:588-608`、`:1005-1046`）。
4. **状态同步**：`completeTask` 内 `syncWorkTicketStatusAfterComplete` 回写 `wt_*_work_permit.work_status`（`ActTaskServiceImpl.java:1939`、`:2069-2118`）。
5. **APP**：`ApiService` 提供 `startWorkFlow`/`completeTask`/`getWaitJobList`/`getSelfJobList`/`getIsAssignee`/`backProcess`/`terminationTask`/`delegateTask`（`appk:net/api/ApiService.kt:368-534`）；列表 `ApprovalFrg` → 业务表单页 `BaseJobAct`。

#### 6.3.2 隐患治理（welleyao-dualprophylaxis + welleyao-system）

1. **配置**：`views/hazardrectification/hdmangeconfig/index.vue` 页签 1 嵌设计器 `flow-type="hazardManage"`（`:175-180`）；流程 key `hazard_record` 在 `wf_definition_config` 中绑定（`5.3.31_5.3.4.sql:4944`）；另有按模块的字段显隐配置页 `processconfig`。
2. **发起**：保存隐患时（`SysHazardTreatmentSaveExecute.processWorkPermit`）若开启子票且未启动流程，则 `StartProcessDTOBo{businessKey, tableName=workflowModelKey, variables:{entity:字段map}}` 调 `remoteTaskService.startWorkFlow`，再 `autoCompleteTask`，并按结果 `updateWtWorkPermitStatusCommon`（`:1662-1698`）。
3. **审批**：隐患列表行操作「审批」（权限 `system:hazardTreatment:approve`，`handleStatus=1`）打开业务表单弹窗（携带 `taskId/category/businessKey`），内部 `submitVerify` 弹窗办理；「流程进度」（`system:hazardTreatment:progress`）打开 `approvalRecord`（`hazardTreatment/index.vue:462-495`、`:752-776`；`hazardTreatment/components/create/index.vue:1059-1061`、`:1640`、`:1923-1966`）。
4. **状态/节点回写**：`completeTask` 同步 `hazard_status`（按节点配置的 `hazard_status` 值）并写 `next_task_assigne`（`ActTaskServiceImpl.java:2133-2177`、`:1941-1949`、`:1374-1433`）。

---

## 7. 不确定项（代码看不出来、需要问人）

1. **`wf_*` 表 DDL 缺失**：`script/sql` 中只见 `wf_category`/`wf_definition_config` 等数据 INSERT（`5.3.31_5.3.4.sql:4934-4972`），未见 `CREATE TABLE wf_*`；字段长度、索引、唯一约束需查生产库或建表脚本。Flowable 自带表由外部建表（`database-schema-update: false`，`application.yml:345`）。
2. **超时自动审批是否真的生效**：`application.yml:343` 配置 `async-executor-activate: false`，而 `GlobalFlowableListener` 依赖 `asyncExecutorActivate` 才创建超时定时 Job（`GlobalFlowableListener.java:54-55`、`:67`）。生产环境是否用其它配置覆盖、或超时任务由外部调度推进，代码无法确认。
3. **两套字段显隐配置的实际取舍**：`wf_field_visibility_control`（按业务模块）与 BPMN 节点扩展属性 `flowable:isShowFlagKey/isEditKey/isRequiredKey`（按节点）并存；哪套在哪个业务、哪个端生效，需业务方确认（`WfFieldVisibilityControlServiceImpl.java:217-238` 有 `queryByModule`/`queryListCommon`，但本次未追踪全部调用方）。
4. **配置接口鉴权缺口**：`ActModelController`、`ActProcessDefinitionController`、`ActProcessInstanceController`、`ActTaskController` 未见 `@SaCheckPermission`；是否由网关或菜单路由统一拦截、以及 `v-hasPermi` 未覆盖的「流程发布」按钮（`jobTicketConfig/index.vue:69-72`）在生产是否受限，需要确认。
5. **审批中保存的后端强校验**：节点字段权限（`getCustomFieldConfig`）在前端渲染与业务保存里如何强校验、是否阻止越权字段写入，需看各业务保存接口实现（本次未逐一核对 `system`/`workticket` 全部保存入口）。
6. **流程实例迁移是否实际使用**：`migrationDefinition` 只有 API 定义与后端实现（`ActProcessDefinitionServiceImpl.java:255-275`、`web:src/api/workflow/processDefinition/index.ts:102-108`），页面未见入口，需确认运维是否直接调接口。
7. **`wf_form_node` / `wf_form_node_launch_config` 的 APP 用途**：`WfFormManageService.queryNodeByAppKey` 与 `queryNodeListByFormId` 生成节点权限（`WfFormManageServiceImpl.java:79-97`、`WfFormNodeServiceImpl.java:165-180`），本次未在 APP 代码里逐一追踪该节点权限的消费位置。
8. **`wt_flow_node_choose_record` 的查询/展示入口**：实体与写入逻辑可确认（`ActTaskServiceImpl.java:6978-7013`），未找到对应的管理端查询页面，是否需要留痕查询需确认。
9. **流程分类与业务模块的关系**：`wf_category` 用于流程定义/表单分类，和作业票「票据类型」（`wt_job_ticket_type`）是两套分类，线上如何命名、权限如何划分需确认（`WfCategoryController` / `WfFormManageController`）。
10. **生产环境 Flowable 版本与社区版/商业版差异**：pom 为 7.0.1（`pom.xml:52`），但 `flowable-json-converter` 显式指定 6.8.0（`welleyao-workflow/pom.xml:52-54`），是否存在兼容处理需确认。

---

## 参考文件清单（本文实际阅读过的文件）

**后端（plus:）**

- `pom.xml`
- `welleyao-hse/src/main/resources/application.yml`
- `welleyao-modules/welleyao-workflow/pom.xml`
- `welleyao-modules/welleyao-workflow/src/main/java/com/welleyao/workflow/common/constant/FlowConstant.java`
- `.../workflow/common/enums/TaskStatusEnum.java`
- `.../workflow/controller/ActModelController.java`、`ActProcessDefinitionController.java`、`ActProcessInstanceController.java`、`ActTaskController.java`、`ActTaskOperationLogController.java`、`ActTaskSignaturePhotoController.java`、`WfCategoryController.java`、`WfDefinitionConfigController.java`、`WfFieldVisibilityControlController.java`、`WfFormManageController.java`
- `.../workflow/domain/WfDefinitionConfig.java`、`WfFormManage.java`、`WfFormNode.java`、`WfNodeConfig.java`、`WfFieldVisibilityControl.java`、`WfCategory.java`、`WfTaskBackNode.java`、`WfFormNodeLaunchConfig.java`、`WtFlowNodeChooseRecord.java`、`ActTaskConfigInfo.java`、`ActTaskOperationLog.java`、`ActTaskSignaturePhoto.java`、`ActHiProcinst.java`、`ActHiTaskinst.java`
- `.../workflow/domain/vo/TaskVo.java`
- `.../workflow/service/impl/ActModelServiceImpl.java`、`ActProcessDefinitionServiceImpl.java`、`ActProcessInstanceServiceImpl.java`、`ActTaskServiceImpl.java`（分段阅读）、`TaskServiceImpl.java`、`WfDefinitionConfigServiceImpl.java`、`WfFieldVisibilityControlServiceImpl.java`、`WfFormNodeLaunchConfigServiceImpl.java`、`WfFormNodeServiceImpl.java`、`WfNodeConfigServiceImpl.java`、`WfTaskBackNodeServiceImpl.java`、`ActTaskOperationLogServiceImpl.java`、`WorkflowServiceImpl.java`
- `.../workflow/flowable/config/FlowableConfig.java`、`GlobalFlowableListener.java`
- `.../workflow/flowable/handler/FlowProcessEventHandler.java`、`TaskTimeoutJobHandler.java`
- `.../workflow/flowable/cmd/UpdateBusinessStatusCmd.java`（类名引用）
- `.../workflow/listener/TaskOperationEventListener.java`、`TaskSignaturePhotoListener.java`
- `.../workflow/utils/ModelUtils.java`
- `.../workflow/mapper/*.xml`（`ActTaskMapper.xml`、`WfFormManageMapper.xml`、`WfFormNodeMapper.xml`、`WfFormNodeLaunchConfigMapper.xml` 等）
- `welleyao-common/welleyao-common-core/.../enums/BusinessStatusEnum.java`、`enums/HazardDefaultFieldEnum.java`（引用）
- `welleyao-common/welleyao-common-core/.../service/wockerflow/{ActModelService,ActProcessInstanceService,FormManageService,TaskAssigneeService,TaskService,WorkflowService}.java`
- `welleyao-modules/welleyao-workticket/.../domain/WtJobTicketType.java`、`service/impl/WtJobTicketTypeServiceImpl.java`、`domain/vo/WtJobTicketTypeVo.java`（引用）
- `welleyao-modules/welleyao-system/.../model/workticket/WorkTicketSubmissionServiceImpl.java`、`WorkTicketQueryServiceImpl.java`、`model/hazardtreatment/SysHazardTreatmentSaveExecute.java`、`model/script/ListDemo.java`（引用）
- `welleyao-modules/welleyao-jobslip/.../controller/JsWorkFlowTaskController.java`（引用）
- `welleyao-modules/welleyao-dualprophylaxis/.../controller/DpHazardTreatmentController.java`（引用）
- `script/sql/upsql/5.3.31_5.3.4UP/5.3.31_5.3.4.sql`、`5.3.75_5.3.8UP/5.3.75_5.3.8.sql`、`5.3.7_5.3.8UP/5.3.7_5.3.8.sql`

**前端（web:）**

- `package.json`
- `src/views/jobslipthree/jobTicketConfig/index.vue`
- `src/views/hazardrectification/hdmangeconfig/index.vue`、`components/create/index.vue`（片段）
- `src/views/hazardrectification/hazardTreatment/index.vue`、`components/create/index.vue`（片段）
- `src/views/hazardrectification/processconfig/index.vue`
- `src/views/workflow/model/index.vue`、`processDefinition/index.vue`、`formManage/index.vue`、`columns.tsx`、`category/index.vue`、`processInstance/index.vue`（列表）、`task/taskWaiting.vue`、`taskFinish.vue`、`myDocument.vue`、`taskCopyList.vue`、`allTaskWaiting.vue`
- `src/components/BpmnDesign/index.vue`、`src/components/BpmnDesignhdt/index.vue`
- `src/components/Process/approvalRecord.vue`、`submitVerify.vue`、`multiInstanceUser.vue`（引用）
- `src/bpmnhdt/index.vue`、`types.ts`、`assets/showConfig.ts`、`assets/defaultXML.ts`、`assets/lang/zh.ts`、`assets/module/Palette/CustomPaletteProvider.ts`、`hooks/usePanel.ts`、`panel/index.vue`、`panel/TaskPanel.vue`（分段）、`panel/StartEndPanel.vue`、`panel/ProcessPanel.vue`、`panel/GatewayPanel.vue`、`panel/ParticipantPanel.vue`、`panel/SequenceFlowPanel.vue`（分段）、`panel/SubProcessPanel.vue`、`panel/property/DueDate.vue`
- `src/bpmn/index.vue`（引用）、`src/bpmn/assets/module/Palette/CustomPaletteProvider.ts`、`src/bpmn/panel/index.vue`、`src/bpmn/panel/TaskPanel.vue`（片段）
- `src/api/workflow/model/index.ts`、`types.ts`；`definitionConfig/index.ts`；`task/index.ts`；`processInstance/index.ts`；`formManage/index.ts`；`processDefinition/index.ts`；`category/index.ts`；`workflowCommon/index.ts`；`nodeConfig/types.ts`

**APP（appk:）**

- `net/api/ApiService.kt`（片段）
- `ui/ticket/home/approval/frg/ApprovalFrg.kt`
- `ui/ticket/working/base/vm/BaseJobVm.kt`、`ui/ticket/working/base/frg/BaseJobFrg.kt`（片段）
- `ui/main/tab/frg/TabMsgFrg.kt`、`TabHomeFrg.kt`（片段）
- `ui/main/bean/MsgListBean.kt`（片段，示例消息）
