# UX5 报告

分支：`ydds123/lowcode-UX5`（工作区 `lowcode-UX5`）

## 完成情况（逐条对应验收清单：✅ / ⚠️ 部分 / ❌ 未做 + 一句证据）

- ✅ **去掉控制台顶部标题、保留左侧菜单**：`console/index.tsx` 的 `PageContainer` 改为 `title={false}`，内容区用 `<section aria-label="台账配置引擎">` 保留语义；左侧「111迭代 → 台账配置引擎」仍在。见截图 `1-console.png`。
- ✅ **列表新增「功能类型」「状态」两列**：按契约 `ConsoleRow.functionType` / `status` 渲染；`ledger`→「台账」，`ledgerWorkflow`→「台账+审批流」；`active`→绿色圆点「正常」（antd `Badge status="success"`），`disabled`→灰色 `Tag`「停用」；菜单目录行两列为空。见截图 `1-console.png`（巡检点台账=台账/正常，设备检修申请=台账+审批流/正常）与 `2-stopped-console.png`（巡检点台账=停用）。
- ✅ **查询区新增「功能类型」「状态」两个筛选**：`ConsoleQueryBar.tsx` 沿用现有 `<label htmlFor>` + `Select` 内联样式与「搜索 / 重置」；`console/index.tsx` 把两个字段传入 `ConsoleQuery`，`listConsoleTree` 生效。浏览器验证：功能类型选「台账+审批流」搜索后仅显示「设备完整性 → 设备管理 → 设备检修申请」路径；停用巡检点台账后状态选「停用」搜索仅显示「智能巡检 → 巡检点台账」。服务端用例 `两个新筛选条件生效：功能类型与状态` 通过。
- ✅ **操作列：启用 / 停用二选一，删除仅停用后出现**：在 `console/index.tsx` 按「已有 `row.ops` + 追加 `disable` 或 `enable, delete`」渲染（顺序：新增、编辑、版本说明、原样保留，新操作排最后）；停用/启用用 `Popconfirm` 二次确认，停用文案逐字为「停用后 Web、APP 菜单将隐藏，记录保留，可重新启用」；删除为 `type="link" danger` 文字按钮，点击弹 `Modal`（宽 560）：标题「删除台账」、正文「删除后不可恢复，菜单将被注销，已有记录不再可见」、确认按钮「删除」（danger）。见截图 `2-stopped-console.png`、`3-delete-modal.png`。
- ✅ **服务端 `setLedgerStatus` / `deleteLedger`**：仅改 `engine/service/console.ts` 的两个方法，规则放在新建纯函数 `engine/rules/consoleLedgerActions.ts`。
  - 停用后 `listVisibleMenus('web')`、`listVisibleMenus('app')` 都不再返回该台账菜单（同步已注册两端菜单状态为 `disabled`）；启用后恢复为菜单配置状态。服务端用例通过。
  - `deleteLedger` 未停用抛出 `CONFLICT`「请先停用后再删除」；停用后写 `deletedAt`，注销已注册 Web/APP 菜单及其按钮权限项，逻辑保留记录与版本；`listConsoleTree` 不再返回该台账（发布台账菜单已移除；未发布草稿台账清空草稿行）。服务端用例通过。
  - `listConsoleTree` 的 `functionType` / `status` 筛选沿用 `engine/rules/consoleTree.ts` 已有实现（FX15 已写入），本轮未改动该文件；服务端用例通过。
- ⚠️ **直接访问已停用台账的运行端路由显示 Result「该功能已停用」**：菜单隐藏已生效；但直接访问 `/lowcode-engine/ledger/LDG0001` 时页面 Result 标题实际显示「当前无权访问该台账」（见截图 `2-disabled-route.png`）。原因与越界说明见「待 Claude 确认」第 1 条。
- ✅ **隐藏 Web 端「111迭代 → 流程审批」菜单**：`config/routes.ts` 给 `/lowcode-engine/workflow` 路由增加 `hideInMenu: true`，路由与页面保留；左侧「111迭代」下仅有「台账配置引擎」「业务端台账」，直接访问 `/lowcode-engine/workflow` 仍能打开流程审批页（见截图 `4-workflow-route.png`）。APP「待办」未改。

