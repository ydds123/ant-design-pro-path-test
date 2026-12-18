# R5 调研：现有系统「隐患治理」现状（只读）

> 任务：`docs/lowcode-engine-demo/tasks/R5-隐患治理现状调研.md`
> 范围：只读 `E:\HSE\welleyao-hse-plus`、`E:\HSE\welleyao-hse-web`、`E:\HSE\welleyao-hse-app`（未修改、未提交任何文件）。
> 口径：静态阅读代码与 SQL（未运行现有系统）；行号取阅读时的主工作树，未读 `.worktrees/` 分支副本。SQL 是仓库里的初始化/升级脚本，实际运行库可能已再次配置（尤其选项、默认值、节点字段权限）。

## 0. 路径基准与资料缺口

| 简称 | 实际路径 |
|---|---|
| `plus:` | `E:\HSE\welleyao-hse-plus`（Java 17 + Spring Boot，多模块） |
| `web:` | `E:\HSE\welleyao-hse-web`（Vue 3 + Element Plus） |
| `app:` | `E:\HSE\welleyao-hse-app`（Android，Kotlin + MVVM） |
| `repo:` | 本工作区 `C:\Users\rd001\orca\workspaces\ant-design-pro-path-test\lowcode-R5` |

**必须先说明的资料缺口（影响“每个环节字段权限”和“分支条件”的精确还原）**：

1. 隐患流程的 **BPMN XML / 模型**（节点名称、连线条件表达式、各节点 `flowable:isShowFlagKey/isEditKey/isRequiredKey`、审批人配置、结束节点状态）保存在数据库 Flowable 表（`ACT_RE_MODEL` / `ACT_GE_BYTEARRAY`）与 `wf_definition_config` 中；仓库 SQL 只有 `wf_definition_config` 的一行（`plus:script/sql/upsql/5.3.31_5.3.4UP/5.3.31_5.3.4.sql:4944`：`table_name='hazard_record'`, `process_key='hazard_record'`, `version=56`）。**用户 2026-12-17 已提供实际流程定义 `隐患登记.bpmn20.xml`**，实际节点/连线/字段权限见 §2.5；2.2/2.3 的推断仅保留作代码对照。
2. 字段的**默认选项、必填、可编辑**在 `sys_field_advanced_config` / `wf_field_visibility_control` / BPMN 节点属性中；仓库 SQL 只导出了部分字段配置（`中代码-隐患治理.sql`），没有所有高级配置行，也没有 `sys_custom_field_show_config` 行。
3. 隐含字典（`deal_opinion`、`area_message`、`ins_plan_troubleshoot_type`、`hazard_status`）的完整 `sys_dict_data` 行不在仓库 SQL 中；可确认的取值来自 Java 枚举与字典读取代码，已标注。

---

## 1. 数据结构

### 1.1 一张业务表，四段是字段分组，不是子表

- 业务表：`dp_hazard_treatment`（`plus:welleyao-modules/welleyao-dualprophylaxis/src/main/java/com/welleyao/dualprophylaxis/domain/DpHazardTreatment.java:23`）。
- 一条隐患 = 一行 `dp_hazard_treatment`；登记、属地确认、整改结果、整改验收是**同一张表上的字段分组**，不是四张表：
  - `中代码-隐患治理.sql` 中 4 个分组行（`field_type='1'` 模块行）：`隐患登记`（`:2`，`module_vertical_sort=1`）、`属地确认`（`:6`，`=2`）、`整改结果`（`:4`，`=3`）、`整改验收`（`:8`，`=4`），另有隐藏后台分组 `隐患信息（后台信息）`（`:38`，`module_vertical_sort=0`）。
  - 所有业务字段都以 `db_field` 作为**物理列**挂在同一张 `dp_hazard_treatment` 表上；新增字段通过动态 `ALTER TABLE ... ADD COLUMN` 建列（`plus:welleyao-modules/welleyao-system/src/main/java/com/welleyao/system/service/impl/SysCustomFieldConfigServiceImpl.java:609-635`），保存时按字段 `dbField` 动态拼 SQL 写表（`plus:welleyao-modules/welleyao-system/src/main/java/com/welleyao/system/service/model/hazardtreatment/SysHazardTreatmentSaveExecute.java:1808,1900-1919,1954-1969`）。
- **一条隐患只有一条整改结果、一条验收结果**：表里是 `rectify_user_name`、`treatment_deadline`、`rectify_fund`、`post_rectify_photo`、`acceptance_status`、`acceptance_user_name`、`acceptance_time` 单值列（`DpHazardTreatment.java:145-177`），没有整改/验收子表，也没有“多次整改/多次验收”结构；历史动作在流程任务/审批意见里（见 1.4）。
- 附件（整改前/后照片）也是同一行的单列字符串，存逗号分隔的 OSS id（`DpHazardTreatment.java:88-90,150-153`；后台查询时按 id 反查文件并拆成 `oosIdAndUrl` 列表，`SysHazardTreatmentQueryExecute.java:1992-2021,2119-2148`）。

### 1.2 实体与物理列

`DpHazardTreatment.java` 主要字段（`:29-219`）：

| 字段 | 含义 | 字段 | 含义 |
|---|---|---|---|
| `id` | 主键 | `hazardStatus` | 隐患状态（`:65`） |
| `hazardCode` | 隐患编码（`:61`） | `hazardCategory` | 隐患类别（`:70`） |
| `rectifySource` | 整改来源（`:75`） | `hazardName` / `hazardDescription` | 隐患名称/描述（`:80,85`） |
| `preRectifyPhoto` | 整改前照片（`:90`） | `registerTime` / `registerUserName` | 登记时间/登记人姓名（`:96,101`） |
| `reasonAnalysis` / `controlMeasure` | 原因分析/控制措施（`:106,111`） | `hazardLevel` / `hazardSource` / `hazardType` | 隐患等级/来源/类型（`:116,121,126`） |
| `treatmentType` | 治理类型（`:131`） | `occurStage` | 发生环节（`:136`） |
| `treatmentDeadline` | 隐患治理期限（`:147`） | `postRectifyPhoto` | 整改后照片（`:153`） |
| `rectifyFund` / `rectifyUserName` | 整改资金/整改责任人（`:157,161`） | `acceptanceStatus` / `acceptanceUserName` / `acceptanceTime` | 验收情况/验收人姓名/验收人时间（`:167,172,177`） |
| `isPackageDuty` | 是否包保履职（`:199`） | `inspectionItemId` / `inspectionCheckType` / `inspectionDangerType` / `workArea` | 检查项、专项检查类型、危险类型、工作区域（`:204-219`） |

`TenantEntity` 还带 `tenant_id`、`del_flag`、`create_dept/create_by/create_time/update_by/update_time` 等审计列；升级脚本又加了 `custom_filed_version`（字段版本）、`inspection_item_id`、`inspection_check_type`、`inspection_danger_type`（`plus:script/sql/upsql/5.3.3_5.3.31UP/5.3.3_5.3.31UP.sql:5`；`5.3.7_5.3.8UP/5.3.7_5.3.8.sql:2081-2089`；`5.3.71_5.3.72UP/5.3.71_5.3.72.sql:147-155`）。`hazard_name/hazard_description` 后被扩为 `varchar(3000)`（`5.3.7_5.3.8UP/5.3.7_5.3.8.sql:4030-4042`）。

保存/查询还会用到枚举里的系统列名：`next_task_assigne`（下一节点审批人 personId 逗号串，`HazardDefaultFieldEnum.java:128-130`）、`register_time`、`register_user_name`、`hazard_code`、`custom_filed_version` 等；`next_task_assigne` 在仓库 SQL 中没找到建列语句，但代码会直接 `UPDATE` 该列（`ActTaskServiceImpl.java:1374-1390`），应在实际库存在。

### 1.3 字段分组与字段清单（初始化 SQL）

来源：`plus:script/sql/中代码sql/中代码-隐患治理.sql:2-88`。字段类型编号：2 单行文本、3 多行文本、4 数值、5 日期时间、6 选择器、7 附件（`TroubleTableCommListBean.kt:51-58` 同口径）。`is_show=1` 是列表列，`is_filter=1` 是筛选字段（`SysCustomFieldConfigServiceImpl.java:1907-1911`，查询筛选见 `web:.../hazardTreatment/index.vue:16`）。

