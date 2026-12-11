# R1B 报告

分支：`ydds123/lowcode-R1B`
任务：`docs/lowcode-engine-demo/tasks/R1B-票据配置选择器属性调研.md`（只读调研，不改代码）
交付：`docs/lowcode-engine-demo/research/selector-props-existing.md`

## 完成情况

逐条对应规格第 2 节「要产出什么」的 6 项：

| # | 要求 | 结论 | 证据 |
|---|---|---|---|
| 1 | **入口与文件**：票据配置里配置选择器的页面在哪个项目、哪些文件，高级属性面板是哪个组件 | ✅ | 调研文档第 1 节。前端 `E:\HSE\welleyao-hse-web`，页面 `src/views/jobslipthree/jobTicketConfig/index.vue`（作业安全 → 业务配置 → 票据配置）；页签为**基础配置 / 表单设计 / 流程设计 / （业务规则）**，选择器在「**表单设计**」页签 →「新建字段」→ 字段类型选「选择器」；属性面板 = `components/create/index.vue`（通用属性 + 高级设置两段）。另有只读的 `components/details/index.vue`、自定义表格列 `components/new/column.vue`（不在范围）、运行时控件 `components/renderTable/renderSelect.ts` |
| 2 | **属性清单**（一行一个属性，按界面顺序，基础与高级分两张表；写清选项来源类型、单选/多选与数量上限、层级、全选、默认值引用与联动） | ✅ | 调研文档 2.1（10 项基础属性）、2.2（12 项高级属性）、2.3（`sys_option_source` 全量 17 种 + 逐项回答单选/多选、数量上限=无、层级=仅来源 8、全选=无、默认值引用/逻辑表单=有）、2.4（自定义表格列面板的差异） |
| 3 | **与台账配置中心的关系**：`sys_ledger_field_*` 里的选择器高级属性与票据配置是否同一套代码、有哪些不同 | ✅ | 调研文档第 3 节。结论：**不是同一套代码**，是照票据配置交互重建（`field-dialog.vue:4-9` 自述「参考票据配置表单设计逻辑重建」）；逐项列出 5 处相同、11 处不同（选项来源 17→2、无默认选项/证书范围/自行添加/备注/默认值引用、逻辑表单从独立表改为 JSON 列、多选值从逗号串改为数组等） |
| 4 | **运行时行为**：默认值何时带入、联动如何触发、改选是否清空，只写代码能确认的 | ✅ | 调研文档第 4 节。含多选存逗号串、默认选项回填、默认值引用「无条件覆盖」与「追加子票时仅在目标为空才带入」的差别、逻辑表单「多规则或关系 / 多选需全部命中 / 隐藏时清空并按默认选项回填」、切换来源与选择方式的清空范围、备注与其它选项互斥 |
| 5 | **截图**（可选）：代码里能找到的界面原型或静态资源截图，附路径 | ⚠️ 部分 | 现有系统前端仓库**没有**票据配置的静态截图（`public/`、`src/assets/` 只有操作手册的 `/manual/image*.png`，且手册 10.4.1 该节无图）。调研文档第 5 节给出 2 条 PRD 原型图路径（`选择器-选项来源.png`、`选择器-条件默认.png`）作为参考；**本会话模型不支持读图**，未核对图片像素内容，已在文档中写明 |
| 6 | **不确定项**：代码里看不出来、需要问人的点 | ✅ | 调研文档第 6 节，共 7 条：1～7 号选项来源字典行不在仓库 SQL、`is_allowed_add` 运行端未读取、默认值引用只对 `jobTypeId=2` 的硬编码原因、`defaultOption`/`selectWay` 前端校验键名不匹配是否有后端兜底、台账配置中心是否有后续阶段、来源 8 禁用多选的业务原因、数据字典是否支持层级 |

### 自动验收

不适用：规格第 3 节明确「本任务不改任何代码：第 3、4 节的实现和校验步骤跳过，只需要 `node scripts/lowcode/verify.mjs`（不带 `--full`）确认仓库未被改坏」。因此没有新增 Jest 测试，也没有可对应的「自动验收」条目。

### 界面验收

不适用：规格没有「界面验收」条目，且要求「不需要运行现有系统」。只做了只读能力检查：`E:\HSE` 可正常列目录与读文件（`welleyao-hse-web`、`welleyao-hse-plus`、两个 `codex-ledger-platform-stage1-v2` worktree 均可读），全程未修改、未运行 `E:\HSE` 下任何项目。

## 校验

`node scripts/lowcode/verify.mjs`（未带 `--full`），放宽沙箱后的原文输出：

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

> 说明：在默认的 workspace-write 沙箱下该脚本会**假失败**——`verify.mjs` 用 `spawnSync` 捕获 `npx` 子进程的 stdio，被沙箱以 `EPERM` 拒绝，子进程输出为空导致 Biome / Jest 被判定为 ❌（TypeScript 因为解析空输出变成「0 个错误」而显示 ✅）。这不是仓库问题：直接单跑 `npx biome lint src/pages/lowcode-engine` 退出码 0（3 条 warning），单跑 `npx jest` 才报 `spawn EPERM`（esbuild 起服务）。已用 `danger-full-access` 提权跑一次真实校验，结果如上。

