# 低代码引擎 demo · UX 走查报告（R1-C）

> 走查分支：`ydds123/lowcode-R1C`（基线 `1c16b031`，集成分支 `feat/lowcode-engine`）
> 走查对象：`/lowcode-engine/*` 全部页面（控制台、工作台三页签、发布、Web 台账、记录详情、明细、重复清理、角色授权、演示面板、APP 模拟器、移动端预览）
> 走查方法：`skills/ai-for-ui/`（`E:\claude-code\项目开发\agent-skills` @ `8837d4a`）· `emil-ui-review` 分级 + `emil-prep-for-prod` 的 A/D/E/F/H lane + `emil-ui-polish` / `emil-forms-and-inputs` / `emil-interaction-details` / `emil-surfaces` / `emil-typography` / `emil-touch-and-accessibility` / `emil-mobile-native` / `emil-unslop-design`
> 走查环境：1440×900 与 1280×800，Chrome（Orca 内置浏览器），admin / ant.design，演示数据已重置

## 走的什么、没走什么

- **实测**：开发服务器逐页打开、点击、筛选取空、失败注入（读取控制台树）、保存草稿、发布 V3、离开确认、删除确认、新增记录抽屉、记录详情、重复清理、角色授权、APP 模拟器、拖拽与键盘操作。
- **代码核对**：每条给出 `文件:行` 的问题都在源码里复核过；只读审计覆盖 8 个页面分组、约 110 个候选问题。
- **限制（重要）**：本次执行的模型没有图像输入能力，**截图只作为证据留给人工复核，不能由我把截图"看"一遍**。视觉类判断改用 DOM 度量（`getBoundingClientRect`、`scrollWidth/clientWidth`、`getComputedStyle`）与源码计算得出，涉及"颜色对比度""阴影是否好看"等纯观感项不报。
- **口径**：企业后台、桌面浏览器为主，antd 默认尺寸不算问题；PRD 引号文案不改字；44px 触控规则只用于 APP 模拟器；`reviews/W7-W9-review.md`「已知限制」不算问题。

---

## 总评

整体完成度高：三态基本齐全、提交中禁用与文案基本到位、危险操作大多有确认、文案与 PRD 对得上。主要问题集中在三个方向：

1. **键盘与读屏可用性系统性缺失**：组件库只能拖、画布字段不能选中、表单 label 不与控件关联、icon-only 按钮无名称、拖拽提示是英文。这不是单点 bug，而是贯穿配置端与运行端的模式问题。
2. **1280 宽度没有设计**：表单设计器画布被压到 352px，字段单元格仅 136px、文本输入框仅 60px；控制台表格出现横向滚动。配置端核心资产就是画布，1280 笔记本是最常见的演示/办公分辨率。
3. **失败态信息与恢复路径不完整**：多处失败不展示原因、失败与空态同时出现、失败的主按钮是必然失败的"重新加载"、只读候选数据静默降级。

## 问题数量

| # | 范围 | Blocking | Should fix | Nit | 合计 |
|---|---|---|---|---|---|
| 1 | 控制台 | 0 | 4 | 7 | 11 |
| 2 | 工作台外框 / 菜单配置 | 2 | 8 | 7 | 17 |
| 3 | 表单与字段配置 | 3 | 22 | 9 | 34 |
| 4 | 页面与列表配置 | 0 | 2 | 3 | 5 |
| 5 | 发布确认框 | 0 | 1 | 1 | 2 |
| 6 | Web 台账 / 记录详情 / 明细 | 1 | 18 | 7 | 26 |
| 7 | 重复清理 / 角色授权 / 演示面板 | 0 | 8 | 8 | 16 |
| 8 | APP 模拟器 / 移动端预览 | 1 | 6 | 4 | 11 |
| | **合计** | **7** | **69** | **46** | **122** |

> 说明：同一条问题若同时命中多个页面（如"label 未关联""icon-only 无名称"），只在首个出现页展开，跨页节只列标题与影响面，不重复计数。W-13（与表单设计器同一条）归入第 3 节。

---

## 1. 控制台

![控制台首屏](ux-audit/01-console.png)

