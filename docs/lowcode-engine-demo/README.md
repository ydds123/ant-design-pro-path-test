# 低代码引擎（台账配置引擎）高保真 demo · 总体方案

> 依据：`prd/低代码引擎PRD-v1.19-研发交付版.md`（work-repository 同名文件的快照，第 1～5 章；原型图已压缩到 `prd/images/`）
> 编排：Claude（规划、写任务规格、审查）
> 执行：DeepSeek，在 Orca（stablyai/orca）中按「一个任务一个工作区」运行
> 本目录由 Claude 维护，执行方只能写 `reports/`。

## 1. 目标

做一个**除后端接口外都正常工作**的 demo：配置端改的东西真的驱动运行端。完成后能完整演示：

1. 在控制台新建「设备管理」台账 → 菜单配置 → 表单与字段配置 → 页面与列表配置（含分类树）→ 保存草稿。
2. 首次发布 V1 → 左侧菜单「111迭代 / 业务端台账」下出现该台账 → 业务用户进入 Web 台账，录入 10 条，查询、分类、排序、分页、查看、编辑、删除。
3. 改版：加「保养周期」、调整列表 → 保存草稿后业务端仍用 V1 → 发布 V2 → 旧记录显示「历史版本」，编辑时按新版规则校验。
4. （P1/P2）单据编号、唯一性与重复清理、条件默认、自定义表格明细、批量操作、APP 台账、扫码试填、权限对照、异常演示。

验收口径：PRD 1.2 成功标准 + 1.5「用设备台账走一遍」。**正文规则优先于原型图**（PRD 第 3 章开头的约定）。

### 1.1 「高保真」的定义（用户确认）

| 维度 | 含义 | 验收方式 |
|---|---|---|
| 功能保真 | 本期范围内的 PRD 规则全部用真实逻辑实现，不做静态截图式的假页面。配置端配的东西真实驱动运行端（加字段→表单出现；设筛选→查询区出现；发布 V2→旧记录显示「历史版本」） | 按 1.5 走完设备台账全流程，再按各章节逐条核对规则 |
| 数据保真 | 真实的增删改查与流转，存浏览器本地，刷新不丢、可一键重置；示例数据贴近业务，数量足以验证分页、分类计数、同名区分 | 录 10 条设备记录后分页、排序、计数都对得上 |
| 交互保真 | 每个读取有加载中 / 空 / 失败可重试三态；提交中按钮禁用并显示「保存中…」；该有的二次确认、离开提示、错误定位都有；文案逐字用 PRD 原文 | 对照 PRD 各节提示语和状态表抽查 |
| 视觉保真 | **风格沿用本仓库现有页面**（Ant Design Pro 布局、左侧菜单、`PageContainer`、`CommonTable`、`Modal + ProForm`，与安全措施等页面一致）；**页面结构参照 PRD 原型图**（区块、字段顺序、按钮位置、抽屉还是弹窗），不照搬原型图里 HSE 平台的配色与外壳；原型与正文冲突按正文 | 与仓库现有页面并排看风格一致，与原型图对照结构一致 |
| 异常保真 | PRD 各节「异常」表的情况都能演示，通过演示面板触发 | 按异常表逐条触发并核对提示 |
| 角色保真 | 可切换配置人员、业务用户、只读用户等演示身份，菜单、按钮、数据范围随之变化 | PRD 2.4 的两组角色对照 |

明确不追求保真、用模拟代替的：后端接口与数据库（前端本地存储）、真实文件存储（只做本地校验）、真实地图（静态底图）、真实 APP（浏览器内手机外框）、扫码（「模拟扫码」按钮）、多人同时编辑（演示面板模拟「他人已保存」）。

## 2. 范围

- 做：PRD v1.19 第 1～5 章，5.9 人员签字除外。
- 不做：人员签字、导入导出、审批与流程、按人灰度、完整版本记录页、版本对比与回滚（与 PRD 一致）。
- 不接真实后端：数据存浏览器 localStorage，由前端「假后端」模拟。

## 3. 关键决策

