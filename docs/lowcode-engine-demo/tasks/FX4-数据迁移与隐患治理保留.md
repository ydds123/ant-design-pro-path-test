# FX4 数据迁移与隐患治理台账保留

> 单任务。执行流程：`docs/lowcode-engine-demo/WORKER.md`。工作区名 `lowcode-FX4`，报告 `reports/FX4.md`。
> 来源：`reviews/P2-review.md` 第 1 节 U1，以及 P02-1、P03-1。先读 `tasks/P-通用说明.md`。
> **契约不变**：本任务仍按 v1.3 的结构（`schemaVersion` 3）实现。`contracts/` 里已有 v1.4 改动，由 FX5 同步，**本任务不要复制契约**。

## 背景

用户在自己浏览器里搭了「隐患治理」台账（分组「隐患登记」「属地确认」「整改结果」「整改验收」，200 条演示记录，`shared/autoSyncHazard.ts` 和 `engine/service/hazardSeed.ts` 都是为它写的）。这个台账只存在浏览器本地数据（`lowcode-demo:v1`）里，种子中没有。`engine/store.ts` 的 `loadState` 遇到结构版本不一致就用种子整份覆盖，所以 P01 把版本升到 3 之后，打开引擎页面就会清掉它。

## 1. 逐级迁移，不再整体重置（`engine/store.ts`、新建 `engine/migrations.ts`）

- `migrations.ts` 导出 `migrateState(raw: unknown): { state: DemoState; from: number } | null`。按版本号逐级执行 `migrations[2]`（v2→v3）……直到当前版本。v1、缺少版本号或解析失败时返回 `null`。以后升级结构只需要追加一步（FX5 会追加 v3→v4）。
- `loadState`：
  - 版本等于当前版本：直接用。
  - 版本 ≥2 且低于当前版本：**先把原始字符串备份**到 `lowcode-demo:v1:backup`（只保留最近一份；写入失败就忽略），再迁移、写回，然后提示「演示数据已升级到最新结构，原有台账和记录已保留」。
  - 返回 `null`：先备份，再用种子重置，提示「本地演示数据无法升级，已重置为最新种子；原数据已备份，可在演示面板导出」。
  - 本地没有数据：用种子，不提示。
- v2→v3 这一步只补字段，不删除、不改写任何已有内容：
  - 每个台账的 `draft` 和每个版本快照：缺 `workflow` 时补 `{ enabled: false, nodes: [], edges: [] }`。
  - 每条记录的 `sys`：补 `status`、`taskNodeName`、`taskAssignee`、`workflowInstanceId`，都为 `null`。
  - 补 `workflowInstances`、`workflowTasks`、`workflowActions` 三个空数组。
  - 部门补 `leaderId`：种子里有同 id 部门的，取种子的值；其他部门为 `null`。
  - 平台按钮操作补「提交」「审批」「审批记录」三项（对照种子第 111～118 行的操作清单，按 op 判断，缺哪项补哪项）。
- 迁移最后执行 `ensureDemoBundles(state)`，见第 2 节。

## 2. 补入演示台账，冲突时重新编号（`engine/migrations.ts`）

`ensureDemoBundles` 是幂等的，同一份数据跑两次结果不变：

- **流程演示包**：数据里没有名为「设备检修申请」的台账时，从种子取出整包补入，包括：
  - 台账 L4 和它的版本；
  - Web、APP 菜单和按钮菜单；
  - 角色对这些菜单和按钮的授权；
  - 用户「孙七」（数据里已有同 id 用户时不补）；
  - 6 条记录、实例、任务、审批记录；
  - 单据编号计数。
- **隐患治理包**：数据里没有名为「隐患治理」的台账时，补入第 3 节新增的种子台账（含 200 条记录）。数据里已有用户自己的隐患治理台账时，**一律不动**。
- **重新编号**：补入前检查以下各项是否已被占用，被占用的就从 `sequences` 取新值，并改写整包里所有引用它的地方：
  - 台账 id、功能编码（`LDG000x`）、`tableName`；
  - 按钮权限标识（`ledger:LDG000x:*`）和角色授权里对应的标识；
  - 菜单 id；
  - 记录 id，以及记录 id 出现在实例、任务、审批记录、明细行、单据编号计数 key 中的地方；
  - 实例、任务、审批记录的 id。

  补完后把 `sequences` 推进到已用的最大值之后。典型场景：用户自建的隐患治理台账已经占了 `LDG0004`，种子 L4 就改用下一个编码。
- 实现方式：先建一张「旧 id → 新 id」映射表，再对整包做一次替换。不要逐处手写。

## 3. 隐患治理台账进种子（`engine/seed.ts`，可新建 `engine/seedHazard.ts`）

