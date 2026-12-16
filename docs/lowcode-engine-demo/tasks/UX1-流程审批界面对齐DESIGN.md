# UX1 流程与审批 v2 界面对齐界面约定

> 单任务。执行流程：`WORKER.md`。工作区名 `lowcode-UX1`，报告 `reports/UX1.md`。在 Q5（Q06）之后执行。
> 来源：用户 2026-12-16 确认的界面约定 `src/pages/lowcode-engine/DESIGN.md`，以及 ai-for-ui v1.3.0 skill（仓库 `ydds123/agent-skills` 的 `skills/ai-for-ui/`，只读）。
> 背景：这套约定是在流程审批 v2 的界面（Q02、Q04、Q05）做完之后才定下来的，所以这些新界面没有按它做。本任务只改外观和细节，**不改功能、不改流程交互**。流程交互仍以现有系统为准（Q-通用说明第 0 节）；如果和 DESIGN.md 冲突，以现有系统的交互为准，并写进报告。

## 范围

- `workbench/workflow/**`（流程设计器、节点配置、各弹窗）
- `shared/workflow/**`（审批弹窗、审批确认、退回、终止、转办、审批进度）
- `workflow-center/**`（流程审批集中页）
- APP 端 Q05 新增的文件：`AppTodoPage`、`AppApprovalPage`、审批进度页、`AppNodeCandidatesSheet`、`AppWorkflowFilterDrawer`。手机外框本身（状态栏、外框）的颜色不在范围内。

范围以外的界面（大多是用户自己优化过的）一律不动。

## 0. 先审查（第一个提交）

1. 读 `DESIGN.md` 全文。读 `emil-ui-review` 的 `SKILL.md` 和 `STANDARDS.md`、`emil-design-foundations`、`emil-surfaces`、`emil-forms-and-inputs`。
2. 逐个界面审查，写出 `reviews/UX1-ui-review.md`。每条问题写：
   - 位置（文件:行，以及截图）；
   - 违反的是 DESIGN.md 哪一条，或哪个 skill 的哪条规则；
   - 级别：Blocking、Should fix、Nit；
   - 修法。

   这份文件是第一个提交，之后再改代码。
3. 用 `emil-break-ui` 的方法对集中页和 APP 任务列表压测：超长单据名称、0 条记录、页签数量 999+、超长的人名和部门名、全是英文的名称。问题一并写进审查文件。

## 1. 修改

- **弹窗宽度**：只用 560、720、`min(1080px, 92vw)` 三档。当前不合规的有：
  - `workbench/workflow`：`EdgeConditionModal` 820、`FieldPermissionModal` 780、`NodeOperationsModal` 520、`UserSelectTransferModal` 920；
  - `shared/workflow`：`ApprovalConfirm` 640、`ApprovalModal` 960、`ProgressView` 1040、`TransferDialog` 520；
  - `workflow-center`：480 一处，`RecordViewModal` 800。

  大弹窗内部滚动，表头吸顶，底部按钮始终可见。
- **颜色**：范围内写死的颜色值全部改用 antd token。附图要求的状态颜色，用字典项的 `color` 对应到 antd 的状态色 token，不写十六进制值。
- **面板和浮层**：节点配置面板内部扁平；背景解释收进 `shared/InfoTip`，影响操作结果的约束直接显示在界面上；删除用「垃圾桶图标 + Tooltip」；新增用整行虚线按钮「新增…」。
- **字号和间距**：按 DESIGN.md，正文 13、元数据 12，间距只用 4、8、12、16。
- **压测发现的问题**：截断加 `title`，数字用等宽，空状态补说明。
- 收尾时用 `emil-ui-review` 自查一遍自己的改动。

## 1.5 附带修正（`reviews/Q4-Q5-review.md` 裁定，属于小的行为调整）

1. **APP 任务卡片字段**（Q05-1）：`runtime/app/appWorkflow.ts` 的 `workflowCardFields` 改为取 APP 端列配置里的前 4 列，排除主标题列和「状态」列（状态已经在右上角标签里显示）；没有可用列时，用单据编号、发起人、所属部门、更新时间。
2. **APP 审批页「更多」**（Q05-3）：本节点的退回、终止、转办都关闭时，隐藏「更多」按钮，和 Web 审批弹窗保持一致。
3. **换用状态字典后的历史记录**（Q06-3）：历史记录保留写入时的选项 id，并按**它所属的那个字典**显示标签和颜色，不再回退到默认标签。
   - 新增纯函数 `resolveStatusOption(optionId, platform)`：在全部字典里查找这个选项；
   - `StatusTag`、集中页和台账列表的「流程状态」筛选候选都改用它；
   - 筛选候选里出现同名标签时，在标签后面加「（字典名）」。
4. **删除有记录值的字段**（Q06-4）：保留用户设计的「二次确认 + 保存并发布」，在确认框里加一份影响清单（流程、列表、条件等引用），内容和发布确认框的影响清单一致。没有记录值的字段，仍然不弹确认，直接从画布移除。

## 2. 可改文件

范围内列出的文件和对应测试；附带修正涉及的 `runtime/app/appWorkflow.ts`、`AppApprovalPage`、`shared/workflow/StatusTag.tsx`、`engine/rules/workflow*.ts`（只新增 `resolveStatusOption`）、`workflow-center/**`、`runtime/web/**` 的状态筛选，以及 `workbench/form-designer/**` 里的删除确认框；新建 `docs/lowcode-engine-demo/reviews/UX1-ui-review.md`。不改契约，不改 `scripts/`（包括基线文件），不新增依赖。

## 3. 验收

### 3.1 自动

1. 「界面约定检查」里，范围内文件的 `modal-width` 为 0。
2. 范围内的 `raw-color` 降为 0。确实无法用 token 表达的（如签字板的笔迹颜色），逐处写进报告并说明原因。
3. 已有测试全部通过；对改了结构的组件，补快照或渲染测试。
4. `verify --full` 通过。报告里贴出「界面约定检查」改动前后的数量。
5. 附带修正：卡片字段的取值规则；「更多」按钮隐藏；用旧字典写入的记录显示旧字典的标签；有记录值字段的删除确认框里有影响清单。各补一条测试。

### 3.2 界面（📸，改动前后并排，与 `mockups/workflow-v2/` 对照）

1. 流程设计器：选中审批节点，右栏、表单内容弹窗、连线条件弹窗。
2. 集中页：五个页签、操作列、新增时选择台账、审批弹窗、审批确认、审批进度两个页签。
3. APP：任务列表、审批页、审批进度、可参与审批人员。
4. 压测截图：超长名称、空列表、999+。
