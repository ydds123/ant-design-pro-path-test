# FX4 报告

分支：`ydds123/lowcode-FX4`

## 完成情况（逐条对应验收清单：✅ / ⚠️ 部分 / ❌ 未做 + 一句证据）

### 自动验收

1. ✅ **v2 夹具**：`engine/__tests__/fixtures/state-v2.json` 由提交 `8ab64745` 的 `engine/seed.ts` 执行 `createSeedState()` 生成（一次性脚本放在 `.temp`，未提交），再手工加入用户自建的「隐患治理」台账（id `ledger-1`、编码 `LDG0004`、3 条记录 id `10026`/`10027`/`10028`、Web/APP 菜单 `w-ledger-LDG0004`/`a-ledger-LDG0004`、5 个按钮、角色授权），并修改 L1 记录 `10001`（名称、备注、更新时间、rev）。测试 `migrations.test.ts` ›「v2 夹具含用户自建隐患治理（LDG0004，3 条记录）与 L1 改动」断言夹具结构与冲突记录 id。
2. ✅ **迁移保留用户数据与补齐 L4**：`migrations.test.ts` ›「迁移后保留用户台账、3 条记录与 L1 改动，快照只补 workflow、sys 只补流程字段」验证用户台账快照（除新增 `workflow`）、3 条记录的 values/旧 sys 字段、L1 改动逐字段一致且新 sys 字段为 `null`；›「L4 已补入且重新编号：编码非 LDG0004，按钮标识、角色授权、记录与实例引用一致」验证 L4 编码重编号为 `LDG0005`、tableName `ldg_ldg0005`、16 个按钮 permKey 与平台按钮/角色授权一致、记录 id 无冲突且实例/任务/审批记录引用闭环；›「种子的隐患治理包没有补入（用户已有同名台账），记录总数为 34」验证未补入 L5；›「loadState 迁移 v2 夹具：备份原始数据，张三能打开 L4 的 Web 列表」验证 `ledgerService.getRuntimeMeta('LDG0005','web')` 成功且列表总数 6。
3. ✅ **ensureDemoBundles 幂等**：`migrations.test.ts` ›「对迁移结果再执行 ensureDemoBundles，结果不变」比较执行前后 `JSON.stringify` 一致。
4. ✅ **v1 / 无版本号 / JSON 损坏**：`schemaMigration.test.ts` ›「schemaVersion 为 1 时先备份再用最新种子重置，并提示」›「缺少版本号或 JSON 损坏时 migrateState 返回 null，loadState 备份后重置」验证 `migrateState` 返回 `null`、`loadState` 写入 `lowcode-demo:v1:backup` 并按种子重置且提示原文；`migrations.test.ts` 也覆盖 `migrateState({foo:1})`、畸形 v2、损坏字符串返回 `null`。
5. ⚠️ **部分：全新种子 L5 与 autoSync 幂等**：`seedHazard.test.ts` ›「L5 台账与菜单…」›「L5 有 200 条确定性的记录，名称为 4 组重复（每组 50 条）」›「L5 配置与 autoSyncHazard 同步后的最终状态一致」›「L4 的 APP 图标改为 ToolOutlined，且在 APP 图标库里」全部通过；›「跑一遍同步逻辑不产生新草稿、新版本或额外记录」验证 `autoSyncHazard()` 不产生新草稿/新版本、L5 记录仍 200 条且内容（除 id）一致。差异：`autoSyncHazard` 的 `ready` 分支会调用 `seedHazardDemoRecords(ledgerId, 200, { reset: true })`，按新序列重建 200 条记录（id 前移、`sequences.recordId` 前移），内容与既有记录一致；因不改 `autoSyncHazard.ts` 同步规则，详见「与规格的偏差」「待 Claude 确认」1。
6. ✅ **importStateText**：`migrations.test.ts` ›「exportStateText、readBackupText 与 importStateText」验证导出可解析、备份文本存在、导入 v2 夹具后迁移为 v3 并保留用户台账与补入 L4，导入非演示数据（`{"foo":1}`、`not json`）抛出「文件不是可识别的演示数据」。

### 界面验收（📸）