| 分组 | 字段名 | 类型 | dbField | 选项/来源（代码可证） | 列表/筛选 | 依据 |
|---|---|---|---|---|---|---|
| 隐患登记 | 隐患名称 | 2 | hazard_name | — | show0/filter0 | `SQL:74` |
| 隐患登记 | 隐患描述 | 3 | hazard_description | — | show1/filter0 | `SQL:10` |
| 隐患登记 | 整改前照片 | 7 | pre_rectify_photo | 附件（OSS id 串） | show1/filter0 | `SQL:12` |
| 隐患登记 | 隐患区域（隐患位置） | 6 | yhqy | 分析对象选择器（后台按 `ins_analysisobject` 翻译，`ListDemo.java:114-120`） | show0/filter0 | `SQL:58`；`5.3.3_5.3.31UP.sql:59` |
| 隐患登记 | 责任部门 | 6 | zrbm | 部门选择器（`ListDemo.java:121-128`） | show0/filter1 | `SQL:60` |
| 隐患登记 | 部门责任人 | 6 | bmzrr | 人员选择器（`ListDemo.java:129-136`） | show0/filter0 | `SQL:62` |
| 隐患登记 | 现场是否处理 | 6 | clqk | 字典 `deal_opinion`（`ListDemo.java:91-97,137-143`；枚举 `DealOpinion.java:15-19`） | show1/filter0 | `SQL:64` |
| 隐患登记 | 登记人姓名 | 6 | register_user_name | 人员选择器；新建时后端写当前登录人 personId | show0/filter0 | `SQL:54`；`SaveExecute:1889` |
| 隐患登记 | 登记时间 | 5 | register_time | 日期；新建时后端写 new Date() | show0/filter0 | `SQL:56`；`SaveExecute:1888` |
| 属地确认 | 控制措施 | 3 | control_measure | — | show0/filter0 | `SQL:16` |
| 属地确认 | 原因分析 | 3 | reason_analysis | — | show0/filter0 | `SQL:14` |
| 属地确认 | 隐患等级 | 6 | hazard_level | 枚举 `一般隐患(1)/重大隐患(2)`（`HazardLevel.java:15-19`） | show1/filter1 | `SQL:18` |
| 属地确认 | 隐患来源 | 6 | hazard_source | 字典 `ins_plan_troubleshoot_type`（`DpHazardTreatmentServiceImpl.java:278,293-295`） | show1/filter1 | `SQL:20` |
| 属地确认 | 隐患类型 | 6 | hazard_type | 单值选择器；枚举 `HazardTypeEnum`：安全/工艺/电气/仪表/消防/总图/设备/其他（`HazardTypeEnum.java:15-43`）；从待上报隐患带入默认“安全”（`SysCustomFieldConfigServiceImpl.java:1637`） | show1/filter1 | `SQL:22` |
| 属地确认 | 治理类型 | 6 | treatment_type | 枚举 `即查即改(1)/限期整改(2)`（`TreatmentType.java:15-19`） | show1/filter1 | `SQL:24` |
| 属地确认 | 属地意见 | 6 | sdyj | 字典 `area_message`（`SQL:102,106`；枚举 `AreaMessage.java:15-27`） | show1/filter0 | `SQL:66` |
| 属地确认 | 确认人员 | 6 | qrry | 人员选择器；属地意见非空时后端写当前登录人 personId | show0/filter0 | `SQL:68`；`SaveExecute:1926-1934` |
| 属地确认 | 确认时间 | 5 | qrsj | 日期；属地意见非空时后端写当前时间 | show0/filter0 | `SQL:70`；`5.3.3_5.3.31UP.sql:67`；`SaveExecute:1936-1939` |
| 整改结果 | 隐患治理期限 | 5 | treatment_deadline | 日期时间 | show1/filter1 | `SQL:26` |
| 整改结果 | 整改责任人 | 6 | rectify_user_name | 人员选择器 | show1/filter1 | `SQL:32` |
| 整改结果 | 整改资金 | 4 | rectify_fund | 数值 | show1/filter1 | `SQL:30` |
| 整改结果 | 整改完成日期 | 5 | zgwcrq | 日期 | show0/filter0 | `SQL:72` |
| 整改结果 | 整改后照片 | 7 | post_rectify_photo | 附件（OSS id 串） | show1/filter0 | `SQL:28` |
| 整改验收 | 验收情况 | 3 | acceptance_status | 多行文本（库 `varchar(100)`，`5.3.3_5.3.31UP.sql:53`） | show0/filter0 | `SQL:76` |
| 整改验收 | 验收人姓名 | 6 | acceptance_user_name | 人员选择器 | show0/filter0 | `SQL:34` |
| 整改验收 | 验收人时间 | 5 | acceptance_time | 日期时间 | show0/filter0 | `SQL:36` |
| 后台信息 | 风险分析对象编码 | 2 | risk_object_code | 内部字段 | show0/filter0 | `SQL:40` |
| 后台信息 | 管控措施主键 | 2 | control_measure_id | 内部字段 | show0/filter0 | `SQL:42` |
| 后台信息 | 隐患排查记录Id | 2 | hazard_check_id | 内部字段 | show0/filter0 | `SQL:44` |
| 后台信息 | 企业编码 | 2 | enterprise_code | 内部字段 | show0/filter0 | `SQL:46` |
| 后台信息 | 隐患状态 | 6 | hazard_status | 流程节点回写；字典 `hazard_status`（`ActTaskServiceImpl.java:2123-2134`；`DpHazardTreatmentServiceImpl.java:280-285`） | show1/filter1 | `SQL:48` |
| 后台信息 | 隐患类别 | 6 | hazard_category | 枚举 `其他隐患(0)/主要负责人登记隐患(1)/技术负责人登记隐患(2)/操作负责人登记隐患(3)`（`HazardCategory.java:15-33`）；旧脚本在后台分组且 show0 | show0/filter0 | `SQL:50` |
| 后台信息 | 整改来源 | 6 | rectify_source | 枚举 `检查整改/事故管理/演练评价/双预防巡检/手动登记`（`RectifySource.java:15-31`）；手工登记写 `5` | show1/filter1 | `SQL:52` |

> 注：SQL 里 `隐患名称` 的 `is_show='0'`、`隐患描述` 的 `is_show='1'` 与直觉相反，说明这份初始化 SQL 可能比线上库旧；实际列表列以运行库字段配置为准。`隐患状态` 是**后台分组中的业务字段**，不是表单里让用户手填的普通字段（后文 2、5 节详述）。

### 1.4 流程相关数据

- 业务表 → 流程定义：`wf_definition_config.table_name='hazard_record'` 绑定 Flowable 流程 key `hazard_record`（`5.3.31_5.3.4.sql:4944`；启动时以 `tableName='hazard_record'` 查最新流程定义，`ActTaskServiceImpl.java:309-312`，隐患保存处传 `hazard_record`，`SysHazardTreatmentSaveExecute.java:1908-1919`）。
- 流程实例/任务/审批意见/附件沿用 Flowable 表（`ACT_RU_TASK`、`ACT_HI_TASKINST`、`ACT_HI_PROCINST`、`ACT_HI_COMMENT`、`ACT_HI_ATTACHMENT` 等，列表查询见 `DpHazardTreatmentMapper.xml:41-86`），加上扩展表 `wf_task_back_node`（可驳回节点）、`act_task_operation_log`（转办/委托日志）等（`repo:docs/lowcode-engine-demo/research/workflow-existing.md:83-107`）。
- 业务表冗余写回：`hazard_status`（当前状态）、`next_task_assigne`（下一节点审批人 id 串，`ActTaskServiceImpl.java:1374-1433,1941-1949`）；列表展示当前节点任务时从 Flowable 实时查（`DpHazardTreatmentMapper.xml:41-86`；`SysCustomFieldConfigServiceImpl.java:1924-1928` 增加“当前节点”列）。
- 数据只删标志 `del_flag`（`DpHazardTreatment.java:193-194`），删除链路 `delete_hazard_treatment`（`WorkflowCustomFieldEngineServiceImpl.java:374-375`）；APP 列表/详情另有 `queryDelFlagById` 校验（详见 6 节）。

---

## 2. 主线流程与分支

### 2.1 流程配置能力（现有平台）

- 流程引擎：Flowable 7.x；隐患配置页“流程设计”直接嵌扩展版 BPMN 设计器 `bpmn-designhdt`，`flow-type="hazardManage"`、`category-type="1"`（`web:src/views/hazardrectification/hdmangeconfig/index.vue:175-180`）；设计器按模型 key `hazard_record` 加载模型 XML（同文件 `:383-397`）。
- 节点能力（`web:src/bpmnhdt/panel/TaskPanel.vue`）：
  - 审批节点“专属配置”里可选“隐患状态”（`TaskPanel.vue:26,41-45`，值来自字典 `hazard_status`，`:587-589`）；结束节点同样可选“隐患状态”（`StartEndPanel.vue:49-65`）；设计器保存时校验隐患流程每个节点的隐患状态不能为空（`bpmnhdt/index.vue:612-622`）。
  - “表单内容”：按节点配置字段的显示/编辑/必填，存到 `flowable:isShowFlagKey/isEditKey/isRequiredKey`（`TaskPanel.vue:112-127,477-530,844-888`；`bpmnhdt/types.ts:77-81`）。
  - “审批人员”：按人员/部门/岗位/角色四个维度，可“指定 X”或“引用表单字段（仅人员/部门）”（`TaskPanel.vue:156-224`；`types.ts:202-271`）；隐患流程禁用“是否领用节点”（`TaskPanel.vue:145`）；另有节点流转方式（任意一人/比例通过，`:386-440`）、到期时间、优先级、签字人员、监听器。
  - 连线“逻辑流程”：按表单字段 `==` 值配置多条，行间 `并且/或者`，最多 10 条，生成 `${entity.dbField=="值"}`（`SequenceFlowPanel.vue:44-132,344-355,540-542`）。
  - 节点操作：转办、退回、终止等由运行时审批弹窗提供（现有平台不在节点上逐项开关；见 2.4）。
- 首节点与状态回写：启动流程后首个任务是申请人节点（R4 调研 `workflow-existing.md:221-228`），前端保存成功后立即 `completeTask` 推进（Web `create/index.vue:1998-2009`；APP `TroubleRegisterAct.kt:249-265`）。之后每次完成节点，`ActTaskServiceImpl.syncHazardStatusAfterComplete` 按**当前停留节点或实际执行到的结束节点**上配置的 `WorkTicketStatus` 槽位值（按 `hazard_status` 字典解释）更新 `dp_hazard_treatment.hazard_status`（`ActTaskServiceImpl.java:2133-2248`）；非法值只告警不阻断（`:2159-2164`）。

> ⚠️ 具体 BPMN XML、节点名、每个节点的审批人、字段权限、连线条件不在仓库（见第 0 节）。下文主线和分支按代码 + 仓库分析文档（`隐患治理低代码化可行性分析.md:237` 写“手工登记 → 属地确认 → 整改 → 验收”，`:69` 写“隐患有「非隐患」「隐患属实，整改有效」「已验收」等多个结束节点”）还原，标“推断”的部分需用户确认。

### 2.2 主线流程（推断主路径）

| 序号 | 环节（推断名） | 办理人 | 可用操作 | 操作后的状态 | 去向 | 依据（文件:行） |
|---|---|---|---|---|---|---|
| 1 | 登记/发起 | 发起人（当前登录用户） | 提交（新增并立即办结首任务）；列表删除；查看 | 新建即写 `1 待确认`（`SaveExecute:1871`）；提交后由首节点状态配置决定 | 首个审批节点（推断为“属地确认”） | `SaveExecute:1908-1919`（插入 + startWorkFlow）；`web:.../create/index.vue:1998-2009`、`app:.../TroubleRegisterAct.kt:249-265`（保存后 completeTask）；`DpHazardTreatment.java:65` |
| 2 | 属地确认 | BPMN 节点配置的审批人（人员/部门/岗位/角色，或引用表单字段；数据库配置，待确认） | 同意/提交、退回、转办、终止；Web 另有委托/加签/减签/抄送（视任务配置）；APP 提交/退回/转办/终止 | 节点状态写入 `hazard_status`（由该节点“隐患状态”配置）；写确认人/确认时间、按属地意见自动回填；写 `next_task_assigne` | 按属地意见分支：非隐患/整改有效→结束；指定整改责任人或自行整改→进入整改环节 | `TaskPanel.vue:41-45,112-127,156-224`；`ActTaskServiceImpl.java:1374-1390,2133-2248`；`SaveExecute:1925-1953`；`SaveDemo.java:94-180`；`SequenceFlowPanel.vue:44-132` |
| 3 | 整改（含指定整改责任人和期限） | BPMN 配置的整改环节审批人（可能为整改责任人/属地部门；待确认） | 同意/提交、退回、转办、终止；填写整改结果 | 节点状态（候选：`5 待分配`/`2 整改中`；由节点配置，旧脚本曾置 5）；提交到下一节点后按节点配置变为 `3 待验收`（推断） | 整改验收（或按退回回到上一节点） | `SaveExecute:1944-1953`；`HazardStatus.java:20,35`；`TaskPanel.vue:41-45`；`SaveDemo.java:97-117`（自行整改回填） |
| 4 | 整改验收 | BPMN 配置的验收审批人（待确认） | 同意/提交、退回、转办、终止；填写验收情况/验收人/验收时间 | 通过后到结束节点「已验收」，结束节点状态配置为 `4 已验收`（推断）；退回则按目标节点状态回写 | 结束节点「已验收」（或退回上一环节） | `ActTaskServiceImpl.java:2126`（多结束节点含已验收）；`SaveDemo.java:80-92`；`HazardStatus.java:30` |
| 5 | 结束 | 系统 | — | 按实际执行结束节点配置：`6 非隐患` / `4 已验收`（推断）；终止写 `13`（异常，见 4.9） | 流程结束，记录只读（Web/APP `isEnd` 隐藏编辑/操作） | `ActTaskServiceImpl.java:2126,2187-2232`；`ActTaskServiceImpl.java:7611-7616`（终止写 13）；`TroubleRegisterAct.kt:304-323`（isEnd 隐藏操作） |