- 新增种子台账 L5「隐患治理」，编码 `LDG0005`，挂在 Web「隐患排查治理」（`w-hazard`）和对应的 APP 目录下，启用 APP。图标用 `AlertOutlined`（Web、APP 图标库都有）。发布到 V1，`workflow` 不启用。
- 字段、分组、选项、分类、列表配置，要和 `autoSyncHazard.ts` 同步后的最终状态一致。依据 `shared/autoSyncHazard.ts`、`engine/rules/hazardRegister.ts`、`engine/service/hazardSeed.ts`，以及提交 `34a0d09a`、`fa4abf69`、`4ac7db99`、`20a7338d` 的改动推出完整配置。拿不准的项写进报告「待 Claude 确认」，不要猜了就算。
- 记录：用 `hazardSeed.ts` 的生成逻辑产生 200 条（4 组重复名称），结果必须是确定的（不依赖当前时间和随机数）。
- **幂等要求**：对种子数据跑一遍 `autoSyncHazard` 的同步逻辑，不能产生新草稿、新版本或新记录。写测试证明这一点。如果做不到，就在报告里说明差异在哪，不要改 `autoSyncHazard.ts` 的同步规则。
- `sequences.ledgerCode` 推进到 5。角色授权参照 L1：「台账配置人员」「业务用户（全部数据）」有全部按钮。数据范围按 L1 的写法。
- L4 种子的 `menu.appIcon` 改为 `ToolOutlined`（P02-1、P03-1）。

## 4. 演示面板：导出、导入、备份（`shell/DemoPanel.tsx`，`engine/store.ts` 新增导出函数）

- `store.ts` 新增 `exportStateText(): string`、`readBackupText(): string | null`、`importStateText(text: string): DemoState`（内部走 `migrateState`，返回 `null` 时抛出「文件不是可识别的演示数据」）。这几个函数只给 shell 用。
- 演示面板「重置演示数据」旁新增：
  - 「导出演示数据」：下载 `lowcode-demo-YYYYMMDD-HHmm.json`。
  - 「导入演示数据」：选择文件，确认框「将用文件中的数据替换当前演示数据，当前数据不会保留。建议先导出。」，确认后替换并刷新当前页面。
  - 「导出备份」：只在有备份时显示，下载 `lowcode-demo-backup-YYYYMMDD-HHmm.json`。
- 「重置演示数据」确认框的后果清单（`RESET_CONSEQUENCES`）第一条改为「全部台账（含你自建的台账）、草稿与正式版本」，末尾加一条「建议先「导出演示数据」留底」。

## 5. 可改文件

`engine/store.ts`、新建 `engine/migrations.ts`、`engine/seed.ts`、新建 `engine/seedHazard.ts`、`shell/DemoPanel.tsx`、`engine/service/hazardSeed.ts`（只允许把生成逻辑抽成能被种子复用的纯函数，生成结果不能变）、对应测试，以及新建 `engine/__tests__/fixtures/**`。不改契约、`autoSyncHazard.ts` 的同步规则和其他任务的文件，不新增依赖。

## 6. 验收

### 6.1 Jest

1. **v2 夹具**：在 `fixtures/` 生成 `state-v2.json`。做法：取提交 `8ab64745` 的 `engine/seed.ts`，跑出它的 `createSeedState()`（可以写一个一次性脚本，脚本本身不用提交）。然后手工加入一个用户自建的「隐患治理」台账（编码 `LDG0004`，含 3 条记录，记录 id 和种子 L4 的记录 id 冲突），以及一个 L1 记录的改动。
2. 迁移这份 v2 夹具后：
   - 用户的隐患治理台账、3 条记录、L1 的改动全部保留，内容与迁移前逐字段一致（新增的 sys 字段除外）。
   - L4 已补入，编码不是 `LDG0004`，按钮标识、角色授权、记录 id 和实例引用彼此一致。
   - 种子的隐患治理包没有补入。
   - 张三能打开 L4 的 Web 列表（`getRuntimeMeta` 成功）。
3. 对迁移结果再执行一次 `ensureDemoBundles`，结果不变。
4. v1、无版本号、JSON 损坏这三种情况：返回 `null`，`loadState` 写入备份后重置。
5. 全新种子：L5 有 200 条记录；跑 `autoSyncHazard` 同步逻辑不产生新草稿、新版本、新记录；L4 的 APP 图标在 APP 图标库里。
6. `importStateText` 能导入 v2 夹具（迁移后可用），导入非演示数据时抛出指定文案。

### 6.2 界面（📸）

1. 在工作区开发服务器上，用浏览器控制台把 `lowcode-demo:v1` 写成 v2 夹具，然后刷新：看到升级提示；隐患治理台账（用户版）和 L4 都在；隐患治理列表有 3 条记录。
2. 演示面板导出、导入、导出备份都能用，导入后页面数据随之变化。
3. 重置演示数据后：L5 隐患治理出现在「隐患排查治理」下，有 200 条记录；L4 编辑后保存草稿不再报图标错误。
4. `verify --full` 通过；antd lint 改动文件无 deprecated；控制台无运行时异常。