| 编号 | 决策 | 说明 |
|---|---|---|
| D1 | 并入仓库现有 Ant Design Pro 布局 | 路由为 `/lowcode-engine/*`，与其他页面一样需要登录（mock 账号 admin / ant.design）。左侧菜单新增「111迭代」目录（与「112迭代」同级），下挂「台账配置引擎」和「业务端台账」两项，见第 5 节。为此 T01 允许修改 `src/app.tsx` 的菜单分组和 `src/locales/zh-CN/menu.ts` |
| D2 | 假后端 = localStorage + `engine/service/` | 单一存储键 `lowcode-demo:v1`，结构见 `contracts/types.ts` 的 `DemoState`。所有方法 async，带 300–600 ms 延迟，可注入失败 |
| D3 | 页面只调 service | 禁止页面直接读写 localStorage 或 store；以后接真接口只换 service 实现 |
| D4 | 一份配置，两端渲染 | 配置端预览、Web 台账、APP 台账共用 `shared/` 下的表单渲染器、筛选控件和 `engine/rules/` 下的规则函数 |
| D5 | 演示控制面板 | 右下角悬浮：切换演示身份、重置演示数据、注入失败（下一次某操作失败、超时、冲突、无权限）、模拟他人保存草稿。用来演示 PRD 的异常表。演示身份独立于仓库的登录账号，当前身份常驻显示在悬浮按钮旁 |
| D6 | 不另做外壳 | 视觉沿用仓库现有页面风格（见 1.1「视觉保真」）。种子数据里的「平台菜单树」只用于 PRD 要求的「选择上级菜单」和控制台树表，不渲染成左侧菜单 |
| D7 | 文案逐字取 PRD | 提示、空态、按钮文字一律复制 PRD 原文 |
| D8 | 新依赖逐个批准 | P0 只新增 `@dnd-kit/core`、`@dnd-kit/sortable`（T04）。富文本编辑器在 T17 前由 Claude 选定。二维码用 antd 自带 `QRCode` |
| D9 | 热点文件预先拆开 | 为了让多个工作区并行而不冲突：T01 一次注册全部 P0 路由（先挂占位页）；service 按领域拆文件，各归一个任务；字段控件按类型分目录（T06 建注册表）|
| D10 | 两级验收 | **自动验收**：规则写成带 Jest 测试的纯函数，由 `scripts/lowcode/verify.mjs` 统一判定。**界面验收**：执行方用 Orca 内置浏览器逐条走查并截图，Claude 审查时复核 |

### 附录 D 相关的默认假设（PRD 未给具体值，集中放在 `engine/constants.ts`）

| 项 | demo 取值 |
|---|---|
| 菜单名称上限 | 50 字符 |
| 图标库 | 两端各一组 `@ant-design/icons` 子集，见 T01 种子数据 |
| 附件单件上限 | 20 MB |
| 自定义表格列类型 | 单行文本、多行文本、数值、日期、选择器 |
| 业务时区 | Asia/Shanghai |
| APP 每批加载 | 10 条 |

## 4. 核心数据结构

完整定义见 `contracts/types.ts`（契约，执行方不得改）。层级关系：

```
DemoState
├─ platform：菜单树(Web/APP，含按钮权限项、两端对应关系) · 图标库 · 选项来源(字典/票据选择器) · 部门 · 人员 · 角色
├─ ledgers：LedgerFunction（功能编码、表状态、草稿 + draftRev、正式版本 V1..Vn、发布记录、已注册菜单与按钮）
│    └─ ConfigSnapshot（草稿与正式版同构）
│         ├─ menu：名称、状态、支持 APP、两端上级、两端图标
│         ├─ form：canvas(分组/独立组件) + fields{fieldId → 字段配置}
│         └─ list：列、分页、固定首列、默认排序、两组操作开关、两端批量白名单、分类配置
├─ records：LedgerRecord（values 按 fieldId 存；sys 系统字段；version；deleted；rev）
├─ detailRows：明细行（属于 记录 × 自定义表格字段）
├─ serialCounters：单据编号计数
└─ demo：当前用户、延迟、失败注入规则
```

三条硬约定：

- 发布 = 草稿深拷贝为 Vn；
- 记录值按 fieldId 存；
- 分类归属直接取分类来源字段的选值，不另存。

## 5. 目录、路由与文件归属