### 2.3 分支表

| 编号 | 触发条件 | 走向/结果 | 证据与状态说明 |
|---|---|---|---|
| B1 | 属地意见 = `1 非隐患` | 结束节点「非隐患」；不进入整改/验收 | 选项取值 `AreaMessage.java:15`；结束节点名 `ActTaskServiceImpl.java:2126`；旧保存脚本注释掉的状态 6 见 `SaveDemo.java:167-172`、`5.3.31_5.3.4.sql:1576`；当前有效状态由结束节点配置，预期 `6 非隐患`（待确认） |
| B2 | 属地意见 = `2 隐患指定整改责任人和整改期限` | 进入“指定整改责任人/期限”或整改环节，再验收→结束「已验收」 | 选项 `AreaMessage.java:19`；旧脚本曾置 `5 待分配`（现注释，`SaveDemo.java:173-179`）；该分支不自动填整改人/期限；实际节点图待确认 |
| B3 | 属地意见 = `3 隐患属实，整改有效` | 走结束节点「隐患属实，整改有效」；跳过整改/验收环节（推断） | `AreaMessage.java:23`；`SaveDemo.java:118-161` 自动回填整改人=登记人、整改完成日期=登记时间、治理期限=登记时间、验收情况=同意、验收人=确认人、验收时间=确认时间；`ActTaskServiceImpl.java:2126` |
| B4 | 属地意见 = `4 隐患属实，自行整改` | 自动回填整改责任人=确认人、治理期限=当前日期，继续整改→验收 | `AreaMessage.java:27`；`SaveDemo.java:97-117` |
| B5 | 治理类型 = `1 即查即改`（`treatment_type`） | 保存时后端强制 `rectify_user_name=当前登录人personId`、`treatment_deadline=当前时间`；**代码里没有跳过后续流程节点** | `TreatmentType.java:15`；`SaveExecute:1944-1953` |
| B6 | 现场是否处理 = `0 未处理` / `1 已处理`（`clqk`） | **实际 BPMN 走两条不同路径**（§2.5.2）：`clqk=0` → 待属地确认（`Activity_1vceo15`，status1）→ 按属地意见分支；`clqk=1` → 整改上报（`Activity_0jovt2q`，status2，要求填整改结果含整改后照片）→ 待属地确认（`Activity_1c3w873`，status3）→ 按属地意见分支。**登记页没有“显示整改后照片”的联动**；看到整改后照片是因为下一节点是整改上报。另 `clqk=0` 时属地意见候选会移除 `3 隐患属实，整改有效`（`HazardTreatmentScript.java:42-58`）。`BPMN:40-58,66,74,90-102,110-155` |
| B7 | 审批人退回（`backProcess`） | 退回所选已执行节点（或发起人）；写目标节点审批人到 `next_task_assigne`；状态按目标停留节点回写 | `web:.../Process/submitVerify.vue:79-103,464-500`；`ActTaskServiceImpl.java:1398-1433`（驳回审批人）、`:8761,8949`（状态同步） |
| B8 | 审批人转办（`transferTask`） | 改当前任务办理人为目标人；隐患额外把被转办人写入 `next_task_assigne` | `submitVerify.vue:35-37`；`ActTaskServiceImpl.java:8427-8451`；APP `BaseFlowAct.kt:60-78` |
| B9 | 审批人终止（`terminationTask`） | 流程终止，业务状态 `termination`；隐患表直接写 `hazard_status='13'`（枚举未定义 13） | `ActTaskServiceImpl.java:7611-7616`；`HazardStatus.java:15-45` |
| B10 | 定时器：整改中且治理期限日期早于今天（次日才算超期） | 置 `7 超期未整改`；不是流程节点，独立定时任务 | `HazardOverdueMonitorExecutor.java:46-69,105` |
| B11 | 链路动作：提交/同意/退回/撤回/终止 | 引擎层动作全集；隐患页面实际暴露的见 2.4 | `workflow-existing.md:241-257`；`web:.../hazardTreatment/index.vue:462-477` |

### 2.4 各端可用操作

- **Web 隐患列表**行操作：查看、流程进度、审批（仅 `handleStatus=='1'` 且权限 `system:hazardTreatment:approve`）、删除（`web:src/views/hazardrectification/hazardTreatment/index.vue:462-477`）。没有行内“撤回/终止”按钮；撤回等走流程页面/审批弹窗。
- **Web 审批弹窗**（`submitVerify.vue:4-68`）：提交/审批、委托、转办、加签/减签（仅多实例）、终止、撤回（终止流程时）、退回、取消；可传消息提醒（站内信/邮件/短信）、附件、抄送、审批意见；退回弹窗选目标节点（`:79-103`）；全局参数 `CHOOSE_FLOW_NODE_BY_HAND=1` 时可手动选路（`:107-123,416-445`）。
- **APP**（`BaseFlowAct.kt:105-253`）：审批界面按钮只包含提交/审批、退回（选可驳回节点）、转办（调用 `workflow/task/transferTask`，`TroubleApiService.kt:171-178`）、终止（“再按一次终止”二次确认）；**没有委托、加签/减签、抄送、手动选路按钮**。登记/审批阶段有“暂存”（`TroubleRegisterAct.kt:379-395`，仅任务存在且当前用户可办理时显示 `:304-323`）。

### 2.5 实际 BPMN 流程（用户 2026-12-17 提供）

> 依据：用户提供的 `隐患登记.bpmn20.xml`（Flowable process id=`hazard_record`，341 行；下文简称 `BPMN:行`）。字段 ID 用 `E:\HSE\welleyao-hse-plus\script\sql` 的 `sys_custom_field_config` 初始化/升级 SQL 映射为中文名（如 `BPMN:34,46`）；ID `192065…`（13 个）和 `1914883208922341377` 在仓库 SQL 中查不到对应字段名，列为待线上字段配置确认。**本节是实际流程定义，2.2/2.3 的推断与此冲突时以本节为准。**

#### 2.5.1 节点、状态、办理人与字段权限

| 节点（id） | 名称 / WorkTicketStatus | 办理人（formquot 或 candidateUsers） | 显示 / 可编辑 / 必填（按 XML 字段 ID 映射） | BPMN 行 |
|---|---|---|---|---|
| `Activity_1tok0m4` | 隐患登记 / `1` | 直接候选用户：`1,1878621979901288450,1889144182513516545,1889144239790931970,1906657038274895873,1916003627019972609,1915965958915272705,1915969844640133122` | 显示/编辑：隐患登记组、隐患名称、危害类型（`1999058884707921921`）、隐患描述、整改前照片、隐患区域、责任部门、部门责任人、现场是否处理；必填：隐患登记组、隐患名称、隐患描述、整改前照片、隐患区域、责任部门、部门责任人、现场是否处理（**不含危害类型**） | `BPMN:34` |
| `Activity_1vceo15` | 待属地确认 / `1` | 人员=部门责任人；部门=责任部门 | 显示：登记全部 + 属地确认组各字段；编辑：属地确认组、控制措施、原因分析、隐患等级、隐患来源、隐患类型、治理类型、属地意见、确认人员、确认时间；必填：属地确认组、隐患等级、隐患来源、隐患类型、治理类型、属地意见、确认人员、确认时间（**控制措施/原因分析非必填**） | `BPMN:7` |
| `Activity_0jovt2q` | 整改上报 / `2` | 人员=登记人姓名、整改责任人、验收人姓名、部门责任人、确认人员；部门=责任部门 | 显示：隐患登记组字段、登记人姓名、登记时间、整改结果组字段；编辑/必填：整改结果组、隐患治理期限、整改责任人、整改资金、整改完成日期、整改后照片 | `BPMN:48` |
| `Activity_1c3w873` | 待属地确认 / `3` | 人员=部门责任人、整改责任人、验收人姓名、登记人姓名、确认人员；部门=责任部门 | 显示：登记 + 属地确认 + 整改结果 + 整改验收全部字段；编辑：属地确认组、控制措施、原因分析、隐患等级、隐患来源、隐患类型、治理类型、属地意见、确认人员、确认时间、整改结果组+整改字段、整改验收组+验收字段；必填：属地确认组、隐患等级、隐患来源、隐患类型、治理类型、属地意见、确认人员、确认时间、整改结果组+治理期限+整改责任人+整改资金+整改完成日期+整改后照片、整改验收组+验收情况+验收人姓名+验收人时间 | `BPMN:67` |
| `Activity_19ro9w4` | 待分配整改负责人 / `5` | 人员=部门责任人 | 显示：13 个未映射 ID（`192065…`）+ 登记/属地确认全部 + 整改结果组字段（无验收）；编辑/必填：整改结果组、隐患治理期限、整改责任人 | `BPMN:59` |
| `Activity_1y3doe8` | 待分配整改负责人 / `5` | 人员=部门责任人 | 显示/编辑：登记组、检查项id、专项检查类型、危害类型、隐患描述/照片/区域/部门/责任人/现场是否处理/登记人/登记时间、属地确认全部、整改结果全部；必填：隐患治理期限、整改责任人 | `BPMN:75` |
| `Activity_0wecdg6` | 整改中 / `2` | 人员=整改责任人、验收人姓名、登记人姓名、部门责任人、确认人员；部门=责任部门 | 显示：前序全部 + 整改结果组字段；编辑/必填：整改结果组、隐患治理期限、整改责任人、整改资金、整改完成日期、整改后照片 | `BPMN:14` |
| `Activity_0xseaio` | 整改中 / `2` | 人员=部门责任人 | 显示：前序全部 + 整改结果组字段；编辑/必填：整改结果组、隐患治理期限、整改责任人、整改资金、整改完成日期、整改后照片 | `BPMN:145` |
| `Activity_1hxvktz` | 整改中 / `2` | 人员=整改责任人、部门责任人 | 显示：前序全部 + 未映射 ID `1914883208922341377` + 整改结果组字段；编辑：整改结果组、整改资金、整改后照片、整改完成日期；必填：整改结果组、整改后照片、整改完成日期 | `BPMN:82` |
| `Activity_1n14evj` | 待验收 / `3` | 人员=部门责任人、整改责任人、验收人姓名、登记人姓名、确认人员；部门=责任部门 | 显示：前序全部 + 整改验收组字段；编辑：整改验收组、验收情况、验收人姓名、验收人时间；必填：整改验收组、验收人姓名、验收人时间（**验收情况非必填**） | `BPMN:21` |
| `Activity_1pl9bg0` | 待验收 / `3` | 人员=部门责任人 | 显示：前序全部 + 整改验收组字段；编辑/必填：整改验收组、验收情况、验收人姓名、验收人时间 | `BPMN:91` |
| `Event_0ykx248` / `Event_1qyd9zy` | 已验收 / `4` | — | 结束节点 | `BPMN:30,99` |
| `Event_0rr3e60` / `Event_1cndrmf` | 非隐患 / `6` | — | 结束节点 | `BPMN:114,127` |
| `Event_1adure0` | 隐患属实，整改有效 / `4` | — | 结束节点 | `BPMN:120` |

