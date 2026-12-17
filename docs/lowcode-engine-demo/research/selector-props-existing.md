# 调研：现有「票据配置」选择器的高级属性（只读）

> 任务：R1-B。来源：用户 2026-12-10 反馈第 4 条——「表单与字段配置」里选择器组件的高级属性，要和现有票据配置的选择器保持一致。
> 本文只如实记录现有系统，不与 PRD 对比、不提修改建议（对比由 Claude 做）。
> 调研时间：2026-12-10。调研方式：静态阅读本机代码（未运行现有系统），因此只写代码能确认的事实。

> **调研范围（用户已口径确认）**：**票据配置 →「表单设计」页签 →「新建字段」→ 字段类型＝「选择器」** 的「通用属性 / 高级设置」面板，以及这个选择器在业务表单里的运行时行为。
> **不在范围**：①「新增组件」（自定义表格）→「表头配置」里的列属性面板——第 2.4 节只作**区分说明**，不参与结论；② 隐患治理配置（`views/hazardrectification/hdmangeconfig`）与旧版作业票二（`views/jobsliptwo/jobconfiguration`）里的同构页面，只在第 1.2 节注明存在与引用关系。
>
> 术语澄清：下文「票据配置的选择器」= 上面这个**表单设计里字段类型为「选择器」的组件**。现有系统的 `sys_option_source` 里**没有**一个叫「票据配置选择器」的来源取值——该组件的「选项来源」是 17 种业务数据源（第 2.3 节），数据字典只是其中 1 种；也不存在「引用其他选择器 / 引用票据配置」这种来源类型（详见第 2.3 节末尾）。

## 0. 路径基准

| 简称 | 实际路径 |
|---|---|
| `web:` | `E:\HSE\welleyao-hse-web`（前端：Vue 3 + Element Plus + TypeScript，RuoYi-Vue-Plus 风格；菜单/路由由后端下发） |
| `plus:` | `E:\HSE\welleyao-hse-plus`（后端：Java 17 + Spring Boot + MyBatis-Plus，多模块 Maven） |
| `weble:` | `E:\HSE\welleyao-hse-web\.worktrees\codex-ledger-platform-stage1-v2`（「台账配置中心」阶段一前端 worktree） |
| `plusle:` | `E:\HSE\welleyao-hse-plus\.worktrees\codex-ledger-platform-stage1-v2`（「台账配置中心」阶段一后端 worktree） |

下文的「文件:行」均以该表的简称为前缀，行号取 2026-12-10 的主工作树版本。

---

## 1. 入口与文件

### 1.1 页面位置

| 项 | 值 | 依据 |
|---|---|---|
| 菜单位置 | 作业安全 → 业务配置 → 票据配置（操作手册 10.4.1「票据配置」） | `web:src/assets/platform-operation-manual.md:2315-2317` |
| 菜单定义 | `sys_menu` 一行：`menu_name='票据配置'`，`path='jobTicketConfig'`，`component='jobslipthree/jobTicketConfig/index'` | `plus:script/sql/upsql/5.3.7_5.3.8UP/5.3.7_5.3.8.sql:4773` |
| 页面文件 | `web:src/views/jobslipthree/jobTicketConfig/index.vue` | — |
| 页面形态 | 左侧「票据类型」树（取自 `work_type` 字典，节点含作业任务/动火/高处/临电/受限/吊装/自定义票据等，`jobTypeId` 即页面里的 `CurrentValue`）；右侧页签：基础配置(0)、**表单设计(1)**、流程设计(2)，`origin=='1'` 的自定义票据另有业务规则(3) | `web:.../jobTicketConfig/index.vue:174-211`、`:701-709`（`showTabs`）、`:911-961` |

「表单与字段配置」= 该页「**表单设计**」页签（`showTabs` 里 `activeTab == 1` 那一个）。页签头部三个按钮：**新增组件 / 引用组件 / 新建字段**（`index.vue:181-195`），其中**「新建字段」才是本文调研的选择器入口**。

### 1.2 选择器属性面板所在文件

选择器（字段类型 `6`）的属性面板在**字段配置弹窗**里，不是独立抽屉：

| 用途 | 文件 | 说明 |
|---|---|---|
| **新建/修改字段**（主入口，本文主要依据） | `web:src/views/jobslipthree/jobTicketConfig/components/create/index.vue` | 宽 60% 的 `el-dialog`，分「通用属性」「高级设置」两段。`defineExpose({ setModalVisible })`，由 `index.vue:193` 打开：`CreateRef.setModalVisible(true, '', CurrentValue, CurrentTableName)` |
| 查看字段（只读） | `web:.../jobTicketConfig/components/details/index.vue` | 同一套属性，控件全部只读；`index.vue:1282` 打开 |
| 自定义表格「表头配置」的列属性 | `web:.../jobTicketConfig/components/new/column.vue` | 「新增组件」→ 表头配置 → 新增列/修改列时打开；属性是主面板的子集 + 一个「是否支持备注」。`new/index.vue:92-96` |
| 选择器运行时控件 | `web:.../jobTicketConfig/components/renderTable/renderSelect.ts` | 票面/表单里按 `optionSource` 分派到不同控件（见第 4 节） |
| 逻辑表单配置弹窗 | `web:.../jobTicketConfig/components/create/LogicFormConfigDialog.vue` | 「是否逻辑表单」→「配置」 |
| 人员/部门范围、证书范围选择 | 主弹窗内联 + `web:src/components/{renderDataSelect,SubAreaTreeSelect,SelectCertificate,SelectDeptOrCompany}` | — |

