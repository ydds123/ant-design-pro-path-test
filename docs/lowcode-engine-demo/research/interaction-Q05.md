# Q05 交互对照表：APP 任务列表、审批页与审批进度

> 依据：`tasks/Q-通用说明.md` 第 0 节（交互以现有系统为准；优先级：用户决定 > 附图 > 现有系统交互 > 规格细节）与 `tasks/Q05-APP流程审批.md`。
> 现有系统：`E:\HSE\welleyao-hse-app`（只读），下表中 `app:` 指该仓库 `app/src/main/java/com/welleyao/workticket/`，`lib_base:` 指 `lib_base/`，`module_ticket:` 指 `module_ticket/`；行号为阅读时（2026-12-19）的行号。
> 附图：`mockups/workflow-v2/app-01`、`app-02`、`app-03`。
> 本表随代码同步维护；有差异的行都写明原因。文末「参考的现有代码」列出实际查阅的文件。

## 0. 参考范围与入口

| 项 | 现有系统 | 文件与行号 | 本 demo 做法 | 差异及原因 |
|---|---|---|---|---|
| 审批列表入口 | 首页菜单「审批作业」打开 `ApprovalAct`（顶部标题「我的作业票」，两个页签「待处理」「我发起的」）；消息页可按「审批待办」筛选 | `app:ui/main/tab/frg/TabHomeFrg.kt:147-168`；`app:ui/ticket/home/approval/act/ApprovalAct.kt:19-56`；`app:ui/main/tab/frg/TabMsgFrg.kt:35`、`:215` | APP 首页新增「我的待办」入口，显示 `tabCounts.todo`，点击进入 `/lowcode-engine/app/workflow/todo?tab=todo`（任务列表） | 按 Q-通用说明决定 5、Q05 规格第 1 节：APP 新增「任务列表」集中页并替换 Q01 占位；首页入口改为显示待办数（现有首页菜单没有数字角标）。 |
| 集中页形态 | `ApprovalAct` 两个 `Fragment`（待办 / 我发起的），各自独立分页、独立刷新 | `app:ui/ticket/home/approval/act/ApprovalAct.kt:20-56`；`app:ui/ticket/home/approval/frg/ApprovalFrg.kt:18-135` | 单页「任务列表」，横向滚动五个页签：我的暂存、我发起的、我的待办、我的已办、全部，每个页签带数量角标；默认「我的待办」，支持 `?tab=` | 按用户决定 5 与附图 `app-01`：五个页签范围由契约 `WorkflowDocQuery` 定义；现有只有首页两种范围，没有暂存/已办/全部。 |
| 数据来源 | 后端接口 `jobslip/workflowtask/getPageByTaskWait`、`getPageByJobSlipStart` | `app:ui/ticket/home/approval/vm/ApprovalVm.kt:17-53`；`app:net/api/ApiService.kt:401-450` | 全部走 demo 契约 `ledgerService`（`listWorkflowDocs`、`listWorkflowDocFilters`、`listAddableWorkflowLedgers` 等） | 依据 Q-通用说明第 0 节「后端接口不照搬，数据仍走本 demo 的契约和假后端」。 |

## 1. 任务列表（`ApprovalFrg` / `ApprovalAct` / `ApprovalAdapter` / `ApprovalSearchAct`）

