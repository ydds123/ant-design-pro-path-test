# 低代码引擎（台账配置引擎）高保真 demo · 总体方案

> 依据：`prd/低代码引擎PRD-v1.19-研发交付版.md`（work-repository 同名文件的快照，第 1～5 章；原型图已压缩到 `prd/images/`）
> 编排：Claude（规划、写任务规格、审查）
> 执行：DeepSeek，在 Orca（stablyai/orca）中按「一个任务一个工作区」运行
> 本目录由 Claude 维护，执行方只能写 `reports/`。

## 1. 目标

做一个**除后端接口外都正常工作**的 demo：配置端改的东西真的驱动运行端。完成后能完整演示：

1. 在控制台新建「设备管理」台账 → 菜单配置 → 表单与字段配置 → 页面与列表配置（含分类树）→ 保存草稿。
2. 首次发布 V1 → 侧栏出现台账菜单 → 业务用户进入 Web 台账，录入 10 条，查询、分类、排序、分页、查看、编辑、删除。
3. 改版：加「保养周期」、调整列表 → 保存草稿后业务端仍用 V1 → 发布 V2 → 旧记录显示「历史版本」，编辑时按新版规则校验。
4. （P1/P2）单据编号、唯一性与重复清理、条件默认、自定义表格明细、批量操作、APP 台账、扫码试填、权限对照、异常演示。

验收口径：PRD 1.2 成功标准 + 1.5「用设备台账走一遍」。**正文规则优先于原型图**（PRD 第 3 章开头的约定）。

## 2. 范围

- 做：PRD v1.19 第 1～5 章，5.9 人员签字除外。
- 不做：人员签字、导入导出、审批与流程、按人灰度、完整版本记录页、版本对比与回滚（与 PRD 一致）。
- 不接真实后端：数据存浏览器 localStorage，由前端「假后端」模拟。

## 3. 关键决策

| 编号 | 决策 | 说明 |
|---|---|---|
| D1 | 路由放在 `/prd-preview/lowcode-engine/*` | 该前缀已被 `src/utils/prdPreview.ts` 识别：不套 ProLayout、不触发登录跳转。demo 自带平台外壳，不改 `src/app.tsx` |
| D2 | 假后端 = localStorage + `engine/service/` | 单一存储键 `lowcode-demo:v1`，结构见 `contracts/types.ts` 的 `DemoState`。所有方法 async，带 300–600 ms 延迟，可注入失败 |
| D3 | 页面只调 service | 禁止页面直接读写 localStorage 或 store；以后接真接口只换 service 实现 |
| D4 | 一份配置，两端渲染 | 配置端预览、Web 台账、APP 台账共用 `shared/` 下的表单渲染器、筛选控件和 `engine/rules/` 下的规则函数 |
| D5 | 演示控制面板 | 右下角悬浮：切换当前用户、重置演示数据、注入失败（下一次某操作失败、超时、冲突、无权限）、模拟他人保存草稿。用来演示 PRD 的异常表 |
| D6 | 平台外壳仿 HSE 平台 | 蓝色顶栏 + 深色侧栏 + 面包屑；侧栏菜单从 service 读，台账首发后真实出现在侧栏。企业名用虚构名「示例化工园区智能安全管控平台」 |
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
├─ shell/                         PlatformShell、DemoPanel、PlaceholderPage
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
| `service/workbench.ts` | 打开工作台、保存草稿、建表 | T03（T05 通过 `rules/columns.ts` 扩展建列） |
| `service/publish.ts` | 发布 | T09 |
| `service/runtime.ts` | 运行端主记录 | T10 |
| `service/dedupe.ts` | 重复清理 | T13 |
| `service/detail.ts` | 明细 | T15 |
| `service/batch.ts` | 批量 | T16 |

### 路由（T01 一次注册齐，未实现的先挂占位页）