- 所有 userTask 的 `flowable:isNeedFaceSign=0`、`isAutoComplete=0`、`isClaim=0`；除「隐患登记」外都配置 `${candidateUserListener}` create 监听器（`BPMN:9,16,23,50,61,69,77,84,93,147`）。
- 重复节点：`待属地确认` 有两个（`Activity_1vceo15` status=1；`Activity_1c3w873` status=3）；`待分配整改负责人` 两个（`Activity_19ro9w4`/`Activity_1y3doe8`，status=5）；`整改中` 三个（`Activity_0wecdg6`/`Activity_0xseaio`/`Activity_1hxvktz`，status=2）；`待验收` 两个（`Activity_1n14evj`/`Activity_1pl9bg0`，status=3）；结束节点也有两套 `已验收`/`非隐患`。两条 `clqk` 路径各走一套节点。

#### 2.5.2 实际分支（`BPMN:40-155`）

| 条件 | 走向 | 依据 |
|---|---|---|
| 开始 | → `隐患登记` | `BPMN:39` |
| 登记后网关 `Gateway_1gz1od9`：`clqk == "0"` | → `待属地确认`(Activity_1vceo15) → `Gateway_1hol4gg` | `BPMN:40-47,126` |
| `clqk == "1"` | → `整改上报`(Activity_0jovt2q) → `待属地确认`(Activity_1c3w873) → `Gateway_0f4htx1` | `BPMN:55-58,74,110` |
| `clqk=0` 路径：`sdyj == "1"` | 待属地确认 → 结束 `非隐患`(Event_1cndrmf, status 6) | `BPMN:136-138` |
| `clqk=0` 路径：`sdyj == "2"` | → `待分配整改负责人`(Activity_19ro9w4,status5) → `整改中`(Activity_0wecdg6,status2) → `待验收`(Activity_1n14evj,status3) → 结束 `已验收`(Event_0ykx248,status4) | `BPMN:66,29,33,139-141` |
| `clqk=0` 路径：`sdyj == "4"` | → `整改中`(Activity_0xseaio,status2) → `待验收`(Activity_1n14evj,status3) → 结束 `已验收` | `BPMN:142-144,152-153` |
| `clqk=0` 路径：`sdyj == "3"` | **无对应出线**：`Gateway_1hol4gg` 只有 `sdyj=1/2/4` 三条出线（`BPMN:130-144`），且无默认出线；若实际走到该组合会没有可走连线，需确认是 BPMN 漏配还是业务上不允许（`clqk=0` 且属地确认时 `sdyj=3` 已被 L5 脚本从下拉移除，见 §4 L5） | `BPMN:130-144` |
| `clqk=1` 路径：`sdyj == "1"` | → 结束 `非隐患`(Event_0rr3e60,status6) | `BPMN:117-119` |
| `clqk=1` 路径：`sdyj == "2"` | → `待分配整改负责人`(Activity_1y3doe8,status5) → `整改中`(Activity_1hxvktz,status2) → `待验收`(Activity_1pl9bg0,status3) → 结束 `已验收`(Event_1qyd9zy,status4) | `BPMN:90,98,102,111-113` |
| `clqk=1` 路径：`sdyj == "3"` | → 结束 `隐患属实，整改有效`(Event_1adure0,status4) | `BPMN:120-125` |
| `clqk=1` 路径：`sdyj == "4"` | → `整改中`(Activity_1hxvktz,status2) → `待验收`(Activity_1pl9bg0,status3) → 结束 `已验收` | `BPMN:153-155,98,102` |

> 结论：实际流程不是一条线性 5 步，而是**按 `clqk`（现场是否处理）分成两条路径**：未处理先做 2 次属地确认相关分支（登记→待属地确认→按属地意见）；已处理则先进入「整改上报」（登记之后直接要求填整改结果，包括整改后照片）→ 待属地确认（此节点把所有属地/整改/验收字段都设为显示且必填）→ 按属地意见分支。`clqk=1` 只是跳过了“整改上报前的那一次属地确认”，并没有跳过整改/验收；且所有节点都不需要签字。

---

## 3. 每个环节的表单：显示、编辑、必填与系统写入

### 3.1 权限/显隐机制（关键）

现有隐患表单的显示/编辑/必填由**流程节点上的“表单内容”配置**决定，不是由字段本身或选项联动决定：

1. 查询详情/审批表单时，后端按 `taskId` 取当前流程节点的 `FieldPermissionScopeDTO`（`web:.../bpmn` 里配置的 `isShowFlagKey/isEditKey/isRequiredKey`），逐个字段覆盖 `isShowFlag/isRequired/isEdit`；停用字段强制不可见/不可编辑/不必填（`SysHazardTreatmentQueryExecute.java:1910-2167`，权限映射 `:2043-2075`；无权限数据时全部字段显示但 `isEdit=0`，`:1971-1985`）。Web 模板只渲染 `isShowFlag=='1'` 的字段并按 `isEdit/isRequired` 渲染（`create/index.vue:18-22`；前端提交校验只查“显示且可编辑且必填”的字段，`create/index.vue:1948-1954,1980-1985`；APP 同口径 `TroubleRegisterAct.kt:115-129`）。
2. 发起页（新增）的字段权限来自**流程第一个审批节点**：`getStartPageFieldVisibilityConfig` 取 `hazard_record` 流程首个审批节点的字段权限覆盖字段配置（`SysCustomFieldConfigServiceImpl.java:1468-1504`），再过滤显示字段并做默认值/逻辑表单规则填充（`:1515-1536`）。
3. `processconfig` 页面（`web:src/views/hazardrectification/processconfig/index.vue`）维护的是**按业务模块（`category`）** 的字段可见/可编辑/必填表（`wf_field_visibility_control`），但读取它的 `applyFieldVisibilityControl` 调用在 `getStartPageFieldVisibilityConfig` 中被注释（`SysCustomFieldConfigServiceImpl.java:1512`）；仓库里其它地方没有调用该方法。**结论：processconfig 配置在当前代码里对隐患表单/发起页不生效（除非线上另有入口），真正生效的是 BPMN 节点字段权限。**（列为待用户确认，见确认清单问题）
4. 现有隐患 Web 表单**没有**“选项控制字段显示/隐藏”的逻辑表单实现：`hazardTreatment/components/create/index.vue` 只按 `isShowFlag` 渲染、选项 `change` 只回写值（`:18,943-949,1815-1825`），未引用任何 `logicFormRules`；后端虽给 `SysCustomFieldConfigVO` 填了 `logicFormRules`（`SysCustomFieldConfigServiceImpl.java:1535-1536,2957-2996`），但隐患页面没有消费。**因此现有系统不存在“属地意见=某选项时显示/隐藏某字段、改变某必填”的硬编码规则；这类效果只能通过“流程分支到不同节点 + 各节点不同的字段权限配置”实现（配置在数据库 BPMN 中，仓库看不到）。**
5. 字段配置版本：保存时把字段最新版本写入 `custom_filed_version`（`SaveExecute:1879-1886`），查询按记录版本取字段结构（`QueryExecute:1934-1940`）。日期字段支持“不小于当前/不晚于当前/指定日期之后”，查询时把“指定日期”换成另一字段的当前值（`QueryExecute:2079-2097`）。
6. 选项默认值：选择器在值为空时，由后端按 `sys_field_advanced_config.default_option` 写默认值并补 `valueName`（字典/自定义选项 `DataDictOptionContentSelector.java:23-64`；`CustomOptionContentSelector.java:28-69`）。所以“现场是否处理默认未处理”来自字段高级配置的 `default_option`，仓库 SQL 未导出该行；代码只提供机制，值待线上配置确认。

### 3.2 各分组字段（按节点显示）

字段全集见 1.3；按环节的通常归属与系统行为：

- **登记环节（发起页）**：隐患登记分组的字段（隐患名称、隐患描述、整改前照片、隐患区域、责任部门、部门责任人、现场是否处理、登记人姓名、登记时间），以及后台信息中“流程首个审批节点字段权限”允许显示的字段；`隐患名称/描述` 为文本；`登记人姓名/登记时间` 由后端自动写入；`隐患状态` 由系统写、不手填。
- **属地确认环节**：控制措施、原因分析、隐患等级、隐患来源、隐患类型、治理类型、属地意见（+可只读展示前面的登记字段）；表单显示/必填由该节点权限配置决定。
- **整改结果环节**：隐患治理期限、整改责任人、整改资金、整改完成日期、整改后照片（+只读展示前序字段）；由整改节点权限决定。
- **整改验收环节**：验收情况、验收人姓名、验收人时间（+只读前序）；由验收节点权限决定。
- **后台信息组**：风险分析对象编码、管控措施主键、隐患排查记录Id、企业编码、隐患状态、隐患类别、整改来源；其中隐患状态、整改来源在列表 SQL 配置 `is_show=1` 且 `is_filter=1`，隐患类别 `show0/filter0`（`SQL:38-52`）。这些是系统/后台字段，通常不在用户录入表单里手填（是否被节点配置显示取决于数据库配置）。

### 3.3 由系统自动写入的字段（不是手填）