旧版「作业票二」页 `web:src/views/jobsliptwo/jobconfiguration/components/{create,new,details}/` 与上面三份文件结构基本一致（`create/index.vue` 2509 行 vs 2855 行），差别是没有「是否逻辑表单」等新功能。**当前使用的是 jobslipthree 这一套**（`web:src/views/jobsliptwo/risknoconfirmletter/index.vue:326-332` 显示旧页面反向 import 了 jobslipthree 的 create/details/citecomp）。

---

## 2. 属性清单

> 面板实际分两段：**通用属性**（`create/index.vue:1881` 起）与**高级设置**（`:2034` 起）。高级设置整段在字段类型为「模块(1)」或「人员签字(8)」时整块隐藏：`v-if="FormData.fieldType != '1' && FormData.fieldType != '8'"`。
> 字段类型字典 `sys_field_type`：1 模块、2 单行文本、3 多行文本、4 数值录入、5 日期时间、**6 选择器**、7 附件上传、8 人员签字、9 组件（1～7 的标签由操作手册 10.4.1「字段类型」清单与代码分支共同确认；8、9 有 SQL 字典行：`plus:script/sql/upsql/5.3.31_5.3.4UP/5.3.31_5.3.4.sql:5936-5937`）。

### 2.1 基础属性（通用属性）

界面顺序即下表顺序（`create/index.vue:1881-2033`）。

| 属性名（界面文字） | 控件类型 | 可选值／取值范围 | 默认值 | 显示条件（出现/禁用） | 校验与提示文案 | 存储位置（表／字段） | 代码位置 |
|---|---|---|---|---|---|---|---|
| 字段描述 | `el-input` | 任意文本 | 空 | 恒显示 | placeholder「请输入」；必填 → 「字段描述不能为空」；tooltip「用于告诉用户应该在该字段中输入或选择什么样的内容。」 | `sys_custom_field_config.field_name` | `create/index.vue:1885-1893`；规则 `:67` |
| 字段类型 | `el-select` | `sys_field_type` 1～9 | 空（必须先选） | 恒显示；**编辑态**下若原值为 1（模块）则 `disabled` | 规则「字段类型不能为空」；tooltip「所有组件都必须关联模块，请先创建「模块」字段」。选「选择器」时自动写入 `optionSource='1'`、`selectWay='1'`、`isLogicTable='0'` | `sys_custom_field_config.field_type` | `:1896-1922`；联动 `:492-496` |
| 所属模块 | `el-select` | 当前票据类型下 `fieldType='1'` 的字段 | 空 | `fieldType != 1` | 无必填规则 | `sys_custom_field_config.module` | `:1925-1934` |
| 启停状态 | `el-select` | 启用 `1` / 停用 `0` | `1` | `fieldType != 9` | 规则「请选择启停状态」；tooltip「停用：后续创建表单时，不使用该字段／启用：后续创建表单时，使用该字段」 | `sys_custom_field_config.status` | `:1938-1949` |
| 是否列表字段 | `el-switch` | 是 `1` / 否 `0` | `0` | `fieldType` 为 2～6 | 无 | `sys_custom_field_config.is_show` | `:1951-1961` |
| 是否筛选字段 | `el-switch` | 是 `1` / 否 `0` | `0` | `fieldType` 为 2～6 | 无；tooltip「启用后该字段将在作业配置中成为可筛选字段」 | `sys_custom_field_config.is_filter` | `:1963-1973` |
| 布局占比 | `el-select` | `50%`=`1` / `100%`=`2` | `1` | `fieldType != 1` | 规则「请选择布局占比」；tooltip「50：占整行一半 100：占整行；1、字段来源为「模块」，则布局占比默认为100」 | `sys_custom_field_config.layout` | `:1975-1993` |
| 字段来源 | `el-select` | `field_source`：系统默认 `1` / 自定义 `2` | `2` | `fieldType != 1`；**编辑态 disabled** | 规则「请选择」；tooltip「系统默认：系统预设内容，仅支持修改字段名称、字段占比、排序和提示内容／自定义：用户新建字段，可修改字段描述、启停状态、数据筛选、数据筛选、布局占比」 | `sys_custom_field_config.field_source` | `:1995-2012` |
| 字段名称 | `el-input` | 只允许英文与下划线，`^[a-zA-Z_]+$` | 空 | `fieldSource == 2` 且 `fieldType != 1`；编辑态 disabled | 规则「字段名称不能为空」+「只允许输入英文或包含下划线英文，禁止输入汉字、特殊符号」 | `sys_custom_field_config.field_english` | `:2015-2025`；规则 `:68-71` |
| 数据库字段 | `el-select`（可搜索） | 当前票据类型物理表字段名（`/system/customFieldConfig/getTableField`） | 空 | `fieldSource == 1` 且 `fieldType != 1`；编辑态 disabled | 规则「请选择」 | `sys_custom_field_config.db_field` | `:2026-2031` |

