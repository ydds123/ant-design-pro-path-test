# FX1 报告（W8 走查缺陷修复）

分支：`ydds123/lowcode-FX1`

## 完成情况（逐条对应验收清单：✅ / ⚠️ 部分 / ❌ 未做 + 一句证据）

### 自动验收（`src/pages/lowcode-engine/**/__tests__/*.test.ts(x)`）

| 验收项 | 结论 | 测试文件与用例名 |
|---|---|---|
| 1. `getCategoryCounts`、`saveRecord`、`deleteRecord`、`queryRecords`、`getRuntimeMeta`、`getRecord` 各注入一次「失败」，均返回 `FAILED` | ✅ | `engine/__tests__/runtimeFaults.test.ts` →「运行端读取方法都经过失败注入（FX1 自动验收 1）」下 6 个用例 |
| 1. `saveRecord` 注入「无权限」返回 `FORBIDDEN`，且记录数不变 | ✅ | 同上 →「saveRecord 失败注入不写入 › 注入无权限返回 FORBIDDEN，且记录数不变」；另有「注入的失败规则只生效一次，再次保存正常写入」 |
| 2. 第 2 条若为真缺陷补一个能复现的测试 | ⚠️ 未补（见下） | 复现结论：`saving` 状态本身已正确复位，残留的是 antd 6.4.3 按钮 loading 图标离场节点（无障碍树仍读作 loading）。这不是本任务代码的状态复位缺陷，按任务第 2 条「确认是过渡动画假象则写明复现过程」处理；为消除该残留做了渲染层加固，见「界面验收 2」 |
| 附加：分类计数失败态组件测试 | ✅ | `runtime/web/__tests__/CategorySider.test.tsx` →「读取失败时显示失败提示与重新加载，不把失败显示成 0」「读取失败时分类树仍可点选」「加载中不显示计数」「读取成功时显示计数」 |

本轮 Jest：51 个测试套件、348 个用例全部通过。

### 界面验收（Orca 内置浏览器）

1. **📸 统计分类失败态** ✅
   - 步骤：演示面板注入「统计分类 / 失败（仅一次）」→ 重新打开 L1（`/lowcode-engine/ledger/LDG0001`）。
   - 实际：侧栏显示「加载失败，请重新加载」+「重新加载」按钮；分类节点「全部 / 生产区域 / LNG罐区 / … / 未分类」仍可点，且**都不显示计数**（不是 0）；右侧列表照常显示 25 条。
   - 恢复：点「重新加载」后失败提示消失，「全部 25 / LNG罐区 5 / 气化区 3 / 未分类 5」恢复。
   - 截图：`reports/FX1/01-category-counts-failure.png`。

2. **📸 保存超时 / 发布前检查失败后的按钮恢复** ✅
   - `saveDraft / 超时`：点「保存草稿」，先出现「保存中…」与 disabled；约 1 秒后 DOM 断言 `{text:"保存草稿", disabled:false, loadingIcon:0}`，再次点击保存可以正常成功（草稿保存成功）。等待期间无障碍树会短暂读出 `loading 保存草稿`，这是 antd loading 图标的离场节点（`width:0/opacity:0`、`motion-leave-active`），下一次交互即被清理。
   - 复现 T20 现象：**复位逻辑本身没有问题**（`runSave`/`handlePublish` 的 `finally` 都执行，`disabled=false`、可再次点击）。残留来自 antd 6.4.3 `DefaultLoadingIcon` 的 `CSSMotion` 在走查浏览器里没有完成 leave 过渡；仅影响无障碍树/DOM，不影响点击。为不把 loading 残留留在页面上，`workbench/index.tsx` 与 `workbench/publish/PublishModal.tsx` 改为「`icon={saving ? <LoadingOutlined spin /> : undefined}`」，不再使用 antd 内部的 loading 图标 motion。修复后 4 秒复查：`{text:"保存草稿", disabled:false, icons:0}`。
   - `preparePublish / 失败`：点「发布」→ 确认框内显示「加载失败，请重新加载」+「重新加载」；顶部「保存草稿 / 发布」均为可点（`disabled:false`）。点「取消」关闭后规则已消耗，再点「发布」能正常打开 `V5 → V6` 的确认框。
   - `publish / 失败`（补充验证）：确认发布后提示「本次发布失败：模拟失败。请核对后重新发布」，弹窗不关，确认按钮恢复为可点且无 loading 图标；`currentVersion` 仍为 5，未产生版本。
   - 截图：`reports/FX1/02-save-timeout-recovered.png`、`reports/FX1/03-prepare-publish-failure.png`、`reports/FX1/05-publish-failure-recovered.png`。