| 字段 | 写入时机/值 | 依据（文件:行） |
|---|---|---|
| `tenant_id`、`create_dept`、`create_by`、`create_time`、`update_time`、`update_by` | 新增/更新时取登录用户/当前时间；`update_time` 仅更新时写 | `SaveExecute:1872-1887,1922-1923` |
| `hazard_status` | 表单提交值一律剔除（防止覆盖流程状态）；新建强制写 `1 待确认`；之后由流程节点/结束节点状态回写；终止写 `13` | `SaveExecute:1810,1871`；`ActTaskServiceImpl.java:2133-2248,7611-7616` |
| `hazard_code`（隐患编码） | 手工登记且编码为空时自动生成 `YH` + `yyyyMMdd` + `-` + 5 位序号（Redis 原子自增 + 锁；上限 99999） | `SaveExecute:1855-1863`；`HazardGovernSerialNumberGenerator.java:16,21,30,57-58` |
| `rectify_source`（整改来源） | 手工登记写 `5 手动登记`；巡检待上报来源则从待上报记录带出 | `SaveExecute:1818-1857`；`RectifySource.java:29-31` |
| `register_time` / `register_user_name` | 新增时写当前时间（格式兜底 `yyyy-MM-dd HH:mm:ss`）/ 当前登录人 `personId` | `SaveExecute:1888-1895` |
| `qrry`（确认人员）/ `qrsj`（确认时间） | 保存时表单含 `sdyj` 且非空：确认人员为空则写入当前登录人 `personId`；确认时间为空则写入当前时间字符串 | `SaveExecute:1925-1941`；旧脚本同逻辑 `SaveDemo.java:57-78` |
| `rectify_user_name` / `treatment_deadline` | 保存时含 `treatment_type` 且等于 `1 即查即改`：强制整改责任人=当前登录人 personId、治理期限=当前时间（覆盖表单值） | `SaveExecute:1944-1953` |
| `rectify_user_name`、`treatment_deadline`（属地意见=自行整改） | 旧保存脚本：整改责任人=确认人员、治理期限=当前日期 `yyyy-MM-dd` | `SaveDemo.java:97-117`；`5.3.31_5.3.4.sql:1576` |
| `rectify_user_name`、`zgwcrq`、`treatment_deadline`、`acceptance_status`、`acceptance_user_name`、`acceptance_time`（属地意见=整改有效） | 旧保存脚本：整改责任人=登记人、整改完成日期/治理期限=登记时间、验收情况=同意(`1`)、验收人=确认人、验收时间=确认时间 | `SaveDemo.java:118-161`；`5.3.31_5.3.4.sql:1576`；`AcceptanceStatus.java:15` |
| `acceptance_user_name`、`acceptance_time` | 保存时验收人姓名可编辑且为空：写当前登录人 personId + 当前时间 | `SaveDemo.java:80-92`；`5.3.31_5.3.4.sql:1576` |
| `custom_filed_version` | 新增时写当前模块字段版本号 | `SaveExecute:1879-1886` |
| `next_task_assigne` | 完成节点后写下一节点审批人 personId/contractorId 逗号串；退回写目标节点审批人；转办写目标人 | `ActTaskServiceImpl.java:1374-1433,1941-1949,8427-8451` |
| 来自巡检待上报隐患的预填 | 从待上报隐患带入：风险对象编码、管控措施主键、隐患排查记录 id、隐患类别、整改来源、隐患来源、检查项标准 id、是否包保履职、隐患编码；并回写待上报记录处理人/时间/已处理状态。发起页还会预填隐患来源、整改前照片、检查项、专项检查类型、隐患类型=安全、风险对象/管控措施/类别/整改来源、隐患名称=检查标准、隐患等级=一般隐患、隐患来源名称 | `SaveExecute:1818-1853,1990-2000`；`SysCustomFieldConfigServiceImpl.java:1599-1663` |
| 兼容兜底 | 登记时间、验收时间字符串统一转 `yyyy-MM-dd HH:mm:ss` | `SaveExecute:1957-1963,2009-2026` |

> 现有代码里的 bug / 不一致（供确认）：
> - 旧保存脚本“整改完成日期”分支用 `map.get("zrbm")`（责任部门）而不是 `zgwcrq`，且可能空指针（`SaveDemo.java:49-54`；`5.3.31_5.3.4.sql:1576`）。
> - 旧保存脚本在脚本数据（SQL）里会强写 `hazard_status=6/5`（`5.3.31_5.3.4.sql:1576`），但当前 Java 源 `SaveDemo.java:167-179` 已注释，且 `SaveExecute:1810` 会剔除状态；两处不一致，当前有效行为由流程节点状态决定。
> - 终止时写 `hazard_status='13'`（`ActTaskServiceImpl.java:7608-7616`），但 `HazardStatus` 枚举只有 1~7（`HazardStatus.java:15-45`），字典是否有 13 未确认。
> - `SaveDemo.java` 是否仍实际执行取决于线上 `liteflow_script` / 规则配置（SQL 初始化链为 `save_hazard_treatment_node → save_hazard_treatment_script → save_hazard_treatment_node`，`5.3.31_5.3.4.sql:1504`），仓库无法确认线上是否已切到其它脚本。

---

## 4. 偏业务的联动（逐条「条件 → 影响」）

> 编号 L1~L10，确认清单直接引用本表编号。

### L1（用户例 1）登记时「现场是否处理」的选项、默认值与「整改后照片」

- **字段名**：`现场是否处理`（`field_name`），英文/物理列 `clqk`（`中代码-隐患治理.sql:64`；`HazardTreatmentScript.java:42-43`；`ListDemo.java:137-143`）。
- **类型/来源**：选择器（fieldType=6），数据字典 `deal_opinion`（`ListDemo.java:91-97`；`中代码-隐患治理.sql:64` 的 `field_source='2'`）；枚举 `DealOpinion` 为 `1 已处理` / `0 未处理`（`DealOpinion.java:15-19`）。现有代码中没有硬编码默认值，默认值来自字段高级配置 `default_option`，后端在值为空时写入（`DataDictOptionContentSelector.java:33-61`）；仓库 SQL 未导出该行，**“默认未处理”需以线上字段配置或用户确认为准**。
- **对字段/流程的实际影响**：现有代码中对 `clqk` 的唯一业务判断是——查询详情时，若 `clqk == '0'（未处理）` 且 `属地意见` 字段可编辑且值为空，则从 `属地意见` 候选中移除 `label/code = 3（隐患属实，整改有效）`（`HazardTreatmentScript.java:42-58`；`AreaMessage.java:23`）。
- **对「整改后照片」**：**没有**根据 `clqk=1 已处理` 显示或隐藏 `post_rectify_photo`（整改后照片）的代码；`整改后照片` 是 `整改结果` 分组下的独立附件字段（`中代码-隐患治理.sql:28`），其显示/必填由流程节点字段权限配置决定（`QueryExecute.java:2043-2075`），与 `clqk` 无硬编码关联。
- **对流程（实际 BPMN，2026-12-17 用户提供）**：`clqk` 在 BPMN 网关 `Gateway_1gz1od9` 上直接作为连线条件（`BPMN:40-58`）：
  - `clqk=0`（未处理）→ 待属地确认（`Activity_1vceo15`）→ 属地意见分支；
  - `clqk=1`（已处理）→ **整改上报**（`Activity_0jovt2q`，显示/必填整改结果组，含整改后照片）→ 待属地确认（`Activity_1c3w873`）→ 属地意见分支。
  所以“选已处理”不是跳过全部整改/验收，而是**跳过第一次属地确认，直接先进入整改上报**；用户看到的“整改后照片”是下一节点「整改上报」的必填字段，不是登记页按选项显隐。
- **结论**：用户例 1 的准确结论：
  1. 字段名实际是 `现场是否处理`（`clqk`），选项是 `已处理(1)/未处理(0)`（不是“是/否”），默认值由字段配置 `default_option` 控制（用户说的“未处理”合理但需以线上配置证实）；
  2. 登记页没有「选已处理 → 登记页显示整改后照片」的显隐规则；实际是 `clqk=1` 时下一节点变成「整改上报」，该节点把整改结果组（含 `整改后照片`）设为显示且必填（`BPMN:48-54,55-58`）；
  3. 流程确实按 `clqk` 分流（未处理先属地确认；已处理先整改上报再属地确认），但两条路径都要经过后续属地意见分支与整改/验收（除非属地意见=1/3 的结束分支）；`clqk=0` 时属地意见下拉还会移除「隐患属实，整改有效」（`HazardTreatmentScript.java:42-58`）。

### L2（用户例 2）属地确认环节「属地意见」各选项的影响

- **字段名/来源**：`属地意见`（`sdyj`），选择器，数据字典 `area_message`（`中代码-隐患治理.sql:66,102,106`），4 个选项（`AreaMessage.java:15-27`）：
  1. `1 非隐患`
  2. `2 隐患指定整改责任人和整改期限`
  3. `3 隐患属实，整改有效`
  4. `4 隐患属实，自行整改`
- **逐项影响（代码可证）**：

| 选项 | 保存时自动回填（旧保存脚本 SaveDemo） | 流程走向（代码/文档可证） | 状态相关 | 对表单显示/必填的影响 |
|---|---|---|---|---|
| `1 非隐患` | 仅公共逻辑：确认人=当前人、确认时间=现在（`SaveDemo.java:57-78`；`SaveExecute:1926-1941`）；不填整改/验收字段 | 走向结束节点「非隐患」（结束节点名见 `ActTaskServiceImpl.java:2126`）；不进入整改/验收（推断） | 旧脚本置 `6 非隐患` 现被注释（`SaveDemo.java:167-172`）；最终由结束节点配置状态决定（预期 6） | 现有代码未按该选项写字段显隐/必填；由所在节点/下一节点的字段权限配置决定 |
| `2 隐患指定整改责任人和整改期限` | 同上公共逻辑；**不自动**填整改责任人/期限（需用户填） | 进入指定整改责任人/期限或整改环节，再验收→结束（推断；具体节点图待确认） | 旧脚本置 `5 待分配` 现被注释（`SaveDemo.java:173-179`）；最终由节点配置状态决定（候选 5 待分配→2 整改中） | 同上，无硬编码选项显隐；建议由节点字段权限让整改责任人/期限在该环节必填 |
| `3 隐患属实，整改有效` | 公共逻辑 + 自动回填：整改责任人=登记人；整改完成日期=登记时间；隐患治理期限=登记时间；验收情况=`1 同意`；验收人=确认人；验收时间=确认时间（`SaveDemo.java:118-161`） | 走向结束节点「隐患属实，整改有效」（`ActTaskServiceImpl.java:2126`），跳过整改/验收（推断） | 旧脚本状态 2 的写入已注释；最终由结束节点配置状态决定（预期 `4 已验收`，待确认） | 同上；该选项会在 `clqk=0 未处理` 且属地意见可编辑且为空时从下拉中移除（`HazardTreatmentScript.java:42-58`） |
| `4 隐患属实，自行整改` | 公共逻辑 + 自动回填：整改责任人=确认人；隐患治理期限=当前日期 `yyyy-MM-dd`（`SaveDemo.java:97-117`）；不填验收字段 | 进入整改→验收→结束（推断） | 旧脚本无状态写入；状态由节点配置决定（候选 2 整改中→3 待验收→4 已验收） | 同上 |