```
orca.yaml                         Orca 工作区配置：装依赖、开 dev-server 标签页（Claude 维护）
scripts/lowcode/                  setup / dev / verify 脚本（Claude 维护）
docs/lowcode-engine-demo/         规划包（执行方只写 reports/）
src/pages/lowcode-engine/
├─ AGENTS.md                      编码约定（Claude 维护）
├─ engine/
│  ├─ types.ts serviceContract.ts 契约副本
│  ├─ constants.ts time.ts store.ts seed.ts
│  ├─ service/                    假后端，按领域拆分（见下表）
│  └─ rules/                      纯函数 + __tests__
├─ shell/                         LowcodeWrapper（路由包装：演示面板 + 菜单刷新）、DemoPanel、layoutMenu（供 app.tsx 生成「业务端台账」菜单）、TaskPlaceholder
├─ console/                       控制台（3.1）
├─ workbench/                     工作台：menu/ form-designer/ list-config/ publish/
├─ runtime/web/                   Web 台账（4.1）及记录详情、明细
├─ runtime/app/                   APP 台账（4.2，P2）
└─ shared/                        FormRenderer、fields/<类型>/、FilterControls、format、useServiceRequest
```

### service 领域文件归属（每个文件只由一个任务改）

| 文件 | 内容 | 归属 |
|---|---|---|
| `service/index.ts` | 汇总各领域，导出 `ledgerService` | T01（之后不改） |
| `service/core.ts` | 延迟、失败注入、ID 生成 | T01 |
| `service/platform.ts`、`service/demo.ts` | 平台底座、演示控制 | T01 |
| `service/console.ts` | 控制台 | T02 |
| `service/workbench.ts` | 打开工作台、保存草稿、建表 | T03（T04 通过 `rules/columns.ts` 实现建列；T07 只改 warnings 一处） |
| `service/publish.ts` | 发布 | T09 |
| `service/runtime.ts` | 运行端主记录 | T10 |
| `service/dedupe.ts` | 重复清理 | T13 |
| `service/detail.ts` | 明细 | T15 |
| `service/batch.ts` | 批量 | T16 |

### 左侧菜单与路由（T01 一次注册齐，未实现的先挂占位页）

```
111迭代                                  （app.tsx 的 menuDataRender 新增分组，与「112迭代」同级）
├─ 台账配置引擎        /lowcode-engine/console
└─ 业务端台账          （动态：当前演示身份可见的已发布台账）
   ├─ 智能巡检 / 巡检点台账     /lowcode-engine/ledger/LDG0001
   └─ …                        名称前缀为该台账在模拟平台菜单树中的直接上级菜单
```

| 路由 | 页面 | 菜单中 | 实现任务 |
|---|---|---|---|
| `/lowcode-engine` | 重定向到控制台 | 否 | T01 |
| `/lowcode-engine/console` | 台账配置引擎控制台 | 是 | T02 |
| `/lowcode-engine/workbench` | 工作台（`?mode=create&webParentId=` 或 `?mode=edit&ledgerId=`，`&tab=menu\|form\|list`） | 否 | T03 |
| `/lowcode-engine/ledger/:code` | Web 正式台账 | 动态 | T10 |
| `/lowcode-engine/ledger/:code/record/:recordId` | 记录详情（含明细入口） | 否 | T10、T15 |
| `/lowcode-engine/dedupe/:ledgerId/:fieldId` | 处理重复数据 | 否 | T13 |
| `/lowcode-engine/app/*` | APP 手机外框（P2，届时再加） | 否 | T18、T19 |

实现方式（T01 落地后的实际做法）：

- 路由为一个 `/lowcode-engine` 父路由（`component: './lowcode-engine/shell/LowcodeWrapper'`，菜单名 `menu.lowcode-engine`），上表各页面是它的子路由。不用逐条 `wrappers`，因为仓库开了 `exportStatic`，`wrappers` 拆出的动态子路由在 Windows 上会让生产构建失败（见 reports/T01.md「返工 r2」）。
- 左侧菜单的刷新由 `LowcodeWrapper` 在「业务端台账」签名变化时调用 `@@initialState` 的 `refresh()` 触发（`setInitialState` 内容不变会被 umi 深比较跳过）。
- 新增页面只需在该父路由的 `routes` 里加子路由；需要出现在左侧菜单的页面另议。

## 6. 编码约定

全文见 `src/pages/lowcode-engine/AGENTS.md`。执行流程见 `WORKER.md`。要点：只改允许的路径；契约不可改；数据只走 service；service 只改本任务的领域文件；规则写成带测试的纯函数；新依赖须规格点名；文案逐字复制 PRD；禁止绕过校验。