补充：字段弹窗之外，「表单设计」页签顶部还提示「最多可以配置20个自定义字段（{{fieldSourceCount}}/20）」（`index.vue:196-198`），这是**字段数量**上限，与选择器的可选项数量无关。

### 2.2 高级属性（选择器相关）

下表按界面顺序（`create/index.vue:2034-2391`）。只列 `fieldType=6` 会出现或与选择器相关的项，其余类型（字数限制、数值范围、显示格式等）略。

| 属性名（界面文字） | 控件类型 | 可选值／取值范围 | 默认值 | 显示条件（出现/禁用） | 校验与提示文案 | 存储位置（表／字段） | 代码位置 |
|---|---|---|---|---|---|---|---|
| 选项来源 | `el-select` | 字典 `sys_option_source`，共 17 项（见 2.3） | 未选；选「选择器」字段类型时置 `1`（自定义选项） | `fieldType == 6` | 规则「请选择选项来源」（必填，且 form-item 的 `prop` 与规则键一致，会真正触发） | `sys_field_advanced_config.option_source` | `:2139-2146`；规则 `:82` |
| 可选范围 | 按钮 + 弹窗 | 来源 1：自定义选项列表（逐行增删、拖拽排序）；来源 2：数据字典类型（按字典名称查询后选一个） | 来源 1 预置一条「自定义1」；来源 2 空 | `optionSource` 为 1 或 2 | 界面上有红色 `*`；保存时来源 2 未选字典 → 「请选择字典」 | `sys_custom_option_content`（`option_content`，按行序）／`sys_data_dict_option_content.option_content`（存 `dict_type`） | `:2147-2171`；保存校验 `:1058-1066`；弹窗 `:2421` 起（`新增选项`）、`:2458` 起（`选择字典`） |
| 证书范围 | 只读 `el-input` + 「选择」按钮 + 单选组 | 证书/操作项目可多选；组内二选一：「满足任意一个条件」`1` /「满足全部」`2` | `certNames=''`，`oneOrAll='1'` | `optionSource` ∈ {3,10,11,13,14,15} | 规则已声明但 `required:false`、无提示文案，实际不拦截 | `sys_field_advanced_config_cer`（`custom_field_config_id`、`sys_certificate_id`、`sys_certificate_operation_id`、`one_or_all`、`versions`）；文本摘要存 `sys_field_advanced_config.cert_names` | `:2172-2194`；实体 `plus:.../domain/SysFieldAdvancedConfigCer.java:18-66` |
| 默认选项 | `el-select`（`multiple` 随选择方式） | 来源 1：自定义选项名；来源 2：字典项 `dictValue`；来源 5：分析对象 id；来源 6：分析单元 id；来源 7：管控措施 id（源码里还有 8、9 的分支，但被外层条件排除，实际不可见） | 空 | `fieldType=6` 且 `optionSource != 3` 且 `!= 4`，且不在 `['3','4','8','9','10','11','12','13','14','15','16','17','18']` 内 → **实际只在来源 1、2、5、6、7 出现** | 规则里登记了「请选择默认选项」，但 form-item 的 `prop="optionSource.defaultOption"` 与规则键 `sysFieldAdvancedConfig.optionSource.defaultOption` 不一致，**校验不会触发**；保存时也不强制（源码只为多选做「空则置空字符串」处理） | `sys_field_advanced_config.default_option`（多选逗号分隔） | `:2195-2302`；规则 `:83` |
| 选择方式 | `el-radio-group` | 单选 `1` / 多选 `0` | `1` | `fieldType=6`；来源 8（区域）时**「多选」disabled** | 规则表里没有 `selectWay` 键 → 无校验；tooltip「下拉单选,还是下拉多选」 | `sys_field_advanced_config.select_way` | `:2304-2317` |
| 是否提供自行添加 | `el-radio-group` | 是 `1` / 否 `0` | 未预置（`undefined`） | `optionSource == 1`（仅自定义选项） | 规则「请选择是否提供自行添加」为 required，`prop` 与规则键一致 → 来源 1 时**必须选一个才能保存** | `sys_field_advanced_config.is_allowed_add` | `:2318-2326`；规则 `:55` |
| 是否逻辑表单 | `el-radio-group`（否 `0` / 是 `1`）+「配置」按钮 | 否 / 是；选「是」后可打开「逻辑表单」弹窗：逐条配置「指定选项（可多选，随选择方式）→ 目标字段（多选）」 | `0` | `optionSource` 为 1 或 2 | 弹窗内提示：`第 N 条逻辑的"指定选项"不能为空`、`第 N 条逻辑的"目标字段"不能为空`、`第 N 条逻辑的"指定选项"中包含已删除的选项，请重新选择`、`请至少添加一条逻辑规则` | `sys_field_advanced_config.is_logic_table` + 独立表 `sys_custom_field_show_config`（`category`、`custom_field_config_id`、`dict_type`、`show_values`、`show_custom_field_config_ids`、`version`） | `:2327-2343`；弹窗 `LogicFormConfigDialog.vue:118-160`；实体 `plus:.../domain/SysCustomFieldShowConfig.java:18-60` |
| 默认值引用 | 「配置」按钮 → 弹窗 | 可引用字段多选（候选来自 `listCustomFieldConfigModelKey`，按字段类型 + 选项来源过滤）；「已选字段」列表可逐条移除 | 空 | `fieldType ∉ {1,8}` 且 `optionSource != 1` 且 **`CurrentValue == '2'`（即当前票据类型的 `jobTypeId` 为 2）** —— 是硬编码的业务范围限制 | 无必填；规则声明为 `required:false` | `sys_field_advanced_config.reference_field_id`（逗号分隔的 `custom_field_config_id`） | `:2362-2373`；弹窗 `:2739` 起；提交 `:1364-1366` |
| 默认值 | `el-input` / `el-input-number` / `el-date-picker` | 自由输入；类型随字段类型 | 空 | `fieldType` ∈ {2,3,4,5}（**选择器没有**） | 无 | `sys_field_advanced_config.default_value` | `:2374-2391` |
| 支持类型 | `el-select`（多选） | 字典 `support_type` | — | `fieldType == 7`（附件） | 规则「支持类型不能为空」 | `sys_field_advanced_config.support_types` | `:2344-2350` |
| 限制个数 | `el-input`（number） | 1～10 | — | `fieldType == 7`（附件） | 规则「必须为正整数且最大值为10」；tooltip「最多十个」 | `sys_field_advanced_config.limit_number` | `:2351-2361`；规则 `:57-60` |