- **实际 BPMN（2026-12-17 用户提供）**：属地意见分支在 `Gateway_1hol4gg`（`clqk=0` 路径）和 `Gateway_0f4htx1`（`clqk=1` 路径），条件为 `entity.sdyj=="1"/"2"/"3"/"4"`（`BPMN:110-155`）：
  - `sdyj=1` → 结束「非隐患」(status 6)；
  - `sdyj=2` → 待分配整改负责人(status 5) → 整改中(status 2) → 待验收(status 3) → 已验收(status 4)；
  - `sdyj=3` → `clqk=1` 路径结束「隐患属实，整改有效」(status 4)；**`clqk=0` 路径的 `Gateway_1hol4gg` 缺少 `sdyj=="3"` 出线且无默认出线**（`BPMN:130-144`），需确认漏配/业务上是否可能出现；
  - `sdyj=4` → 整改中(status 2) → 待验收(status 3) → 已验收(status 4)。
  字段权限不是按属地意见动态显隐，而是不同分支节点各自配置了不同的 `isShowFlagKey/isEditKey/isRequiredKey`（`BPMN:7,14,21,48,59,67,75,82,91,145`；逐节点映射见 2.5.1）。
- **重要结论**：现有系统**没有**在 Web/APP 表单里按「属地意见」选项动态显示/隐藏字段的 `logicFormRules` 代码；实际看到的不同字段来自**不同 BPMN 节点各自的表单内容权限**（`BPMN` 节点属性），以及 `clqk=0` 时空地意见下拉移除 `sdyj=3`（`HazardTreatmentScript.java:42-58`）。
- **对流程**：属“推断”的走向依据是结束节点名称（`ActTaskServiceImpl.java:2126`）、自动回填逻辑（`SaveDemo.java:94-180`）和历史分析文档（`隐患治理低代码化可行性分析.md:69,237`）；**确切的连线条件表达式、目标节点名、每个节点字段权限需用户/现有系统导出确认**。

### L3 属地意见非空 → 确认人/确认时间自动写入

保存时只要提交数据包含 `sdyj` 且非空：确认人员为空则写当前登录人 `personId`，确认时间为空则写当前时间 `yyyy-MM-dd HH:mm:ss`（`SaveExecute:1925-1941`；旧脚本 `SaveDemo.java:57-78`）。

### L4 治理类型 = 即查即改（`treatment_type='1'`）

保存时（更新分支）只要提交含 `treatment_type` 且等于 `1`：强制 `rectify_user_name = 当前登录人 personId`、`treatment_deadline = 当前时间`，覆盖表单填写值（`SaveExecute:1944-1953`）；**没有证据表明它跳过流程节点**（流程仍按 BPMN 连线走）。旧脚本对 `sdyj` 的自定义回填也按 `AreaMessage` 代码匹配（`SaveDemo.java:94-180`）。

### L5 现场是否处理 = 未处理 & 属地意见为空 → 隐藏“隐患属实，整改有效”选项

查询详情/审批表时（`info_hazard_treatment_script`，Java 类 `HazardTreatmentScript.java:42-58`）：`clqk == '0'` 且 `sdyj` 可编辑且为空 → 从 `sdyj.sysFieldAdvancedConfig.parameterOptions` 中删除 label 为 `3` 的项。注意比较的是 `AreaMessage.HAZARD_VALID.getCode()`（`"3"`）与 `ParameterOptionDTO.getLabel()`（在数据字典选择器中 label 存的是字典 code，`ListDemo.java:98-105` 使用 dictValue→dictLabel 映射，说明后端 `parameterOptions` 的 label 是 code/值，`value` 是展示文案）。这是**唯一**按 `clqk` 控制“选项可见性”的硬编码联动。

### L6 隐患来源/等级/类型等从巡检待上报隐患带入

从异常/巡检待上报隐患登记时：详见 3.3 最后两行；另有 `fillHazardTreatmentDefaultFields` 对发起页预填 12 个值（`SysCustomFieldConfigServiceImpl.java:1618-1653`），并在保存成功时把待上报隐患置为已确认（`SaveExecute:1990-2000`）。

### L7 日期字段的取值逻辑/默认值

- 选择器默认值：为空时按 `default_option` 写值（`DataDictOptionContentSelector.java:33-61`；`CustomOptionContentSelector.java:38-67`）。
- 日期：字段可配置“常规/不小于当前/不晚于当前/指定日期之后”；“指定日期之后”在查询时取 `specifyDate` 指向的另一日期字段值作为下限（`QueryExecute.java:2079-2097`）；前端日期控件也按 `logicValue=2/3` 限制可选日期（`web:.../create/index.vue:66-120,1872-1884`）。

### L8 附件字段的读取/展示

整改前/整改后照片存逗号分隔 ossId；查询时反查文件服务并返回 `oosIdAndUrl`（`QueryExecute.java:2119-2148`）；Web 列表对图片文件显示缩略图、其它文件显示可点击文件名（`web:.../hazardTreatment/index.vue:431-461`）；APP 用同一字段列表展示图片/视频（`TroubleRegisterAdapter.kt:202-261`），媒体上传硬限制最多 5 个（`TroubleRegisterAct.kt:681-682` 提示“最多添加5个媒体文件”）。

### L9 流程推进/回退/终止联动业务状态与下一节点审批人

- 完成节点：`syncWorkTicketStatusAfterComplete` → 隐患流程分支调用 `syncHazardStatusAfterComplete`（`ActTaskServiceImpl.java:2069-2084,2133-2248`）：取当前停留节点（`taskStatus=="2"`）或实际结束节点的 `WorkTicketStatus` 属性，只接受 `HazardStatus` 1~7 的 code；写 `hazard_status` 和 `update_time`；状态不变时跳过更新。
- 下一节点审批人：完成节点后查下一节点审批人并写 `next_task_assigne`（`:1374-1390,1941-1949`）；退回时写目标节点审批人（`:1398-1433,8843-8860`）；转办时写被转办人（`:8427-8451`）。列表翻译该串为姓名（`ListDemo.java:163-183`）。
- 终止：`updateWorkStatus` 对隐患表写 `hazard_status='13'`（`ActTaskServiceImpl.java:7593-7616`），与 `HazardStatus` 1~7 不一致。
- 定时超期：只扫 `hazard_status='2'`（整改中），判断 `formatDate(now) > formatDate(treatmentDeadline)`（期限当天不算，次日才算超期）→ 写 `7 超期未整改`（`HazardOverdueMonitorExecutor.java:52-69,105`）。

### L10 列表默认排序/筛选联动

- Web 列表查询构造：只返回 `is_show=1` 的字段作为列（`SysCustomFieldConfigServiceImpl.java:1907-1911`）；前端用 `horizontalSorts` 生成列并追加“操作”（`web:.../hazardTreatment/index.vue:708-736`）；筛选区只渲染 `isFilter=='1'` 的字段（`:16`），另有固定“隐患上报时间”区间拼到 `register_time`（`:377-386,788-789`，后端 `:1938-1956`）。
- 待办列表默认排序 `(t.hazard_status = 7) DESC, t.register_time DESC`（超期置顶，`DpHazardTreatmentServiceImpl.java:264`）；全部记录按 `create_time DESC`（`DpHazardTreatmentMapper.xml:101-109`）。
- 列表页签：我的待办/我的已办/我发起的/全部记录（`handleStatus` 1/2/3/4，`web:.../hazardTreatment/index.vue:411-416,589-592,747-751`）；APP 对应 `todoStatus=1/2/3/-1`（`TroubleListAct.kt:56-60,72-97`，`TroubleNetWork.kt:34-39`）。
- 列表“状态”列/筛选用的是业务表 `hazard_status`（自定义字段“隐患状态”，SQL `is_show=1,is_filter=1`，`中代码-隐患治理.sql:48`）；标签由 `hazard_status` 字典翻译（`DpHazardTreatmentServiceImpl.java:278-285`），APP 卡片显示 `hazardStatusValue`（`TroubleListAdapter.kt:18-31`）。

---

## 5. 状态（值、写入时机、列表与筛选）

### 5.1 状态枚举（`HazardStatus.java:11-47`）

| 码值 | 名称 | 写入时机（现有代码可证） |
|---|---|---|
| `1` | 待确认 | 新建保存时强制写入（`SaveExecute:1871`）；DB 列默认 `'1'`（`5.3.3_5.3.31UP.sql:35`） |
| `2` | 整改中 | 流程节点状态配置（`TaskPanel.vue:41-45` + `syncHazardStatusAfterComplete:2133-2177`）；旧脚本 `sdyj=3/4` 路径曾尝试写 2（现注释）；数据库/历史数据可由节点配置写 2 |
| `3` | 待验收 | 流程节点状态配置回写（同上）；旧保存脚本曾用 `zgwcrq` 非空置 3（仅注释脚本，`SysHazardTreatmentSaveScript.java:283-287`） |
| `4` | 已验收 | 流程结束节点「已验收」状态配置回写（`ActTaskServiceImpl.java:2126,2187-2232`）；旧脚本 `sdyj=3` 状态写入已注释 |
| `5` | 待分配 | 流程节点状态配置回写；旧脚本 `sdyj=2` 曾写（现注释，`SaveDemo.java:173-179`） |
| `6` | 非隐患 | 流程结束节点「非隐患」状态配置回写；旧脚本 `sdyj=1` 曾写（现注释） |
| `7` | 超期未整改 | 定时任务 `HazardOverdueMonitorExecutor` 扫描整改中且期限次日已过（`HazardOverdueMonitorExecutor.java:52-69,105`） |
| `13`（异常） | 无枚举名 | 终止流程时硬编码写 `hazard_status='13'`（`ActTaskServiceImpl.java:7611-7616`） |

### 5.2 写入规则与口径

- 表单提交的 `hazard_status` 一律被后端剔除（`SaveExecute:1809-1810`），不能由表单覆盖；
- 流程完成/退回后，按“当前停留节点”或“实际执行到的结束节点”的 `flowable:WorkTicketStatus` 值回写，只认 `HazardStatus` 1~7，非法值记日志并不阻断（`ActTaskServiceImpl.java:2133-2248`）；
- 列表/筛选用的是同一个业务列 `hazard_status`（`SQL:48`；`DpHazardTreatmentServiceImpl.java:128,264,278-285`）；
- 超期未整改由定时任务单独写 7，不由流程线触发；流程节点状态若把停留节点配成 4（已验收）等终态，定时任务不会扫描（只扫 2）。

---

## 6. APP 与 Web 的现状与差异

