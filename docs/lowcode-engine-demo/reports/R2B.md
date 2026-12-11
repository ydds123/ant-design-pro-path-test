# R2-B 报告（工作台外框、控制台、菜单配置、列表配置、发布确认框）

分支：`ydds123/lowcode-R2B`（base `32b9eb29` = origin/feat/lowcode-engine）
任务规格：`docs/lowcode-engine-demo/tasks/R2B-工作台外框与配置端.md`

## 完成情况

| 规格要求 | 结论 | 证据 |
|---|---|---|
| W-01 冲突确认框改自定义 Modal，Esc/遮罩不关闭，「继续编辑」默认，「载入最新草稿」danger + 二次确认 | ✅ | 浏览器实测：Esc 后冲突框仍在、输入 `设备点检X` 未丢；默认焦点在「继续编辑」；点「载入最新草稿」出现「载入后将丢弃本地未保存的修改，是否继续？」；截图 `conflict-modal.png`、`conflict-load-confirm.png` |
| W-02 dirty 时注册 beforeunload，保存/发布成功后移除 | ✅ | dirty 时合成 `beforeunload` 事件 `defaultPrevented=true`，F5 后 URL 与输入不变；保存后同一事件 `defaultPrevented=false`，`location.reload()` 正常执行（marker 被清空、名称持久化） |
| 旧草稿静默归一（分组内组件） | ✅ | `normalizeSnapshot` 对 snapshot 与 savedSnapshot 同时应用；Jest 断言载入后 `dirty=false`，自定义表格移出分组、独立普通字段归入「基本信息」 |
| 保存草稿 / 发布按钮主次与间距 | ✅ | 页头改为 `Space size={16}`，保存草稿在左、发布 primary 在右；提交中分别显示「保存中…」「发布中…」 |
| 版本说明等时间统一到分钟 | ✅ | 版本说明弹窗显示 `2026-11-25 16:05`（`hasSeconds=false`）；控制台行「最近更新时间」同为分钟 |
| 列表配置左栏 260 → 240 | ✅ | 浏览器量得左卡宽度 240px，表单设计器语义一致 |

### 验收清单（规格「验收（📸）」）

| # | 结论 | 证据 |
|---|---|---|
| 1 制造保存冲突后按 Esc：输入不丢；载入最新草稿需二次确认 | ✅ | 同 W-01 证据；截图 `conflict-modal.png`、`conflict-load-confirm.png` |
| 2 改动后 F5 弹离开确认；保存后再刷新不弹 | ✅ | 见 W-02 证据（合成 beforeunload + 真实 `location.reload()`）；离开弹窗截图 `leave-confirm.png` |
| 3 打开含「分组内组件」的旧草稿不显示未保存 | ✅ | Jest `workbench/__tests__/normalizeSnapshot.test.tsx`，`dirty` 为 `false` |
| 4 控制台、工作台、列表配置在 1280 下无横向滚动 | ✅ | 1280×800 实测：控制台 `documentElement.scrollWidth=1280`、表体 `scrollWidth=clientWidth=895`；工作台 `1265`；列表配置 `1265`（左卡 240，筛选列 213×3）。列表预览表体按配置列宽内部滚动，页面本身不滚 |

### 自动验收（Jest）

新增 3 个测试文件、8 个用例：

- `src/pages/lowcode-engine/workbench/__tests__/normalizeSnapshot.test.tsx`
  - 把分组内的自定义表格移出，并把独立普通字段归入基本信息组
  - 归一结果幂等，不改变字段本身
  - 工作台载入后 snapshot 与 savedSnapshot 同为归一结果，不显示未保存
- `src/pages/lowcode-engine/workbench/__tests__/ConflictModal.test.tsx`
  - 点「载入最新草稿」先出现二次确认，取消不会载入
  - 二次确认点「载入」才真正载入最新草稿
  - 「继续编辑」默认按钮只关闭弹窗，不触发载入
- `src/pages/lowcode-engine/workbench/__tests__/format.test.ts`
  - 日期时间统一到分钟
  - 日期只显示到天，空值显示「—」

### 界面验收（Orca 内置浏览器，1440×900 / 1280×800，admin / ant.design 登录）