> 附件上传的「支持类型」「限制个数」不属于选择器，列出仅为说明：**现有系统里唯一有「数量上限」语义的高级属性是附件，选择器没有。**

### 2.3 选项来源（`sys_option_source`）全量清单

后端枚举是权威定义：`plus:welleyao-common/welleyao-common-core/src/main/java/com/welleyao/common/core/enums/OptionSource.java:11-63`；前端字典行只在 SQL 里出现过 8～17（`plus:script/sql/upsql/5.3.31_5.3.4UP/5.3.31_5.3.4.sql:5877-5950`、`5.3.7_5.3.8UP/5.3.7_5.3.8.sql:1364`）。1～7 的字典行不在仓库 SQL 内（见第 6 节）。

| 值 | 名称 | 配置端还要填什么 | 运行时控件（`renderSelect.ts`） | 支持多选 | 层级 | 数量上限 | 全选 |
|---|---|---|---|---|---|---|---|
| 1 | 自定义选项 | 「可选范围」→ 新增选项（拖拽排序）；「是否提供自行添加」；「是否逻辑表单」 | `ElSelect`，候选来自后端 `parameterOptions`，`value = label = 选项文本` | 是 | 否 | 无 | 无 |
| 2 | 数据字典 | 「可选范围」→ 选字典类型；「是否逻辑表单」 | `ElSelect`，`value = dictValue`，`label = dictLabel` | 是 | 否（`listData` 平铺，无 parentId） | 无 | 无 |
| 3 | 企业员工 | 「证书范围」；人员范围弹窗（按人员/按岗位/按角色/按部门 + 已选清单 + 清空） | `RenderDataSelect`（`listPerson`，分页远程搜索，带 `sysFieldAdvancedConfigId`） | 是 | 四个页签，非树 | 无 | 无（已选区只有「清空」） |
| 4 | 企业部门 | 部门范围弹窗（部门列表多选） | `ElSelect`（`listDeptExcludeConfig`，远程 `filter-method`） | 是 | 列表，非树 | 无 | 无 |
| 5 | 分析对象 | 无 | `RenderDataSelect`（`listAnalysisobject`） | 是 | 否 | 无 | 无 |
| 6 | 分析单元 | 无 | `RenderDataSelect`（`listRiskAnalysisUnit`） | 是 | 否 | 无 | 无 |
| 7 | 管控措施 | 无（默认值候选用 `listMeasureTree` 展平） | `RenderDataSelect`（`listMeasure`，平铺搜索） | 是 | 来源本身是树，运行时平铺 | 无 | 无 |
| 8 | 区域 | 无 | `SubAreaTreeSelect`：弹窗内「责任部门树 + 区域树 + 地图」，可绘制/回写 `valueName` | **否（多选 disabled）** | **是（树）** | 无 | 无 |
| 9 | 作业票 | 无 | `RenderDataSelect`（`taskWorkPermitlist`） | 是 | 否 | 无 | 无 |
| 10 | 承包商人员 | 「证书范围」 | `RenderDataSelect`（`listContractor`，`overdue: 1`） | 是 | 否 | 无 | 无 |
| 11 | 部门员工或承包商员工 | 「证书范围」 | `RenderDataSelect`（`listMixPerson`），label 前缀「承包商 / 员工 - 姓名」 | 是 | 否 | 无 | 无 |
| 12 | 承包商公司 | 无 | `RenderDataSelect`（`listContractorCompany`） | 是 | 否 | 无 | 无 |
| 13 | 选择内部员工作业证 | 「证书范围」 | `SelectCertificate`（`optionSource=13`，页签「员工作业证」） | 是 | 否 | 无 | 无 |
| 14 | 选择承包商员工作业证 | 「证书范围」 | `SelectCertificate`（页签「承包商作业证」） | 是 | 否 | 无 | 无 |
| 15 | 选择内部员工作业证或承包商员工作业证 | 「证书范围」 | `SelectCertificate`（两个页签都有） | 是 | 否 | 无 | 无 |
| 16 | 部门或者承包商选择器 | 无 | `SelectDeptOrCompany` | 是 | 否 | 无 | 无 |
| 17 | 移动式摄像头 | 无 | `RenderDataSelect`（`listcameraInfo`，固定 `cameraCategory: '2'`） | 是 | 否 | 无 | 无 |