`npx antd lint src/pages/lowcode-engine --format json`（AGENTS.md 收尾要求）：

```json
{
  "issues": [],
  "summary": {
    "total": 0,
    "deprecated": 0,
    "a11y": 0,
    "usage": 0,
    "performance": 0
  }
}
```

本任务未改动 `src/pages/lowcode-engine` 下任何文件，因此 lint 结果与 HEAD 一致（无 deprecated、无 a11y/usage/performance 问题）。

## 与规格的偏差

1. **新建了 `docs/lowcode-engine-demo/research/` 目录**。`src/pages/lowcode-engine/AGENTS.md` 只允许改任务规格「交付物」列出的文件与 `reports/Txx.md`、`reports/Txx/`；本任务规格第 2 节明确要求产出 `docs/lowcode-engine-demo/research/selector-props-existing.md`，按「任务规格 > 通用约定」处理，未顺手改动 `docs/` 下其他文件。
2. **校验工具的运行方式**：规格写「只需要 `node scripts/lowcode/verify.mjs`」；因沙箱管道限制必须提权才能拿到真实结果，已在上面说明，并补充了单跑 biome 的旁证。未修改 `scripts/` 下任何文件。
3. **代码位置用主工作树路径**：台账配置中心（`sys_ledger_field_*`）不在 `welleyao-hse-web` / `welleyao-hse-plus` 的主工作树里，只存在于 `.worktrees/codex-ledger-platform-stage1-v2`，文档已在「路径基准」表里单独标注 `weble:` / `plusle:` 前缀。
4. **老版「作业票二」页面只做结构比对**：`jobsliptwo/jobconfiguration/components/{create,new,details}` 与 `jobslipthree/jobTicketConfig` 的同名文件结构基本一致（行数 2509 vs 2855 等），但当前在用 jobslipthree 这一套（旧页反向 import 了它），因此属性表只逐行核对 jobslipthree 版本，旧版仅在文档里注明差异与引用关系。

## PRD 之外自拟的文案

不适用：本任务未改代码、未新增界面文案。

## 参考的现有代码

按 `AGENTS.md`「参考现有系统代码」一节，只读查阅 `E:\HSE` 下 `welleyao-hse` 开头的项目。全部路径见调研文档末尾附录，摘其要点：

| 文件 | 借鉴/记录了什麼 |
|---|---|
| `welleyao-hse-web/src/views/jobslipthree/jobTicketConfig/index.vue` | 票据配置页面骨架（票据类型树 + 「表单设计」页签），页签头部三个按钮与 `CurrentValue`（`jobTypeId`）来源；`showTabs` 的页签文字；`setModalVisible` 调用点 |
| `.../jobTicketConfig/components/create/index.vue` | **核心**：选择器高级属性面板的全部界面文字、控件、默认值、`v-if` 显示条件、校验规则、`handleSourceChange` 重置逻辑、保存分支 |
| `.../jobTicketConfig/components/create/LogicFormConfigDialog.vue` | 「逻辑表单」弹窗的规则结构与 4 条校验文案 |
| `.../jobTicketConfig/components/new/index.vue`、`new/column.vue` | 自定义表格「表头配置」列面板；字段类型候选 `['2','4','5','6','7','8']`、「是否支持备注」及其重置 |
| `.../jobTicketConfig/components/details/index.vue` | 只读字段详情面板，确认与编辑态同构 |
| `.../jobTicketConfig/components/renderTable/renderSelect.ts` | **核心**：17 种来源到运行控件的映射、多选逗号串、备注互斥、`isEdit` 只读 |
| `.../jobslipthree/composables/useLogicForm.ts` | 逻辑表单运行期算法（或关系、多选全命中、隐藏时清空并按默认选项回填） |
| `.../jobslipthree/worktmanagement/components/create/index.vue` | 默认选项回填、默认值引用写入（`changeselect` 一族）、追加子票时的「仅目标为空才带入」 |
| `welleyao-hse-web/src/components/renderDataSelect/index.vue` | 远程分页选择器（多选内外数组/逗号串转换、回填、搜索） |
| `.../components/SubAreaTreeSelect/index.vue` | 区域来源的树形弹窗 + 地图，确认来源 8 不是下拉 |
| `welleyao-hse-web/src/api/hazardrectification/hdmangeconfig/index.ts` | 字段/高级配置/逻辑表单的全部接口地址，用于说明配置端数据从哪来 |
| `welleyao-hse-plus/.../enums/OptionSource.java` | 17 种选项来源的权威编码与描述 |
| `.../dto/SysFieldAdvancedConfigDTO.java`、`.../domain/SysFieldAdvancedConfig.java` | 高级属性落库字段（`option_source`/`select_way`/`default_option`/`reference_field_id`/`is_allowed_add`/`is_note_supported`/`is_logic_table`…） |
| `.../domain/SysCustomFieldConfig.java`、`SysCustomOptionContent.java`、`SysDataDictOptionContent.java`、`SysPersonnelOptionContent.java`、`SysDepartmentOptionContent.java`、`SysFieldAdvancedConfigCer.java`、`SysCustomFieldShowConfig.java` | 各选项来源与证书范围、逻辑表单的存储表结构 |
| `welleyao-hse-plus/script/sql/upsql/5.3.7_5.3.8UP/5.3.7_5.3.8.sql`、`5.3.31_5.3.4UP/5.3.31_5.3.4.sql` | 「票据配置」菜单行；`sys_option_source` 8～17、`sys_field_type` 8～9 的字典行（1～7 不在仓库内） |
| `welleyao-hse-web/.worktrees/codex-ledger-platform-stage1-v2/src/views/ledger/config/components/field-dialog.vue` | 台账配置中心的字段设计弹窗，确认是「重建」而非复用：选项来源仅 2 种、无默认选项/证书范围/默认值引用，逻辑表单改存 `logic_rule_json` |
| `.../src/views/ledger/runtime/index.vue`、`shared/components/ledger-select-control.vue`、`src/utils/ledger/{designer,runtime}.ts` | 台账配置中心运行端多选用数组、候选只解析来源 1/2、逻辑显隐角标 |
| `welleyao-hse-plus/.worktrees/codex-ledger-platform-stage1-v2/.../domain/SysLedgerFieldAdvancedConfig.java`、`SysLedgerFieldOption.java` | `sys_ledger_field_advanced_config` / `sys_ledger_field_option` 列结构，用于与票据配置逐列对比 |

