# FX2 报告

分支：`ydds123/lowcode-FX2`（从 `origin/feat/lowcode-engine` 拉出，`BASE_OK`）

任务：附件应用内预览、APP 明细按端呈现（`tasks/FX2-收尾打磨.md`）。

## 完成情况（逐条对应验收清单：✅ / ⚠️ 部分 / ❌ 未做 + 一句证据）

| 验收条目 | 结论 | 证据 |
|---|---|---|
| 只读「预览」改为应用内弹窗：图片用 antd `Image` 预览 | ✅ | Web 记录详情点 PNG 的「预览」后，页面出现 `.ant-image-preview` 预览层（应用内，未开新窗口），见 `reports/FX2/1-PNG图片预览.png` |
| PDF 用 `Modal` 内 `iframe`（约 70vh），标题为文件名 | ✅ | 点 PDF 的「预览」后，`.ant-modal-title` 为「检验报告.pdf」，弹窗内 `iframe` 的 `src` 为 `blob:http://localhost:8000/…`、高度 `70vh`，见 `reports/FX2/2-PDF弹窗预览.png` |
| 其他格式提示「该格式不支持在线预览，请下载后查看」 | ✅ | 由 Jest 用例覆盖：`AttachmentFieldView 其他格式提示不支持在线预览` |
| 没有文件内容时两个操作沿用「演示环境未保存文件内容，仅保留文件信息」 | ✅ | 由 Jest 用例覆盖：`本会话没有文件内容时沿用原来未保存内容的提示`；「下载」实现未改 |
| `DetailTableDrawer` 增加 `terminal`（默认 `web`）与 `allowEdit`，Web 调用处传入原判断结果 | ✅ | `allowEdit` 由 `CustomTableField` 按 `getRuntimeMeta(code, terminal)` 的 `allowedOps` 推导后传入；Web 走查「新增行 → 填值 → 保存」返回「明细已保存」，1 行明细回显，见 `reports/FX2/4-Web明细可编辑.png` |
| APP 详情传 `terminal='app'`，抽屉渲染在手机外框内（`getContainer` 指向内容区、占满宽度） | ✅ | APP 详情点「查看明细」后，`#lowcode-app-phone-content` 内出现 `.ant-drawer`，根元素 `style.position='absolute'`、`size='100%'`，抽屉显示「压力表读数」行，见 `reports/FX2/3-APP明细抽屉.png` |
| APP 权限按 APP 的 `allowedOps` 判断；王五（只读）没有编辑入口 | ✅ | 王五身份下 APP 明细抽屉只有「取消」，没有「新增行 / 保存 / 删除」；同一记录 Web 抽屉仍有「新增行 / 保存 / 删除」 |
| 浏览器控制台无运行时异常 | ✅ | `orca console --limit 200` 过滤 `Uncaught/TypeError/ReferenceError/Warning` 无命中；仅有仓库既有的 `[React Intl] Missing message: "menu.…"` fallback 日志 |
| `npx antd lint` 改动文件无 deprecated | ✅ | `npx antd lint src/pages/lowcode-engine --format json`：`issues: []`、`total: 0`、`deprecated: 0`（摘要见下） |
| `verify --full` 通过 | ✅ | 见下方原文与退出码 0 |

### 自动验收（对应的测试文件与用例名）

| 规格条目 | 测试 |
|---|---|
| `DetailTableDrawer` 在 `allowEdit=false` 时没有新增、删除、保存 | `shared/detail/__tests__/DetailTableDrawer.test.tsx`：`allowEdit=false 时没有新增、删除、保存`；`allowEdit=true 时恢复新增、删除、保存` |
| `terminal` 透传／按端判断权限（service 不收 `terminal`，改为调用方判断后传 `allowEdit`） | `shared/fields/__tests__/CustomTableField.test.tsx`：`APP 端按 app 的运行元信息判断，可编辑时有编辑入口`（断言 `getRuntimeMeta('LDG0001','app')`）、`Web 端按 web 的运行元信息判断…`（断言 `getRuntimeMeta('LDG0001','web')`）、`APP 端只读用户（王五）没有编辑入口` |
| APP 抽屉用 `getContainer` 渲染到手机外框内容区 | `DetailTableDrawer.test.tsx`：`terminal=app 时抽屉用 getContainer 渲染到手机外框内容区`（断言 `#lowcode-app-phone-content` 内出现 `.ant-drawer` 且 `position: absolute`） |
| 附件预览分支 | `shared/fields/__tests__/AttachmentField.test.tsx`：`PNG 在应用内用图片预览打开`、`PDF 在弹窗内用 iframe 打开，标题为文件名`、`其他格式提示不支持在线预览`、`本会话没有文件内容时沿用原来未保存内容的提示` |