1. ✅ **v2 夹具刷新升级**：在开发服务器（`node scripts/lowcode/dev.mjs`，端口 8000）用 `localStorage.setItem('lowcode-demo:v1', <v2 夹具>)` 后打开 `/lowcode-engine/console`，页面顶部出现 info 提示「演示数据已升级到最新结构，原有台账和记录已保留」；随后 localStorage 台账为 `L1:LDG0001:巡检点台账`、`L2`、`L3`、`ledger-1:LDG0004:隐患治理`、`L4:LDG0005:设备检修申请`（无 L5），并有 `lowcode-demo:v1:backup`；左侧菜单同时有「设备管理 / 设备检修申请」「隐患排查治理 / 隐患治理」；打开 `/lowcode-engine/ledger/LDG0004` 列表显示「共 3 条」（3 条用户记录）。截图：`reports/FX4/01-升级提示.png`、`reports/FX4/01-迁移后用户版隐患治理列表3条.png`。
2. ✅ **演示面板导出 / 导入 / 导出备份**：打开演示面板「数据」区可见「导出演示数据」「导入演示数据」「导出备份」三个按钮（截图 `reports/FX4/02-演示面板导出导入备份按钮.png`）；点击导出产生下载 `lowcode-demo-20261215-1821.json`，点击导出备份产生 `lowcode-demo-backup-20261215-1821.json`；选择含修改后记录名的文件导入时弹确认框原文「将用文件中的数据替换当前演示数据，当前数据不会保留。建议先导出。」（截图 `reports/FX4/02-导入确认框.png`）；确认后页面刷新，`/lowcode-engine/ledger/LDG0004` 列表出现「导入后的隐患（来自文件）」（截图 `reports/FX4/02-导入后页面数据变化.png`）。
3. ✅ **重置演示数据、L5 200 条、L4 保存草稿**：重置确认框后果清单显示「全部台账（含你自建的台账）、草稿与正式版本」「全部业务记录与明细」「失败注入规则与一次性规则的触发痕迹」「当前演示身份恢复为初始配置人员」「建议先「导出演示数据」留底」（截图 `reports/FX4/03-重置确认框后果清单.png`）；确认后 localStorage 为最新种子（L1~L5，L5 200 条记录），左侧「隐患排查治理 / 隐患治理」可进入，`/lowcode-engine/ledger/LDG0005` 显示分类计数与「共 200 条」（截图 `reports/FX4/03-重置后L5隐患治理200条.png`）；打开 `/lowcode-engine/workbench?mode=edit&ledgerId=L4&tab=menu`，APP 图标显示「工具（移动端）」，点「保存草稿」提示「草稿已保存」，草稿 `menu.appIcon` 为 `ToolOutlined`、无图标校验错误（截图 `reports/FX4/03-L4保存草稿成功.png`）。
4. ✅ **verify --full / antd lint / 控制台**：`node scripts/lowcode/verify.mjs --full` 退出码 0（见下）；`npx antd lint src/pages/lowcode-engine --format json` 改动/新建文件无 deprecated（3 条存量 warning 均在未改动文件）；走查期间控制台无运行时异常（仅有仓库既有的 `[React Intl] Missing message: menu.*` fallback 日志，新标签页 `orca console` 无条目）。

## 自动验收（对应的测试文件与用例名）

- `engine/__tests__/migrations.test.ts`（新增，8 个用例）：
  - 「v2 夹具含用户自建隐患治理（LDG0004，3 条记录）与 L1 改动」
  - 「迁移后保留用户台账、3 条记录与 L1 改动，快照只补 workflow、sys 只补流程字段」
  - 「L4 已补入且重新编号：编码非 LDG0004，按钮标识、角色授权、记录与实例引用一致」
  - 「种子的隐患治理包没有补入（用户已有同名台账），记录总数为 34」
  - 「v2→v3 为已有台账补流程按钮三项（按 op 判断，缺哪项补哪项）」
  - 「对迁移结果再执行 ensureDemoBundles，结果不变」
  - 「loadState 迁移 v2 夹具：备份原始数据，张三能打开 L4 的 Web 列表」
  - 「exportStateText、readBackupText 与 importStateText」