| 维度 | Web | APP | 依据 |
|---|---|---|---|
| 入口/路由 | `/hazardrectification/hazardTreatment` 列表 + 新建/审批弹窗、详情、审批记录；列表页签 4 个（待办/已办/我发起/全部记录） | `TroubleListAct` 隐患治理列表（默认 3 个页签：我的待办/我的已办/我发起的；`isRecode=true` 时“全部记录”+空页签），`TroubleRegisterAct` 动态表单（登记/审批/查看共用） | `web:.../hazardTreatment/index.vue:411-416,462-477`；`app:.../TroubleListAct.kt:56-97,213-226`；`TroubleRegisterAct.kt:59-61,95-113` |
| 列表接口 | `/system/workflowCustomFieldEngine/list`（`SysCustomFieldConfigServiceImpl.queryTableData` 配置化列/筛选） | 专用接口：待办/已办 `POST dual-prophylaxis/hazardTreatment/getPageByTaskWait`；我发起 `getPageByJobSlipStart`；全部记录 `getPageByAll` | `web:.../api/hazardrectification/hazardTreatment/index.ts:33-39,74-80`；`app:.../TroubleApiService.kt:73-98`，`TroubleNetWork.kt:34-39` |
| 表单数据/渲染 | 通用动态字段渲染；显示/编辑/必填来自服务端节点权限；控件覆盖 11 种选择器来源、多选、日期、附件/照片墙、签字等 | 同接口（`getTableInfo/query/save`），但渲染器只有 4 类布局：标题/文本行（单行、多行、数值、日期、选择器都塞进文本行，点击弹窗输入/选择）/附件/签字；附件最多 5 个；支持拍照/相册、人脸签字 | `web:.../create/index.vue:18-22,1026-1068`；`app:.../TroubleRegisterAdapter.kt:179-191,202-274`；`TroubleRegisterAct.kt:115-129,418-679,681-708,1074-1096` |
| 必填校验 | 只校验 `isShowFlag=1 && isEdit=1 && isRequired=1` 的字段；`fieldName` 为空提示 `xxx为必填项`；必填星号显示在标签前 | 校验 `fieldType != 1 && isRequired=1 && isShowFlag=1 && value空`；附件提示“请上传照片或者视频”，其余“请填写<字段名>” | `web:.../create/index.vue:21,1948-1954,1980-1985`；`app:.../TroubleRegisterAct.kt:115-129` |
| 审批/逆向操作 | 提交/审批、委托、转办、加签/减签（多实例）、终止、撤回（终止流程）、退回、取消；可抄送、带附件、消息提醒；可手动选路 | 提交审批、暂存（仅已有任务且可办理时）、退回（选择可驳回节点）、转办、终止（二次确认）；无委托、无加签/减签、无抄送、无手动选路 | `web:.../submitVerify.vue:4-68,107-123,464-500`；`app:.../BaseFlowAct.kt:105-253,308-369`；`TroubleRegisterAct.kt:304-323,379-395` |
| 流程进度/审批记录 | 列表行“流程进度”打开 `approvalRecord`（流程图+审批信息）；详情/审批可看只读表单 | 标题栏右上按钮跳 `/app/ProgressNodeAct`（带 businessKey） | `web:.../hazardTreatment/index.vue:462-495,763-776`；`app:.../TroubleRegisterAct.kt:97-103` |
| 表单联动/逻辑表单 | 隐患表单只按服务端字段权限显示，不消费 `logicFormRules`；选属地意见等只更新值 | 同样只按服务端字段权限显示，无本地逻辑表单 | `web:.../create/index.vue:18,943-949,1815-1825`；`app:.../TroubleRegisterAdapter.kt:179-191` |
| 附件 | 按字段高级配置 `limitNumber`/支持类型展示；照片墙/文件上传依配置 | 附件选择“拍照/从相册选择”，每字段硬上限 5，超过提示“最多添加5个媒体文件” | `web:.../create/index.vue:1026-1068,1901-1917`；`app:.../TroubleRegisterAct.kt:681-708` |
| 列表展示 | 配置列 + “操作”列 + “当前节点”列；筛选由配置 + 固定登记时间区间；超期置顶按专用待办接口 | 专用卡片：隐患来源、登记人、登记时间、治理期限、状态、隐患名称、整改前照片、重大隐患标识；筛选右侧抽屉 | `web:.../hazardTreatment/index.vue:708-736,377-390`；`app:.../TroubleListAdapter.kt:15-42`；`TroubleListAct.kt:203-469` |
| 来源异常预填 | `create` 从异常页带入 `pendingHiddenDangerId`，调用 `workgetTableInfo`（`/system/workflowCustomFieldEngine/getTableInfo`），后端预填 | `isFromException` 为真时调用 `getCommonDtlListFromException`（`/system/workflowCustomFieldEngine/getTableInfo`），否则 `getTableInfo` | `web:.../create/index.vue:1509-1568`；`app:.../TroubleNetWork.kt:22-30`；`TroubleRegisterAct.kt:367-369` |

---

## 7. 逐条核对 `autoSyncHazard.ts` / `seedHazard.ts` 与现有系统

下表每行都给出当前配置位置和现有系统依据；**结论均为“不一致/需确认”**，用于确认清单第 4 节。