| 路由 | 页面 | 实现任务 |
|---|---|---|
| `/prd-preview/lowcode-engine` | 重定向到控制台 | T01 |
| `/prd-preview/lowcode-engine/console` | 台账配置引擎控制台 | T02 |
| `/prd-preview/lowcode-engine/workbench` | 工作台（`?mode=create&webParentId=` 或 `?mode=edit&ledgerId=`，`&tab=menu\|form\|list`） | T03 |
| `/prd-preview/lowcode-engine/ledger/:code` | Web 正式台账 | T10 |
| `/prd-preview/lowcode-engine/ledger/:code/record/:recordId` | 记录详情（含明细入口） | T10、T15 |
| `/prd-preview/lowcode-engine/dedupe/:ledgerId/:fieldId` | 处理重复数据 | T13 |
| `/prd-preview/lowcode-engine/menu/:menuId` | 平台既有功能占位页 | T01 |
| `/prd-preview/lowcode-engine/app/*` | APP 手机外框（P2，届时再加） | T18、T19 |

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
| W1 | T01 | 地基：契约落地、store、service 框架、种子数据、平台外壳、演示面板、全部 P0 路由占位 | 2.1、2.4 | 已写 |
| W2 | T02 | 控制台 | 3.1 | 已写 |
| W2 | T03 | 工作台框架 + 菜单配置 + 保存草稿／建表／离开 | 2.3、3.2 | 待写 |
| W3 | T04 | 表单设计器 I：组件库、画布、拖拽、分组、系统默认字段 | 3.3 | 待写 |
| W3 | T07 | 列表配置：画布预览、数据与列表抽屉、添加字段、列与显示、分页排序、工具栏与操作 | 3.4 | 待写 |
| W4 | T05 | 表单设计器 II：属性面板、常用 7 类组件高级属性、建列 | 3.3 | 待写 |
| W4 | T08 | 分类树：列表侧配置 + 查询／计数规则 | 3.4、5.5 | 待写 |
| W5 | T06 | 表单渲染器 + 桌面预览 + 字段控件注册表 | 2.5、3.3 | 待写 |
| W5 | T09 | 发布：发布校验、确认框、版本生成、菜单与按钮注册 | 2.3、3.5 | 待写 |
| W6 | T10 | Web 台账：列表、筛选、分类、排序分页、增删改查、版本标签 | 2.6、2.7、4.1 | 待写 |
| W7 | T11 | 改版兼容闭环 + 1.5 全流程走查 | 5.1、5.8 | 待写 |
| W8 | T12 | 单据编号 | 5.2 | 待写 |
| W8 | T13 | 文本唯一性与重复清理 | 5.3 | 待写 |
| W8 | T14 | 条件默认与日期比较（含「隐患登记」种子台账） | 5.4 | 待写 |
| W8 | T15 | 自定义表格：表头／预置内容配置、明细读写 | 5.6 | 待写 |
| W9 | T16 | 批量操作：两端白名单、Web 表单批量、明细批改 | 5.7 | 待写 |
| W9 | T17 | 富文本、地图标点／标范围、附件上传完善 | 3.3 | 待写 |
| W10 | T18 | APP 台账（手机外框）：卡片、筛选抽屉、表单、详情、批量模式 | 4.2 | 待写 |
| W11 | T19 | 扫码预览与试填 | 3.3 | 待写 |
| W11 | T20 | 权限与异常全覆盖：角色授权页、两组角色对照、功能停用、冲突与失败注入走查 | 2.4、2.5 | 待写 |

P0 = W1～W7，做完即可演示 1.5 全流程；P1 = W8～W9；P2 = W10～W11。

## 8. Orca 工作流

用户侧的具体操作见 `ORCA.md`。这里只写机制。

### 8.1 分支模型

```
master                    仓库主干（其他需求也在用，本 demo 不直接改）
└─ feat/lowcode-engine    集成分支：规划包、orca.yaml、已审查通过的任务
   ├─ lowcode-T01         任务分支，从集成分支拉出（Orca 可能加账号前缀，如 ydds123/lowcode-T01）
   ├─ lowcode-T02
   └─ …
```

- 任务分支只由该任务的 worker 提交；合并只在 Claude 审查通过后进行，用 `--no-ff --no-edit`。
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
协调者（Orca 编排，或用户手动）为每个任务建工作区 lowcode-Txx，派发 WORKER.md 流程
        │
        ▼
各 worker 并行：实现 → verify --full → 浏览器走查 + 截图 → 报告 → 推送 → worker_done
        │
        ▼
Claude 拉取各任务分支审查 ──┬─ 通过 → 合并到集成分支 → 下一波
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