### 自动验收（对应的测试文件与用例名）

- `src/pages/lowcode-engine/console/__tests__/consoleStatus.test.ts`（服务端）
  - `停用后 Web、APP 菜单都隐藏该台账，重新启用后恢复`
  - `未停用直接删除报 CONFLICT「请先停用后再删除」且不写 deletedAt`
  - `先停用再删除：写 deletedAt 并注销已注册菜单，控制台不再返回该台账`
  - `未发布过的草稿台账停用再删除后也从控制台列表消失`
  - `两个新筛选条件生效：功能类型与状态`
- `src/pages/lowcode-engine/console/__tests__/ConsolePage.test.tsx`（组件）
  - `显示「功能类型」「状态」两列，并按契约取值展示`
  - `停用 / 启用二选一显示，停用前弹出确认框；删除只在停用后出现`
  - `删除需在 Modal 二次确认后才执行；取消不删除`

### 界面验收（浏览器走查结果；📸 条目附截图文件名）

工作区 dev-server 端口 8003，使用 Orca 内置浏览器登录 admin / ant.design 后走查；演示数据被操作后已通过演示面板「重置演示数据 → 清空并重置」恢复。截图保存在 `docs/lowcode-engine-demo/reports/UX5/`。

1. **✅ 通过 · 📸 控制台顶部无标题，两个新列与两个新筛选可用**（`1-console.png`）
   - 证据：控制台内容区顶部不再显示「台账配置引擎」标题，左侧菜单「台账配置引擎」仍在；表头包含「功能类型」「状态」两列，巡检点台账行显示「台账 / 正常（绿点）」，设备检修申请行显示「台账+审批流 / 正常（绿点）」；查询区显示「功能类型」「状态」两个下拉。实际选择「功能类型 = 台账+审批流」点搜索后仅保留路径「设备完整性 → 设备管理 → 设备检修申请」；停用后选「状态 = 停用」点搜索仅保留路径「智能巡检 → 巡检点台账」。
   - 看图自查：1680×1050 下八列表头与操作列全部完整可见，无列截断或重叠；两列状态圆点/灰色 Tag 清晰；筛选区按 DESIGN 允许换行，五个筛选项在第一行、搜索/重置按钮在第二行右对齐，无遮挡。
2. **⚠️ 部分通过 · 📸 停用 L1 后 Web / APP 菜单都隐藏，重新启用恢复；直接访问路由的 Result 文案不符**（`2-stopped-console.png`、`2-disabled-route.png`）
   - 证据：停用巡检点台账后，左侧「111迭代 → 业务端台账」下只剩「设备管理 / 设备检修申请」「隐患排查治理 / 隐患治理」，无「智能巡检 / 巡检点台账」；控制台该行状态显示灰色 `Tag`「停用」，操作列变为「编辑 / 版本说明 / 启用 / 删除」；APP 模拟器首页只剩「设备（1）设备检修申请」「隐患（1）隐患治理」，无巡检点台账。点击「启用」并确认后，行状态恢复绿色圆点「正常」，左侧菜单恢复「智能巡检 / 巡检点台账」。直接访问 `/lowcode-engine/ledger/LDG0001` 时显示的是 Result「当前无权访问该台账」（不是规格要求的「该功能已停用」）。
   - 看图自查：`2-stopped-console.png` 中左侧菜单缺项与行内「停用」Tag、红色「删除」文字按钮清晰，无重叠/截断；`2-disabled-route.png` 中 Result 标题可读，但文案为「当前无权访问该台账」，按验收描述判为文案不符。
