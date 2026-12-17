# FX3 报告

分支：`ydds123/lowcode-FX3`

## 完成情况（逐条对应验收清单）

### 自动验收（`src/pages/lowcode-engine/**/__tests__/`）

1. ✅ `saveRecord` 提交「承包商公司」来源的已停用/不存在选项 → `VALIDATION` 且 issue 定位到字段；有效选项通过。
   - `engine/rules/__tests__/runtimeSave.test.ts` ›「saveRecord 的选择器候选校验（FX3 第 1 节、契约 v1.2 第 5 节）」：
     - 已停用或不存在于业务数据的选项：VALIDATION 并定位到字段（issue 为 `{tab:'form', target:'fld-l1-contractor', message:'承包商公司的选项已失效，请重新选择'}`）
     - 业务数据里被停用的选项同样被拒
     - 有效选项正常保存
   - 附带服务端批量校验：`engine/rules/__tests__/batch-service.test.ts` ›「所选项已失效：逐条返回「选项已失效」，不写入」。
2. ✅ 分析对象来源的默认选项在 `initialValues` 中带入（运行端真机行为，不只是规则层）。
   - `runtime/web/__tests__/RecordFormDrawer.test.tsx` ›「新增抽屉的选择器默认值（FX3 第 1 节）」›「业务数据到达后，分析对象的默认选项已带入新增表单」（渲染真实抽屉，等 `listBusinessData` 返回后断言默认值「储罐区」出现在表单里）。
3. ✅ 逻辑表单目标字段标记删除后发布成功，V 快照中规则已裁剪；目标停用、不在画布仍被拦截。
   - `engine/rules/__tests__/publish.test.ts` ›「发布校验：逻辑表单目标字段（FX3 第 2 节）」：
     - 目标字段待删除不拦截发布：发布成功后 V 快照里该规则已裁剪（`logicRules` 为空、字段已清除）
     - 目标字段停用仍拦截发布
     - 目标字段不在画布上仍拦截发布
   - `pendingDeleteImpacts` 的「联动」：`engine/rules/__tests__/selectValidation.test.ts` ›「7. pendingDeleteImpacts 的「联动」覆盖逻辑表单」（R3 已有，本轮复核仍通过）。
4. ✅ 种子 L1 的 `allowedOps` 对张三含 `batchEdit`（Web、APP）。
   - `engine/rules/__tests__/runtimeQuery.test.ts` ›「种子 L1 开启表单批量操作：张三 Web 与 APP 的 allowedOps 都含 batchEdit（FX3 第 3 节）」（同时断言 `toolbarOps.batchEdit=true`、两端白名单为「巡检周期」「启用日期」）。
5. ✅ APP 触控尺寸 44px（对应 7.2 第 5 条，补充防回退测试）。
   - `shared/fields/__tests__/AttachmentField.test.tsx` ›「附件上传按钮的 APP 触控尺寸（R2-D A-03）」（APP 44px；Web 不设行内高度）
   - `shared/fields/__tests__/CustomTableField.test.tsx` ›「「查看明细」按钮的 APP 触控尺寸（R2-D A-03）」（同上）

因种子改动同步更新的既有断言（非新增行为）：`roleGrants.test.ts`（巡检点台账按钮 4→5）、`runtimeQuery.test.ts`（allowedOps 含 batchEdit）、`publish.test.ts`（1b 用例显式清空批量白名单以保留原意；关闭 APP 后按钮数 4→5）。

### 界面验收（先重置演示数据；Orca 内置浏览器，1440×1280 视口）

0. 前置：进入 `/lowcode-engine/console` →「演示控制」→「重置演示数据」→「清空并重置」，之后 `localStorage['lowcode-demo:v1']` 为 `{L1:2, L2:0, L3:0}`（种子状态）。走查结束后再次重置并复核为同一状态。

1. ✅ Web「巡检点台账」直接出现「表单批量操作」，批量修改 3 条成功；APP 标题栏出现「批量」。
   - Web：工具栏有「表单批量操作」按钮 → 勾选 3 条 → 「批量修改」弹窗只列「巡检周期」「启用日期」两项（与种子白名单一致）→ 选「巡检周期=每日」→ 确认页显示「将修改 3 条记录的以下字段 / 巡检周期：每日 / 所选对象：3 条」→ 提交后结果「已成功 3 项，失败 0 项」。
   - APP：`/lowcode-engine/app/ledger/LDG0001` 标题栏为「返回 / 筛选 / 批 量」，且批量改过的 3 条卡片显示「巡检周期：每日」。
   - 📸 `01-web-batch-toolbar.png`、`01b-web-batch-pick-cycle.png`、`01c-web-batch-result.png`、`01d-app-batch-toolbar.png`