| 交互点 | 现有系统行为 | 文件与行号 | 本 demo 做法 | 差异及原因 |
|---|---|---|---|---|
| 页头 | 顶部标题栏：左侧返回、标题「我的作业票」、右侧搜索图标按钮 | `app:ui/ticket/home/approval/act/ApprovalAct.kt:24-25`、`:56-65`；`lib_base:res/layout/act_approval.xml:8-67` | `PhoneFrame`：左侧返回，中间「任务列表」，右上角「筛选」按钮（漏斗图标 + 文本，44px 触控） | 按 Q05 规格第 1 节与附图 `app-01`（图中为 筛选 胶囊按钮）；现有右侧是搜索图标并跳转独立搜索页。 |
| 页签切换 | `TabLayout + ViewPager + FragmentStatePagerAdapter`，标题「待处理」「我发起的」；切换页签即切换列表请求 | `app:ui/ticket/home/approval/act/ApprovalAct.kt:20-56`；`app:ui/ticket/home/approval/frg/ApprovalFrg.kt:118-128` | 页签横向滚动，当前页签蓝色文字 + 底部指示条；切换时重置到第 1 页并按新页签请求；地址栏同步 `?tab=` | 页签顺序与文字按 Q05 规格第 1 节及 `app-01`；现有无页签数量角标，demo 在每个页签显示 `tabCounts` 数量。 |
| 列表加载 | 下拉刷新 + 上拉加载更多（`SmartRefreshLayout`）；`pageNum=1`、`pageSize=10`；成功且本批小于 `pageSize` 时 `finishLoadMoreWithNoMoreData()`，否则 `pageNum++` | `app:ui/ticket/home/approval/frg/ApprovalFrg.kt:21-22`、`:28-29`、`:54-79`、`:95-116` | 沿用「下拉刷新 + 上拉加载更多」与每批 10 条（`APP_BATCH_SIZE`）：下拉手势、滚动到底追加；首次/追加/无更多分别显示加载中、失败重试、没有更多了 | 交互一致；浏览器内用触摸/鼠标下拉手势与滚动到底实现原生 `SmartRefreshLayout` 的对应行为。 |
| 暂无数据 | `adapter.setStateViewLayout(... layout_no_data)`，`isStateViewEnable = true` | `app:ui/ticket/home/approval/frg/ApprovalFrg.kt:30-31` | 空态显示「暂无数据」；失败显示「列表加载失败，请重新加载」+ 重试 | 按 `src/pages/lowcode-engine/AGENTS.md` 统一三态；现有空态为图片布局，浏览器内用 antd `Empty`。 |
| 列表失败 | `it.error?.showToast()`，刷新/加载更多结束动画（`finishRefresh(false)`/`finishLoadMore(false)`） | `app:ui/ticket/home/approval/frg/ApprovalFrg.kt:81-89` | 首次失败整块显示错误 +「重新加载」；加载更多失败保留已加载卡片并在末尾显示「加载更多失败，请重试」 | 按 AGENTS.md 三态要求；现有用 toast 提示且刷新/加载态复位。 |
| 卡片标题与标签 | `item_approval.xml`：左上申请时间、类型名、作业票编号、申请人、申请部门、右上状态标签；下方作业内容、当前节点 | `app:ui/ticket/home/approval/adapter/ApprovalAdapter.kt:10-31`；`lib_base:res/layout/item_approval.xml:22-170` | 卡片标题为单据名称；右上角两个标签：节点名（浅蓝）、状态（`StatusTag`，字典值与颜色） | 按 Q05 规格第 1 节、Q-通用说明第 5 节与 `app-01`；现有卡片是作业票字段专用布局，demo 用单据名称 + 节点/状态双标签。 |
| 卡片字段 | 固定展示申请时间/编号/类型/申请人/申请部门/当前节点/作业内容 | `app:ui/ticket/home/approval/adapter/ApprovalAdapter.kt:13-20` | 标题下方 3～4 行「标签：值」：取该台账列表配置里 APP 端（`appStyle` 为主标题/副标题）的前 4 列；没有 APP 列时用「单据编号、发起人、所属部门、更新时间」 | 按 Q-通用说明第 5 节；现有字段写死，demo 由台账列表配置驱动（读取该行记录值格式化；读不到时回退到文档行字段）。 |
| 点击卡片 | 点击进入 `BaseJobAct`，携带 `slipId/taskId/type=approval/appKey/status/approvalType/jobSlipType` | `app:ui/ticket/home/approval/frg/ApprovalFrg.kt:33-48` | 有「审批」操作（`ops` 含 `approve`）时进入审批页（`AppApprovalPage`，带 `taskId`）；否则进入记录详情（`AppRecordDetail`） | 按 Q05 规格第 1 节；现有统一跳业务表单页并附带 `type=approval`，demo 的审批页与详情页分开。 |
| 筛选入口 | 顶部搜索按钮进入独立 `ApprovalSearchAct`：搜索框（键盘回车查询）、作业票类型、申请单位、申请人、状态、开始/结束时间，右上「重置」；选择筛选后自动重新查询；待处理页隐藏部门/人员条件、我发起页隐藏部门与申请人 | `app:ui/ticket/home/approval/act/ApprovalAct.kt:59-63`；`app:ui/ticket/home/approval/act/ApprovalSearchAct.kt:35-67`、`:93-117`、`:243-354`、`:356-367` | 右上角「筛选」打开手机外框内的底部抽屉，筛选项同 Web 查询区：单据名称/编号、发起人、当前节点、流程状态（多选）；底部「重置 / 取消 / 确定」，只有点确定才应用；候选来自 `listWorkflowDocFilters('app')` | 按 Q05 规格第 1 节（筛选项同 Web 查询区）与 `app-01`；现有是独立搜索页、按作业票维度筛选且改了条件就自动查询，demo 改为抽屉 + 确认后应用、按流程审批维度筛选。 |
| 新增入口 | 现有审批页无新增入口（新增在首页各「申请作业」入口） | 无对应 | 右下角悬浮「+」：打开外框内底部面板选择台账（`listAddableWorkflowLedgers('app')`），选好后进入该台账新增页（`/lowcode-engine/app/ledger/{code}?create=1`） | 按 Q05 规格第 1 节与用户决定 5；现有无集中页选择台账入口。 |
| 刷新时机 | `onResume` 时若非刷新中则 `autoRefresh()`；列表项点击进入详情返回后自动刷新 | `app:ui/ticket/home/approval/frg/ApprovalFrg.kt:130-135` | 页面重新进入 / 下拉刷新时重新请求当前页签数据；审批、暂存、删除等操作后刷新 | 一致（浏览器内由页面挂载/返回重新请求模拟 `onResume`）。 |
| 消息页「审批待办」角标 | 消息页原有「全部 / 审批待办」两个页签，页签文字带数量（`全部(N)`、`审批待办(N)`）并调用 `getMsgCounts()`；当前版本里相关代码已注释，只保留 `msgCategory = "审批待办"` 过滤 | `app:ui/main/tab/frg/TabMsgFrg.kt:35-38`、`:78-103`、`:212-225`、`:358-368`；`app:ui/main/vm/MsgVm.kt:127-131`；`app:ui/main/bean/MsgCountsBean.kt:4` | 不做消息页与消息角标；待办数显示在首页「我的待办」入口（`tabCounts.todo`），任务列表页签也有数量角标 | 按 Q05 规格第 1 节：demo 范围是任务列表与首页待办入口，不含站内消息模块；现有消息页角标代码也已停用。 |

