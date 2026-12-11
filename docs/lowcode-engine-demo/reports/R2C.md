# R2C 报告（Web 运行端、明细、重复清理、角色授权、演示面板、共享组件）

分支：`ydds123/lowcode-R2C`
基线：`32b9eb29`（`origin/feat/lowcode-engine`，`git merge-base --is-ancestor` 校验通过）
工作区：`lowcode-R2C`

## 完成情况（逐条对应验收清单：✅ / ⚠️ 部分 / ❌ 未做 + 一句证据）

### 规格「重点（必须做到）」

| # | 结果 | 证据 |
|---|---|---|
| 1. R-23 明细抽屉加载中或失败时「新增行」「批量修改」禁用 | ✅ | 注入「读取明细」失败后打开抽屉：`新增行 disabled=true`、`批量修改 disabled=true`、`保存 disabled=true`，失败 Alert 里的「重新加载」按钮 `disabled=false`；截图 `reports/R2C/03-detail-read-failed.png` |
| 2. FormRenderer 用 label 关联控件；错误用 `aria-invalid` + 关联说明；保存校验失败滚动到首个错误并提示数量 | ✅ | 新增抽屉点「保存」：toast 与顶部 `role=alert` 均显示「有 1 项未通过校验，请检查标红的字段」，`input#control-…` 带 `aria-invalid="true"`、`aria-describedby` 指向错误说明，焦点落在 `[data-field-id="fld-l1-name"]` 内控件且该字段在视口内（top 180 / bottom 256）；`label[for]` 与控件 id 一一对应；截图 `reports/R2C/02-validation-focus-1440.png` |
| 3. 图标按钮补中文 `aria-label`（含页面返回按钮、演示面板悬浮球） | ✅ | 记录详情返回按钮 `aria-label="返回台账列表"`、`title` 同步为中文；悬浮球 `aria-label="演示控制"`；版本列表头说明改为可聚焦按钮 `aria-label="版本说明：当前版本与历史版本的区别"`；演示面板规则删除按钮 `aria-label="删除失败注入规则 fault-…"` |
| 4. 演示面板可收起、不遮挡操作 | ✅ | 右下角容器 `pointer-events:none`，身份 `Tag` 也 `pointer-events:none`，只有悬浮球可点；抽屉里「在右下角显示当前演示身份」开关可隐藏 Tag（实测关闭后 DOM 中身份 Tag 数为 0） |

### 规格「验收（📸）」

| # | 结果 | 证据 |
|---|---|---|
| 1. 注入明细读取失败：「新增行」「批量修改」禁用，「重新加载」可用 | ✅ 📸 | 见「重点 1」；截图 `03-detail-read-failed.png`（1440×900） |
| 2. Web 新增表单只用键盘填写并保存；校验失败时焦点或视口到达第一个错误 | ✅ 📸 | 键盘路径：聚焦「新增」→ Enter 打开 → Tab 到「巡检点名称」→ 输入「键盘录入巡检点」→ Tab 13 次到「保 存」→ Enter，提示「创建成功」并生成记录 10026；另一轮直接保存空表单，焦点落在首个错误字段（见「重点 2」）。截图 `02-validation-focus-1440.png` |
| 3. 桌面预览、APP 模拟器的表单和明细抽屉回归正常（各截一张） | ✅ 📸 | 桌面预览抽屉内 6 个 `label[for]` 全部指向存在的控件 id；APP 详情页「自定义表格明细」抽屉渲染在手机外框内容区（`#lowcode-app-phone-content` 内 `.ant-drawer` 存在），显示「检查项目」列与删除；APP 编辑表单 6 个 label 关联正常。截图 `05-desktop-preview.png`、`06-app-detail-drawer.png`、`07-app-edit-form.png` |

### 通用说明第 3 节（R2 共用验收）

| 项 | 结果 | 证据 |
|---|---|---|
| `verify --full` 通过 | ✅ | 见下方「verify --full 汇总输出」 |
| `npx antd lint` 改动文件无 deprecated | ✅ | `issues: []`、`deprecated: 0`（原文见下） |
| 浏览器控制台无运行时异常 | ✅ | `orca console` 只有 T01 遗留的 `[React Intl] Missing message: menu.*` 回退警告，无 JS 异常堆栈 |
| 1440×900 与 1280×800 截图 | ✅ | `01-ledger-1440.png`（1440×900，`innerWidth=1440`）、`08-ledger-1280.png`（1280×800，`innerWidth=1280`） |
| 键盘走主流程（Tab / Enter / Esc） | ✅ | Tab 顺序到达全部字段与「取消 / 保存」；查询区输入后 **Enter 触发查询**（出现「未找到符合条件的记录」）；抽屉与演示面板 Esc 可关闭；校验失败后焦点自动落到首个错误字段 |