2. ✅ 新建分析对象来源的选择器并设默认选项、发布，Web 新增时默认值已带入。
   - L1 表单设计器点组件卡片「选择器」→ 字段名称改「分析对象」→ 高级属性「选项来源=分析对象」「默认选项=储罐区」→ 保存草稿 → 发布 V3（确认框：`确认将『巡检点台账』发布为 V3？`，另有「选择器2：影响 表单」的待删除提示）→ 发布成功「已发布 V3」。
   - Web 台账点「新增」，抽屉里「分析对象」直接显示「储罐区」，无需手动选择。
   - 📸 `02-web-create-default-analysis-object.png`
3. ✅ L3 删除「挂牌督办单位」后发布：影响清单含「联动」，发布成功；「隐患等级」的逻辑表单规则已移除。
   - 表单设计器删除字段后卡片显示「该字段已标记删除，发布后清除」→ 保存草稿 → 发布确认框：「发布成功将永久清除以下字段的历史值 / 挂牌督办单位：影响 表单、联动」→ 确认发布成功。
   - 发布后画布不再有「挂牌督办单位」；选中「隐患等级」，高级属性里「是否逻辑表单」单选为「否」。
   - 📸 `03-publish-confirm-linked.png`、`03b-logic-form-removed.png`
4. ✅ 发布校验失败时，问题清单「定位」能跳到对应字段。
   - L1 新增一个未选来源的「选择器」→ 保存草稿 → 发布 → 失败并出现问题清单「发布校验未通过…」，该条带「定位」按钮（同时 toast「选择器：请选择选项来源。请修正后重新发布」）。
   - 先点「备注」使其选中（`aria-pressed: 选中字段：备注`），再点该条的「定位」：页签仍是「表单与字段配置」，选中态变成 `选中字段：选择器`，即跳到了对应字段。
   - 📸 `04-issue-locate-selected.png`
   - 同批验证 F-22：表未就绪时表单/列表页签的阻塞提示新增「去菜单配置」按钮（代码见 `workbench/index.tsx`；本次无法在浏览器复现 tableStatus≠ready 的台账，故只做代码层与点击路径确认）。
5. ✅ APP 筛选抽屉关闭按钮、明细与上传按钮在 APP 下达到 44px。
   - 筛选抽屉：`.ant-drawer-extra button` 实测 `44×44`（`aria-label="关闭筛选"`）。
   - 记录编辑页：「上传文件」实测 `44×110`（同一按钮在 Web 新增抽屉里为 `32` 高，外观未变）；「查看明细」实测 `44×72`。
   - 📸 `05-app-filter-close-44.png`、`05b-app-upload-44.png`
6. ✅ `verify --full` 通过（见下）；`npx antd lint src/pages/lowcode-engine --format json` → `total 0 / deprecated 0 / a11y 0 / usage 0 / performance 0`（改动文件无 deprecated）；走查全程控制台无运行时异常，只有既有的 `[React Intl] Missing message: "menu.111迭代"` 等回退提示（动态菜单名，改动前即存在，非本次引入）。

## verify --full 汇总输出（原文粘贴）

```
✅ TypeScript（本模块错误 0 个）

✅ Biome lint

✅ Jest 单元测试
Test Suites: 72 passed, 72 total
Tests:       462 passed, 462 total

✅ 生产构建（max build）

================ 汇总 ================
✅ TypeScript（本模块错误 0 个）
✅ Biome lint
✅ Jest 单元测试
✅ 生产构建（max build）

全部通过
```

antd lint 输出（原文摘要）：

```json
{
  "issues": [],
  "summary": { "total": 0, "deprecated": 0, "a11y": 0, "usage": 0, "performance": 0 }
}
```

## 与规格的偏差

