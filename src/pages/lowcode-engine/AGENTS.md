# 低代码引擎 demo · 编码约定（执行方必须遵守）

本目录是「低代码引擎（台账配置引擎）高保真 demo」，按 `docs/lowcode-engine-demo/` 下的规格逐任务实现。
本文件由编排方 Claude 维护，执行方不得修改。执行流程见 `docs/lowcode-engine-demo/WORKER.md`。

**改界面前先读同目录的 `DESIGN.md`**（界面约定：组件、颜色、字号、间距、浮层、交互、文案，以及该用哪些 ai-for-ui skill）。它来自用户本人的优化提交和确认，和本文件同样必须遵守。收尾前看 `verify` 输出里的「界面约定检查」，新违规要么改掉，要么在报告「与规格的偏差」里写明原因。

## 需求文档优先

`docs/lowcode-engine-demo/requirements/` 放的是用户本人写的需求原文（例如 `节点操作配置.md`），优先级高于任务规格、契约注释和原型图。动到对应组件前先读原文。规格和原文不一致时不要自己选，停下来写进报告「待 Claude 确认」。Claude 的对照结论写在 `reviews/` 里（例如 `节点操作配置-差异.md`）。

## 硬性规则

1. **改动范围**：只能改下列位置。其他页面、`src/app.tsx`、`src/locales/**`、`src/components/**`、`scripts/**`、`orca.yaml` 一律不碰，除非当前任务规格的「交付物」明确列出（如 T01 的菜单接入）。
   - 当前任务规格「交付物」列出的文件；
   - `docs/lowcode-engine-demo/reports/Txx.md` 与 `reports/Txx/`。
2. **契约不可改**：`engine/types.ts`、`engine/serviceContract.ts` 是 `docs/lowcode-engine-demo/contracts/` 的副本。需要调整时提问或写进报告「待 Claude 确认」。
3. **数据只走 service**：页面和组件只能调用 `engine/service/index.ts` 导出的 `ledgerService`，不得直接读写 localStorage 或 store。外壳（`shell/`）可以用 `useDemoState` 订阅变化。
4. **新增服务方法要同时登记失败注入**：契约新增的每个服务方法，由实现它的任务在 `engine/constants.ts` 的 `SERVICE_OPS` 里补中文名，使演示面板可以注入失败（`constants.ts` 对此始终在可改范围内）。
5. **service 按领域分文件**：`engine/service/<领域>.ts` 各归一个任务（见 README 第 5 节），只改本任务负责的领域文件，避免并行工作区互相冲突。
6. **规则写成纯函数**：校验、筛选匹配、分类计数、编号、发布校验等放在 `engine/rules/`，写成不依赖 React 的纯函数，并配 Jest 单元测试。页面只负责调用和展示。
7. **新依赖**：只能安装任务规格点名的 npm 包。
8. **文案**：PRD 中引号内的提示、空态、按钮文字逐字复制。PRD 没有的文案保持简短，并在报告「自拟文案」里列出。
9. **不许绕过校验**：禁止 `@ts-ignore`、`@ts-expect-error`、`as any`、biome 忽略注释，禁止跳过或删除测试，禁止修改 `scripts/lowcode/verify.mjs`。

## 页面写法

- 页面放在仓库现有 Ant Design Pro 布局里，每个页面用 `PageContainer` 包裹，不另做外壳、不自定义整页配色。外观和交互细节以 `DESIGN.md` 为准。
- 沿用仓库 `.claude/pm-page-conventions.md`：
  - 列表用 `@/components/CommonTable`；
  - 配置端表单弹窗用 `Modal + ProForm`；
  - 筛选区用内联控件 +「查询 / 重置」；
  - 类型用字符串字面量联合，不用 `enum`。
- antd 为 v6。写组件前用 `npx antd info <组件> --format json` 查 API，不凭记忆。
- 收尾前运行 `npx antd lint src/pages/lowcode-engine --format json`：本任务改动或新建的文件不得有 deprecated 项，并在报告里贴出输出摘要。
- 每个读取都要有三态：加载中 / 空 / 失败可重试。统一用 `shared/useServiceRequest.ts`。
- 提交类按钮在提交中禁用，并显示「保存中…」「发布中…」「删除中…」或「处理中…」（PRD 2.5）。
- 时间一律用 `engine/time.ts` 和 `shared/format.ts`，业务时区为 Asia/Shanghai。
- umi 的 model 插件会扫描 `model.ts` 和 `models/`，本目录禁止使用这两个名字。

## 参考现有系统代码（E:\HSE 下的 welleyao-hse 项目）

低代码引擎是在现有安全生产平台上做的，PRD 里「沿用现有组件／平台能力」的部分（例如自定义表格的表头与预置内容配置、选择器的选项来源与高级属性、数据字典、附件上传、APP 拍照、批量操作），现有实现在本机 `E:\HSE` 下以 `welleyao-hse` 开头的项目里。

- **什么时候查**：规格写了「参考现有系统」的地方；或者规格和 PRD 对某个交互、字段、默认值没写清，而现有系统里有同名功能时。先 `dir E:\HSE` 找到相关项目，再按中文名和英文关键词搜索（如 自定义表格／customTable、表头、预置、选择器／selector、数据字典／dict、条件默认、附件／upload、拍照／camera、批量／batch）。
- **只读**：不改、不提交那里的任何文件，不从那里复制依赖、构建配置或接口地址。
- **流程与审批例外（2026-12-16 用户强调）**：流程设计器、审批弹窗、审批进度、待办列表、APP 审批这几块，**交互逻辑必须复用 `E:\HSE\welleyao-hse-web` 的现有做法**。优先级是：用户决定 > 附图 > 现有系统的交互 > 规格里的细节描述。做法见 `docs/lowcode-engine-demo/tasks/Q-通用说明.md` 第 0 节：先写交互对照表再写代码；读不到 `E:\HSE` 就停下报告。下一条的通用优先级对这几块不适用。
- **优先级**：PRD 和本任务规格 > 现有系统代码。现有代码用来补齐细节（控件形态、字段名称、默认值、校验文案、交互顺序），不能推翻规格。两者冲突时按规格实现，并在报告「待 Claude 确认」里写明差异和现有代码位置。
- **数据仍走本 demo 的假后端**：现有系统的接口只用来理解数据结构，映射到本 demo 的契约类型；契约不够用时写进「待 Claude 确认」，不要自己加字段。
- **报告**：新增一节「参考的现有代码」，列出看过的文件路径、借鉴了什么。没有查就写「未参考」。
- 工作区的沙箱如果读不了 `E:\HSE`，在报告里说明，然后按规格实现。

## 测试

- 测试放在 `**/__tests__/*.test.ts(x)`，用仓库已有的 Jest 配置。
- 仓库的 Jest 配置把 `localStorage` 换成了不存数据的 mock。所以 store 必须通过存储适配器访问：能正常读写 `window.localStorage` 时用它，否则用内存实现。
- 规格中「自动验收」的每一条都要有对应测试。

## 校验命令

- 开发中：`node scripts/lowcode/verify.mjs`
- 收尾：`node scripts/lowcode/verify.mjs --full`（含生产构建，必须通过）