未参考、也未运行现有系统的其他模块；未从 `E:\HSE` 复制任何依赖、配置或接口地址。

## 待 Claude 确认

1. **调研范围已按用户口径确定**：是「票据配置 →「表单设计」→「新建字段」→ 选择器」的高级属性，**不是** `sys_option_source` 里的某个取值。调研文档开头已写明范围，第 2.3 节列出的 17 种来源就是这个选择器的「选项来源」全量。
2. **不确定项 1～7**（调研文档第 6 节）里有 3 条会直接影响差异判定，建议先向研发确认：1～7 号来源的界面文案（字典行不在仓库 SQL 内）、`is_allowed_add` 在运行端是否真的失效、「默认值引用」为什么只出现在 `jobTypeId=2` 的票据类型。
3. 规格第 3 节要求「不和 PRD 做对比」；如果 Claude 需要我把 17 种来源 / 12 项高级属性整理成「现有 vs PRD」对照表，可作为 R1-B 的后续小任务，但不在本次范围内。

## 提交列表

- `69512e8f` `docs(lowcode): 票据配置选择器高级属性调研（R1B）` —— 新增 `docs/lowcode-engine-demo/research/selector-props-existing.md`
- `9aa05c06` `docs(lowcode): 补 R1B 报告（R1B）` —— 新增 `docs/lowcode-engine-demo/reports/R1B.md`
- `docs(lowcode): 澄清调研范围为表单设计里的选择器（R1B）` —— 本次修正（提交号见 `git log -1`）

## 澄清与修正（用户 2026-12-10 追加）

用户补充：「我说的是**票据配置-表单设计里的选择器**，不是票据配置选择器。」

- **内容本身不需要重做**：调研的正是「票据配置 → 表单设计 → 新建字段 → 字段类型=选择器」的「通用属性 / 高级设置」面板（`jobTicketConfig/components/create/index.vue`），以及它在业务表单里的运行行为（`renderTable/renderSelect.ts`、`useLogicForm.ts`）。
- **修正了两处表述问题**：
  1. 页签名写错了。代码里 `showTabs`（`index.vue:701-709`）的页签是「基础配置 / **表单设计** / 流程设计 /（业务规则）」，之前误写成「表单配置」；已全部改为「表单设计」，并补上 `showTabs` 的行号依据。
  2. 之前把「票据配置选择器」当成一个待解释的外部名词，反而模糊了范围。现在调研文档开头加了「调研范围」块，明确本文对象就是表单设计里的选择器；并明确「`sys_option_source` 里没有『票据配置选择器』这个取值，也不存在『引用其他选择器』的来源类型」——选项来源就是 17 种业务数据源，字段间联动由「默认值引用」和「逻辑表单」承担。
- **仍然有效、也是本次调研最关键的结论**（未受澄清影响）：
  - 选项来源 17 种，下拉单选；
  - 单选/多选由字段的「选择方式」决定，来源 8「区域」禁用多选；
  - **多选无数量上限**（`limit_number` 只服务附件）、**无全选**；只有来源 8 是树形层级；
  - 「默认选项」「默认值引用」「逻辑表单」三套联动；默认值引用会**无条件覆盖**目标字段已有值；
  - 台账配置中心是**照这套交互重建的独立实现**（选项来源只剩 2 种、无上述联动，逻辑表单改存 `logic_rule_json`）。
- **校验**：仅改 `docs/` 下两个 Markdown，`node scripts/lowcode/verify.mjs` 结果不变（TS ✅ / Biome ✅ / Jest 57 suites、367 tests ✅），`npx antd lint` 仍为 0 问题。