1. **`selectSourceCtxOf` 的落点**：放在 `engine/service/runtime.ts` 并导出，`batch.ts`、`publish.ts` 复用它。规格允许改这三个文件但没指定新文件位置；README 第 5 节要求 service 按领域分文件、新建文件无人认领，因此没有新增 service 文件。
2. **运行端默认值的补齐方式**：抽屉/APP 新增表单先按空业务数据算初始值，业务数据到达后**只在用户尚未输入时**重算（`dirtyRef` 守卫）；预览页（桌面/移动端）把业务数据并入 loading 门，加载完才渲染表单。两种方式都不会覆盖用户已填内容，也没有给运行端新增整块 loading。
3. **APP 筛选抽屉关闭按钮**：antd v6 的 `Drawer` 没有关闭按钮的语义样式位，内置按钮实测固定 `24×24`，`closable={{closeIcon}}` 只放大图标不放热区。改为 `closable={false}` + header 的 `extra` 放一个 `44×44` 的 `Button`（`ICON_BUTTON_STYLE`），实测 `44×44`。
4. **问题清单「定位」的实现路径**：表单问题的定位靠画布卡片的 `aria-label`（`选中字段：X` / `分组：X`）找到节点后模拟点击并 `scrollIntoView`。原因：`workbench/form-designer/index.tsx` 与 `WorkbenchContext.tsx` 不在 FX3 可改文件清单里，无法通过 context 暴露「选中某个字段」的 API。
5. **非表单页签的「定位」**：只切到对应页签并把页面滚到顶部，不打开「列与显示 / APP 列表样式 / 分类树」的具体设置（同样受可改文件限制，见「待 Claude 确认」第 1 条）。
6. **种子 L1 的批量开关**：`l1Snapshot(withNote)` 被 V1、V2 共用，`toolbarOps.batchEdit` 改开关后 V1 也显示已开启；`schemaVersion` 保持 2（结构未变）。
7. **构建依赖**：本机沙箱下 `umi dev`/Jest 的子进程需要全权限才能写 `node_modules/.cache`，走查时把 `node_modules/.cache/mfsu` 作为 junction 指向工作区内 `.temp/mfsu-cache` 才启动了开发服务器；该目录在 `node_modules` 下、不进提交，`build` 未受影响。

## PRD 之外自拟的文案

- 「定位」（问题清单每条右侧的按钮，F-17）
- 「去菜单配置」（表未就绪阻塞提示的跳转按钮，F-22）
- 「关闭筛选」（APP 筛选抽屉关闭按钮的 `aria-label`，为屏幕阅读器补齐，视觉上不显示）
- 「巡检点台账-表单批量操作」（种子按钮权限项名称，沿用既有的「菜单名-操作名」拼接格式）

## 待 Claude 确认

1. 非表单页签（列表/菜单）的「定位」目前只切页签 + 滚到顶部。若要直接打开「列与显示」「APP 列表样式」「分类树」等具体设置，需要把 `workbench/list-config/**`、`workbench/menu/**` 纳入可改文件，或由这两个页签自己暴露「定位到 target」的入口。
2. **R2 的 F-17 滚动修复实际是空操作**：`form-designer/index.tsx` 里用 `document.getElementById('canvas-field-<id>')` 找画布卡片，但 `CanvasField.tsx` 没有给卡片设置这个 id（实测取不到节点），所以「保存失败后把出错字段滚到可视区域」并不会滚动。该文件不在 FX3 可改范围，本轮未修，建议后续任务在 `CanvasField` 卡片上加 `id={\`canvas-field-${field.id}\`}`（分组同理加 `canvas-group-<id>`）。本轮「定位」按钮自己调用 `scrollIntoView`，不依赖这个 id。
3. 规格写「Web、APP 白名单都勾『巡检周期』『启用日期』」——这两列在 V1 版本里也已存在，因此 V1 快照一并开启；如果希望历史版本保持「未开启」，需要给 `l1Snapshot` 增加参数并只对 V2 生效。
4. APP 端「上传文件」按钮在开启「强制拍照」的字段上文案是「拍照」，同样按 APP 44px 处理；如果两端口径要区分（例如只放大拍照不放大上传），请说明。

## 参考的现有代码

未参考（本轮改动都在契约/规则/服务层与既有组件内，未去 `E:\HSE` 查同名实现）。

## 提交列表

- `feat(lowcode): 选择器服务端校验补全与 R2/R3 收尾（FX3）`（见 `git log -1`）