- `engine/__tests__/seedHazard.test.ts`（新增，5 个用例）：
  - 「L5 台账与菜单：LDG0005、挂在 w-hazard / a-hazard 下、AlertOutlined、V1 且不启用审批」
  - 「L5 有 200 条确定性的记录，名称为 4 组重复（每组 50 条）」
  - 「L5 配置与 autoSyncHazard 同步后的最终状态一致」
  - 「L4 的 APP 图标改为 ToolOutlined，且在 APP 图标库里」
  - 「跑一遍同步逻辑不产生新草稿、新版本或额外记录」
- `engine/__tests__/schemaMigration.test.ts`（改写，4 个用例）：
  - 「schemaVersion 为 3 时沿用本地已存数据，不写备份、不提示」
  - 「schemaVersion 为 2 时迁移保留台账并写备份，提示已升级」
  - 「schemaVersion 为 1 时先备份再用最新种子重置，并提示」
  - 「缺少版本号或 JSON 损坏时 migrateState 返回 null，loadState 备份后重置」
- 因种子新增 L5 / 编码与记录 ID 顺延同步更新的既有断言：`engine/__tests__/seed.test.ts`（5 台账/231 记录）、`engine/__tests__/runtimeFaults.test.ts`（10032→10232）、`engine/rules/__tests__/runtimeSave.test.ts`（10032→10232）、`engine/rules/__tests__/workbench-service.test.ts`（4→5 台账、LDG0005→LDG0006、lc_ldg0005→lc_ldg0006）、`engine/rules/__tests__/workflow.test.ts`（sequences.ledgerCode 4→5）、`shell/__tests__/layoutMenu.test.ts`（张三菜单增加「隐患排查治理 / 隐患治理」）。

## verify --full 汇总输出（原文粘贴）

命令：`node scripts/lowcode/verify.mjs --full`（退出码 0）。

```text
✅ TypeScript（本模块错误 0 个）

✅ Biome lint

✅ Jest 单元测试
Test Suites: 82 passed, 82 total
Tests:       632 passed, 632 total

✅ 生产构建（max build）

================ 汇总 ================
✅ TypeScript（本模块错误 0 个）
✅ Biome lint
✅ Jest 单元测试
✅ 生产构建（max build）

全部通过
```

## antd lint 摘要

命令：`npx antd lint src/pages/lowcode-engine --format json`（退出码 0）。

```json
{
  "summary": { "total": 3, "deprecated": 3, "a11y": 0, "usage": 0, "performance": 0 }
}
```

3 条 deprecated 均为既有未改动文件的存量 warning：`shell/LowcodeWrapper.tsx:59`（Spin `tip`）、`workbench/form-designer/properties/ConditionalDefaultsEditor.tsx:561`（Alert `message`）、`workbench/form-designer/properties/index.tsx:186`（Collapse `expandIconPosition`）。本任务改动/新建文件（`engine/migrations.ts`、`engine/seedHazard.ts`、`engine/seed.ts`、`engine/store.ts`、`engine/service/hazardSeed.ts`、`shell/DemoPanel.tsx`）无 deprecated 项。

## 与规格的偏差（做了什么不同的决定、原因）