校验统一用：

```
node scripts/lowcode/verify.mjs          # 类型 + lint + 本模块 Jest
node scripts/lowcode/verify.mjs --full   # 再加生产构建，任务收尾必跑
```

## 7. 分期、波次与任务索引

同一波次内的任务互不依赖，在各自的 Orca 工作区里并行执行（每波最多 4 个）。一波全部审查通过并合并后，才开下一波。

详细规格按滚动方式下发：Claude 在每波开始前写好该波的 `tasks/Txx-*.md`，并吸收上一波的审查结论。

| 波次 | 任务 | 内容 | PRD | 规格 |
|---|---|---|---|---|
| W1 | T01 | 地基：契约落地、store、service 框架、种子数据、「111迭代」菜单接入、演示面板、全部 P0 路由占位 | 2.1、2.4 | ✅ 已合并 |
| W2 | T02 | 控制台 | 3.1 | ✅ 已合并 |
| W2 | T03 | 工作台框架 + 菜单配置 + 保存草稿／建表／离开 | 2.3、3.2 | ✅ 已合并 |
| W3 | T04 | 表单设计器 I：组件库、画布、拖拽、分组、系统默认字段、新字段初值、建列 | 3.3、5.1 | ✅ 已合并 |
| W3 | T07 | 列表配置：画布预览、数据与列表抽屉、添加字段、列与显示、分页排序、工具栏与操作、筛选控件 | 3.4、2.7 | ✅ 已合并 |
| W4 | T05 | 表单设计器 II：字段属性面板（通用属性与各类型高级属性） | 3.3 | ✅ 已合并 |
| W4 | T08 | 分类树：列表侧配置 + 查询／计数规则 | 3.4、5.5 | ✅ 已合并 |
| W5 | T06 | 表单渲染器 + 桌面预览 + 字段控件注册表 | 2.5、3.3 | ✅ 已合并 |
| W5 | T09 | 发布：发布校验、确认框、版本生成、菜单与按钮注册 | 2.3、3.5 | ✅ 已合并 |
| W6 | T10（含原 T11） | Web 台账 + 改版兼容；保存记录规则流水线（为 W7 预留扩展点）；1.5 全流程走查改为合并后冒烟 | 2.6、2.7、4.1、5.1 | ✅ 已合并 |
| W7 | T12+T14 | 录入规则：单据编号取号、条件默认、日期比较（含「隐患登记」种子台账） | 5.2、5.4 | ✅ 已合并 |
| W7 | T13 | 文本唯一性与重复清理 | 5.3 | ✅ 已合并 |
| W7 | T15 | 自定义表格：表头／预置内容配置、明细读写 | 5.6 | ✅ 已合并 |
| W7 | T17 | 富文本插图、地图标点／标范围、附件完善 | 3.3 | ✅ 已合并 |
| W8 | T16 | 批量操作：两端白名单、Web 表单批量、明细批改 | 5.7 | ✅ 已合并 |
| W8 | T20 | 权限与异常全覆盖：角色授权页（契约 v1.1）、两组角色对照、功能停用、失败注入走查 | 2.4、2.5 | ✅ 已合并 |
| W9 | T18+T19 | APP 台账（手机外框）+ 移动端扫码预览 | 4.2、3.3 | ✅ 已合并 |

P0 = W1～W6，做完即可演示 1.5 全流程；P1 = W7～W8；P2 = W9。

2026-12-09 调整：按「同一批文件或本就串行的任务合并、能并行的提前」重排，原 W6～W11 共 6 波压缩为 W6～W9 共 4 波（T11 并入 T10，T12 与 T14 合并，T19 并入 T18，T17 提前到 W7）。W6 起由协调者自动推进，见 COORDINATOR.md 第 4 节。

## 8. Orca 工作流

用户侧的具体操作见 `ORCA.md`。这里只写机制。

### 8.0 分工（用户确认）

| | Claude | DeepSeek（在用户本机的 Orca 中运行） |
|---|---|---|
| 负责 | 读 PRD、写任务规格、与用户确认决策；读代码 diff、看截图和日志做审查；维护规划文档（README、规格、审查意见） | 写代码；装依赖、跑校验、起开发服务器、浏览器走查；排查环境问题、复现 bug；合并分支并在本机验证后推送；清理工作区与进程 |
| 环境 | 云端沙盒：没有项目依赖，不是 Windows，与实际运行环境不一致 | 用户的 Windows 电脑：与 demo 实际运行环境一致 |