### 自动验收（对应的测试文件与用例名）

| 规格条目 | 测试文件 | 用例 |
|---|---|---|
| R-23 明细读取失败时「新增行」「批量修改」禁用、「重新加载」可用 | `shared/detail/__tests__/DetailTableDrawer.test.tsx` | 「读取失败时「新增行」「批量修改」禁用，「重新加载」可用」 |
| R-24 删除明细行后清空选择集 | 同上 | 「删除已选明细行后清空选择集，批改提示先选择（R-24）」 |
| R-15 label/控件关联 + 错误 aria 关联 | `shared/__tests__/FormRenderer.test.tsx` | 「字段名用 label 关联控件：htmlFor 指向控件 id，必填标 aria-required」「校验失败时控件标 aria-invalid，并用 aria-describedby 关联错误说明」 |
| R-14 查看态字段名次要色 | 同上 | 「查看模式下字段名用次要色，与值形成层级」 |
| R-16 错误数量与首个错误定位 | `shared/__tests__/formErrors.test.ts` | 「按字段顺序取第一个校验失败的字段」「错误数量提示文案带条数」「把焦点移到指定字段的第一个可编辑控件」 |
| R-16 抽屉校验失败提示数量并定位 | `runtime/web/__tests__/RecordFormDrawer.test.tsx` | 「校验失败时提示错误数量，并把焦点移到第一个错误字段」 |
| R-18 关闭前未保存确认 | 同上 | 「关闭时若无未保存输入，直接关闭」「关闭时若有未保存输入，先确认再放弃（R-18）」 |
| R-20 / R-21 批量对象标识（业务编号/主标题优先） | `shared/__tests__/recordLabel.test.ts` | 「优先业务编号」「没有业务编号时用列表首列的值」「结果项把业务标识放在前面，记录 ID 只作补充」「找不到对象时回退到记录 ID」 |

## 问题逐条结论（`research/ux-audit.md` 第 6、7 节 + 第 9 节落在 `shared/` 的部分）

### 第 6 节 Web 台账 / 记录详情 / 明细