3. **✅ 通过 · 📸 先停用再删除测试台账，删除需二次确认，未停用行无「删除」**（`3-delete-modal.png`、`3-deleted.png`）
   - 证据：对测试草稿台账「设备点检」先点「停用」并确认，行变为「停用」且操作列出现「启用 / 删除」；点「删除」弹出 Modal，标题「删除台账」、正文「删除后不可恢复，菜单将被注销，已有记录不再可见」、确认按钮「删除」（danger）与「取消」；点「取消」不删除，点「删除」后该行从控制台消失。`3-delete-modal.png` 中未停用的巡检点台账、设备检修申请行操作列只有「停用」，没有「删除」。
   - 看图自查：Modal 标题、正文、按钮完整可读无遮挡；遮罩下表格列头与操作列完整，不出现错位或重叠；删除后截图 `3-deleted.png` 中「设备点检」行已消失。
4. **✅ 通过 · 📸 左侧菜单没有「流程审批」，直接访问该路由仍能打开**（`4-workflow-route.png`）
   - 证据：左侧「111迭代」下仅有「台账配置引擎」「业务端台账」，无「流程审批」；直接打开 `/lowcode-engine/workflow` 显示流程审批页面（面包屑「首页 / 业务配置 / 流程审批」、查询区、「我的暂存 / 我发起的 / 我的待办 / 我的已办 / 全部」页签及列表）。
   - 看图自查：截图中菜单与流程审批页均完整可读，无遮挡。

## verify --full 汇总输出（原文粘贴）

```text
✅ TypeScript（本模块错误 0 个）

✅ Biome lint

⚠️ 界面约定检查
界面约定检查：raw-color 352，modal-width 8，drawer-web 1（含基线）
没有超出基线的新违规

✅ Jest 单元测试
Test Suites: 158 passed, 158 total
Tests:       986 passed, 986 total

✅ 生产构建（max build）

================ 汇总 ================
✅ TypeScript（本模块错误 0 个）
✅ Biome lint
✅ Jest 单元测试
✅ 生产构建（max build）

全部通过
```

## antd lint 输出摘要

`npx antd lint src/pages/lowcode-engine --format json` 退出码 0：`summary: { total: 2, deprecated: 2, a11y: 0, usage: 0, performance: 0 }`。两条均为既有文件告警：`shell/LowcodeWrapper.tsx:59`（Spin `tip`）、`workbench/form-designer/properties/index.tsx:186`（Collapse `expandIconPosition`）；本任务改动/新建文件 0 条。

## 与规格的偏差（做了什么不同的决定、原因）

- 服务端规则放在新建的 `engine/rules/consoleLedgerActions.ts`（纯函数：`applyLedgerStatus` / `applyDeleteLedger`），未修改 `engine/rules/consoleTree.ts`；`engine/service/console.ts` 只改 `setLedgerStatus`、`deleteLedger` 两个方法（另新增两个函数 import 与 `run`/`nowStr` 调用）。
- 停用台账通过同步两端已注册菜单的 `status='disabled'` 实现 `listVisibleMenus` 隐藏；启用时按当前菜单配置状态恢复（未支持 APP 的台账 APP 菜单保持停用）。副作用：停用后控制台该菜单行因 `menu.status !== 'normal'` 不再显示行内「新增」，重新启用后恢复；见「待 Claude 确认」第 2 条。
- 删除未发布过的草稿台账时清空 `draft`（该台账没有已注册菜单），使 `buildConsoleTree` 不再返回草稿行；已发布台账的版本、记录保留，只注销菜单与按钮权限项。见「待 Claude 确认」第 3 条。
- `config/routes.ts` 只加 `hideInMenu: true`；`src/locales/*/menu.ts` 未改（路由和 `name: 'lowcode-workflow'` 保留，翻译键仍可能被路由元信息使用）。
- 控制台 Modal 使用受控 `<Modal width={560}>`（DESIGN 三档宽度之一），未用全局 `modal.confirm`；操作列宽度调整为 232、表头列宽微调并设置 `scroll.x = 1146`，使 1680 宽桌面下八列与全部操作完整可见、无截断。

## PRD 之外自拟的文案