- **C-01｜Should fix｜未首发的草稿行没有可识别标记**：`isDraftOnly` 规则已算出但页面从未渲染，草稿行与硬编码功能行都显示"当前正式版本 —"，配置人员找不到"还没发布的那个台账"。建议「菜单名称」后加 `Tag 草稿`。`console/index.tsx:205-239`、`engine/rules/consoleTree.ts:126-139`（置信度：高）
- **C-02｜Nit｜无总数/命中数**：`pagination={false}` 符合 PRD，但既无"共 N 个菜单"也无"命中 N 个"，筛选后没有范围感。`console/index.tsx:338-352`
- **C-03｜Nit｜命中行与路径行外观一致**：`filterConsoleTree` 返回的 `matchedKeys` 未被使用，搜"点检"时父级目录与命中菜单长得一样。`console/index.tsx:121-135`
- **C-04｜Nit｜版本说明弹窗把"没有记录"显示为"—"**，与"值为空"共用符号；操作人加载失败也静默变"—"，无失败提示与重试。`console/VersionNotesModal.tsx:28-45,98-100`
- **C-05｜Nit｜任一请求进行中禁用全表行内操作**：`disabled={Boolean(pending)}` 会让整列一起闪灰。`console/index.tsx:276-292`
- **C-06｜Nit｜树表高度写死** `calc(100vh - 430px)` 无下限，1366×768 下表体约 338px，两级展开后一屏只剩 6–8 行。`console/index.tsx:349`
- **C-07｜Should fix｜失败态不显示失败原因**：注入"读取控制台树"失败后，页面只有「菜单加载失败」+「重新加载菜单」，没有 `message`、没有 `subTitle`，用户不知道是超时、无权限还是数据坏了（PRD 2.5 要求显示失败文案）。建议 `Result.subTitle` 展示 `error.message`，按 `FORBIDDEN/NOT_FOUND/TIMEOUT` 给不同下一步。`console/index.tsx` 加载失败分支（实测，截图 `ux-audit/03-console-load-failed.png`）
- **C-08｜Should fix｜弹窗关闭后焦点没有回到触发按钮**：打开「版本说明」再按 Esc，`document.activeElement` 变为 `BODY` 而非「版本说明」按钮，键盘用户丢失位置。`console/VersionNotesModal.tsx`（实测）
- **C-09｜Should fix｜1280 下表格横向滚动**：列宽合计 1010px，容器仅 895px，`.ant-table-body` 出现横向滚动条，右侧「操作」列需滚动才能看到（实测 1280×800）。`console/index.tsx:205-352`
- **C-10｜Nit｜空态只有一句话**：搜索无结果时显示"没有匹配的菜单，请调整条件或重置"，但没有图标、没有就地「重置」按钮，用户要回到左上角找重置。建议空态内嵌「重置筛选」。`console/index.tsx:297-302`（实测）
- **C-11｜Nit｜版本说明时间到秒**：弹窗显示 `2026-11-25 16:05:12`，列表与其它页面到分钟（PRD 2.5 日期时间到分钟）。建议统一到分钟，或产品明确弹窗精度。`console/VersionNotesModal.tsx`（实测）

---

## 2. 工作台外框与菜单配置

![离开确认框](ux-audit/04-leave-confirm.png)

- **W-01｜Blocking｜冲突确认框把「载入最新草稿」挂在取消位，Esc 即丢弃本地输入**：`modal.confirm({ okText:'继续编辑', cancelText:'载入最新草稿', onCancel: loadLatest })`；antd 的 Esc 走 `onCancel`，一次误按就用服务端草稿覆盖本地未保存内容，无二次确认。建议三段式自定义 Modal，`keyboard:false`，破坏性项独立 danger 按钮。`workbench/WorkbenchContext.tsx:238-248`、`workbench/publish/PublishModal.tsx:91-101`
- **W-02｜Blocking｜刷新/关标签页没有未保存提示**：只有 `history.block`（SPA 路由），全 `src` 无 `beforeunload`；F5 直接丢配置。建议 `dirty` 时注册 `beforeunload`，保存/发布/`finishLeave` 后移除。`workbench/index.tsx:227-240`
- **W-03｜Should fix｜离开时"保存草稿"失败后弹窗直接关闭**，待跳转被静默吞掉，用户不知道是否已离开。应保留弹窗并在 body 内报错、提供重试。`workbench/index.tsx:284-291`
- **W-04｜Should fix｜点「发布」时两个按钮同时变成「保存中…」**：`saving` 一个状态驱动两个按钮，发布按钮还显示"保存中…"而不是"发布中…"（PRD 2.5 对位要求）。建议 `submitting: 'save' | 'publish' | null`。`workbench/index.tsx:219,242-273,314-336`
- **W-05｜Should fix｜离开确认框把危险操作放在最右主操作位**：按「继续编辑 / 保存草稿(primary) / 放弃本次未保存改动(danger)」，习惯上最右是主操作，误点率高。建议 danger 放最左或改为 body 内文字链 + Popconfirm。`workbench/index.tsx:397-421`（实测按钮顺序与样式）
- **W-06｜Should fix｜发布校验失败会关闭弹窗，已填版本说明丢失**：`note` 只存在弹窗本地 state，重新发布要重填。建议校验失败不关闭、弹窗内列问题并可"去修正"，或把 `note` 提升到 context。`workbench/publish/PublishModal.tsx:40,68-84`
- **W-07｜Should fix｜保存草稿校验失败却提示"发布校验未通过…请修正后重新发布"**：提示标题与触发动作不一致，用户会误判自己在发布流程。建议 issues 带 `source` 分开文案。`workbench/WorkbenchContext.tsx:229-237`、`workbench/publish/PublishIssues.tsx:29`
- **W-08｜Should fix｜问题清单可关闭且关闭后无法重新打开**：`closable` + `closed` 后直接 `return null`；`target:'table'` 这类没有对应标红控件的问题关闭即彻底消失。建议收成可展开的"N 项校验问题"入口或页签 Badge。`workbench/publish/PublishIssues.tsx:16-29`
- **W-09｜Nit｜问题清单没有条数、没有最大高度**，问题多时把配置区推出首屏。建议标题带"共 N 项"、描述区 `maxHeight:200; overflow:auto`。`workbench/publish/PublishIssues.tsx:24-49`
- **W-10｜Should fix｜问题行用 antd Button，长文案不换行会被裁切/溢出**：antd Button 根样式 `whiteSpace:nowrap`，长字段名+冲突项会横向溢出 Alert。建议 `Typography.Link` 或 `whiteSpace:normal; word-break:break-word`。`workbench/publish/PublishIssues.tsx:36-44`
- **W-11｜Nit｜加载态与加载完成后的头部结构不同**：`!request.data` 只渲染 Spin，完成后才出现页签与两个提交按钮，页面高度跳约 46px。建议 Skeleton 与最终布局同构。`workbench/index.tsx:122-131` 对比 `311-339`
- **W-12｜Should fix｜菜单页签校验错误对读屏不可达**：`Field` 用普通 div 渲染错误，`Input/TreeSelect/Select` 无 `status="error"`、`aria-invalid`、`aria-describedby`；必填只有红色星号，无 `required`。建议改用 `Form.Item` 或补齐 aria。`workbench/menu/MenuConfigTab.tsx:139-171,367-408,255-282`（实测：全页 `.ant-form` 数量为 0、输入框无 id、`label` 数量为 0）
- **W-13｜Should fix｜菜单表单没有 `<form>`**：回车不会提交，密码管理器/浏览器语义缺失；「保存草稿」是页头普通按钮。建议包 `<form onSubmit>` 或在名称输入框上加 `onPressEnter`。`workbench/menu/MenuConfigTab.tsx:320-455`、`workbench/index.tsx:314-324`（实测）
- **W-14｜Nit｜403 结果页没有出口**：403 只有标题，404 有「返回控制台」。建议 403 补同样的出口。`workbench/index.tsx:82-88`
- **W-15｜Nit｜发布确认框不能按 Enter 提交**：footer 是普通按钮数组、Modal 无 `onOk`。建议 `onOk` 接确认逻辑（"确认发布"），文本域内 Enter 仍换行。`workbench/publish/PublishModal.tsx:240-275`
- **W-16｜Nit｜加载失败只显示"加载失败，请重新加载"不展示原因**：无权限、对象被删、超时看起来一样。建议展示 `error.message` 并按 `code` 区分。`workbench/index.tsx:107-118`、`workbench/publish/PublishModal.tsx:147-156`
- **W-17｜Nit｜演示入口悬浮球只有 tooltip 没有 aria-label**；「仅一次」Switch 也无关联标签。`shell/DemoPanel.tsx:157-163,221-227`（实测 aria-label 为图标名 `experiment`）