## 2. 审批页（`BaseJobFrg` / `BaseJobVm` / `BaseTkFlowAct` / `layout_approval_stub_tk`）

| 交互点 | 现有系统行为 | 文件与行号 | 本 demo 做法 | 差异及原因 |
|---|---|---|---|---|
| 页面载体与标题 | 从审批列表点击进入 `BaseJobAct`，按票种加载业务表单 Fragment；标题为票种名（如「动火作业」）；`jobSlipId` 存在时显示顶部「流程节点」按钮 | `app:ui/ticket/working/base/act/BaseJobAct.kt:44-72`、`:188-237`；`app:ui/ticket/working/base/frg/BaseJobFrg.kt:85-132` | 新建 `AppApprovalPage`，页头标题「{台账名称}审批」，右上角胶囊按钮「审批进度 >」 | 按 Q05 规格第 2 节、Q-通用说明第 5 节「APP 审批页标题：用「{台账名称}审批」，不用「编辑…」」与决定 12；现有标题是票种名。 |
| 表单内容 | 业务 Fragment 按票种自绘表单；审批时节点字段权限（可见/可编辑/必填）由后端 `getCustomFieldConfig` 返回 | `app:ui/ticket/working/workType/xshg/fire/frg/XsFireJobFrg.kt`（如 `:150-300`、`:2300`）；`module_ticket:ui/comm/baseFlow/baseUi/BaseTkFlowAct.kt:640-680` | 按 `getApprovalForm(taskId)` 返回的实例启动版本表单与当前节点 `fieldPermissions` 渲染：可见字段可编辑或只读，必填按节点配置；分组可折叠 | 按 Q05 规格第 2 节与附图 `app-02`；data 走 demo 契约，权限规则复用 Q04 的 `applyFieldPermissions`。 |
| 底部按钮切换 | `showApprovalStub(type)`：`type="1"` 主按钮「暂存」、`type="2"`「提交」、`type="3"`「提交审批」；`saveType=0` 暂存/`saveType=1` 提交或审批；暂存/提交页隐藏「更多流程选项」，审批页显示 | `app:ui/ticket/working/base/frg/BaseJobFrg.kt:37`、`:85-132`、`:210-219`；`app:ui/ticket/working/workType/xshg/fire/frg/XsFireJobFrg.kt:1003-1025` | 新增/编辑页底部「暂存」「提交」（提交只给创建人，规则同 Web）；审批页底部三按钮「更多」「暂存」「审批」，审批主按钮打开 `ApprovalConfirm` 确认步骤 | 按 Q05 规格第 2 节与附图 `app-02`：审批主按钮统一叫「审批」；现有「提交审批」直接提交且没有确认步骤（现有审批意见在业务页/流程选项弹窗里）。 |
| 暂存与校验 | 点暂存/提交/审批：`saveType == 1` 时先 `checkSavePara()` 校验必填再 `saveJob()`；`saveType == 0` 不校验必填直接保存 | `app:ui/ticket/working/base/frg/BaseJobFrg.kt:192-219`；`app:ui/ticket/working/workType/xshg/fire/frg/XsFireJobFrg.kt:2300+` | 暂存不校验必填、但格式与唯一性等其他校验照常执行；提交/审批按当前节点「表单内容」校验必填，前端先校验并定位到出错字段，服务端再校验一次 | 按用户决定 3；与「提交/暂存」区分规则一致。 |
| 审批前校验 | `BaseJobFrg` 审批点击（`saveType=1`）先校验必填；进入 `BaseTkFlowAct` 后还会调 `getIsAssignee(taskId)`，不是办理人提示「您不是当前办理人,暂不可操作」；签字节点先走签字页再提交 | `app:ui/ticket/working/base/frg/BaseJobFrg.kt:192-219`；`module_ticket:ui/comm/baseFlow/baseUi/BaseTkFlowAct.kt:644-680` | 先按当前节点校验必填，再打开 `ApprovalConfirm` 确认步骤；确认时调 `approveTask`，冲突/无权限/不存在时提示并刷新；`FORBIDDEN` 时按服务端提示 | 校验时机一致（提交前先校验）；现有在 `getIsAssignee` 后弹审批面板，demo 先校验再进确认步骤，服务端校验兜底。 |
| 审批意见/附件/抄送 | `BaseJobFrg` 审批面板无输入项；`BaseTkFlowAct` 有 `suggestEdit`（hint「留下您的审核意见」，预填节点 `taskComment`）；审批附件/抄送在 Web `submitVerify.vue`，APP 审批页未提供 | `app:ui/ticket/working/base/frg/BaseJobFrg.kt:97`；`lib_base:res/layout/layout_approval_stub_base.xml:47-65`；`module_ticket:ui/comm/baseFlow/baseUi/BaseTkFlowAct.kt:647-660`；`web:src/components/Process/submitVerify.vue:4-25` | `ApprovalConfirm` 中：审批意见必填，预填节点默认意见；附件白名单（doc/docx/xls/xlsx/ppt/txt/pdf/zip，最多 10 个、单个 20MB）；抄送多选启用用户 | 按 Q04 共享组件与用户决定 8、契约 v2.0；现有 APP 无审批附件/抄送入口，审批意见在流程弹窗里且可空。 |
| 「更多」流程选项 | 审批面板底部「更多流程选项」展开一排圆形图标：转办、终止、退回；暂存/提交类型隐藏 | `app:ui/ticket/working/base/frg/BaseJobFrg.kt:124-129`、`:140-156`、`:225-243`；`lib_base:res/layout/layout_approval_stub_base.xml:99-210`；`lib_base:res/layout/layout_approval_stub_tk.xml:110-243` | 审批页底部「更多」按钮（图标 + 文字）打开外框内底部动作面板，只列出本节点开启的退回、终止、转办；都关闭时按钮禁用 | 按 Q05 规格第 2 节与决定 4：现有没有节点级开关，三项恒显示；demo 按 `node.operations` 显示，不用现有圆形展开条。 |
| 退回 | `apBtnBack`：进入 `showSpinnerUi()`，隐藏更多项，主按钮改为「确定退回」，显示退回节点下拉（`getBackNodeList` 先取任务再取实例可退回节点）；未选节点提示「请选择退回节点」；`BaseTkFlowAct` 回显节点列表时默认选最后一个；成功后 toast「已退回」并关闭页面 | `app:ui/ticket/working/base/frg/BaseJobFrg.kt:148-156`、`:185-190`、`:194-207`、`:282-293`；`module_ticket:ui/comm/baseFlow/baseUi/BaseTkFlowAct.kt:684-700`、`:546-562` | 在动作面板点「退回」打开 `BackDialog`：选退回目标节点（默认最后一个）、退回原因必填、可加附件；确认调 `backTask`，成功后提示「已退回」并返回 | 按 Q04 共享弹窗与决定 4；现有退回在审批面板内切换布局、无退回原因/附件；demo 用独立弹窗并必填退回原因。 |
| 终止 | `apBtnStop`：第一次点击文字变「再按一次终止」，再次点击调 `stopSlip(FinishTaskReq(taskId, ""))`（无原因）；开启流程终止审批开关时改为弹输入框「请输入终止原因」再发起终止流程；成功后 toast「已停止作业」 | `app:ui/ticket/working/base/frg/BaseJobFrg.kt:166-181`、`:269-280`；`module_ticket:ui/comm/baseFlow/baseUi/BaseTkFlowAct.kt:361-450` | 在动作面板点「终止」打开 `TerminateDialog`：终止原因必填、可加附件；确认时再弹「终止后流程结束…是否继续？」确认框，调 `terminateTask`；成功后提示「已终止」并返回 | 按 Q04 共享弹窗与 Q05 验收 5.2.4（确认框在手机外框内）；现有为「再按一次终止」或流程终止审批，无统一必填原因与附件。 |
| 转办 | `apBtnDelegate` 打开 `SelectPeopleAct` 选人；`transferTask(b)`：选自己提示「不能转办给自己!」，弹确认「确定交予<姓名>办理?」，实际调用 `BaseJobVm.delegateTask(DelegateTaskReq(taskId, personName, userId))`（接口为 delegateTask 委托）；成功后 toast「转办成功」并关闭 | `app:ui/ticket/working/base/frg/BaseJobFrg.kt:52-67`、`:159-162`、`:295-306`；`app:ui/ticket/working/base/vm/BaseJobVm.kt:169-184` | 在动作面板点「转办」打开 `TransferDialog`：接收人（启用用户、排除自己，可搜索）必填 + 转办说明；确认调 `transferTask`，成功提示「已转办」并返回 | 按 Q04 共享弹窗与契约 v2.0 转办语义（`transferTask` 交接办理身份，openToAll 任务转办后只给对方）；现有按钮叫转办但调用的是委托接口，demo 按契约实现转办；选自己已从候选中排除。 |
| 签字（现有：人脸/NFC/密码识别 + 位置校验） | 节点配置「是否需要签字」与多签；审批节点待办时 `getIsAssignee` 返回 `needFaceSign`、`handledByIds`、`targetSigners`；点击提交先判断 `isNeedCheckFace`，走 `goSign()` 打开 `FaceRecognizeAct`（人脸识别 / NFC 刷卡 / 账号密码或混合模式，`WT_SIGNATURE_METHOD` 配置），多人签字传 `isMuchSign`；识别成功后回传签字照片，写入任务完成接口 | `module_ticket:ui/comm/baseFlow/baseUi/BaseTkFlowAct.kt:80-88`、`:649-680`、`:564-640`、`:788-830`；`app:ui/ticket/working/workType/xshg/fire/frg/XsFireJobFrg.kt:1150-1158`；`module_base:ui/recognize/act/FaceRecognizeAct.kt:68-125`；`module_base:ui/recognize/bean/SignBackBean.kt:19-22` | 节点 `sign.required` 时 `ApprovalConfirm` 显示签字区：从 `ApprovalForm.signers` 选签字人（仅本人时直接显示本人），在 canvas 手写签字板（带「清除」，支持多签字人切换），未签字不能确认；签字图片随任务提交写入流转记录 `signatures` | 按用户决定 8、契约 v2.0 与 Q05 任务说明「本 demo 用手写签字代替，写明差异」：不做人脸识别 / NFC / 密码识别 / 多签人脸照片采集，也不做拍照压缩上传；手写签字板适配触屏（`touchAction: none`，画布宽度随外框）。 |
| 位置校验（只盘点） | 审批节点可配位置校验：`getIsAssignee` 返回 `needPositionVerify`，`isNeedPositionVerify=true` 时启动签字页会把 `businessKey/businessType/fieldName` 传给识别页，后端接口 `system/face/getSignatureWithNeedPositionVerify`（及 NFC 版本）校验签字位置；返回 `SignBackBean.positionVerifyRes` | `module_ticket:ui/comm/baseFlow/bean/IsAssigneeBankBean.kt:13`；`module_ticket:ui/comm/baseFlow/baseUi/BaseTkFlowAct.kt:84`、`:653-670`、`:797-803`；`module_base:net/api/ApiService.kt:286-328`；`module_base:ui/recognize/bean/SignBackBean.kt:22` | 不做位置校验 | 本 demo 是浏览器内模拟（无原生定位与真实场地坐标），契约 v2.0 的节点签字结构没有位置校验字段；按 Q05 任务说明只盘点、不做，差异在此写明。 |
| 消息提醒 | 现有 Web 审批弹窗有「消息提醒」多选（站内信默认选中且禁用，可选邮件/短信）；APP 审批页无 | `web:src/components/Process/submitVerify.vue:4-10`、`:281-288` | 不提供消息提醒 | demo 契约 `WorkflowAction` 无消息提醒字段，Q04 已按「后台通知能力不照搬」处理。 |

