# R1-C 报告（UX 走查）

分支：`ydds123/lowcode-R1C`（base `1c16b031` = origin/feat/lowcode-engine）
任务：只读 UX 走查，产出 `research/ux-audit.md` + `research/form-designer-layout.md`，不改代码。

## 完成情况

| 要求 | 结论 | 证据 |
|---|---|---|
| 第 2 节 9 个走查范围逐页实际操作 | ✅ 全部覆盖 | 见下「界面验收」，每项有截图与实测数据 |
| 第 3 节 产出一：`research/ux-audit.md` | ✅ | 122 条问题（Blocking 7 / Should fix 69 / Nit 46），按 8 个页面分组 + 跨页一致性；每条含级别、现象、依据、建议、`文件:行` |
| 第 3 节 截图放 `research/ux-audit/` | ✅ 16 张 PNG | `ux-audit/01-console.png` … `16-app-home.png` |
| 第 4 节 产出二：`research/form-designer-layout.md` | ✅ | 现状实测（1440/1280 宽度与控件尺寸）、目标与约束、3 个方向比较、推荐方案 ASCII 线框（1440/1280）、改动清单 12 项 + 验收口径 |
| 第 1 节 只用 `ai-for-ui` skill，报告附 skill 版本 | ✅ | 仓库 `E:\claude-code\项目开发\agent-skills` @ `8837d4a`；读了 `emil-ask-emil`、`emil-ui-review`(SKILL+STANDARDS)、`emil-prep-for-prod`(SKILL + accessibility/forms/stability-and-states/motion/content-and-leftovers)、`emil-ui-polish`、`emil-forms-and-inputs`、`emil-interaction-details`(含 4 个细则)、`emil-surfaces`、`emil-typography`(含 3 个细则)、`emil-touch-and-accessibility`、`emil-mobile-native`、`emil-unslop-design`、`emil-prototype`(含 CONTROLS/MIX/PICKER) |
| 不改代码 | ✅ | `git status` 只有 `docs/lowcode-engine-demo/research/` 与 `reports/R1C.md` |
| 收尾 `npx antd lint src/pages/lowcode-engine --format json` | ✅ 0 项 | `{"issues":[],"summary":{"total":0,"deprecated":0,"a11y":0,"usage":0,"performance":0}}` |
| 只需 `verify.mjs`（不带 `--full`） | ✅ 退出码 0 | 见下 |

### 用到的 skill 与提交号

- 仓库：`https://github.com/ydds123/agent-skills`（私有），本机既有克隆 `E:\claude-code\项目开发\agent-skills`
- 提交：`8837d4a`（`8837d4aee34823663f148b013d442b112fc1064e`）
- 只用 `skills/ai-for-ui/`，按 `emil-ask-emil` 路由取 12 个 skill；`emil-prep-for-prod` 跳过 `marketing.md`、`performance.md`、`mobile.md`（后台无营销/SEO lane），未读同目录 `theming.md`、`baseline.md`（与本轮维度无关，已在摘要中标注）。
- 原文定位方法：先由只读子任务把 12 个 skill 压缩成可引用规则清单（含小节名/编号），报告里的「依据」按 `emil-xxx ·『小节名』/ 第 N 条` 引用。

## 自动验收

本任务不改代码、不新增测试，无自动验收条目。仓库既有测试用于确认未被改坏：

```
✅ TypeScript（本模块错误 0 个）
✅ Biome lint
✅ Jest 单元测试
Test Suites: 57 passed, 57 total
Tests:       367 passed, 367 total

================ 汇总 ================
✅ TypeScript（本模块错误 0 个）
✅ Biome lint
✅ Jest 单元测试

全部通过
```

命令：`node scripts/lowcode/verify.mjs`，退出码 `0`。

## 界面验收（9 个范围）

开发服务器：`node scripts/lowcode/dev.mjs`（webpack），端口 `8002`；admin / ant.design 登录；演示数据已用演示面板「重置演示数据」重置。走查中为验证发布流程把 L1 发布到 V3、并把菜单名改为「巡检点台账X」，未提交任何数据改动（都在浏览器 localStorage）。