| 编号 | 项目 | 当前低代码配置（`autoSyncHazard.ts` / `seedHazard.ts`） | 现有系统 | 差异结论/依据 |
|---|---|---|---|---|
| D1 | 登记人/登记时间 | 用系统字段改名为「登记人」「登记时间」，删除自定义「登记人姓名」「登记时间」（`shared/autoSyncHazard.ts:317-344`；`engine/rules/hazardRegister.ts:50-103`；`seedHazard.ts:715-724`） | 两个自定义字段：`登记人姓名`（人员选择器，dbField `register_user_name`）、`登记时间`（日期，`register_time`）；后端写当前登录人 `personId` 与当前时间（`SQL:54,56`；`SaveExecute:1888-1889`） | ❌ 不一致：引擎用系统 `createBy/createTime`（语义是创建人/创建时间，值/显示用户 id 体系不同），现有是业务字段且存 personId；历史/列表名称也不同 |
| D2 | 属地意见选项 | 3 个选项：`隐患属实，立即整改` / `隐患属实，指定整改责任人和整改期限` / `隐患不属实，退回`（`seedHazard.ts:90-94`；`autoSyncHazard.ts:456-458` 按后两个标签生成规则） | 4 个字典值：`1 非隐患`、`2 隐患指定整改责任人和整改期限`、`3 隐患属实，整改有效`、`4 隐患属实，自行整改`（`AreaMessage.java:15-27`；`SQL:66,102,106`） | ❌ 不一致：少 1 项，3 个文案均不同，语义映射错位（“隐患不属实，退回”≠“非隐患”；缺“隐患属实，整改有效/自行整改”） |
| D3 | 现场是否处理选项/默认 | 字段名对，但 `autoSyncHazard.ts:298` 未设选项；`seedHazard.ts:88,702-705` 设为 `['是','否']`，无默认值 | 字典 `deal_opinion`：`已处理(1)/未处理(0)`；默认值在字段 `default_option`（用户称未处理，仓库 SQL 缺该行） | ❌ 不一致：选项应为 已处理/未处理；默认值机制在字段配置，当前配置未设 |
| D4 | 隐患状态 | 当作普通选择器字段，放在「整改验收」组第一项，必填、默认 `整改中`，选项只有 `整改中/待验收/已验收`（`autoSyncHazard.ts:420-430`；`seedHazard.ts:105,780-787`） | 业务字段 `hazard_status` 在后台信息组，7 态 `1 待确认/2 整改中/3 待验收/4 已验收/5 待分配/6 非隐患/7 超期未整改`（`HazardStatus.java:15-45`；`SQL:48`）；新建默认 1 待确认，之后由流程节点/结束节点回写；终止写 13（`SaveExecute:1810,1871`；`ActTaskServiceImpl.java:2133-2248,7611-7616`） | ❌ 不一致：缺 4 个状态、默认值错、把流程驱动字段做成手填字段；且当前配置无流程（D5）无法自动写状态 |
| D5 | 审批流程 | `seedHazard.ts:833-843,973-983`：`menu.involveApproval=false`，`workflow.nodes=[]`、`edges=[]`；`autoSyncHazard.ts` 完全不配置流程 | 隐患由 `hazard_record` 流程驱动（`5.3.31_5.3.4.sql:4944`；`SaveExecute:1908-1919`）；存在首发、属地确认、整改、验收、多个结束节点（`ActTaskServiceImpl.java:2126`） | ❌ 缺失：当前配置只是无流程表单，未配置任何节点/审批人/分支/节点状态 |
| D6 | 隐患类型 | 分类树 `categoryTree`，8 个根：安全/工艺/电气/仪表/消防/总图/设备/其他，根下挂 29 个自造末级（如违章操作、受限空间违规、跑冒滴漏等）；必填（`autoSyncHazard.ts:58-95,369-391`；`seedHazard.ts:107-144,542-570`） | 单值选择器字段 `hazard_type`（fieldType 6，非树），枚举 8 类只有根，没有末级（`HazardTypeEnum.java:15-43`；`SQL:22`）；从巡检带入默认“安全”代码 `1`（`SysCustomFieldConfigServiceImpl.java:1637`） | ❌ 不一致：类型错（树 vs 选择器）、多了现有不存在的末级节点；引擎若保留分类树需用户确认这是新分类体系还是沿用 8 类 |
| D7 | 列表分类树 | 列表分类来源 `custom` 指向「隐患类型」分类树，深度 4，显示树/计数（`autoSyncHazard.ts:554-575`；`seedHazard.ts:962-971`） | 现有 Web 列表无分类树侧栏；只按待办/已办/发起/全部页签和字段筛选（`web:.../hazardTreatment/index.vue:411-416,377-390`）；隐患类型只是筛选项（`SQL:22` filter=1） | ❌ 不一致：现有无分类树入口；保留与否需用户确认 |
| D8 | 区域/部门/人员类字段选项 | `隐患区域/责任部门/部门责任人/确认人员/整改责任人/验收人姓名` 均为自定义静态选项（区域 6 项、部门 5 项、人员 5 项，`seedHazard.ts:75-101,690-705,751-766,792-796`）；`autoSyncHazard.ts:295-298,399-400,409,435-440` 甚至未给这些字段配选项 | 分析对象选择器 `yhqy`（`ListDemo.java:114-120`）、部门选择器 `zrbm`（`:121-128`）、人员选择器 `bmzrr/qrry/rectify_user_name/acceptance_user_name`（`:129-136,151-158`；`SQL:58-70,32,34`） | ❌ 不一致：现有是业务选择器（部门/人员/分析对象），当前是写死的演示名单；引擎已支持部门/人员选择器，可改配 |
| D9 | 隐患来源选项 | 10 个自定义选项：日常排查、综合性排查、专业性排查、季节性排查、重点时段及节假日前排查、事故类比排查、复产复工前排查、外聘专家诊断式排查、管控措施失效、其他（`autoSyncHazard.ts:34-45`；`seedHazard.ts:62-73`） | 字典 `ins_plan_troubleshoot_type`（`DpHazardTreatmentServiceImpl.java:278,293-295`），字典完整内容不在仓库 SQL；旧脚本对来源的解释是字典值→标签 | ⚠️ 待核实：当前 10 项是否等于该字典未知；现有用字典而非自定义选项，需导出字典比对 |
| D10 | 隐患类别 | 放在「隐患登记」组，必填、默认 `其他隐患`，选项按 `HazardCategory` 4 个标签（`autoSyncHazard.ts:303-315`；`seedHazard.ts:96-101,706-713`） | 字段在后台信息组 `is_show=0/filter=0`（`SQL:50`）；旧配置不在用户表单显示/必填；巡检来源会带入 `hazardCategory`（`SaveExecute:1840-1841`）；无硬编码默认 | ❌ 不一致：显示位置/必填/默认均不同；现有更像后台来源分类字段 |
| D11 | 验收字段名称与用途 | 「整改验收」组：`隐患状态`、`验收情况`（多行文本）、`验收人姓名`（选择器）、`验收时间`（把旧 `验收人时间` 改名，`autoSyncHazard.ts:441-449`；`seedHazard.ts:795-799`） | 分组原字段是 `验收情况`（3 多行文本）、`验收人姓名`、`验收人时间`（label 不同，`SQL:34-36,76`）；验收人/时间可由脚本写当前人/当前时间；`验收情况` 旧脚本写 `AcceptanceStatus` 码 `1 同意`（`SaveDemo.java:80-92,143-153`） | ⚠️ 不一致/待确认：`验收时间` vs `验收人时间` 文案；`验收情况` 是文本还是枚举码，需确认 |
| D12 | 日期精度/默认 | `隐患治理期限` 显式设 `format='datetime'`（`autoSyncHazard.ts:404-408`；`seedHazard.ts:757-761`）；`登记时间/确认时间/整改完成日期/验收时间` 由字段类型默认（`seedHazard.ts:720,755,772,796`） | 旧脚本对 `sdyj=4` 治理期限写 `yyyy-MM-dd`（`SaveDemo.java:110-115`）；`qrsj` 列类型 DATE（`5.3.3_5.3.31UP.sql:67`）；`register_time/acceptance_time` 为 datetime（同文件 `:43,55`）；`treatment_deadline` 为 Date | ⚠️ 待确认：治理期限/确认时间可能是日期粒度而非 datetime；需按现有字段高级配置统一 |
| D13 | 文本长度/必填 | `隐患名称` max100 必填、`隐患描述` max1000 必填（`autoSyncHazard.ts:284-293`；`seedHazard.ts:674-683`） | 现有 DB 已扩为 `varchar(3000)`（`5.3.7_5.3.8.sql:4030-4042`）；字段高级配置的字数限制未在仓库 SQL | ⚠️ 待确认：100/1000 与线上配置/DB 是否一致；必填由节点权限而定，字段级不一定必填 |
| D14 | 隐患单号/编码 | 「隐患治理单号」serialNo 字段，但 `seedHazard.ts:670-672` 把 binding 改成系统 `businessNo`；演示记录 `sys.businessNo=null`（`seedHazard.ts:482`）；默认 serialNo 生成 3 位序号、格式无可插在日期与序号之间的分隔符（`fieldFactory.ts` 默认 prefix '' vars Y,M,D,SEQ；`rules/serialNo.ts:66-84`） | 隐患编码 `hazard_code` 由后端 `YH` + `yyyyMMdd` + `-` + 5 位序号生成（`HazardGovernSerialNumberGenerator.java:16,21,30,57-58`；`SaveExecute:1855-1863`）；且原字段配置表没有可见“单号”字段 | ❌/⚠️ 不一致：名称/规则/长度都不同；引擎 serialNo 只能近似（无法表达日期后连字符+5位，除非 suffix 但会落到末尾；需改代码或放弃格式要求）；当前配置业务编号为空 |
| D15 | 逻辑表单（选项→字段显隐） | 属地意见 `specified` 和 `immediate` 两个选项 → 显示 8 个字段（整改责任人/期限/资金/完成日期/整改后照片/验收情况/验收人姓名/验收时间）；未命中默认隐藏（`autoSyncHazard.ts:452-486`；`seedHazard.ts:572-608`） | 现有隐患表单没有逻辑表单消费；只有“现场是否处理=未处理时隐藏属地意见的整改有效选项”（`HazardTreatmentScript.java:42-58`）；显示由流程节点字段权限决定（`QueryExecute.java:1971-2075`） | ❌ 不一致：当前规则把整改/验收字段绑在属地意见上且默认隐藏，现有不是这样；且选项标签不对（D2），规则语义需重定 |
| D16 | 条件默认/自动赋值 | 仅配：`immediate` → 确认时间/期限/完成日期取系统 `createTime`、验收时间取确认时间；`specified/notHazard` → 确认时间取 `createTime`（`autoSyncHazard.ts:488-551`；`seedHazard.ts:610-659`）；无确认人、整改责任人、验收人等赋值；未绑定 `治理类型=即查即改` | 现有自动赋值：`登记人/时间`、`sdyj`非空→`qrry/qrsj=当前人/现在`、`treatment_type=1`→整改责任人=当前人/期限=现在、`sdyj=4`→整改责任人=确认人/期限=当天、`sdyj=3`→6 字段回填、验收人/时间为空→当前人/现在；旧脚本还有 `zbm` bug（`SaveExecute:1888-1953`；`SaveDemo.java:49-92,97-180`） | ❌ 不一致：触发字段、目标字段、来源值都不对；且引擎条件默认只能“选选项→目标为空时的单层赋值”，不能写当前人/固定“同意”/当前时间到多类字段（详见确认清单第 5 节） |
| D17 | 附件上限/演示数据 | 整改前/后照片 maxCount 10（默认 `seedHazard.ts:684-689,773-778`；`autoSyncHazard.ts:294,417` 未改数量）；演示记录没有实际附件值 | APP 端附件硬上限 5，提示“最多添加5个媒体文件”（`TroubleRegisterAct.kt:681-708`）；Web 用字段配置 `limitNumber`（`create/index.vue:368-374`） | ⚠️ 不一致：APP 上限 5，当前 10；演示数据无附件；需确认统一口径 |
| D18 | 列表配置 | 7 列（隐患名称/类型/等级/状态/责任部门/治理期限/最近编辑），默认按 `updateTime desc` 排序；分页 50；工具栏新增/批量修改；行操作查看/编辑/删除；分类树（`seedHazard.ts:901-972`） | 现有 Web 列表：`is_show=1` 的 15 个字段 + “当前节点”+“操作”，筛选项 10 个字段 + 隐患上报时间区间；待办 4 页签；待办排序 `hazard_status=7` 置顶后 `register_time desc`；行操作查看/流程进度/审批/删除；APP 卡片列表另有专用字段（`SQL:10-76`；`SysCustomFieldConfigServiceImpl.java:1907-1928,263-264`；`hazardTreatment/index.vue:411-477,708-736`；`TroubleListAdapter.kt:15-33`） | ❌ 不一致：列/筛选/排序/页签/行操作均不同；当前缺“当前节点”、流程审批/进度、时间区间筛选、超期置顶、APP 专用卡片 |
| D19 | 字段分组与字段完整性 | 4 组：登记（11 字段：含单号、隐患类别、系统登记人/时间）、属地确认、整改结果、整改验收（状态放在验收组）；无后台信息组、无整改来源、无 4 个内部标识字段、无“发生环节/包保履职/检查项”等后来字段（`seedHazard.ts:844-898`） | `SQL:2-76` 4 个用户组 + 后台信息组；后来的 `occur_stage/is_package_duty/inspection_item_id/...` 在后台表与保存链路存在（`DpHazardTreatment.java:136,199,204-219`；`SQL:40-52`） | ⚠️ 不一致：演示可只做核心字段，但若要求保真需补“整改来源/隐患状态（流程）/内部来源字段”说明 |
| D20 | 选项控制必填/可编辑 | 逻辑表单只支持显隐；字段必填是全局固定（`seedHazard.ts:674-799` 各字段 required） | 现有必填/可编辑按节点字段权限；不是字段级固定（`QueryExecute.java:2043-2075`；Web 校验只看运行时 isRequired） | ⚠️ 不一致：现有“环节必填”要靠节点字段权限；当前种子无流程，无法体现“属地确认阶段必填/整改阶段必填” |
| D21 | 表单默认值机制 | 只设 `隐患类别` 默认 `其他隐患`、`隐患状态` 默认 `整改中`（`seedHazard.ts:711-713,785-787`）；`现场是否处理` 未设默认；无 `治理类型` 条件默认 | 字段默认值来自 `default_option`（`DataDictOptionContentSelector.java:33-61`）；现有新建状态=待确认（`SaveExecute:1871`）；`现场是否处理` 默认由配置决定；无“整改中”硬编码默认 | ❌ 不一致：默认值项目/值均不同 |
| D22 | 资料缺口导致的未决差异 | `autoSyncHazard` 的 ready 判定依赖 `隐患类型` 分类树含 `受限空间违规`（`autoSyncHazard.ts:231-232`）等自造结构 | 现有 `HazardTypeEnum` 无该节点（`HazardTypeEnum.java:15-43`） | ⚠️ 自造数据会硬绑定同步标记，不利于以后对齐现有配置 |

---

## 8. 不确定项 / 需向用户或现有系统确认

1. 用户 2026-12-17 已提供 `隐患登记.bpmn20.xml`（见 2.5，已解决 BPMN 主流程/节点状态/连线条件/节点字段权限）；仍需确认：①`clqk=0` 路径的 `Gateway_1hol4gg` 缺少 `sdyj=="3"` 出线且无默认出线；②`192065…` 13 个字段 ID 与 `1914883208922341377` 的字段名（仓库 SQL 未找到）；③`隐患登记` 直接候选用户 8 个 id 的姓名与角色；④BPMN 中的字段 ID 是否与线上最新字段配置一致。
2. 隐含字典完整值：`deal_opinion`、`area_message`、`ins_plan_troubleshoot_type`、`hazard_status` 的 `sys_dict_data` 行不在仓库 SQL；`clqk` 的 `default_option` 配置行也不在仓库 SQL（用户称默认“未处理”）。
3. `processconfig`（`wf_field_visibility_control`）在实际运行时是否真的完全不生效：`SysCustomFieldConfigServiceImpl.java:1512` 调用被注释、仓库内无其它调用；但不确定线上是否有别的入口/版本使用它。
4. `SaveDemo.java` 与 SQL `liteflow_script` 的 `save_hazard_treatment_script` 已有版本差异（状态赋值一处注释一处未注释），线上实际跑哪一版无法从仓库确认。
5. 终止写 `hazard_status='13'` 与 `HazardStatus` 1~7 不一致，是否字典有 13、统计/列表如何显示未确认。
6. `隐患类型/来源/等级` 等字段的高级配置（是否必填、选项来源是字典还是自定义）未全部在 SQL 中，D9/D12/D13 只能标“待核实”。
7. 当前配置 `autoSyncHazard.ts` 与 `seedHazard.ts` 把演示状态/流程写成静态，是否用户希望“配置成现有系统一模一样”还是“做简化演示”，需用户裁定。