---

## 3. 表单与字段配置（重点）

![表单设计器 1440](ux-audit/05-form-designer-1440.png)
![表单设计器 1280](ux-audit/06-form-designer-1280.png)

### 布局与空间

- **F-01｜Should fix｜三栏全部固定宽度，无折叠、无拖拽分隔条、无断点**：左 240 / 右 320 写死，中栏 `flex:1` 吸收所有挤压；1280 实测画布仅 **352px**，字段单元格 **136.5px**，文本输入框 **60px**（1440 分别为 512 / 224 / 147px）。建议左右栏可折叠（44px 图标条）、中栏 `minWidth:420`、1280 时右栏默认收起。`form-designer/index.tsx:305-389`（浏览器实测）
- **F-02｜Should fix｜容器高度用 `calc(100vh - 260px)` + `minHeight:520`**：发布校验 Alert 展开后页面变高但三栏高度不变，出现"页面滚动 + 三栏内滚动"双滚动；720 高视口时 520 的下限把三栏顶出视口。建议 `flex:1; min-height:0` 由 flex 链决定。`form-designer/index.tsx:305-312`
- **F-03｜Should fix｜属性面板内容宽约 290px，分类树深节点被挤到极限**：按 `(depth-1)*16` 缩进 + 右侧 7 个 22px 图标按钮，3 级节点名称只剩约 92px。建议操作收进「更多」或 hover 浮层。`properties/CategoryNodesEditor.tsx:283-339`、`PropertyPanel.tsx:155`
- **F-04｜Nit｜与「页面与列表配置」左栏宽度不一致（240 vs 260）**，内边距 12/14 混用，切页签左右栏跳动。建议抽共享 `LAYOUT` 常量。`ComponentLibrary.tsx:281`、`Canvas.tsx:378`、`PropertyPanel.tsx:155`、`ListPreview.tsx:147-149`（实测）

### 选中与拖放

- **F-05｜Blocking｜没有键盘拖拽**：只注册 `PointerSensor`，库项与画布卡被 dnd-kit 加了 `role="button" tabIndex=0`，读屏声明可操作，但 Enter/Space 无反应。实测：聚焦「单行文本」按 Enter，画布字段数不变（5→5）。建议 `KeyboardSensor` + 单点添加替代路径。`form-designer/index.tsx:110-112`、`CanvasField.tsx:269-282`
- **F-06｜Blocking｜组件库没有"点击添加"**：`LibraryCard` 只有 `useDraggable` 外层按钮，无 `onClick`。实测点击「单行文本」字段数不变（5→5），空画布唯一提示是"从左侧拖入组件"。建议点击 = 追加到当前分组末尾并选中新字段。`ComponentLibrary.tsx:80-143`、`Canvas.tsx:360`
- **F-07｜Should fix｜没有 DragOverlay、没有插入指示线**：库项拖动只把自己变 0.4 透明；`handleDragEnd` 直接取被悬停对象的 index，拖到目标右半边仍插到"之前"，且分组内部字段之间没有 gap。建议 DragOverlay + 按指针与目标中心比较 before/after + 2px 插入线。`index.tsx:55-71,289-294`、`Canvas.tsx:65-86`
- **F-08｜Should fix｜拖到画布外仍然新增字段**：`targetOf(drop) ?? { canvasIndex: form.canvas.length }`，拖到属性面板/页面空白松手会多一个字段。建议 `if (!drop) return;`。`form-designer/index.tsx:211-295`
- **F-09｜Should fix｜首次拖入自动建「基本信息」分组并 `unshift` 到最顶部**，落点被忽略且无提示。建议按落点 `splice` 插入并 `message.info` 告知。`engine/rules/canvasOps.ts:55-71,119-124`
- **F-10｜Should fix｜拖拽手柄默认 `opacity:0`**：触屏/无 hover 设备完全不可见，Tab 会聚焦一个透明按钮仍可误点。建议 `opacity:.35` 常显 + `:focus-visible` 描边，`@media (hover:none)` 强制 1。`CanvasField.tsx:269-282`、`Canvas.tsx:96-104,218-227`
- **F-11｜Should fix｜已在画布上的系统字段仍可拖但静默失败**：`addSystemField` 遇到已在画布的项直接返回原状态，无任何反馈。建议 `disabled` + tooltip 说明。`ComponentLibrary.tsx:250-261`、`canvasOps.ts:179-189`
- **F-12｜Nit｜`onDragStart` 把所有间隙从 8px 变 18px**，一按下画布整体位移。建议间隙恒定、只改背景色。`Canvas.tsx:66-86`