| # | 范围 | 结论 | 证据（看到/测到的内容） |
|---|---|---|---|
| 1 | 控制台（树表、筛选、新增/编辑入口、版本说明弹窗） | ⚠️ | 树表 20 行、缩进与展开正常；搜索无结果显示"没有匹配的菜单，请调整条件或重置"；注入「读取控制台树」失败后只显示"菜单加载失败 + 重新加载菜单"，**无失败原因**；版本说明弹窗 760px、时间到秒、Esc 可关但焦点回 `BODY`；1280 下表格内部横向滚动。截图 `01-console.png`、`02-console-empty.png`、`03-console-load-failed.png` |
| 2 | 工作台外框（页签、保存草稿、发布、离开提示、问题清单） | ⚠️ | 页头「保存草稿」与「发 布」间距 8px、发布为主按钮；三页签常驻不丢状态；离开提示为"离开工作台 / 配置尚未保存…"三按钮（继续编辑/保存草稿/放弃本次未保存改动）；点「发 布」先出现前置保存，发布确认框 560px、版本说明 0/200。截图 `04-leave-confirm.png`、`07-publish-confirm.png` |
| 3 | 菜单配置页签 | ⚠️ | 4 个分区（配置方式/支持端/基础信息/菜单配置），左说明列 33%；输入框无 `<label>`/`<form>`（全页 `.ant-form`=0、`label`=0、input 无 id）；建表必填用 Tag 标、必填用红星，信号不统一。截图 `04-leave-confirm.png` 背景与 `05` 同源 |
| 4 | **表单与字段配置**（组件库、画布、属性面板、拖放、各类属性弹窗、桌面预览） | ❌ | 三栏 240/512/320（1440）与 240/**352**/320（1280）；1280 下字段单元格 136.5px、文本输入框 60px（1440 为 224/147）；组件库点击与 Enter 均不新增字段（5→5，实测）；属性面板内容 947px/可视 590px，切换字段后 `scrollTop=357` 残留；面板头部显示 `ID: fld-l1-xxx`；900px 表头弹窗；拖拽为唯一添加入口。截图 `05-form-designer-1440.png`、`06-form-designer-1280.png` |
| 5 | 页面与列表配置（预览、分类树、列表设置抽屉、添加字段、批量配置） | ⚠️ | 左栏 260（与表单设计器 240 不一致）、右区 828（1440）/653（1280）；「筛选查询」与「列表数据」两卡预览，预览里的「查询/新增/表单批量操作」是可点按钮但无 `onClick`；筛选预览固定 4 列（`Col span=6`）。截图 `08-list-config-1440.png`、`09-list-config-1280.png` |
| 6 | 发布确认框 | ✅ | 560px；标题「发布确认」、当前正式版本 V2、拟发布版本 V3、版本说明（0/200）、确认文案「确认将『…』发布为 V3？发布成功后，各启用端将使用该版本。」、按钮取消/确认发布；确认后 toast「已发布 V3」。截图 `07-publish-confirm.png` |
| 7 | Web 台账（分类侧栏、查询区、列表、新增/编辑抽屉、批量）、记录详情、明细抽屉 | ⚠️ | 分类侧栏按钮含计数（全部 25、生产区域 0、LNG 罐区 5…）；查询区 5 个条件在 1440 已排 2 行，查询/重置在第二行中间、右侧留白约 180px；行操作 查看/编辑/删除 均为文字按钮，删除有确认（"删除后，本记录及其明细将退出业务查询"）；新增抽屉 800px、无 `<label>`（0 个）、标题「新增巡检点台账X」、Esc 直接关闭；详情页标题「巡检点台账X详情」、字段标签与值同字号同色；明细抽屉见代码审计（R-23 Blocking：加载失败仍可新增行）。截图 `10-web-ledger.png`、`11-record-form-drawer.png`、`12-record-detail.png` |
| 8 | 重复清理页、角色授权页、演示面板 | ⚠️ | 重复清理：1 组 2 条重复（"3号罐区东侧巡检点"），底部「永久删除」；角色授权：树 672px/25 节点，首屏内找不到保存按钮；演示面板：420px 抽屉，身份/失败注入/模拟他人操作/数据四段，失败注入 4 个控件无标签，重置数据有一句确认文案（实测确认框）。截图 `13-dedupe.png`、`14-roles.png`、`15-demo-panel.png` |
| 9 | APP 模拟器（首页、卡片、筛选抽屉、表单、详情、批量）、移动端预览页 | ⚠️ | 手机外框 390×707，首页显示「台账巡检 / 巡检点台账X」；APP 内可点控件多为 24–32px；筛选抽屉默认 portal 到 body（代码审计 A-02）；表单校验失败无可见反馈（A-01 Blocking）；键盘无法选中卡片。截图 `16-app-home.png` |

### 走查中做过的关键操作与状态