**几个被点名的判断题，代码结论：**

- **选项来源能选哪些类型**：**17 种**（上表），控件是**下拉单选**（`el-select` 绑字典 `sys_option_source`）。这 17 种就是「表单设计里选择器」可用的全部来源；**没有**「引用其他选择器 / 引用票据配置 / 引用台账」这类来源。字段之间的联动不在「选项来源」里做，而是下面两项：「默认值引用」（运行期把别的字段值写进来）和「逻辑表单」（按选项值显示/隐藏别的字段）。
- **单选/多选由谁决定**：由**字段配置**里的「选择方式」决定（`select_way`），不是由来源自带。3/4/13/14/15/16 这几种「弹窗式」来源也照样读 `selectWay` 传给组件的 `isMultiple`／`multiple`。
- **数量上限**：**没有**。多选可以无限选，代码里没有任何 max-count 逻辑（`limitNumber` 只服务附件上传）。
- **是否支持层级**：只有来源 8（区域）是树形弹窗选；来源 7 的数据本身是树但运行时是平铺搜索；数据字典不支持层级。
- **是否有「全选」**：**没有**。全仓库搜「全选」只在角色/菜单授权树、作业票级别、无纸化配置等处出现，选择器相关组件（`renderSelect.ts`、`renderDataSelect`、`SubAreaTreeSelect`、`SelectCertificate`、`SelectDeptOrCompany`）都没有全选/全不选；人员/部门范围弹窗只有「清空」。
- **是否有「默认值引用」或其他联动**：有 3 种联动——①「默认选项」（静态默认值）；②「默认值引用」（同表单内其他字段变更时写入本字段）；③「是否逻辑表单」（按选项值显示/隐藏其他字段）。详见第 4 节。

### 2.4 自定义表格「表头配置」列属性（`new/column.vue`）的差异（**不在本文范围，仅作区分**）

同一个「表单设计」页签里的另一个入口——「新增组件」（自定义表格）→「表头配置」→「新增列」——打开的弹窗，属性是上面的子集，但**不完全相同**。它属于**自定义表格组件内部的列**，不是本文要调研的「表单字段选择器」，列出只为避免混淆：

| 差异点 | 内容 | 代码位置 |
|---|---|---|
| 字段类型候选变少 | 只有 `['2','4','5','6','7','8']`（单行文本/数值/日期/选择器/附件/人员签字），**没有多行文本(3)**，也没有模块(1)、组件(9) | `new/column.vue:35-38` |
| 通用属性不同 | 「列名称」（非「字段描述」）、「字段类型」、「app对应位置」（分组 `0` / 列表标题 `1` / 详情数据 `2`） | `:1660-1700` |
| 多出「是否支持备注」 | 单选 允许 `1` / 不允许 `0`，默认 `0`；**只在来源 1、2 出现**；切换选项来源时按来源重置（1/2 才保留可配） | `:1991-2010`；重置 `:1293-1294` |
| 少了两个属性 | 没有「是否提供自行添加」、没有「是否逻辑表单」 | — |
| 其余相同 | 选项来源、可选范围、证书范围、默认选项、选择方式、默认值引用 六项与主弹窗一致（行号：`1812/1830/1857/1874/1977/2030`） | — |

---

## 3. 与「台账配置中心」的关系

**结论：不是同一套代码，是「照票据配置的交互重建的一套」。**

- 台账配置中心（`sys_ledger_field_*` 表）**不在** `welleyao-hse-web` / `welleyao-hse-plus` 的主工作树里，只在阶段一 worktree：`weble:src/views/ledger/`、`plusle:.../domain/SysLedger*.java`。
- 其字段设计弹窗自己在信息条里写明：「字段设计参考票据配置表单设计逻辑重建。物理字段默认导入，非物理字段固定不导入；logical 字段允许列表展示，但不建列、不筛选、不入库。」（`weble:src/views/ledger/config/components/field-dialog.vue:4-9`）
- 实施计划也写明「配置中心和字段设计弹窗则参考票据配置 / 隐患治理配置的交互逻辑，在 ledger 目录下复制重建，不继续借通用字段配置页」（`E:\HSE\用户项目文件\项目文档\工具与流程\代码交付与台账工具\台账型代码交付器\2026-03-31-台账型代码交付器-第一阶段实施计划-isolation版.md:7`）。

### 3.1 相同的地方

| 项 | 说明 |
|---|---|
| 字段类型编码 | 沿用 `sys_field_type`：`2` 单行文本、`3` 多行文本、`4` 数值录入、`5` 日期时间、`6` 选择器、`7` 附件上传（`weble:.../field-dialog.vue:296-303`） |
| 高级属性列名 | `sys_ledger_field_advanced_config` 直接沿用 `sys_field_advanced_config` 的列名：`option_source`、`option_range`、`default_option`、`select_way`、`reference_field_id`、`is_allowed_add`、`cert_names`、`number_min/max`、`limit_number`、`support_types`、`prompt_content`（`plusle:.../domain/SysLedgerFieldAdvancedConfig.java:24-69`） |
| 选择方式语义 | `1`=单选、`0`=多选，默认 `1`（`weble:src/utils/ledger/designer.ts:104-113`） |
| 选项来源编码 | `1`=自定义选项、`2`=数据字典，与票据配置一致 |
| 逻辑表单开放范围 | 都只对「选择器 + 自定义选项/数据字典」开放（`designer.ts:70-73`） |