- 操作成功提示：停用「已停用」、启用「已启用」、删除「已删除」。
- 启用 Popconfirm 确认文案：「启用后 Web、APP 菜单将恢复显示」；确认/取消按钮文字「停用」「启用」「取消」；删除 Modal 取消按钮「取消」、提交中确认按钮「删除中…」。
- 服务端提示（沿用既有风格/新增兜底）：「该台账已删除，请返回控制台重新选择」（`deleteLedger` / `setLedgerStatus` 对不存在或已删除台账的 `NOT_FOUND`）、「操作失败，请重试」（`setLedgerStatus` 兜底 `FAILED`）。

## 参考的现有代码

未参考（本任务按任务规格、契约、DESIGN.md 与仓库现有低代码引擎代码实现，未查阅 `E:\HSE` 现有系统代码）。

## 待 Claude 确认

1. **直接访问已停用台账运行端路由的 Result 文案无法在归属文件内改到规格要求**：任务要求显示 Result「该功能已停用」，但 `engine/service/runtime.ts` 的 `getRuntimeMeta`（T10 归属）在 `canEnterLedger` 失败时固定抛出 `FORBIDDEN`「当前无权访问该台账」，`runtime/web/LedgerPage.tsx`（UX6 归属）与 `runtime/app/AppLedgerPage.tsx`（UX9 归属）直接以 `error.message` 作为 Result 标题。按文件归属表 UX5 只能改 `console/`、`config/routes.ts`、`src/locales/*/menu.ts` 与 `engine/service/` 的 `setLedgerStatus`/`deleteLedger` 两个方法，因此未改 `engine/service/runtime.ts` 或运行端页面；当前直接访问 `/lowcode-engine/ledger/LDG0001` 显示 Result「当前无权访问该台账」（菜单隐藏、API 权限拦截均已生效）。请确认由哪个任务/文件在 `getRuntimeMeta` 增加「台账 `status === 'disabled'` 时抛 `FORBIDDEN`「该功能已停用」」或在运行端页面按台账状态渲染该文案；本报告界面验收 2 记为 ⚠️ 部分通过。
2. **用 `menu.status` 同步台账停用状态的副作用**：因为 `listVisibleMenus`/`canEnterLedger` 只看 `PlatformMenu.status` 而不看 `LedgerFunction.status`（`engine/rules/visibility.ts`、`engine/rules/dataScope.ts` 不在本任务归属文件内），`setLedgerStatus` 通过把两端已注册菜单置为 `disabled` 实现菜单隐藏；这同时让控制台树里该菜单行的行内「新增」在停用期间隐藏（`buildConsoleTree` 要求 `menu.status === 'normal'`）。重新启用后按菜单配置状态恢复。若需停用期间仍保留行内「新增」或不改动平台菜单状态，需要由归属方在 `visibility`/`dataScope` 接入 `ledger.status`（或调整 `consoleTree` 规则）。
3. **未发布草稿台账的逻辑删除方式**：契约要求写 `deletedAt` 并注销已注册菜单；未发布台账没有注册菜单，`buildConsoleTree` 也不筛 `deletedAt`。为满足「删除后 `listConsoleTree` 不再返回该台账」且不修改 `listConsoleTree`/`consoleTree.ts`，`deleteLedger` 对 `currentVersion === 0` 的台账清空 `draft`；已发布台账的版本与记录保留。请确认该处理是否符合契约预期。
4. **`engine/rules/consoleLedgerActions.ts` 为新建规则文件**：按 `reviews/feedback-2026-12-18.md` 冲突说明「只能在 `engine/rules/` 下新建文件，不改别人的文件」，新增该纯函数文件并配 Jest 测试（测试放在 UX5 归属的 `console/__tests__/`）。如希望规则直接并入 `consoleTree.ts` 请告知。

## 提交列表

- `feat(lowcode): 控制台功能类型筛选与台账启停删除（UX5）`
- `docs(lowcode): 补写 UX5 报告与界面验收截图（UX5）`