- 📸 1440×900：`console-1440.png`、`workbench-menu-1440.png`、`list-config-1440.png`
- 📸 1280×800：`console-1280.png`、`workbench-menu-1280.png`、`list-config-1280.png`
- 冲突：`conflict-modal.png`、`conflict-load-confirm.png`；离开弹窗：`leave-confirm.png`
- 键盘：Tab 从菜单名称移到下一个输入；菜单名称内按 Enter 触发保存（草稿 draftRev 3→4，名称持久化）；冲突框内 Esc 不关闭；版本说明弹窗 Esc 关闭后焦点回到「版本说明」按钮（`activeElement` 为 `BUTTON` 文本「版本说明」）。
- 控制台：2 个草稿行显示「草稿」标签；「共 21 个菜单」；搜索无结果显示 `Empty` +「重置筛选」，点击后恢复 21 行；版本说明弹窗时间无秒；操作人姓名加载正常。
- 列表配置：预览中「查询 / 新增 / 表单批量操作 / 查看编辑删除」均为 disabled，顶部说明「预览不展示业务数据，预览中的按钮不可操作」；两个入口文案分别为「分类树设置」「列表设置」。
- 走查后已用演示面板「重置演示数据」恢复种子数据（faults 清空、L2 名称恢复「设备点检」）。

## 问题清单逐条处理

| 编号 | 结论 | 说明 |
|---|---|---|
| C-01 | 已修 | 草稿行菜单名后加 `Tag 草稿`（`isDraftOnly`），实测 2 个草稿行 |
| C-02 | 已修 | 表上方显示「共 N 个菜单」/「命中 N 个菜单」 |
| C-03 | 不修 | Nit；需要改动 `engine/rules/consoleTree.ts` 的命中信息消费方式，超出本任务可改文件（规则层归 T02，跨任务） |
| C-04 | 已修 | 空态改「暂无版本说明」；操作人加载失败显示 Alert + 重新加载 |
| C-05 | 不修 | Nit；保留全局禁用以免并发行操作同时跳转，风险大于收益 |
| C-06 | 不修 | Nit；树表高度魔法数属既有实现，本轮验收只要求 1280 无页面横向滚动 |
| C-07 | 已修 | 失败 `Result` 增加 `subTitle={error.message}` |
| C-08 | 已修 | 关闭后焦点回到触发「版本说明」按钮（按行 key 保存按钮 ref） |
| C-09 | 已修 | 列宽 216/96/112/96/144/148，`scroll.x=860`；1280 下页与表都无横向滚动 |
| C-10 | 已修 | 空态改 antd `Empty` 并内嵌「重置筛选」 |
| C-11 | 已修 | 版本说明时间改 `fmtDateTime` 到分钟 |
| W-01 | 已修 | 自定义 `ConflictModal`，`keyboard={false}`、`mask.closable={false}`；默认焦点「继续编辑」；danger「载入最新草稿」+ 二次确认 |
| W-02 | 已修 | `dirty` 时注册/移除 `beforeunload`；保存后同步移除 |
| W-03 | 已修 | 离开弹窗内保存失败不再关闭弹窗，显示 `role=alert` 错误文案并可重试 |
| W-04 | 已修 | `submitting: 'save' \| 'publish' \| null`，发布按钮显示「发布中…」 |
| W-05 | 已修 | 离开弹窗 danger 最左（`marginRight:auto`），继续编辑居中，保存草稿 primary 最右；实测 x=557/845/941 |
| W-06 | 不修 | 按通用说明裁定：保持 T09 现状（校验失败关闭弹窗、显示问题清单并定位） |
| W-07 | 已修 | 问题清单按来源显示「草稿保存校验未通过，请修正后重新保存」/「发布校验未通过，请修正后重新发布」 |
| W-08 | 已修 | 问题清单可收起为条数入口，不再永久关闭；新增问题自动展开 |
| W-09 | 已修 | 标题带「共 N 项」，描述区 `maxHeight:200; overflow:auto` |
| W-10 | 已修 | 问题项改 `Typography.Link` + `whiteSpace:normal; word-break:break-word` |
| W-11 | 已修 | 加载态改为与页面同构的 `PageContainer` + 页签 + 禁用按钮 + `Skeleton` |
| W-12 | 已修 | 菜单表单用原生 `<label htmlFor>`；菜单名 `required`、`status="error"`、`aria-invalid`、`aria-describedby`；上级菜单/图标 `aria-required`/`aria-invalid` |
| W-13 | 已修 | 页签用 `<form noValidate onSubmit>`，菜单名称 `onPressEnter` 触发保存；实测 Enter 保存成功 |
| W-14 | 已修 | 403 Result 增加「返回控制台」 |
| W-15 | 已修 | 发布弹窗改默认 footer + `onOk`，确认按钮 loading 与「发布中…」 |
| W-16 | 已修 | 工作台与发布弹窗的加载失败展示 `error.message` |
| W-17 | 属于 R2-C | `shell/DemoPanel.tsx` 不在本任务可改文件内 |
| L-01 | 已修 | 预览里的查询/新增/批量/行操作全部 disabled，并加说明文案 |
| L-02 | 已修（本页） | 筛选列改 `xs=24 / sm=12 / lg=8 / xxl=6`，1280 下每列约 213px；与 Web 查询区共用栅格需要改 `shared/filters`，属 R2-C |
| L-03 | 已修 | 两个入口文案改为「分类树设置」「列表设置」 |
| L-04 | 已修 | 左栏 260 → 240 |
| L-05 | 不修 | Nit；预览表体按配置列宽内部滚动，页面本身不滚；合并预览卡会改变 PRD 结构 |
| P-01 | 不修 | 同 W-06 裁定 |
| P-02 | 已修 | 版本说明 `maxLength={200}`，保留 0/200 计数与超限提示 |