| 编号 | 严重度 | 结论 | 说明 |
|---|---|---|---|
| R-01 | Should fix | 已修 | 分类侧栏改为 `role=tree` / `treeitem`，补 `aria-level`、`aria-selected`、`aria-current`；验证：`button[role=treeitem][aria-selected=true]` 存在 |
| R-02 | Nit | 已修 | 计数加载时每一行都渲染 `Spin` 占位，不再只有「全部」行有加载态 |
| R-03 | Should fix | 已修 | 查询区改 `Row/Col`（xs=24 / sm=12 / md=8 / xl=6）栅格，超过 4 个条件折叠为「展开更多/收起条件」，按钮组 `justify-content:flex-end`；实测 1280 下条件一行、按钮右端 = 卡片右端 −5px |
| R-04 | Should fix | 已修 | 查询区包 `<form>`，「查询」为 `htmlType=submit`；实测输入框内按 Enter 触发查询（出现「未找到符合条件的记录」） |
| R-05 | Nit | 已修 | `handleQuery` 恒递增 `refreshTick` 并给「查询」按钮 `loading`，条件未变时也可当刷新用 |
| R-06 | Should fix | 已修 | 查询失败时只渲染失败 Alert（带 `description` 与「重新查询」），不再同时渲染表格与空态；实测 `hasTable=false`、无「暂无台账记录」 |
| R-07 | Should fix | 已修 | 台账/记录元信息读取失败：`Result` 加 `subTitle` 说明，主按钮改为「重新加载」，「返回」降为次按钮；实测按钮顺序与语义正确 |
| R-08 | Should fix | 已修 | 选项来源 / 人员 / 部门任一失败时，台账页与详情页统一显示「…加载失败，筛选与显示可能不完整」+「重新加载」；分类树读不到来源时不再整块静默消失；实测横幅出现且可重试 |
| R-09 | Should fix | 已修 | 超过 20 字的文本改为可聚焦的纯文本 `button` + `Tooltip`（悬浮与聚焦都能读全文），列表与重复清理页一致 |
| R-10 | Should fix | 已修 | 版本列表头说明图标改为 `<button>`，`aria-label="版本说明：当前版本与历史版本的区别"`，键盘可聚焦 |
| R-11 | Nit | 已修 | 分页加 `showTotal`（实测「共 25 条」）；总数变小导致页码越界时回退到最后一页 |
| R-12 | Nit | 已修 | 首次加载不再显示错误标题「台账」，改为无标题骨架（标题在数据到达后一次性出现） |
| R-13 | Should fix | 已修 | `NOT_FOUND` 显示「记录已删除」+「该记录已删除，已退出业务查询。」+ 主按钮「返回列表」；其他错误才给「重新加载」。实测访问不存在记录 ID 走此分支 |
| R-14 | Should fix | 已修 | 查看态字段名用 `rgba(0,0,0,0.45)`（实测），与值形成层级 |
| R-15 | Should fix | 已修 | 表单项用 `<label htmlFor>` 关联控件（控件透传 `id`/`aria-invalid`/`aria-describedby`/`aria-required`）；复合控件（附件/富文本/地图/自定义表格）用 `fieldset` + `aria-labelledby`；查询区 label 也补了 `htmlFor` |
| R-16 | Should fix | 已修 | 校验失败：toast + 抽屉顶部 Alert 提示「有 N 项未通过校验，请检查标红的字段」，并把视口/焦点带到首个错误字段（实测） |
| R-17 | Should fix | 已修 | 抽屉 `closable={!submitting}`、`keyboard={!submitting}`，提交中不能用 X / Esc 关闭 |
| R-18 | Should fix | 已修 | 关闭/取消时若有未保存输入，先弹「表单尚未保存，是否放弃本次输入？」（放弃 / 继续编辑）；Jest 覆盖 |
| R-19 | Nit | 已修 | 抽屉标题改为「新增{台账名}记录 / 编辑{台账名}记录」，实测「新增巡检点台账记录」 |
| R-20 | Should fix | 已修 | 批量确认框在字段清单后列出「所选对象」逐条标识（业务编号优先，其次列表首列） |
| R-21 | Should fix | 已修 | 批量结果失败项显示「业务编号/主标题（记录 ID：…）」，不再只给内部 ID；明细批改结果与确认按「第 N 行（首列值）」标识 |
| R-22 | Nit | 已修 | 「全选本页」改为 `Checkbox`（支持 `indeterminate`、再点取消全选），并显示「已选 X / 本页 N 条」 |
| R-23 | Blocking | 已修 | 见「重点 1」；加载中/失败时「新增行」「批量修改」「保存」同时禁用 |
| R-24 | Should fix | 已修 | 删除明细行时同步从 `selectedRowIds` 移除；Jest 覆盖（删唯一行后点「批量修改」提示「请先选择记录」） |
| R-25 | Should fix | 已修 | 明细抽屉「选项来源加载失败」改为 `Alert` + 「重新加载」，不再只有灰字 |
| R-26 | Nit | 已修 | 明细批改确认文案改为「将修改 N 行明细的以下列」，对象列表用「所选行」 |

### 第 7 节 重复清理 / 角色授权 / 演示面板