三条规则：

1. **凡是要「跑起来」才能知道的事，都交给 DeepSeek。** Claude 不在沙盒里装依赖、跑代码、复现问题；需要运行时证据时，写成精确的命令和检查清单交给 DeepSeek，要求贴原始输出和截图。
2. **独立验证由另一个 DeepSeek 会话完成**（协调者或新工作区，不是写代码的那个 worker），避免执行者给自己打分。
3. **合并由 DeepSeek 完成**：Claude 审查通过后给出合并指令 → DeepSeek 在本机合并 → `verify --full` → 冒烟检查 → 通过才推送集成分支（见 COORDINATOR.md 第 3 节）。Claude 只直接提交文档类改动（规格、审查意见、README）。

### 8.1 分支模型

```
master                    仓库主干（其他需求也在用，本 demo 不直接改）
└─ feat/lowcode-engine    集成分支：规划包、orca.yaml、已审查通过的任务
   ├─ lowcode-T01         任务分支，从集成分支拉出（Orca 可能加账号前缀，如 ydds123/lowcode-T01）
   ├─ lowcode-T02
   └─ …
```

- 任务分支只由该任务的 worker 提交；合并只在 Claude 审查通过后、由 DeepSeek 在本机进行，用 `--no-ff --no-edit`，校验通过才推送。
- 提交信息遵守仓库 commitlint：`feat(lowcode): <中文摘要>（Txx）`，任务号放末尾。
- 开发服务器一律用 `node scripts/lowcode/dev.mjs`（设置 `LOWCODE_BUNDLER=webpack`）。仓库默认的 utoopack 在本机不稳定，见 `reports/T00.md`；`master` 的默认行为不变。
- demo 全部完成后，从 `feat/lowcode-engine` 向 `master` 开一个 PR（可用 Orca 的 PR 功能生成说明）。

### 8.2 工作区

- 新建工作区时，Orca 执行 `orca.yaml` 的 setup（`npm ci`），装完再启动 agent。
- 同时打开一个 `dev-server` 标签页跑开发服务器。多个工作区同时运行时端口自动顺延，用 `orca ports --json` 查看。

### 8.3 一个波次的流程

```
Claude 写本波 tasks/*.md ─► 用户在集成分支提交规划更新
        │
        ▼
用户手动为每个任务新建工作区 lowcode-Txx（Branch from 选 origin/feat/lowcode-engine），各发一条 worker 指令；
任务数 ≥3 的波次可改用协调者编排（注意编排的 new-child 工作区曾从 master 拉出，见 reviews/W2-review.md）
        │
        ▼
各 worker 并行：实现 → verify --full → 浏览器走查 + 截图 → 报告 → 推送 → worker_done
        │
        ▼
Claude 拉取各任务分支审查 ──┬─ 通过 → 合并指令 → DeepSeek 本机合并、verify --full、冒烟检查 → 推送集成分支 → 下一波
                           └─ 不通过 → reviews/Txx-rN.md → 发回原 worker 返工
```

### 8.4 审查与返工

- Claude 的审查结论写在 `reviews/Txx-rN.md`（N 从 1 开始），每条意见编号 R1、R2…，标「必改」或「建议」。
- 返工由原 worker 在原工作区完成（Orca 的 `orchestration send` 会重新唤醒已结束的 worker，保留上下文）。
- 用户在 Orca diff 里看到的界面细节问题，可直接逐行批注并「Send to agent」，与 Claude 的审查意见并行。

## 9. 报告模板（reports/Txx.md）

```markdown
# Txx 报告
分支：<实际分支名>
## 完成情况（逐条对应验收清单：✅ / ⚠️ 部分 / ❌ 未做 + 一句证据）
### 自动验收（对应的测试文件与用例名）
### 界面验收（浏览器走查结果；📸 条目附截图文件名）
## verify --full 汇总输出（原文粘贴）
## 与规格的偏差（做了什么不同的决定、原因）
## PRD 之外自拟的文案
## 待 Claude 确认
## 提交列表
```

返工时在末尾追加「## 返工 rN」，逐条写：意见编号 → 已改 / 未采纳（理由）→ 改动位置，最后附 `verify --full` 汇总。