## 3. 审批进度（`ProgressNodeAct` / `ProgressNodeAdapter` / `item_progress_node`）

| 交互点 | 现有系统行为 | 文件与行号 | 本 demo 做法 | 差异及原因 |
|---|---|---|---|---|
| 页面与页签 | 独立页 `ProgressNodeAct`，标题「流程节点」，只有节点时间线，无流转记录页签；下拉刷新 | `app:ui/ticket/working/process/act/ProgressNodeAct.kt:19-60`；`lib_base:res/layout/item_progress_node.xml:1-139` | 新页面 `/lowcode-engine/app/workflow/progress/:ledgerId/:recordId`，页头「审批进度」；两个页签「流程节点」「流转记录」 | 按 Q05 规格第 3 节与 Q-通用说明决定 12（APP 标题叫「审批进度」，不叫「审批进展」）；附图 `app-03` 标题写作「审批进展」，以用户决定与规格为准。 |
| 流程节点时间线 | 竖向时间线：左侧圆点 + 连接线，每个节点一张白卡；卡片显示节点名、时间（`endTime`）、办理人、办理意见、状态标签（默认「待审核」）；无节点耗时/起止时间、无四种状态区分 | `app:ui/ticket/working/process/adpter/ProgressNodeAdapter.kt:13-30`；`lib_base:res/layout/item_progress_node.xml:7-138` | 竖向时间线，每节点一张卡片：标题「序号. 节点名」；右上角状态标签：已完成（绿）、办理中（橙，卡片浅橙底）、待办理（灰）、未经过（灰虚线）；内容为办理人、办理动作、办理意见；底部显示节点耗时和起止时间；办理中显示开始时间和已耗时 | 按 Q05 规格第 3 节、附图 `app-03` 与 Q-通用说明第 5 节（未经过灰色虚线、被退回重走取最近一次结果）；现有没有四态着色与耗时。 |
| 流程节点范围 | `getProgressNodeList` 只返回历史任务节点（审批节点列表） | `app:ui/ticket/working/process/act/ProgressNodeAct.kt:51-57`；`app:net/api/ApiService.kt:486-488` | 取 `getWorkflowDetail` 的节点，按「开始节点 + 审批节点」展示卡片（条件、抄送、结束不单独成卡） | 按附图 `app-03`：图中只列申请阶段与各审批节点；条件分支没走到的审批节点用「未经过」表达。 |
| 流转记录 | 现有 APP 进度页没有流转记录页签 | 无对应 | 第二个页签「流转记录」为卡片列表，字段同 Web 表格：序号、节点名称、办理人、办理动作、办理意见、节点抵达时间、办理完成时间、耗时（办理中/待办理的空时间显示「-」），附件与签字在卡片内展示 | 按 Q05 规格第 3 节与 Q04 的 `shared/workflow/progress.ts` 规则；现有 APP 无该视图。 |
| 可参与审批人员 | 现有 APP 无「可参与审批人员」面板；Web 进度节点悬浮显示「可参与审批人员 N 人」 | `app:ui/ticket/working/process/*`；`web:src/components/BpmnView/index.vue`（Q04 已盘点） | 待办理/办理中的审批节点卡片底部增加两行：「可参与审批人员 N 人 >」「审批方式 任意一人通过／按比例 x%」；`openToAll` 时显示「所有人可办理」不可点；点人员行打开外框内底部面板：标题`{节点名} · 可参与审批人员`、右侧 N 人、每行头像（姓氏圆标）/姓名/「部门 · 岗位」/「符合条件」标签、上滑加载更多、底部「关闭」，数据来自 `listNodeCandidates`（去重） | 按 Q05 规格第 3 节与 `app-03`；现有 APP 没有候选人员面板。 |
| 签字展示 | 现有 `ProgressNodeAdapter` 不展示签字；签字照片另有接口 `act_task_signature_photo` 查询，未在进度节点卡片里展示 | `app:ui/ticket/working/process/adpter/ProgressNodeAdapter.kt:11-30`；`research/workflow-existing.md` 第 2.2 节 | 有签字的节点卡片显示签字缩略图，点开可放大（外框内全屏层） | 按 Q05 规格第 3 节与用户决定 8（签字写入流转记录）；现有进度节点卡片无签字展示。 |