3. **保存记录 / 无权限** ✅
   - 步骤：演示面板注入「保存记录 / 无权限（仅一次）」，提示文字设为 PRD 原文 → 打开 L1 点「新增」，填写巡检点名称、所属区域 LNG罐区、巡检周期每日、启用日期 2026-12-01 → 保存。
   - 实际：页面出现提示「当前无权执行此操作，请返回并刷新列表」（`document.body.innerText` 命中，message 节点文本一致）；抽屉保持打开；`demo.faults` 已消耗为 0；存储中 `FX1无权限测试巡检点` 记录数为 0，L1 未删除记录总数仍为 25。
   - 说明：T20 报告「保存仍提示创建成功、注入未命中」**未能复现**。当前 `runtime.ts` 的 `saveRecord` 已在最外层包 `run('saveRecord', …)`（T10 起即如此），注入会先于业务逻辑抛错，测试与界面两条路径都验证通过。
   - 截图：`reports/FX1/04-save-record-forbidden.png`。

4. **控制台与 antd lint** ✅
   - 浏览器控制台没有运行时异常；只有既有的 `[React Intl] Missing message: menu.*` 警告（T01 动态菜单既有行为）。
   - `npx antd lint src/pages/lowcode-engine --format json`：`{"issues":[],"summary":{"total":0,"deprecated":0,"a11y":0,"usage":0,"performance":0}}`。

## verify --full 汇总输出（原文粘贴）

```
✅ TypeScript（本模块错误 0 个）

✅ Biome lint

✅ Jest 单元测试
Test Suites: 51 passed, 51 total
Tests:       348 passed, 348 total

✅ 生产构建（max build）

================ 汇总 ================
✅ TypeScript（本模块错误 0 个）
✅ Biome lint
✅ Jest 单元测试
✅ 生产构建（max build）

全部通过
```

## 与规格的偏差（做了什么不同的决定、原因）

1. **第 3 条未改 `runtime.ts`**：六个方法在 T10/T15 后就已经全部包在 `run(<op>, …)` 中（含 `saveRecord`、`deleteRecord`、`getRecord`、`queryRecords`、`getCategoryCounts`、`getRuntimeMeta`），`saveRecord` 的 `checkFault('initDetailRows')` 也在 `updateState` 之外调用，满足 T10 第 4 节约束。按「先复现、不凭猜改代码」的要求，只补了自动验收测试，没有改动实现。
2. **第 2 条的修复方式**：没有改 `saving`/`submitting` 的复位（原本就是对的），而是把 4 个提交按钮的 antd `loading` 换成 `icon + disabled`，避免 antd 6.4.3 的 loading 图标离场节点残留；`PublishModal` 的「确认发布」同时把 `submitting` 并入 `disabled`，保持原 `loading` 的防重复提交语义。
3. **`CategorySider.tsx` 增加 `import React`**：Jest 走的是 classic JSX 转换，组件测试需要 React 在作用域内；对生产构建无影响。
4. **本机环境**：本工作区 `node_modules/.cache` 的完整性级别导致 Umi 的 esbuild 无法写入 MFSU 缓存。走查期间临时新增 `config/config.local.ts`（`mfsu: false`）并已删除，未提交；与代码无关。

## PRD 之外自拟的文案

无。失败态、按钮、提示均使用 PRD 2.5 原文。

## 待 Claude 确认

1. **第 3 条按「已符合」处理是否认可**：`runtime.ts` 无需改动；T20 的 saveRecord 注入未命中无法复现，推测当时规则被其他调用消耗或提示文案被注入的「提示文字」覆盖。自动验收已覆盖六个方法的注入返回码。
2. **第 2 条的结论与修复方式**：根因是 antd 6.4.3 `DefaultLoadingIcon` 的 `CSSMotion` 离场节点在走查浏览器中未清理（无障碍树读作 loading，按钮实际 `disabled=false` 且可重试）。已用 `icon` 替代 `loading` 消除残留；若审查认为不应改 antd 用法，可回退该 4 处按钮改动，仅保留报告结论。
3. **其他提交按钮**：`CategorySettingsDrawer`、`ListSettingsDrawer` 等仍用 `loading`，在 Orca 快照里可能出现同样的 loading 残留；不在本任务交付物范围，未改，建议需要时另开修复。
4. **保存记录无权限文案的位置**：`RecordFormDrawer` 对 `FORBIDDEN` 直接显示 `error.message`，所以走查时把注入提示文字设为 PRD 原文才能看到「当前无权执行此操作，请返回并刷新列表」。`RecordFormDrawer` 不在本任务交付物内，未改；是否需要固定显示 PRD 文案请确认。

## 参考的现有代码

未参考。

## 提交列表

- `feat(lowcode): 修复 W8 走查缺陷（FX1）`