## verify --full 汇总输出

命令：`node scripts/lowcode/verify.mjs --full`，退出码 `0`。

```
✅ TypeScript（本模块错误 0 个）

✅ Biome lint

✅ Jest 单元测试
Test Suites: 60 passed, 60 total
Tests:       379 passed, 379 total

✅ 生产构建（max build）

================ 汇总 ================
✅ TypeScript（本模块错误 0 个）
✅ Biome lint
✅ Jest 单元测试
✅ 生产构建（max build）

全部通过
```

### npx antd lint

`npx antd lint src/pages/lowcode-engine --format json`：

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

## 与规格的偏差

1. **冲突确认框的渲染位置**：放在 `WorkbenchProvider` 内统一渲染（新增 `workbench/ConflictModal.tsx`），保存和发布共用同一实现；发布失败时先关闭发布弹窗再打开冲突框。
2. **问题清单不再可关闭**：改为「收起/展开」并保留条数入口，因此没有采用原 `closable`。
3. **旧草稿归一**：抽成 `workbench/normalizeSnapshot.ts` 纯函数，载入、首次 open、保存回写三处共用，避免三处逻辑漂移。
4. **列表预览筛选栅格**：只在本页做响应式；与 Web 查询区共用断点需要改 `shared/`，按规格划归 R2-C。
5. **离开弹窗保存失败文案**：WorkbenchContext 已经 toast 具体原因，弹窗内只放通用可重试提示，避免重复长文案。

## PRD 之外自拟的文案

- 冲突框：「草稿已更新」；「继续编辑会保留本地未保存的修改，再次保存时仍会提示冲突。」
- 二次确认：「载入最新草稿」/「载入后将丢弃本地未保存的修改，是否继续？」/「载入」/「取消」
- 离开弹窗失败：「保存失败，配置仍留在当前页。请修正后重试保存，或选择继续编辑、放弃本次未保存改动。」
- 问题清单草稿来源标题：「草稿保存校验未通过，请修正后重新保存」
- 版本说明空态：「暂无版本说明」；操作人失败：「操作人姓名加载失败，操作人一列暂显示为「—」」
- 控制台计数：「共 N 个菜单」/「命中 N 个菜单」；空态按钮「重置筛选」；草稿标签「草稿」
- 列表预览说明：「预览不展示业务数据，预览中的按钮不可操作」；入口「分类树设置」「列表设置」

## 待 Claude 确认

1. **W-15 Enter 提交**：antd Modal 默认 footer 下 `onOk` 已接确认逻辑，但 antd 本身没有把 Enter 映射到 `onOk`；当前实现与走查建议一致。若要求「任意位置 Enter 都提交」，需要额外键盘监听，可能影响版本说明 textarea 换行，建议保持现状。
2. **L-05 / C-03 / C-05 / C-06 四个 Nit 未修**，理由见上表；如需要可在后续任务处理。
3. **非本任务发现**：`engine/store.ts` 的 `loadState` 只接受 `schemaVersion === 1`，而 `contracts/types.ts` 的 `DemoState` 声明为 `2`；浏览器 localStorage 实际也是 `1`。未改动（T01/契约范围），请确认契约与 store 版本号是否应统一。
4. **W-03 只做了代码路径与结构验证**，没有在浏览器里单独注入「保存草稿失败」再走离开弹窗（演示面板的失败注入下拉在本轮自动化里选择操作不稳定）；冲突框路径与离开弹窗共用同一 `runSave`，行为一致。

## 参考的现有代码

未参考（本任务改动均为工作台/控制台交互与可访问性，不涉及 HSE 现有系统同名功能）。

## 提交列表

- `5350ad5f` `feat(lowcode): 工作台外框与配置端体验修复（R2B）`（代码与测试）
- 本提交：`docs(lowcode): 报告与走查截图（R2B）`（`reports/R2B.md` + `reports/R2B/*.png`）