## 4. 两端共用与差异边界

| 项 | 现有系统 | 本 demo | 差异及原因 |
|---|---|---|---|
| 手机外框与弹窗 | 原生 APP 页面，无外框概念 | 所有页面在 `PhoneFrame` 手机外框内；审批确认、退回、终止、转办、筛选、选择台账、可参与审批人员都传手机外框容器（`getContainer`），底部面板/弹窗在外框内显示，触控区不小于 44px | 按 Q05 规格与 Q-通用说明第 6 节（FX6：APP 弹窗放在手机外框内）。 |
| 数据与状态 | Flowable 任务/意见/附件/签字表；业务表状态写回 | 契约 v2.1 `WorkflowDocRow`/`WorkflowDetail`/`ApprovalForm`/`NodeCandidatePage`，存 localStorage 假后端 | 按 Q-通用说明第 0 节：不照搬后端接口、Flowable XML、作业票专属能力；状态用字典值（决定 1）。 |
| 用词 | 「待处理/我发起的」「提交审批」「流程节点」「审核意见」 | 统一「我的待办/我发起的」「审批」「流程节点/流转记录」「审批意见」；APP 页标题「审批进度」 | 按用户决定 12 与 Q-通用说明第 2、3 节。 |
| 作业票专属能力 | 终止审批流程、监护人/作业人员变更、人脸/NFC、气体分析超时提醒、领用/委托/加签减签/撤回（发起人） | 不移植；节点操作只保留通用三项：退回、终止、转办 | 按用户决定 4 与 Q-通用说明第 0 节「作业票和隐患的专属能力不照搬」。 |