| 编号 | 严重度 | 结论 | 说明 |
|---|---|---|---|
| D-01 | Should fix | 已修 | 重复清单读取失败时只渲染失败 Alert（带 `description` 与「重新查询」），空态卡片不再同时出现；实测 `emptyCount=0`、「当前没有可处理的重复记录」不出现 |
| D-02 | Nit | 已修 | 空态改为 `Empty` + 原文案「当前没有可处理的重复记录」（实测 `.ant-empty` 存在） |
| D-03 | Should fix | 已修 | 「永久删除」改为吸底操作条，左侧常显「已选 N 条」；实测滚动区底部可见，未选时按钮禁用 |
| D-04 | Nit | 已修 | 删除进行中：表格 `Spin`、行复选框禁用、「检查/重置/输入框」禁用 |
| D-05 | Nit | 已修 | 检索区补「重置」，「检查」按钮显示 `loading`，删除中禁止再检查 |
| D-06 | Should fix | 已修 | 当前角色有未保存修改时切换角色先确认（「当前角色有未保存的授权修改，切换后将丢失」/ 放弃修改 / 继续编辑），角色列表项显示「未保存」Tag；实测弹窗出现且选中角色未切换 |
| D-07 | Should fix | 已修 | 每个页签上方显示「已授权 N 个菜单 / M 个按钮」（实测「已授权 10 个菜单 / 4 个按钮」，全选后变 19/5），并补「全选 / 清空」（父子不联动按既定规格） |
| D-08 | Should fix | 已修 | 保存改为吸底条，显示「有未保存的修改 / 暂无未保存的修改」，首屏可见（实测 1440×900 下 top≈856） |
| D-09 | Nit | 已修 | 已停用菜单 `disableCheckbox`（实测禁用的 checkbox 24 个），并补「已停用的菜单授权后也不生效。」说明 |
| D-10 | Should fix | **不修（属于 R2-B）** | 问题在 `console/index.tsx` 的 `useServiceRequest` 依赖，不在本任务可改文件范围 |
| D-11 | Should fix | 已修 | 失败注入四个控件用 `Form.Item label + htmlFor` 关联（快照里 combobox 的可访问名为「操作」「失败方式」「提示文字」「仅生效一次」），「添加」改为独占一行整宽 |
| D-12 | Nit | 已修 | 「仅生效一次」`Switch` 补 `aria-label` + `id` |
| D-13 | Should fix | 已修 | 注入列表显示「操作 / 方式 / 仅一次」+「提示文字：…」，并说明一次性规则触发后自动移除 |
| D-14 | Should fix | 已修 | 「重置演示数据」改为 `Modal.confirm`，逐条列出会丢失的内容，危险主按钮「清空并重置」；实测弹窗文案完整 |
| D-15 | Should fix | 已修 | 右下角容器与身份 Tag `pointer-events:none`（只悬浮球可点），Tag 可通过抽屉开关收起（实测收起后身份 Tag 数为 0）；悬浮球 `aria-label="演示控制"` |
| D-16 | Nit | 部分修 | 「模拟他人保存草稿」改为选台账后弹确认再执行；四个分区未重排（属于观感优化，未做，理由：改动面大且不影响可用性） |

### 第 9 节 跨页一致性（落在 `shared/` 与本人文件的部分）

| 项 | 结论 | 说明 |
|---|---|---|
| 3. 空态统一 `Empty` | 已修 | 重复清理页改用 `Empty`；台账表格沿用 antd Table 内置 `Empty` + 原文案（「暂无台账记录」「未找到符合条件的记录」） |
| 5. 表单语义 | 已修 | `FormRenderer`、查询区、演示面板、明细抽屉单元格（`aria-label` = 列名）统一补 label/aria；未新增共享原语（按裁定在各文件就地修） |
| 6. icon-only 按钮中文名称 | 已修 | 返回按钮、演示悬浮球、版本说明图标、明细侧图标；见「重点 3」 |
| 7. 时间精度 | 不修（属于 R2-B） | `shared/format.ts` 归 R2-B，本任务未改 |
| 1. 主/次/危险按钮顺序 | 已修 | 本次涉及的失败态、抽屉页脚、吸底条统一「返回/取消在左、主操作在右、危险按钮 `danger`」 |
| 8. 演示外壳侵入业务区 | 已修 | 见 D-15（不拦点击 + 可收起） |

## verify --full 汇总输出（原文粘贴）

```text
✅ TypeScript（本模块错误 0 个）

✅ Biome lint

✅ Jest 单元测试
Test Suites: 61 passed, 61 total
Tests:       387 passed, 387 total

✅ 生产构建（max build）

================ 汇总 ================
✅ TypeScript（本模块错误 0 个）
✅ Biome lint
✅ Jest 单元测试
✅ 生产构建（max build）

全部通过
```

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

## 界面走查记录（1440×900 / 1280×800，admin / ant.design）