测试说明：这几个测试渲染的是真实 `ledgerService` + 种子数据（`__resetStoreForTest()` 后补一个自定义表格字段），没有使用 `jest.mock`。原因是本仓库 Jest 的 esbuild transformer 对含 `jest.mock(` 的文件会先走 Babel（只挂了 `plugin-transform-modules-commonjs`，不剥 TS 类型），TSX 里写 `jest.mock` 会直接报「Cannot transform the imported binding…」。走真实 service 既绕开了这个限制，也顺带覆盖了权限判断链路。

### 界面验收（浏览器走查结果；📸 条目附截图文件名）

走查环境：`orca terminal create --command "node scripts/lowcode/dev.mjs"`（端口 8000），mock 账号 admin / ant.design 登录，Orca 内置浏览器。

准备数据（走查前置，不影响代码）：清空演示数据恢复种子（V2）→ 工作台「表单与字段配置」拖入「附件上传」「自定义表格」（表头加一列「检查项目」）→ 保存草稿 → 发布 V3（版本说明「FX2 走查：新增附件与自定义表格字段」）。随后在 Web 端新增记录「FX2 附件预览检查点」，上传 1 个 PNG 与 1 个 PDF。

| 条目 | 结论 | 证据 |
|---|---|---|
| 📸 「预览」在应用内弹窗显示（PDF）/ 图片预览（PNG） | ✅ | PNG：点「预览」出现应用内 `.ant-image-preview`；PDF：弹窗标题「检验报告.pdf」、`iframe` 高度 `70vh`、`src` 为 blob URL。截图 `reports/FX2/1-PNG图片预览.png`、`reports/FX2/2-PDF弹窗预览.png` |
| 📸 APP 详情「查看明细」在手机外框内打开，王五（只读）没有编辑入口 | ✅ | 王五身份下 APP 记录「气化区北侧巡检点」详情：无「编辑」；「查看明细」后抽屉在 `#lowcode-app-phone-content` 内打开，显示「压力表读数」，按钮只有「取消」。截图 `reports/FX2/3-APP明细抽屉.png` |
| 📸 Web 端明细的编辑与保存行为不变 | ✅ | 张三身份下 Web 记录详情「查看明细」：有「新增行 / 保存 / 删除」；新增一行填「灭火器压力表」后保存提示「明细已保存」，详情入口显示「1 行明细」。截图 `reports/FX2/4-Web明细可编辑.png` |
| Web 附件预览刷新后提示未保存文件内容 | ✅ | 预览逻辑沿用原提示；刷新后本会话 object URL 不存在时 `message.info('演示环境未保存文件内容，仅保留文件信息')`（Jest 用例覆盖） |

`npx antd lint` 摘要（原文）：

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

## verify --full 汇总输出（原文粘贴）

```
✅ TypeScript（本模块错误 0 个）

✅ Biome lint

✅ Jest 单元测试
Test Suites: 57 passed, 57 total
Tests:       367 passed, 367 total

✅ 生产构建（max build）

================ 汇总 ================
✅ TypeScript（本模块错误 0 个）
✅ Biome lint
✅ Jest 单元测试
✅ 生产构建（max build）

全部通过
```

退出码 0。说明：本工作区的 DSH 沙箱会拦截校验脚本内部带管道的子进程（`spawn EPERM`），上述 `verify --full` 是按 WORKER.md 方式在放宽一次命令权限下运行的，`scripts/` 未改。

## 与规格的偏差（做了什么不同的决定、原因）