## 参考的现有代码（只读）

- `E:\HSE\welleyao-hse-app\app\src\main\java\com\welleyao\workticket\ui\ticket\home\approval\frg\ApprovalFrg.kt`：待办/我发起的列表分页、下拉刷新/加载更多（每批 10 条）、空态/失败处理、点击行进入业务页。
- `E:\HSE\welleyao-hse-app\app\src\main\java\com\welleyao\workticket\ui\ticket\home\approval\act\ApprovalAct.kt`：页签结构（待处理/我发起的）、标题栏与搜索入口。
- `E:\HSE\welleyao-hse-app\app\src\main\java\com\welleyao\workticket\ui\ticket\home\approval\adapter\ApprovalAdapter.kt`、`lib_base\src\main\res\layout\item_approval.xml`：卡片字段与布局。
- `E:\HSE\welleyao-hse-app\app\src\main\java\com\welleyao\workticket\ui\ticket\home\approval\act\ApprovalSearchAct.kt`：筛选页（搜索框、类型/单位/人员/状态/时间条件、重置、加载更多）。
- `E:\HSE\welleyao-hse-app\app\src\main\java\com\welleyao\workticket\ui\main\tab\frg\TabHomeFrg.kt`：首页菜单「审批作业」入口；`TabMsgFrg.kt`：消息页「审批待办」页签与数量角标（现有已注释停用）。
- `E:\HSE\welleyao-hse-app\app\src\main\java\com\welleyao\workticket\ui\ticket\working\base\act\BaseJobAct.kt`：审批承载页（按票种加载表单、标题、「流程节点」按钮）。
- `E:\HSE\welleyao-hse-app\app\src\main\java\com\welleyao\workticket\ui\ticket\working\base\frg\BaseJobFrg.kt`、`vm\BaseJobVm.kt`、`lib_base\src\main\res\layout\layout_approval_stub_base.xml`、`layout_approval_stub_tk.xml`：暂存/提交/提交审批按钮切换、审批前校验、更多流程选项、退回节点选择、终止二次确认/原因、转办选人与校验、`isAssignee`/可驳回节点/终止/退回/转办接口调用。
- `E:\HSE\welleyao-hse-app\module_ticket\src\main\java\com\welleyao\ticket\ui\comm\baseFlow\baseUi\BaseTkFlowAct.kt`、`bean\IsAssigneeBankBean.kt`：审批办理人校验、审批面板与意见、签字节点判断（`needFaceSign`/`needPositionVerify`/`handledByIds`/`targetSigners`）、退回默认节点、终止流程/原因、签字页跳转。
- `E:\HSE\welleyao-hse-app\app\src\main\java\com\welleyao\workticket\ui\ticket\working\workType\xshg\fire\frg\XsFireJobFrg.kt`：作业票页内 `showApprovalStub("1"/"2"/"3")` 与 `saveType`/`checkSavePara` 的调用点、`goSign` 启动人脸识别页。
- `E:\HSE\welleyao-hse-app\app\src\main\java\com\welleyao\workticket\ui\ticket\working\process\act\ProgressNodeAct.kt`、`adpter\ProgressNodeAdapter.kt`、`bean\ProcessNodeBean.kt`、`lib_base\src\main\res\layout\item_progress_node.xml`：APP 流程节点页与时间线卡片。
- `E:\HSE\welleyao-hse-app\module_base\src\main\java\com\welleyao\moduleBase\ui\recognize\act\FaceRecognizeAct.kt`、`act\BaseRecognizeAct.kt`、`bean\SignBackBean.kt`、`module_base\src\main\java\com\welleyao\moduleBase\net\api\ApiService.kt`：人脸/NFC/密码签字识别与位置校验接口（仅盘点，不移植）。
- 参考现有 Web 对照表：`E:\HSE\welleyao-hse-web\src\components\Process\submitVerify.vue`（审批确认步骤、附件/抄送/退回/终止/转办）、`E:\HSE\welleyao-hse-web\src\components\Process\approvalRecord.vue` 与 `E:\HSE\welleyao-hse-plus` 的 `ActTaskServiceImpl.java`（审批动作语义）。

## 与现有 APP 的主要差异（汇总）

1. 任务列表由两种页签（待处理/我发起的）扩展为五个页签，增加页签数量角标、顶部「筛选」抽屉与右下角「+」选择台账新增；卡片改为单据名称 + 节点名/状态标签 + 台账列表配置的前 4 列。
2. 审批页从业务表单 Fragment 中抽出独立页面：标题「{台账名称}审批」、右上「审批进度 >」胶囊、可折叠分组；底部固定「更多 / 暂存 / 审批」；「更多」改为外框内底部动作面板，只列本节点开启的退回/终止/转办。
3. 审批确认步骤（审批意见必填、附件白名单、抄送、手写签字板）与退回/终止/转办弹窗统一复用 Web 共享组件，全部传手机外框容器；签字不再使用人脸/NFC/密码识别与位置校验，改用手写签字板。
4. 审批进度新页面有「流程节点」「流转记录」两个页签；时间线卡片增加四态标签/编号/耗时/起止时间/签字缩略图，以及「可参与审批人员」「审批方式」两行与底部人员面板（分页加载、去重、openToAll 显示「所有人可办理」）。