| 页面 | 结论 | 证据 |
|---|---|---|
| Web 台账 | ✅ | 查询区 4 个条件一行 +「展开更多 / 查询 / 重置」右对齐；分页「共 25 条」；无横向滚动（1280 下 `scrollWidth=clientWidth`） |
| 新增抽屉（键盘） | ✅ | 键盘打开、填写、Tab 13 次到「保存」、Enter 提交 →「创建成功」，生成记录 10026 |
| 新增抽屉（校验失败） | ✅ | 数量提示 + 焦点定位 + 错误 aria 关联 + 顶部汇总 Alert |
| 记录详情 | ✅ | `记录加载失败` 与 `记录已删除` 分支各自正确；字段名次要色；返回按钮中文名称 |
| 明细抽屉（失败 / 正常） | ✅ | 失败：三个操作按钮禁用 + 重新加载可用；正常：`暂无明细` → 新增行 → 填「出口压力」→ 保存 →「明细已保存」，落库 `cells.dc-1-mxiloqrh=出口压力` |
| 重复清理 | ✅ | 失败态与空态互斥（注入 `listDuplicateGroups` 失败）；空态 `Empty`；吸底「已选 0 条 / 永久删除」；「检查 / 重置」在检索区 |
| 角色授权 | ✅ | 计数「已授权 10 个菜单 / 4 个按钮」（全选后 19/5）、未保存 Tag、切换角色确认、保存吸底可见、停用节点不可勾选 |
| 演示面板 | ✅ | 控件标签/开关名称、规则列表提示文字、重置后果清单、身份标签可收起、悬浮球中文名称 |
| 桌面预览 | ✅ | 抽屉内 6 个 label 关联正确 |
| APP 模拟器 | ✅ | 卡片列表 → 详情 →「自定义表格明细」抽屉在手机外框内；编辑表单 label 关联正确 |
| 控制台 | ✅ | 无运行时异常，只有既有的 `[React Intl] Missing message` 回退警告 |

📸 截图（`docs/lowcode-engine-demo/reports/R2C/`）：
`01-ledger-1440.png`、`02-validation-focus-1440.png`、`03-detail-read-failed.png`、`04-detail-drawer-normal.png`、`05-desktop-preview.png`、`06-app-detail-drawer.png`、`07-app-edit-form.png`、`08-ledger-1280.png`。

## 与规格的偏差

1. **修改了 `shared/fields/**` 的 8 个控件与 `registry.tsx`**：`FieldEditProps` 新增可选 `controlId / describedBy / invalid`，各控件把 `id` 与 `aria-*` 透传给原生控件。规格要求「表单项与控件关联 label（`htmlFor`／`id`）」，不改控件无法把 id 落到真正的 input 上；都是可选参数，对既有调用方（桌面预览、APP、批量修改）零影响。
2. **返回按钮的中文名称用 DOM 补丁实现**（`shared/a11y.ts` 的 `useBackButtonLabel`）：`@ant-design/pro-layout` 的 PageHeader 把返回按钮写死成 `<div role="button" aria-label="back">`（`es/components/PageHeader/index.js:15-31`），props 无法改。不改 node_modules、不改 `src/components`，挂载后改写 `aria-label`/`title`，找不到元素时无副作用。若编排方不接受这种写法，请给一个可改文件的口子或让上游组件支持 `backIcon` 之外的名称。
3. **`shared/fields` 之外新增了 3 个 `shared/` 小文件**：`formErrors.ts`（首个错误定位与数量文案）、`recordLabel.ts`（批量对象标识）、`a11y.ts`（返回按钮名称）。`rules/` 是别的任务的文件，按「只改可改文件」把它们放在 `shared/`。
4. **明细抽屉「已停用菜单不可勾选」只作用于角色授权页的菜单树**；明细/表单控件不受影响。
5. **`resolveCategoryNodes` 来源失败时分类树仍不渲染**（沿用既有行为），改为在台账页顶部给出统一的选项来源失败横幅 + 重试；彻底修复需要分类侧栏在来源失败时也显示失败态，但那会与「分类配置来源未启用的空态」混淆，留待确认。

## 本机环境问题（不进入提交）