1. **纯生成函数放在 `engine/seedHazard.ts`，由 `engine/service/hazardSeed.ts` 复用**：若 `seed.ts` 直接 import `hazardSeed.ts`，会形成 `store → seed → hazardSeed → store` 的运行时循环（`store` 顶层初始化 `loadState()` 时 `seed.ts` 的 `const L1_ID` 尚未初始化，Jest 报 `Cannot access 'L1_ID' before initialization`）。因此把 `buildHazardDemoRecords` 纯函数放在 `seedHazard.ts`，`hazardSeed.ts` 的 `seedHazardDemoRecords` 仅保留旧的改名/重置/写 store 包装逻辑并调用该纯函数，生成结果逐字段不变（既有 `hazardSeed` 相关断言及种子 200 条内容均通过）。
2. **`autoSyncHazard` 幂等的记录 ID 差异**：种子 L5 配置满足 `autoSyncHazard` 的 `ready` 判断，因此不会触发 `saveDraft`/`publish`（无新草稿、无新版本）；但 `ready` 分支调用 `seedHazardDemoRecords(ledgerId, 200, { reset: true })`，会删除并按新 `sequences.recordId` 重建 200 条记录（内容与原种子一致，仅记录 id 与 `sequences.recordId` 顺延 200）。按规格未改 `autoSyncHazard.ts` 同步规则，也未改变 `hazardSeed` 的 reset 语义；已用测试断言无新草稿/新版本、记录数恒为 200、除 id 外内容一致，并在「待 Claude 确认」1 说明。
3. **夹具中的用户版隐患治理台账为简化配置**：为保证界面验收第 1 条「隐患治理列表有 3 条记录」不被 `autoSyncHazard` 重置为 200 条，夹具中的用户台账只含一个「基本信息」分组（3 个字段）而非真实的 4 分组最终配置；`autoSyncHazard` 因找不到「隐患登记」分组而跳过且不改记录。迁移逻辑本身不依赖该台账分组结构，任意用户台账均按字段保留。夹具来源与手工加入内容见自动验收 1。
4. **「平台按钮操作补三项」的落地方式**：v2→v3 对所有已注册菜单且已有按钮菜单的台账，按 `submit`/`approve`/`approvalRecord` 三个 op 补齐缺失的 `PlatformMenu` 按钮（`status: 'disabled'`，因迁移后的台账流程未启用），写入 `ledger.registeredButtons`，并授予「已拥有该台账按钮权限」的角色；不改原有 5 个按钮。因此用户版台账的 `registeredButtons` 会新增这 3×2 个键（原有键与快照/记录保持逐字段一致），详见「待 Claude 确认」3。
5. **`migrateState` 同时接受已解析对象与原始 JSON 字符串**：`unknown` 若为 string 会先 `JSON.parse`（失败返回 `null`）；迁移步骤内部用 try/catch 兜底畸形 v2 结构返回 `null`，由 store/import 统一走备份重置或报错。
6. **`ensureDemoBundles` 重编号的新值规则**：台账 id 冲突取 `ledger-<sequences.generic>`；编码冲突递增 `sequences.ledgerCode` 生成 `LDGxxxx`，表名同步为 `ldg_<newCode>`；菜单 id 冲突取 `w-ledger-<newCode>`/`a-ledger-<newCode>` 或 generic 后缀；记录 id 冲突递增 `sequences.recordId`；实例/任务/审批记录 id 冲突取 `wfi/wft/wfa-<generic>`；角色按同 id 合并新增授权，用户按引用 id 补缺。

## PRD 之外自拟的文案

- 演示面板导入确认框：标题「导入演示数据」、确认按钮「确认导入」、取消按钮「取消」、读取失败提示「文件读取失败，请重试」；重置后果清单、导入确认正文、导出/导出备份/导入按钮名按规格原文。
- L5 隐患治理种子数据的选项与版本说明：「隐患区域（隐患位置）」选项（储罐区、压缩机房、装卸站台、循环水站、中控室、变配电所）、「责任部门」选项（设备部、生产部、安环部、动力车间、信息部）、「部门责任人 / 确认人员 / 整改责任人 / 验收人姓名」选项（张三、李四、王五、赵六、孙七）、「现场是否处理」选项（是、否）、版本说明「首次上线隐患治理」。
- L5 列表与字段自拟（详见「待 Claude 确认」2）：列表列（隐患名称/隐患类型/隐患等级/隐患状态/责任部门/隐患治理期限/最近编辑时间）、`pageSize: 50`、工具栏与行操作开关、`tableName: ldg_ldg0005`、字段创建时间统一 `2026-12-12 10:00:00`。

## 待 Claude 确认

