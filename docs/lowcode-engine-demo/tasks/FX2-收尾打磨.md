# FX2 收尾打磨（可选）：附件应用内预览、APP 明细按端呈现

> 单任务。执行流程：`docs/lowcode-engine-demo/WORKER.md`。工作区名 `lowcode-FX2`，报告写 `reports/FX2.md`。
> 来源：`reviews/W7-W9-review.md`。先读 `reports/T17.md` 待确认第 1 条、`reports/T18.md` 待确认第 3 条、`reports/T15.md` 待确认第 6 条。
> 参考现有系统：`E:\HSE` 下 welleyao-hse 项目里的 `FileOffice`（文件预览弹窗），规则见 `AGENTS.md`「参考现有系统代码」。

## 1. 附件应用内预览（`shared/fields/AttachmentField.tsx`）

- 只读展示里的「预览」改为在应用内弹窗：图片用 antd `Image` 的预览，PDF 用 `Modal` 内 `iframe`（高约 70vh），其他格式提示「该格式不支持在线预览，请下载后查看」（自拟）。弹窗标题为文件名。
- 「下载」保持现在的做法。本会话没有文件内容时，两个操作都沿用现有提示「演示环境未保存文件内容，仅保留文件信息」。

## 2. 明细抽屉按端呈现（`shared/detail/DetailTableDrawer.tsx`、`runtime/app/AppRecordDetail.tsx`）

- `DetailTableDrawer` 增加可选属性 `terminal`（默认 `web`）和 `allowEdit`（由调用方传入），不再用 `useParams().code` 自己去取运行元信息。Web 详情、编辑表单的调用处传入原来的判断结果，行为不变。
- APP 详情调用时传 `terminal='app'`，并让抽屉渲染在手机外框内：用 `getContainer` 指向外框内容区，`size` 占满外框宽度。权限按 APP 的 `allowedOps` 判断。

## 3. 交付物与验收

只改上面列出的三个文件及其调用处（`CustomTableField.tsx`、`runtime/web/RecordPage.tsx` 如有需要）和测试。不改契约、不新增依赖。

- Jest：`DetailTableDrawer` 在 `allowEdit=false` 时没有新增、删除、保存；`terminal` 透传到 `listDetailRows`／`saveDetailRows` 的权限判断（若 service 不收 terminal，就在调用方判断后传 `allowEdit`，报告说明）。
- 📸 界面：Web 详情里上传 PDF 后点「预览」，在应用内弹窗显示；PNG 用图片预览。APP 详情「查看明细」在手机外框内打开，王五（只读）没有编辑入口。Web 端明细的编辑与保存行为不变。
- 浏览器控制台无运行时异常；`npx antd lint` 中改动的文件没有 deprecated 项；`verify --full` 通过。