### 属性面板

- **F-13｜Should fix｜属性面板是单列长滚动**：选择器字段约 947px、分类树可到 1000–1400px，可视高度 590px；只有「基础属性/高级属性」两个小标题，无折叠、无吸顶、无段内导航。建议 `Collapse`（高级默认折叠）+ sticky 小标题。`properties/index.tsx:83-92`、`PropertyPanel.tsx:155`
- **F-14｜Should fix｜切换字段不重置滚动位置**（实测：`所属区域` 滚到 `scrollTop=357` 后选 `备注`，`scrollTop` 仍为 357，新字段名称与基础属性被滚出视野）。建议 `key` 或 effect 复位。`PropertyPanel.tsx:140-162`
- **F-15｜Should fix｜属性改动即时生效，但无保存/取消、无未保存标识、无撤销**：误改一个数字只能整页重载或手改回。建议面板底部吸附「本字段已修改 · 重置」。`PropertyPanel.tsx:140-162`、`index.tsx:166-170`
- **F-16｜Should fix｜一批"画布红框"类校验错误在面板里没有文案**：`liveIssues` 只映射描红，面板只显示保存/发布返回的 `issues`；"同一系统字段只能添加一次""每张表最多一个分类树""字段须放入分组"等只有红框没有原因。建议面板从 `liveIssues` 取当前对象第一条置顶。`index.tsx:124-147`、`draftValidation.form.ts:65-143`
- **F-17｜Should fix｜保存失败只"选中"第一个错误对象，画布不滚动过去**：选中视口外的字段时用户看不到变化；问题清单点击也只切页签。建议 `scrollIntoView({block:'center'})` + 问题清单带"定位"。`index.tsx:150-164`、`publish/PublishIssues.tsx:36-44`
- **F-18｜Should fix｜「已标记删除」时面板只给一句说明，撤销入口在画布卡片上且默认透明**：告知与动作分处两地。建议提示块内嵌「撤销删除」。`PropertyPanel.tsx:114-124`、`CanvasField.tsx:331-342`
- **F-19｜Nit｜面板头部直接暴露内部字段 ID**（实测显示 `ID: fld-l1-area`），290px 宽下与字段名争空间。建议移除或收进 Popover。`PropertyPanel.tsx:87-95`
- **F-20｜Nit｜分组属性面板只有一个输入框**，320×全高几乎全空，也没有字段数与删除分组入口。`PropertyPanel.tsx:41-68`

### 三态与新增

- **F-21｜Should fix｜新增字段后不滚动、不聚焦**：新字段常落在视口外，用户会重复添加。建议 `scrollIntoView({block:'nearest'})` + focus。`index.tsx:213-268`、`Canvas.tsx:378`
- **F-22｜Should fix｜表未就绪的阻塞提示没有"去菜单配置"按钮**：用户在表单页看到"请先在菜单配置中补齐…"却要自己找页签。建议 Alert `action` 放跳转。`workbench/index.tsx:369-374,20`
- **F-23｜Nit｜组件库搜索框看起来是"全库搜索"，实际只搜系统默认字段**；且位置贴在"系统默认字段"标题下。建议 placeholder 写清范围或改成全库。`ComponentLibrary.tsx:305-331`
- **F-24｜Nit｜空画布投放区未拖动时完全不可见**（`border: transparent`），空态只有一句"拖入组件"。建议常显虚线投放框 + "点击组件卡片也可添加"。`Canvas.tsx:343-363`

### 弹窗与可访问性