### 3.2 不同的地方

| 项 | 票据配置 | 台账配置中心 |
|---|---|---|
| 选项来源个数与控件 | 17 个，`el-select` 下拉（字典 `sys_option_source`） | **只有 2 个**：自定义选项 `1` / 数据字典 `2`，`el-radio-group`（`field-dialog.vue:160-167`） |
| 外部业务数据来源 | 人员、部门、分析对象/单元、管控措施、区域、作业票、承包商、作业证、摄像头等 15 种 | **完全没有**；运行端只按 `1/2` 解析候选（`weble:src/utils/ledger/runtime.ts:89-113`） |
| 默认选项 | 有「默认选项」，按来源给候选 | **界面没有**；表里有 `default_option` 列但设计器不写（`field-dialog.vue` 全文无 `defaultOption`） |
| 证书范围 | 有独立选择器 + 「满足任意/全部」 | 界面没有；表里只有 `cert_names` 字符串 |
| 是否提供自行添加 | 有 | 没有（`is_allowed_add` 列保留） |
| 是否支持备注 | 有（在自定义表格列里） | 没有（无该列） |
| 默认值引用 | 有（`reference_field_id` + 选择弹窗 + 运行期写入） | 没有（列保留，设计器与运行端都未使用） |
| 逻辑表单存储 | 独立表 `sys_custom_field_show_config`（每行一条规则，`show_values` + `show_custom_field_config_ids`） | **JSON 列** `sys_ledger_field_advanced_config.logic_rule_json`（`[{triggerValue, showFieldIds}]`，见 `weble:src/utils/ledger/designer.ts:60-68`） |
| 自定义选项存储 | `sys_custom_option_content`（`option_content` + `belong_field` + `sys_field_advanced_config_id`，按行序） | `sys_ledger_field_option`（`option_label`、`option_value`、`option_sort`、`status`，见 `plusle:.../domain/SysLedgerFieldOption.java:18-37`） |
| 多选值在运行端的形态 | 逗号拼接的**字符串**（`renderSelect.ts:41-55`） | **数组**（`el-select` 直接 `multiple` + `collapseTags`，`weble:src/views/ledger/runtime/index.vue:330-332`） |
| 额外的基础属性 | 字段来源（系统默认/自定义）、数据库字段、所属模块、启停状态、是否列表字段、是否筛选字段、布局占比 | **存储类型**（物理/逻辑）、**关联模式**（普通字段/关联外键 + 关联功能编码/引用 ID 字段/引用名称字段）、**导入策略**（只读标签）、列表展示、筛选字段、是否必填、布局占比、启停状态（`field-dialog.vue:48-126`） |
| 实体表 | `sys_custom_field_config` / `sys_field_advanced_config` / `sys_custom_option_content` / `sys_data_dict_option_content` / `sys_personnel_option_content` / `sys_department_option_content` / `sys_field_advanced_config_cer` / `sys_custom_field_show_config`（+ `*_versions`） | `sys_ledger_field_config` / `sys_ledger_field_advanced_config` / `sys_ledger_field_option` / `sys_ledger_publish_version`（发布快照） |

---

## 4. 运行时行为（业务表单里怎么生效）

入口：`renderSelect.ts` 按 `optionSource` 分派控件；表单页调用它的是 `worktmanagement` / `workReserve` / `workTemplate` / `approval` 等（`web:src/views/jobslipthree/*/components/{create,details,approval}/*.vue`）。

### 4.1 通用

- 占位符固定「请选择」，控件固定 `filterable` + `clearable`（`renderSelect.ts:72-80`）。
- `isEdit == '0'` 时控件 disabled（只读/审批/详情态）。
- **多选存值**：`selectWay == '0'` 时对外存的是**逗号拼接的字符串**，渲染前 `split(',')`，变更后 `join(',')`；单选存单值（`renderSelect.ts:36-55`）。

### 4.2 默认选项（静态默认值）

- 新建表单/子票时，按 `defaultOption` 回填：单选把候选的 `label` 或 `value` 与 `defaultOption` 比对后写入 `value`；多选把命中的候选 push 进 `multipleOption` 再 `join(',')`（`worktmanagement/components/create/index.vue:3226-3238`、`:3334-3346` 等）。
- 票面预览 `renderTable/index.vue:44-48` 直接把 `defaultOption` 当值返回。
- `defaultOption` 的**语义随来源不同**：来源 1 存选项文本、来源 2 存 `dictValue`、来源 5/6/7/8/9 存对应业务主键 id（从各 `el-select` 的 `:value` 绑定可见，`create/index.vue:2209-2301`）。

### 4.3 默认值引用（字段间联动）