1. **`verify.mjs` 在默认 workspace-write 沙箱下会假失败**：`spawnSync` 捕获 `npx` 子进程 stdio 被沙箱以 `EPERM` 拒绝，Jest / Biome 输出为空被判 ❌（与 `reports/R1B.md`、`reports/R1C.md` 记录一致）。本次用 `danger-full-access` 跑一次真实校验，结果见上。
2. **UMI 的 MFSU/esbuild 缓存**：本机 `esbuild.exe` 无法在 `node_modules/.cache` 下建目录（Node 自身 `fs.mkdir` 可写、esbuild 子进程不可写）。按既往工作区做法把 `node_modules/.cache/mfsu` 设为指向 `.temp/mfsu-real` 的目录联接（junction）后开发服务器正常（8003 端口）；该操作只落在 gitignore 的 `node_modules/` 与 `.temp/`，未改仓库文件。开发服务器通过 Orca 终端启动。
3. **`git fetch origin feat/lowcode-engine` 失败**：`E:/…/.git/worktrees/lowcode-R2C/FETCH_HEAD` 权限被拒（工作区外），已用现有 `origin/feat/lowcode-engine`（与 `HEAD` 相同 `32b9eb29`）验证 `BASE_OK`，处理方式同 `reports/T13.md`。
4. **走查用的演示数据**：本工作区浏览器 origin（`localhost:8003`）里留有上一个使用该端口的会话数据（L1 已有 V3、含一个未配置的自定义表格字段）。为让「明细抽屉」相关条目可走查，我在工作台里给该自定义表格补了 1 列「检查项目（必填/可编辑/可批量修改）」并发布为 **V4**，再用键盘新增记录 10026、填了一条明细；这些只是浏览器本地演示数据，不影响仓库与其它工作区，最后已清空全部失败注入规则。

## PRD 之外自拟的文案

- 「有 N 项未通过校验，请检查标红的字段」（抽屉顶部汇总 Alert 与 toast）
- 「表单尚未保存，是否放弃本次输入？」「放弃」「继续编辑」（新增/编辑抽屉关闭确认）
- 「选项来源或人员、部门数据加载失败，筛选与显示可能不完整」
- 「请重新加载；若仍失败，请联系台账配置人员核对入口与授权。」（台账/记录元信息失败副标题）
- 「该记录已删除，已退出业务查询。」（`记录已删除` 的副标题）
- 「共 N 条」（分页总数）
- 「展开更多 / 收起条件」（查询区折叠）
- 「所选对象：」「所选行：」「第 N 行（{首列值}）」（批量确认与结果）
- 「当前角色有未保存的授权修改，切换后将丢失」「放弃修改」（切换角色确认，D-06）
- 「已授权 N 个菜单 / M 个按钮」「已停用的菜单授权后也不生效。」（角色授权）
- 「在右下角显示当前演示身份」（演示面板开关）
- 「将清空以下内容并恢复初始演示数据，操作不可恢复：…」「清空并重置」（重置演示数据确认，后果逐条列）
- 「「仅一次」的规则触发后自动移除，不会留在列表里。」（失败注入列表说明）
- 「已选 N 条」「已选 X / 本页 N 条」「有未保存的修改 / 暂无未保存的修改」

## 待 Claude 确认

1. `shared/a11y.ts` 用 DOM 补丁改 PageHeader 返回按钮的中文名称，是否可接受；若不可接受，请给出可改 `@ant-design/pro-layout` 之外的替代口子。
2. R-08 中「分类树来源读取失败」目前只做页面级横幅 + 重试，未在侧栏内单独做失败态。是否需要在侧栏内加「分类读取失败 + 重试」，还是维持「配置未启用时整块不渲染」的现有表现？
3. R-22 因为种子台账 L1 未开启「表单批量操作」，浏览器里无法进入批量模式，只在 Jest + 代码层验证了「已选 X / 本页 N」与 indeterminate；如需界面证据，需要先在工作台开启该台账的批量白名单并发布（会影响演示数据）。是否需要在下一轮补？
4. D-16 只做了「模拟他人操作」的确认，四个分区未重排（观感类）。是否要求本轮完成？
5. 明细抽屉的「批量修改」按钮在 `allowEdit=true` 但没有任何可批改列时不渲染（既有行为）。R-23 只保证「渲染出来时」在加载/失败中禁用，是否要改成始终渲染并禁用？

## 参考的现有代码

未参考（本次全部按规格、PRD 4.1/5.3/5.6/5.7 与仓库现有页面写法实现；本机 `E:\HSE` 未查阅）。

## 提交列表

- `87ae0065` feat(lowcode): 修复运行端与共享组件的体验问题（R2C）
- `docs(lowcode): 补充 R2C 报告与界面走查截图`（本报告所在提交）