- **F-25｜Should fix｜900 宽模态弹窗在 1280 下占 70% 并遮住画布**：表头配置/预置内容用 `width={900}` Modal，而同项目列表配置用 Drawer，标准不一致。建议改 640px 右侧 Drawer 或 720 Modal。`properties/DetailHeaderModal.tsx:355-364`、`properties/DetailPresetModal.tsx:216-225`
- **F-26｜Should fix｜破坏性操作缺确认**：未发布过的自定义字段删除是即时 `delete`（无待删除态、不可撤销，预置内容一起丢）；条件默认删除、分类树叶子删除也无确认。`canvasOps.ts:295-311`、`index.tsx:184-198`、`ConditionalDefaultsEditor.tsx:155-163,418-425`、`CategoryNodesEditor.tsx:185-202`
- **F-27｜Should fix｜「新增列/新增行」后不聚焦新行**，新行在 900 宽表格最底部，用户看不到该填哪里。`DetailHeaderModal.tsx:377-387`、`DetailPresetModal.tsx:235-248`
- **F-28｜Nit｜「更换选项来源」把破坏性动作做成主按钮**：`okText:'继续'` 会清空默认选项与条件默认，回车默认触发。建议 danger 或默认焦点给"取消"。`properties/SelectProps.tsx:110-133`
- **F-29｜Nit｜桌面预览 footer 三按钮顺序不清**：`重置 / 模拟提交(primary) / 关闭`，关闭在最右且最弱。建议 `[关闭] [重置] | [模拟提交]`。`preview/DesktopPreview.tsx:99-118`
- **F-30｜Should fix｜icon-only 按钮缺可访问名称**：分组删除、字段移出/撤销/删除、表头上移/下移/移除、预置行删除只有 Tooltip；同文件 `ActionButton` 却有 `aria-label`。建议抽统一 `IconAction` 组件。`Canvas.tsx:105-115`、`CanvasField.tsx:319-357`、`DetailHeaderModal.tsx:320-350`、`DetailPresetModal.tsx:198-212`
- **F-31｜Should fix｜字段卡与分组头是"可点击 div"**：无 `role`/`tabIndex`/`onKeyDown`，键盘无法选中对象进入属性面板。建议 `role="button" tabIndex={0}` + Enter/Space，或改语义按钮。`CanvasField.tsx:248-267`、`Canvas.tsx:172-184`
- **F-32｜Nit｜全站无 `:focus-visible` 样式**，叠加透明手柄更糟。建议统一 `.lc-focusable:focus-visible`。`CanvasField.tsx:251-259`、`ComponentLibrary.tsx:91-104`
- **F-33｜Nit｜Tab 序列过长且无跳过**：左栏 20+ 个停靠点在画布之前，无 region/跳过链接。建议三栏加 `role="region" aria-label` + "跳到画布"。`ComponentLibrary.tsx:79-144,283-331`
- **F-34｜Should fix｜dnd-kit 的屏幕阅读器提示是英文**：页面里存在 `"To pick up a draggable item, press the space bar…"` 的 aria live 文本（实测 DOM），中文用户/读屏用户拿到英文操作说明。建议 `DndContext` 的 `accessibility.announcements` 本地化。`form-designer/index.tsx`（DndContext）

---

## 4. 页面与列表配置

![页面与列表配置](ux-audit/08-list-config-1440.png)
![1280 下的列表配置](ux-audit/09-list-config-1280.png)

- **L-01｜Should fix｜预览里的「查询 / 新增 / 表单批量操作」是真人可点按钮但无 `onClick`**：点下去毫无反应，看起来像坏了。预览性控件应 `disabled` 或加"预览不可操作"说明。`list-config/ListPreview.tsx:130-139,183-188`
- **L-02｜Should fix｜筛选预览固定 4 列（`Col span={6}`）**：1280 下每列约 150px，日期时间范围控件会被挤压（与 Web 台账 R-03 同型）。建议与真实查询区共用同一套栅格与断点。`list-config/ListPreview.tsx:104-141`
- **L-03｜Nit｜两个「设置」入口样式相同、作用域不同**：分类树设置在左栏 extra，列表设置在「列表数据」卡 extra，图标文字一样。建议标题写清"分类树设置""列表设置"或换不同图标。`ListPreview.tsx:150-154,170-174`
- **L-04｜Nit｜左栏 260 与表单设计器 240 不一致**（见 F-04）。
- **L-05｜Nit｜1280 下两段预览卡（247+310）内部表格需横向滚动**，且两卡之间没有总览说明；配置人员要来回滚动核对。建议合并为可切换/可折叠的两段，或让表格最小列宽自适应。`ListPreview.tsx:191-219`

---

## 5. 发布确认框

![发布确认](ux-audit/07-publish-confirm.png)

- **P-01｜Should fix｜校验失败关闭弹窗丢版本说明**（同 W-06）。
- **P-02｜Nit｜版本说明显示 `0/200` 但 textarea 没有 `maxlength`**：超过 200 字形时行为取决于提交端规范化，用户不知道是截断还是报错。建议 `maxLength={200}` 或超限即时提示。`workbench/publish/PublishModal.tsx`（实测 `maxLength=-1`）

---

## 6. Web 台账、记录详情与明细

![Web 台账](ux-audit/10-web-ledger.png)
![新增记录抽屉](ux-audit/11-record-form-drawer.png)
![记录详情](ux-audit/12-record-detail.png)

### 分类侧栏

- **R-01｜Should fix｜分类选中态只靠背景色+文字色，按钮无 `aria-current`/`aria-pressed`**，层级只靠缩进、无 `role=tree/treeitem`。建议补语义。`runtime/web/CategorySider.tsx:90-113`
- **R-02｜Nit｜计数加载时只有"全部"行出现小 Spin**，其余行计数空白，像数据缺失。建议整列统一占位。`CategorySider.tsx:87-88,124-135`

### 查询区

- **R-03｜Should fix｜查询区不紧凑、不折叠、按钮不右对齐**：实测 1440 下 5 个条件已排两行，「查询/重置」跟在日期控件后（x≈1077），右侧留约 180px 空白；1280 下会排 2–3 行把列表推下首屏。建议栅格 + 按钮独立右对齐 + "展开更多"。`LedgerPage.tsx:572-635`（实测）
- **R-04｜Should fix｜回车不查询**：查询区未包 form，`FilterControl` 未接 `onPressEnter`。`LedgerPage.tsx:627-632`、`shared/filters/FilterControl.tsx:97-115,136-152`
- **R-05｜Nit｜条件未变时点「查询」是空操作**：`filtersKey` 未变不重读，也无按钮 loading，不能当"刷新"用。建议 `handleQuery` 复用 refresh/loading。`LedgerPage.tsx:123-148,275-282`