- 配置：给目标字段勾选若干「可引用字段」，存逗号分隔的 `reference_field_id`。
- 运行：**源字段一变，就把新值写进所有 `referenceFieldId` 里含该字段的其他字段**——选择器（单选/多选）、人员、部门、数值、附件、删除动作都各有一份同样的复制逻辑（`worktmanagement/components/create/index.vue:3756-3774`（选择器）、`:3775-3803`（人员）、`:3804-3816`（附件）、`:3817-3830`（删除）、`:3831-3861`（部门）、`:3862-3894`（数值））。
- **会覆盖目标字段已有值**（`ele1.value = val` 无条件赋值），不判断目标是否为空。
- 例外：批量追加子票时，只有目标字段为空才带入（`:2004-2025`：`if (!sourceField.value || sourceField.value === '')`）。
- 多选时同时更新目标的 `multipleOption` 数组（`:3796`、`:3852`）。

### 4.4 逻辑表单（选项值驱动的显隐）

实现：`web:src/views/jobslipthree/composables/useLogicForm.ts`。

- 规则：`{ 源字段, 指定选项值[], 目标字段[] }`；源字段值命中即显示目标。
- 多条规则之间是**或**关系（`reevaluateTarget` 里 `break`，`:50-60`）。
- 多选源：规则里的值必须**全部**出现在源字段已选值里才算命中（`ruleValues.every(...)`，`:56`）。
- **初始状态**：被规则指向的目标字段默认隐藏（`logicShowFlag='0'`），源字段有预填值时会立刻触发一次评估（`:132-143`）。
- **从显示变为隐藏时清空目标值**，并把值重新按目标字段的 `defaultOption` 回填（`useLogicForm.ts:61-88`）；同时清掉 `istrue`（作业票「部门/承包商选择器」的标记）。
- 只对 `isEdit == '1'` 的可编辑字段生效；详情页用 `initLogicVisibilityDetails` 只算一次（`:147-175`）。

### 4.5 其他生效点

- **备注**（仅自定义表格列，`isNoteSupported='1'`）：在选项末尾追加一个「备注」项，项内嵌 128 字 textarea；单选时选中备注即把备注文本当值；多选时**备注与其他选项互斥**——选备注会清空其它已选项，选其它项会清空备注（`renderSelect.ts:89-179`）。
- **区域（来源 8）**：不是下拉，而是「只读输入 + 选择/查看按钮」打开弹窗，弹窗左侧按责任部门过滤区域树、右侧地图；选中后回写 `value` 与 `valueName`（`SubAreaTreeSelect/index.vue:1-71`、`:86-120`）。
- **改选是否清空**：切换「选项来源」会重置 `selectWay='1'`、`defaultOption=undefined`、`referenceFieldId`，清空人员/部门范围、字典候选，并把「是否支持备注」按来源重置（`new/column.vue:1171-1294`；主弹窗同名逻辑 `create/index.vue:1416` 起）；切换「选择方式」会清空 `defaultOption`（`new/column.vue:1167-1169`）。
- **删除字段/选项的联动**：逻辑表单保存前会校验「指定选项」是否还存在，已删除则报错要求重配（`LogicFormConfigDialog.vue:139-149`）；编辑字段保存前 `validateLogicRulesOnSave()` 也会再校验一次（`create/index.vue:928`）。

---

## 5. 截图

现有系统前端仓库里**没有**票据配置界面的静态截图（`web:public/`、`web:src/assets/` 下只有操作手册引用的 `/manual/image*.png`，而手册第 10.4.1 节「票据配置」只有文字、无图片）。

可作参考的原型图（不在 `welleyao-hse-*` 仓库内，属 PRD 资料）：

- `E:\HSE\用户项目文件\项目文档\111 迭代\2026-11-17-低代码引擎版本规划\_归档\2026-12-09-110设计与旧稿\旧11章版PRD\assets\images\选择器-选项来源.png`
- 同目录 `选择器-条件默认.png`
- 归档副本另见 `E:\HSE\.tmp\work-repo-evidence\2026-11-17-低代码引擎版本规划\PRD交付\assets\images\选择器-选项来源.png`

说明：这两张文件名与代码结构吻合（旧 11 章版 PRD 给该图的注释是「原型差异：必填开启、缺状态，另有「逻辑表单」」，说明原型就是现有票据配置的选择器面板）。**本次调研的模型不支持读图**，未核对图片像素内容，仅记录路径供 Claude / 用户查看。

---

## 6. 不确定项（代码里看不出来，需要问人）