1. **autoSyncHazard 的 `ready` 分支重置记录**：种子 L5 跑一遍 `autoSyncHazard()` 后，不产生新草稿/新版本，记录仍 200 条且内容一致，但记录 id 会由 `10032..10231` 变为 `10232..10431`、`sequences.recordId` 前移。这是 `autoSyncHazard.ts` 里 `seedHazardDemoRecords(ledgerId, DEMO_RECORD_COUNT, { reset: true })` 的既有行为；如要求「一条记录都不重建」，需要调整 `autoSyncHazard.ts`（本任务规格不让改）或给 `hazardSeed` 增加「内容已符合则跳过重建」的判断（本任务规格只允许抽纯函数、生成结果不能变）。当前按规格说明差异并在测试中断言可保证部分。
2. **L5 种子中 `autoSyncHazard` 未显式配置的项**：`隐患区域（隐患位置）`、`责任部门`、`部门责任人`、`现场是否处理`、`确认人员`、`整改责任人`、`验收人姓名` 的选项来源/选项值，`属地意见` 三个选项的顺序，`隐患治理单号` 的编号规则（当前用 `createField('serialNo')` 默认值 + `widthRatio:100`），以及列表列、分页、批量白名单、字段 `createdAt`、`tableName`。这些不在 `autoSyncHazard.ts` 的 `ready`/同步逻辑里，我按字段名称与 `hazardSeed.ts` 的取值需要补齐为自定义选项与合理列表配置，请确认或给出目标配置。
3. **「平台按钮操作补三项」的目标范围与状态**：当前实现给「已发布且有按钮菜单」的台账补 `submit`/`approve`/`approvalRecord` 三个 `PlatformMenu`（`status: 'disabled'`）、`registeredButtons` 与对应角色授权。若您的本意是只补平台菜单项、或要 `status: 'normal'`、或不改 `registeredButtons`/角色授权，请指示；这也关系到用户既有台账字段是否要求完全不变（目前快照、记录、菜单 id、授权菜单都不变，仅 `registeredButtons` 增加三项流程 op）。
4. **L5 角色授权范围**：按规格让「台账配置人员」「业务用户（全部数据）」拥有 L5 全部 5 个按钮（Web+APP）及菜单，未给「业务用户（本部门只读）」授权；L1 的只读角色有查看权限，如需 L5 同样给只读角色查看权限请告知。
5. **`ensureDemoBundles` 重编号生成规则**（见偏差 6）：台账/菜单/实例/任务/审批记录冲突时的新 id 形式，以及用户/角色缺失时「存在同 id 用户不补、角色不存在则跳过合并」的处理是否符合预期。
6. **夹具的简化用户台账**（见偏差 3）：如审查希望夹具即包含用户真实 4 分组配置，需要同时调整界面验收第 1 条预期的记录数（会自动同步为 200 条）或在夹具中预置同步标记；本任务未改 `autoSyncHazard.ts`。

## 参考的现有代码

按 `src/pages/lowcode-engine/AGENTS.md` 的只读要求，查看了本机现有系统（`E:\HSE` 下的 `welleyao-hse-web`、`welleyao-hse-plus`，未修改、未提交、未复制依赖或接口地址）：

- `E:\HSE\welleyao-hse-plus\welleyao-modules\welleyao-dualprophylaxis\src\main\java\com\welleyao\dualprophylaxis\domain\DpHazardTreatment.java`：参考隐患治理领域字段命名（隐患状态、隐患类别、隐患名称、隐患描述、登记人/登记时间、原因分析、控制措施、隐患等级、隐患来源、隐患类型、治理类型、隐患治理期限、整改资金、整改责任人、验收情况、验收人姓名、验收人时间、隐患区域、责任部门、部门责任人），用于核对 `autoSyncHazard.ts` / `hazardSeed.ts` 推出的 L5 种子字段名与选项设计，未照搬其后端字段或接口。
- `E:\HSE\welleyao-hse-plus\welleyao-modules\welleyao-system\src\main\java\com\welleyao\system\service\model\hazardtreatment\SysHazardTreatmentSaveExecute.java`、`...\model\script\HazardTreatmentScript.java`、`...\model\script\ListDemo.java`：只读检索「属地意见」「隐患区域」的保存/字典查询逻辑，印证现有平台把属地意见作为字典选项处理；本任务的「属地意见」选项、逻辑表单与条件默认仍以 `shared/autoSyncHazard.ts` 当前代码与提交 `fa4abf69` 为准。
- `E:\HSE\welleyao-hse-web\src\views\hazardrectification` 目录与相关隐患页面：仅用于确认现有系统的隐患治理页面位置与字段术语，未复制页面实现；数据迁移与演示面板改动完全按本 demo 的契约和规格实现。

## 提交列表

- `c744c9b0` `feat(lowcode): 数据迁移与隐患治理台账保留（FX4）`（含 `migrations.ts`、`seedHazard.ts`、`seed.ts`、`store.ts`、`hazardSeed.ts`、`DemoPanel.tsx`、v2 夹具与测试）
- 本报告与截图提交：`docs(lowcode): 补充 FX4 执行报告`