### 列表

- **R-06｜Should fix｜失败时同时显示空态**：失败 Alert 下方 Table 仍渲染"暂无台账记录"，分页 0，失败被呈现成"没数据"。建议失败时只留失败态。`LedgerPage.tsx:542-545,688-700,724`
- **R-07｜Should fix｜台账元信息读取失败只能"返回"，不能重试**（详情页同）。建议主按钮改「重新加载」，「返回」降为次按钮。`LedgerPage.tsx:523-537`、`RecordPage.tsx:128-143`
- **R-08｜Should fix｜选项来源/人员/部门读取失败静默降级**：分类树可能整块不渲染、选择器候选变空、人员显示成原始 ID、明细按"无编辑权限"处理。建议统一失败提示 + 重试，且区分"无权限"与"读取失败"。`LedgerPage.tsx:96-105,160-164,214-221`、`fields/CustomTableField.tsx:64-76`
- **R-09｜Should fix｜超过 20 字文本只能鼠标悬浮看全文**，截断 `span` 无 `tabIndex`，键盘聚焦不到 Tooltip（PRD 4.1 要求悬浮或聚焦可读全文）。`LedgerPage.tsx:49-59`
- **R-10｜Should fix｜版本列头说明图标纯图标、不可聚焦、无 aria-label**，键盘/读屏拿不到"当前版本/历史版本"说明。`LedgerPage.tsx:401-413`
- **R-11｜Nit｜分页缺总数，页码越界不回退**：数据变少后可能停在空页（rows=[] 而 total>0）。建议 `showTotal` + 回退最后一页。`LedgerPage.tsx:725-731,315-318`
- **R-12｜Nit｜首屏加载态与最终布局不一致**：整页 `loading` 后才出现 240 侧栏+查询区，标题从"台账"跳到台账名。建议骨架同构、标题先留空。`LedgerPage.tsx:525,539,553`

### 记录详情

- **R-13｜Should fix｜记录已删除仍提示"记录加载失败，请重新加载"，主操作是必然失败的"重新加载"**：应按 `NOT_FOUND` 显示"记录已删除" + 主按钮"返回列表"，只有 FAILED 才重试。`RecordPage.tsx:45-63`
- **R-14｜Should fix｜只读详情的标签与值没有层级差**：同为 14px rgba(0,0,0,.85)，"设备名称 / 空压机A"看起来同级。建议 label 次要色或改 `Descriptions`。`shared/FormRenderer.tsx:94-128`

### 新增/编辑抽屉

- **R-15｜Should fix｜表单与查询区 label 都没有和控件关联**（实测抽屉内 `<label>` 数量为 0，输入框无 id）；错误无 `role=alert`/`aria-describedby`，必填只有红星。建议统一 `Form.Item` 或补齐关联。`shared/FormRenderer.tsx:94-127`、`LedgerPage.tsx:584-592`
- **R-16｜Should fix｜保存校验失败不定位、不滚动到首个错误字段**：长抽屉里错误在视口外，用户以为"保存没反应"（PRD 4.1 要求定位该字段）。建议 `scrollIntoView` + focus + `role=alert`。`RecordFormDrawer.tsx:95-104`
- **R-17｜Should fix｜提交中仍可用右上角 X / Esc 关闭抽屉**：`submitting` 只禁用"取消"，保存仍在后台继续，用户误以为取消成功。建议 `closable={false} keyboard={false}`。`RecordFormDrawer.tsx:166-182`
- **R-18｜Should fix｜关闭/Esc 无未保存确认**：已填内容直接丢，与明细抽屉（有确认）不一致。建议 dirty 时确认。`RecordFormDrawer.tsx:171,175`
- **R-19｜Nit｜抽屉标题"新增巡检点台账X"语义歧义**：像在新增一个台账。建议"新增巡检点台账记录"。`RecordFormDrawer.tsx:170`（实测）

### 批量

- **R-20｜Should fix｜批量确认只显示条数，不显示对象**：没有业务编号/主标题，无法核对。PRD 5.7 要求"按所选对象…生成确认框"。`BatchEditModal.tsx:317-335`
- **R-21｜Should fix｜批量结果与失败项用内部记录 ID/行 ID 标识**，业务用户对不回去。建议业务编号或主标题摘要。`BatchEditModal.tsx:338-350`、`shared/detail/DetailTableDrawer.tsx:499-512`
- **R-22｜Nit｜「全选本页」无状态反馈、无取消全选**：已全选后按钮仍可点文案不变。建议 indeterminate Checkbox 或"取消全选" + "已选 3 / 本页 50"。`LedgerPage.tsx:662-686`

### 明细抽屉

- **R-23｜Blocking｜加载中/失败时「新增行」「批量修改」仍可点，且失败态下点击没有任何可见变化**：失败时表体不渲染但 footer 可点，新增的行看不见；loading 时新增的临时行会被随后到达的数据覆盖。建议 `loading || failed` 时禁用。`DetailTableDrawer.tsx:708-709,732-756,792-817,560-568`
- **R-24｜Should fix｜删除明细行后仍留在 `selectedRowIds`**，批量修改提交已删行并拿到误导性的"无权"失败。建议删行时同步清理选择集。`DetailTableDrawer.tsx:684-705,534,643-649`
- **R-25｜Should fix｜明细抽屉"选项来源加载失败"只有灰字、没有重试**，同页其它读取都有"重新加载"。`DetailTableDrawer.tsx:818-822`
- **R-26｜Nit｜明细批改确认文案把"行"写成"记录"**："将修改 3 条记录的以下字段"。建议"3 行明细的以下列"。`DetailTableDrawer.tsx:479-497`