1. **调用链上多改了两个「调用处」文件**：`shared/FormRenderer.tsx`、`shared/fields/registry.tsx` 各加一个可选 `terminal`，由 `FieldBlock` 透传给字段 `View`。原因：APP 详情里自定义表格是「查看模式」渲染，`CustomTableFieldView` 原来拿不到 `terminal`，无法按端取 `getRuntimeMeta`；这两个文件是字段组件的直接调用处，改动只是透传一个可选属性，Web 不传时行为不变。
2. **APP 抽屉的容器由调用方（`AppRecordDetail`）提供**：在详情内容外包一层 `#lowcode-app-phone-content`（`position: relative; height: 100%`），`DetailTableDrawer` 在 `terminal='app'` 时用 `getContainer` 指向该元素、`rootStyle={{ position: 'absolute' }}`、`size='100%'`；打开时先把该内容区滚到顶部，保证抽屉完整覆盖手机屏幕。没有改 `PhoneFrame`（不在交付物内）。
3. **`terminal` 没有继续下传到 service**：`listDetailRows`／`saveDetailRows` 契约里没有 `terminal`，按规格允许的方式改为「调用方按端判断后传 `allowEdit`」。因此 APP 明细的「能不能编辑」由 APP 的 `allowedOps` 决定，但真正写入时 service 内部仍按 Web 权限兜底（见「待 Claude 确认」）。
4. **APP 明细批改同步收口**：`DetailBatchModal` 现在接收 `terminal` 并透传给 `batchUpdateDetailRows`（该契约本身带 `terminal`），APP 端可批改列按 `editable` 过滤，与 `detail.ts` 的 `isBatchColumn` 一致。
5. **为 Jest 渲染给 3 个组件补了 `import React`**：仓库 Jest 走 classic JSX 转换，`AttachmentField.tsx`、`DetailTableDrawer.tsx`、`CustomTableField.tsx` 原先没有默认导入 React，测试渲染会报 `React is not defined`；补默认导入不影响 umi 构建。

## PRD 之外自拟的文案

- 「该格式不支持在线预览，请下载后查看」（附件预览不支持的格式；PDF/图片之外）
- 其余沿用原文案：「演示环境未保存文件内容，仅保留文件信息」「明细已保存」「暂无明细」等未改。

## 参考的现有代码

- `E:\HSE\welleyao-hse-web\src\components\FileOffice\index.vue`：只读文件的「预览」是应用内 `el-dialog`（固定标题「文件预览」、80% 宽、按后缀渲染 PDF/图片等，不支持的格式提示「暂不支持该格式文件预览」），「下载」才开新窗口。本次按规格采用「应用内弹窗」的交互形态，但标题改为规格要求的文件名，PDF 用 `iframe` + 70vh，其他格式提示文案按本任务自拟。
- `E:\HSE\welleyao-hse-web\src\components\ImagePreview\index.vue`：图片用 `el-image` 的 `preview-src-list` 做应用内大图预览，对应本次用 antd `Image` 的 `preview`。
- `E:\HSE\welleyao-hse-web\src\views\app\filePreview\index.vue`：移动端按后缀分派预览（图片原生渲染、文档在线预览或提示「该格式暂不支持在线预览」），仅作为预览分派的参考。

## 待 Claude 确认

1. **APP 明细写入仍按 Web 权限兜底**：`saveDetailRows`／`listDetailRows` 契约没有 `terminal`，本任务按要求没有改契约。演示里所有账号 Web/APP 权限同时存在，所以走查无感；若以后出现「只有 APP 权限」的账号，APP 明细读取/保存会被 service 按 Web 权限拒绝。需要的话请把 `terminal` 加进契约（与 T18 报告第 2 条同一类已知限制）。
2. **APP 明细抽屉的滚动处理**：为保证抽屉完整覆盖手机屏幕，打开时会把 `#lowcode-app-phone-content` 滚到顶部；关闭后不恢复原滚动位置（演示可接受）。若希望保留滚动位置，可后续在抽屉关闭时恢复 `scrollTop`。
3. **演示面板「重置演示数据」走查时两次点击后数据未复位**（控制台仍显示上一版本 V3）；改用清空 `lowcode-demo:v1` 后刷新恢复种子。未改该逻辑（不在 FX2 交付物内），如需排查可另开任务。

## 提交列表

- `feat(lowcode): 附件应用内预览与 APP 明细按端呈现（FX2）`
  - `shared/fields/AttachmentField.tsx`：只读预览按图片/PDF/其他分流，图片用 `Image` 预览、PDF 用 `Modal + iframe`（标题为文件名，高度 70vh），无内容时沿用原提示
  - `shared/detail/DetailTableDrawer.tsx`：`allowEdit` + `terminal` 属性；APP 端 `getContainer` 指向手机外框内容区、`size='100%'`、绝对定位；批改透传 `terminal`
  - `runtime/app/AppRecordDetail.tsx`：提供 `#lowcode-app-phone-content` 容器
  - `shared/fields/CustomTableField.tsx`：按 `terminal` 取运行元信息并推导 `allowEdit`，透传给抽屉
  - `shared/FormRenderer.tsx`、`shared/fields/registry.tsx`：`terminal` 透传给字段只读渲染
  - 新增测试：`shared/detail/__tests__/DetailTableDrawer.test.tsx`、`shared/fields/__tests__/CustomTableField.test.tsx`、`shared/fields/__tests__/AttachmentField.test.tsx`
  - 报告与截图：`docs/lowcode-engine-demo/reports/FX2.md`、`reports/FX2/*.png`