1. **`sys_option_source` 1～7 的字典行不在仓库 SQL 里**。仓库里只能查到 8～17（`5.3.31_5.3.4.sql:5877-5950`、`5.3.7_5.3.8UP/5.3.7_5.3.8.sql:1364`），1～7 的标签取自后端 `OptionSource` 枚举（`自定义选项/数据字典/企业员工/企业部门/分析对象/分析单元/管控措施/区域/作业票…`）。枚举里的 `description` 是否与界面上字典 `label` 逐字一致（例如 13/14/15 在枚举里是「选择内部员工作业证」「选择承包商员工作业证」「选择内部员工作业证或承包商员工作业证」，SQL 里 15 的 label 是「选择内部员工作业证&承包商员工作业证」）——**需要 DBA/研发确认**。
2. **「是否提供自行添加」（`is_allowed_add`）在运行端没有被读取**。前端全仓库只有配置端两处引用，`renderSelect.ts` 不读取它。它到底在哪个端生效（APP？或已废弃？）代码里看不出来。
3. **「默认值引用」为什么只在票据类型 `jobTypeId == '2'` 出现**。`create/index.vue:2365` 硬编码 `CurrentValue == '2'`；`jobTypeId` 是 `work_type` 字典值，仓库 SQL 里没有 `work_type` 的字典行，无法确认 `2` 对应哪个票据类型（`getTicketTemplate` 的 switch 只覆盖 3 动火、4 高处、10 吊装）。
4. **单选/多选是否在保存时被后端二次校验**。前端两条 `prop` 与规则键不匹配（`optionSource.defaultOption`、`selectWay`），实际不校验；后端 `SysCustomFieldConfigBo` 里 `optionSource`/`optionSources` 只是查询条件字段（`plus:.../bo/SysCustomFieldConfigBo.java:200-204`）。保存接口是否另有校验，需要研发确认。
5. **台账配置中心是否还有后续阶段**。本次看到的 `codex-ledger-platform-stage1-v2` 是阶段一；PRD 提到的 `sys_ledger_field_*` 与「阶段二」是否已合并进主分支、选项来源是否会扩到 17 种，无法从现有工作树判断。
6. **来源 8（区域）为何禁用多选**：只有 `new/column.vue:1987`、`create/index.vue:2314` 的 `:disabled` 一处线索，没有注释说明业务原因。
7. **数据字典是否支持层级**：前端 `listData` 是平铺分页接口，未发现 parentId；但字典表 `sys_dict_data` 是否有层级列未在本仓库确认。

---

## 附：本次看过的文件（供「参考的现有代码」核对）

### 前端（`welleyao-hse-web`）

- `src/views/jobslipthree/jobTicketConfig/index.vue`
- `src/views/jobslipthree/jobTicketConfig/components/create/index.vue`
- `src/views/jobslipthree/jobTicketConfig/components/create/LogicFormConfigDialog.vue`
- `src/views/jobslipthree/jobTicketConfig/components/details/index.vue`（局部）
- `src/views/jobslipthree/jobTicketConfig/components/new/index.vue`
- `src/views/jobslipthree/jobTicketConfig/components/new/column.vue`
- `src/views/jobslipthree/jobTicketConfig/components/renderTable/renderSelect.ts`
- `src/views/jobslipthree/jobTicketConfig/components/renderTable/index.vue`（局部）
- `src/views/jobslipthree/composables/useLogicForm.ts`
- `src/views/jobslipthree/worktmanagement/components/create/index.vue`（局部）
- `src/views/jobslipthree/worktmanagement/components/details/details.vue`（检索）
- `src/views/jobsliptwo/risknoconfirmletter/index.vue`（检索，确认 import 关系）
- `src/components/renderDataSelect/index.vue`
- `src/components/SubAreaTreeSelect/index.vue`（局部）
- `src/components/SelectCertificate/index.vue`（检索）
- `src/components/SelectDeptOrCompany/index.vue`（仅路径确认）
- `src/api/hazardrectification/hdmangeconfig/index.ts`
- `src/assets/platform-operation-manual.md`（10.4.1）

### 后端（`welleyao-hse-plus`）

- `welleyao-common/welleyao-common-core/src/main/java/com/welleyao/common/core/enums/OptionSource.java`
- `welleyao-common/welleyao-common-core/src/main/java/com/welleyao/common/core/domain/dto/SysFieldAdvancedConfigDTO.java`
- `welleyao-modules/welleyao-system/src/main/java/com/welleyao/system/domain/SysCustomFieldConfig.java`
- `.../domain/SysFieldAdvancedConfig.java`
- `.../domain/SysFieldAdvancedConfigCer.java`
- `.../domain/SysCustomOptionContent.java`
- `.../domain/SysDataDictOptionContent.java`
- `.../domain/SysPersonnelOptionContent.java`
- `.../domain/SysDepartmentOptionContent.java`（仅 `@TableName`）
- `.../domain/SysCustomFieldShowConfig.java`
- `.../domain/SysCustomFieldConfigVersions.java`、`SysFieldAdvancedConfigVersions.java`（仅 `@TableName`）
- `.../domain/bo/SysCustomFieldConfigBo.java`（检索）
- `script/sql/upsql/5.3.7_5.3.8UP/5.3.7_5.3.8.sql`（菜单、字典）
- `script/sql/upsql/5.3.31_5.3.4UP/5.3.31_5.3.4.sql`（`sys_option_source` 8～17、`sys_field_type` 8～9）

### 台账配置中心（worktree，只读）

- `welleyao-hse-web/.worktrees/codex-ledger-platform-stage1-v2/src/views/ledger/config/components/field-dialog.vue`
- `.../src/views/ledger/runtime/index.vue`（局部）
- `.../src/views/ledger/shared/components/ledger-select-control.vue`、`.model.ts`
- `.../src/utils/ledger/designer.ts`、`runtime.ts`
- `welleyao-hse-plus/.worktrees/codex-ledger-platform-stage1-v2/.../domain/SysLedgerFieldAdvancedConfig.java`
- `.../domain/vo/SysLedgerFieldAdvancedConfigVo.java`
- `.../domain/SysLedgerFieldOption.java`