---

## 7. 重复清理 / 角色授权 / 演示面板

![重复清理](ux-audit/13-dedupe.png)
![角色授权](ux-audit/14-roles.png)
![演示面板](ux-audit/15-demo-panel.png)

### 重复清理

- **D-01｜Should fix｜失败态与空态同时出现**：顶部"重复清单加载失败，请重新查询"，下面仍显示"当前没有可处理的重复记录"。建议三态互斥。`dedupe/index.tsx:304-316,327-355`
- **D-02｜Nit｜空态是裸 Card 一行字**，无图标、无"重新检查"，与角色页/APP 的 `Empty` 割裂。`dedupe/index.tsx:327-330`
- **D-03｜Should fix｜「永久删除」在整页最底部且页面不显示"已选 N 条"**：组多时要滚很久，破坏性操作的作用域不可见。建议吸底操作条 + 常显已选计数。`dedupe/index.tsx:356-366,209-240`
- **D-04｜Nit｜删除进行中表格未锁定**：确认后仍可勾选/再点检查，确认文案条数已固化。建议 `Spin`/禁用。`dedupe/index.tsx:209-239,357-366`
- **D-05｜Nit｜检索区缺「重置」，「检查」无 loading**，输入框不锁；组多时页面极长、表头重复。`dedupe/index.tsx:289-302,331-353`

### 角色授权

- **D-06｜Should fix｜切换角色静默丢弃未保存修改**：`setDraft(draftOf(role))` 直接覆盖，无 dirty 提示。建议深比较 + 确认 + 角色项未保存圆点。`roles/index.tsx:140-147,177-200`
- **D-07｜Should fix｜无全选/清空/搜索，也没有"已授权 X 个菜单/Y 个按钮"**：三层树只能逐个点 16px 复选框，核对要人肉数。建议全选/清空/仅看已选 + 计数（父子不联动是既定规格，需产品确认全选语义）。`roles/index.tsx:202-223,270-283`
- **D-08｜Should fix｜「保存」在卡片最底部，长树时首屏不可见且不体现未保存**。建议吸底条或按钮随 dirty 变化。`roles/index.tsx:319-327`（实测：树高 672px/25 节点，首屏内找不到保存按钮）
- **D-09｜Nit｜「已停用」节点仍可勾选**，也没有"授权也不生效"说明。建议 `disableCheckbox` 或行内说明。`roles/index.tsx:66-78`
  
### 演示面板

- **D-10｜Should fix｜切换演示身份后控制台不刷新**：`ConsolePage` 的 `useServiceRequest(..., [])` 不订阅 `currentUserId`，其它页会刷新，只有控制台保留旧身份的入口与树。建议把 `currentUserId` 作为依赖。`console/index.tsx:45-48,104-111`
- **D-11｜Should fix｜失败注入表单没有字段标签**：4 个控件无 label（操作下拉连 placeholder 都没有），「添加」和「仅一次」挤在同一行像这一行的提交按钮。建议 `ProForm layout="vertical"`，添加按钮独占一行整宽。`shell/DemoPanel.tsx:201-227`（实测）
- **D-12｜Nit｜「仅一次」Switch 无 aria-label**。`shell/DemoPanel.tsx:221-224`
- **D-13｜Should fix｜注入列表不显示提示文字**：同 op/mode 的规则无法区分；一次性规则被消费后直接消失，没有"已触发"痕迹。`shell/DemoPanel.tsx:228-252`
- **D-14｜Should fix｜「重置演示数据」只有一句 Popconfirm，不列后果**：点确定立即清空并刷新，没列会丢什么（台账/版本/记录/明细/注入规则/身份），按钮也不叫"清空"。建议 `Modal.confirm` + danger「清空并重置」。`shell/DemoPanel.tsx:273-282,114-121`（实测：有确认，但文案只有一句）
- **D-15｜Should fix｜右下角常驻身份 Tag + 悬浮球遮挡内容并吃掉该区域点击**：`position: fixed` + `z-index:1000` 的容器覆盖页面右下角，可能压住分页器/最后一行操作列/页脚按钮；Tag 本身也可拦截点击。建议默认只留悬浮球，Tag `pointerEvents:none` 或移到页头。`shell/DemoPanel.tsx:143-164`
- **D-16｜Nit｜抽屉四个分区层级扁平**，「角色授权」「打开 APP 模拟器」挂在"演示身份"标题下；「模拟他人操作」选中即执行、无确认。建议分三组 + 改为"选台账 + 模拟保存"按钮。`shell/DemoPanel.tsx:171-198,256-268`

---

## 8. APP 模拟器与移动端预览

![APP 模拟器首页](ux-audit/16-app-home.png)