- 演示面板：打开/关闭（Esc，焦点回悬浮球）、注入「读取控制台树/失败/仅一次」→ 控制台失败态 →「重新加载菜单」恢复。
- 控制台：搜索无结果空态、版本说明弹窗 Esc、行内「编辑」跳工作台。
- 工作台：改菜单名 → 切页签（无提示）→ 点返回（出现离开确认，选「继续编辑」）→ 保存草稿（toast「草稿已保存」）→ 发布（toast「已发布 V3」）。
- 表单设计器：1440/1280 实测、点击组件库条目（无变化）、聚焦后 Enter（无变化）、选中「所属区域」读属性面板、滚到底后切「备注」（滚动位置未复位）。
- Web 台账：删除确认（取消）、新增抽屉（Esc 关闭）、记录详情、分页 25 行。
- 重复清理/角色授权/APP/移动端预览：打开首屏并测量。

## 环境问题与处理（不影响结论）

- 本机 `node_modules` 带 Low integrity 标签，`esbuild.exe` 无法写入 `node_modules\.cache\mfsu`，开发服务器报 503 个 "Failed to create output directory" 后退出。处理：把 `node_modules\.cache\mfsu` 改为指向 `.temp\mfsu-cache` 的目录联接（`mklink /J`），开发服务器正常编译。**这是环境 workaround，不在仓库里留下任何改动**（`.temp/` 已 gitignore）。
- DSH 沙箱内 `npx jest` 会因 piped `spawn EPERM` 无法解析 umi 配置；校验与 `antd lint` 在完全访问下执行（已在上文贴原始输出）。
- 本执行的模型无图像输入能力：截图已按规格保存供人工复核，视觉判断改用 DOM 度量（`getBoundingClientRect`、`scrollWidth/clientWidth`、`getComputedStyle`）与源码核算；纯观感项（配色、阴影美感、对比度）未报。

## 与规格的偏差

1. 报告里对每页给了「Blocking / Should fix / Nit」计数，而不是只列问题；方便 Claude 排修复优先级。
2. 规格说「截图放 `research/ux-audit/`」，截图未同时复制到 `reports/R1C/`（REPORTS 模板只说「📸 条目附截图文件名」，而本任务没有 📸 条目）。
3. 表单设计器做了两轮实测（1440/1280），其它页以 1440 为主、1280 抽查（控制台、列表配置）。

## PRD 之外自拟的文案

无（本任务不写界面文案）。报告中的建议文案（如「新增巡检点台账记录」「共 N 项」）都标在建议改法里，未实现。

## 待 Claude 确认

1. **1280 是否在支持范围内**：如果只保证 1440+，F-01/L-01/R-03 的优先级可降；如果要投影演示，表单设计器 352px 画布需要 R1-A 或新任务修。
2. **W-01/W-02（冲突 Esc 丢输入、无 beforeunload）**：属于"框架层"改动，是否放到本轮修复还是单开任务。
3. **键盘/读屏改造范围**：F-05/F-06/F-30/F-31、W-12/W-13、R-01/R-04/R-09/R-10/R-15、A-04 是一组模式问题，建议抽 `Field`/`IconAction` 原语一次修，是否批准新增共享组件（会动 `shared/` 与 `workbench/menu/`）。
4. **属性面板"即时生效 + 无撤销"**是否符合 PRD 统一保存模型；若要加"本字段重置"，需要 Claude 明确字段级回滚的语义（回到上次保存 vs 回到默认值）。
5. **发布校验失败是否允许关闭弹窗**（W-06）与 **版本说明精度到秒/到分**（C-11）：需要产品口径。
6. **演示外壳遮挡**（D-15）：演示用 Tag 常驻右下角，是否接受为演示特性。
7. **`research/ux-audit.md` 的问题数量口径**：按"用户可感知问题"合并了同源项（如 F-07/F-08/F-09 都属拖放反馈，但分列）；如需按修复工单合并，我可以再出一版按"改法"聚合的清单（本轮未做）。

## 提交列表

- `docs(lowcode): R1-C UX 走查报告与表单设计器布局方案（R1C）`
  - `docs/lowcode-engine-demo/research/ux-audit.md`
  - `docs/lowcode-engine-demo/research/ux-audit/*.png`（16 张）
  - `docs/lowcode-engine-demo/research/form-designer-layout.md`
  - `docs/lowcode-engine-demo/reports/R1C.md`

## 参考的现有代码

未参考。本轮是表现层/框架层走查，`E:\HSE` 现有系统只用于业务规则细节，与布局/键盘/三态问题无关；未读取、未引用。
