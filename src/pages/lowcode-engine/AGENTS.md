# 低代码引擎 demo · 编码约定（执行方必须遵守）

本目录是「低代码引擎（台账配置引擎）高保真 demo」，按 `docs/lowcode-engine-demo/` 下的规格逐任务实现。
本文件由编排方 Claude 维护，执行方不得修改。执行流程见 `docs/lowcode-engine-demo/WORKER.md`。

## 硬性规则

1. **改动范围**：只能改下列位置。其他页面、`src/app.tsx`、`src/locales/**`、`src/components/**`、`scripts/**`、`orca.yaml` 一律不碰，除非当前任务规格的「交付物」明确列出（如 T01 的菜单接入）。
   - 当前任务规格「交付物」列出的文件；
   - `docs/lowcode-engine-demo/reports/Txx.md` 与 `reports/Txx/`。
2. **契约不可改**：`engine/types.ts`、`engine/serviceContract.ts` 是 `docs/lowcode-engine-demo/contracts/` 的副本。需要调整时提问或写进报告「待 Claude 确认」。
3. **数据只走 service**：页面和组件只能调用 `engine/service/index.ts` 导出的 `ledgerService`，不得直接读写 localStorage 或 store。外壳（`shell/`）可以用 `useDemoState` 订阅变化。
4. **service 按领域分文件**：`engine/service/<领域>.ts` 各归一个任务（见 README 第 5 节），只改本任务负责的领域文件，避免并行工作区互相冲突。
5. **规则写成纯函数**：校验、筛选匹配、分类计数、编号、发布校验等放在 `engine/rules/`，写成不依赖 React 的纯函数，并配 Jest 单元测试。页面只负责调用和展示。
6. **新依赖**：只能安装任务规格点名的 npm 包。
7. **文案**：PRD 中引号内的提示、空态、按钮文字逐字复制。PRD 没有的文案保持简短，并在报告「自拟文案」里列出。
8. **不许绕过校验**：禁止 `@ts-ignore`、`@ts-expect-error`、`as any`、biome 忽略注释，禁止跳过或删除测试，禁止修改 `scripts/lowcode/verify.mjs`。

## 页面写法

- 页面放在仓库现有 Ant Design Pro 布局里，每个页面用 `PageContainer` 包裹，不另做外壳、不自定义整页配色。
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

## 测试

- 测试放在 `**/__tests__/*.test.ts(x)`，用仓库已有的 Jest 配置。
- 仓库的 Jest 配置把 `localStorage` 换成了不存数据的 mock。所以 store 必须通过存储适配器访问：能正常读写 `window.localStorage` 时用它，否则用内存实现。
- 规格中「自动验收」的每一条都要有对应测试。

## 校验命令

- 开发中：`node scripts/lowcode/verify.mjs`
- 收尾：`node scripts/lowcode/verify.mjs --full`（含生产构建，必须通过）