- **A-01｜Blocking｜APP 保存校验失败可能"点了没反应"**：校验失败只 `setErrors`，不滚动、不弹提示、不显示数量；表单 6+ 字段要滚动，首个错误在视口上方时唯一变化是按钮 loading 复原。建议滚动到首个错误 + `message.error` 或错误摘要。`runtime/app/AppRecordForm.tsx:98-110`（对照 `AppPreviewPage.tsx:158-164` 已正确处理）
- **A-02｜Should fix｜筛选抽屉渲染到 body，完全脱离手机外框**：未设 `getContainer`，抽屉占满整个浏览器宽度、75% 视口高，`width:100%` 的筛选控件被拉到上千像素。建议 `getContainer` 到手机内容区（明细抽屉已这么做）。`AppFilterDrawer.tsx:137-153`、`AppLedgerPage.tsx:733-746`
- **A-03｜Should fix｜APP 内可点控件普遍 24–32px，低于 44px**：返回、筛选/批量、卡片「⋯」、全选、加载更多、批量底栏、表单返回与**主操作"保存"**、详情"编辑"等等。建议统一 `height:44` 或 `size="large"`。`PhoneFrame.tsx:89-96`、`AppLedgerPage.tsx:396-401,506-512,595,624-666`、`AppRecordForm.tsx:195-221`、`AppRecordDetail.tsx:123-131`、`AppBatchPanel.tsx:192-213`、`AppPreviewPage.tsx:187-201`
- **A-04｜Should fix｜卡片是 `div onClick`，键盘不可达**，批量模式下也无法用键盘勾选。建议 `role/tabIndex/onKeyDown` 或语义按钮。`AppLedgerPage.tsx:442-459`
- **A-05｜Should fix｜批量模式下卡片「⋯」仍可编辑/删除**，且删除后仍留在已选集合。建议批量模式隐藏 row 菜单。`AppLedgerPage.tsx:490-514`
- **A-06｜Should fix｜批量结果只显示"记录 ID"**，现场用户对不回卡片。建议主标题/副标题。`AppBatchPanel.tsx:363-375`
- **A-07｜Nit｜「+」悬浮球可能压住卡片「⋯」或"加载更多"**，内容区没有为它留底部间距。建议 `paddingBottom:72` 或放进 footer。`AppLedgerPage.tsx:707-731`
- **A-08｜Nit｜首页置灰入口无原因；分组标题层级弱**（13px/45% 灰）。建议 Tooltip 说明 + 标题 14px/500 带条数。`AppHome.tsx:81-90,99-140`
- **A-09｜Nit｜预览横幅会滚走**：「预览模式 · 不保存数据」随表单滚出视口，滚到中段时预览身份消失；「重置」无确认。建议 sticky 横幅 + Popconfirm。`AppPreviewPage.tsx:187-201,205-211`
- **A-10｜Nit｜详情把"记录不存在"与"加载失败"混为一谈**，已删除记录给"重试"永远失败。建议 `NOT_FOUND` 自动返回列表。`AppRecordDetail.tsx:88-107`
- **A-11｜Should fix｜「本次填写尚未保存」确认框把"放弃"放在取消位，Esc 即丢弃**：建议主按钮改"放弃并返回"（danger）、"继续编辑"为默认焦点。`AppRecordForm.tsx:89-95`

---

## 9. 跨页一致性问题

1. **主/次按钮**：保存草稿（次）与发布（主）间距仅 8px（实测 x=1385 w88 / x=1481 w64）；离开确认框把 danger 放在最右；发布确认 footer 无 `onOk`。建议统一"次要在左、主要右、危险远离主操作、危险按钮用 danger"。
2. **弹窗 vs 抽屉**：配置型长表单混用 Modal（900px 表头/预设、720px 条件默认、560px 发布）与 Drawer（列表设置/分类设置/明细 800px）。建议"需要对照主体配置的用右侧 Drawer；确认/短表单用 Modal"。
3. **空态四形态**：控制台表格内纯文字、重复清理裸 Card、角色页 `Empty`、APP `Empty+description`。建议统一 `Empty` 外壳，文案由页面传入。
4. **加载样式**：整页 `PageContainer loading`、卡片内 `Spin`、按钮 `loading`、表格局部 Spin 并存；控制台树表高度写死导致小屏过矮。建议"骨架用于首屏、Spin 用于局部、按钮 loading 只属于该动作"。
5. **表单语义**：菜单配置、Web 表单、APP 表单、查询区、演示面板全部是手写 div/span，没有 `<form>`、`label` 关联、`aria-invalid`。建议抽一个 `Field`/`LabeledControl` 原语统一修。
6. **icon-only 按钮**：页面返回 `aria-label="back"`（英文）、演示球 `experiment`、画布与表头图标无名称；同项目 `ActionButton` 有 `aria-label`。建议统一 `IconAction`（Tooltip + aria-label）。
7. **时间精度**：列表/详情到分钟，版本说明到秒。
8. **演示外壳侵入业务区**：右下角身份 Tag + 悬浮球覆盖所有页面的右下角。

## 10. 给产品的建议（与 PRD 有关，不混入问题清单）

1. **PRD 3.3 没给三栏布局的宽度与断点约束**，只写了"组件库/画布/属性面板"。demo 在 1280 下画布 352px、控件 60px，已影响可用性。建议在 PRD 补"最小画布宽度"或"1280 下折叠属性面板"的规则。
2. **PRD 4.1 的"筛选区域采用紧凑布局"没有可执行标准**（几列、何时折叠、按钮是否独立右对齐）。建议补断点与列数。
3. **PRD 3.1 只说未首发草稿"排同级末尾"**，没规定视觉标识。建议明确"草稿"标签或状态列。
4. **PRD 5.7 的批量确认/结果没有规定用什么标识对象**，demo 用了内部记录 ID。建议明确"业务编号或主标题"。
5. **PRD 2.5 的日期时间到分钟 vs 3.1 版本说明的展示精度**未统一，建议明确。
6. **PRD 4.1 只写"取消时放弃本次录入"**，未要求未保存确认；但 Esc/X 误触成本高，建议与明细抽屉对齐，明确"关闭时是否确认"。
