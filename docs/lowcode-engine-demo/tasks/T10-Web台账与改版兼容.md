# T10 Web 台账 + 改版兼容（PRD 4.1、2.4、2.6、2.7、5.1、5.5 运行部分）

> 波次：W6（单任务）。执行流程：`docs/lowcode-engine-demo/WORKER.md`。
> 前置：W5（T06 表单渲染器、T09 发布）已合并。本任务原计划的 T11（改版兼容闭环）并入这里；T11 的「1.5 全流程走查」改为 W6 合并后的冒烟，由协调者执行（第 9.3 节）。
> 先读：PRD **4.1 全节**、**2.4**、**2.6**、**2.7**、**5.1 全节**、**5.5「Web／APP 运行」「异常」**。
> 参考原型：`prd/images/rId162.jpg`（Web 列表）。原型差异以 4.1 图下说明为准。

## 0. 范围

**做**：
- 运行端 service：`getRuntimeMeta`、`queryRecords`、`getCategoryCounts`、`getRecord`、`saveRecord`、`deleteRecord`；
- 数据权限、筛选匹配、排序分页的纯函数；
- **保存记录的规则流水线**，并预留三个空规则文件给 W7 的 T12、T13、T14（第 4 节，这是 W7 能四路并行的前提，必须按约定做）；
- Web 台账页面：分类侧栏、查询区、列表、新增、编辑、删除；记录详情页；
- 改版兼容：编辑旧记录期间发布了新版的处理、发布时的存量单位检查；
- 把 T06 的几条录入校验文案对齐 PRD 4.1 原文（第 7 节）。

**不做**：

| 内容 | 由谁做 |
|---|---|
| 「表单批量操作」（工具栏不显示这个按钮） | T16 |
| 明细读写（详情里的自定义表格保持 T06 的说明文字） | T15 |
| 单据编号取号、唯一性、日期比较、条件默认（只建空规则文件） | T12、T13、T14 |
| APP 端 | T18 |

## 1. 交付物

```
src/pages/lowcode-engine/engine/service/runtime.ts      实现 6 个方法（替换占位）
src/pages/lowcode-engine/engine/rules/
├─ dataScope.ts         数据权限与操作权限（第 2 节）
├─ recordQuery.ts       筛选匹配、排序、分页（第 3 节）
├─ recordSave/
│  ├─ types.ts          规则接口（第 4 节）
│  ├─ index.ts          流水线 runSaveRules
│  ├─ serialNo.ts       空实现，T12 填写
│  ├─ uniqueness.ts     空实现，T13 填写
│  └─ dateCompare.ts    空实现，T14 填写
├─ publishCompat.ts     发布时的存量兼容检查（第 6 节）
├─ publishValidation.ts 改：在 validateForPublish 末尾调用 publishCompat（只加这一处）
├─ formValues.ts        改：文案对齐 4.1（第 7 节）
├─ category.ts          改：resolveCategoryNodes 丢弃孤儿节点（W4 审查遗留）
├─ ../constants.ts      改：SERVICE_OPS 增加两个伪操作 assignSerialNo「单据取号」、initDetailRows「明细初始化」（供 W7 的 T12、T15 做失败注入，类型里同步加这两个键）
└─ __tests__/
src/pages/lowcode-engine/runtime/web/
├─ LedgerPage.tsx       Web 台账（替换占位，第 5 节）
├─ RecordPage.tsx       记录详情（替换占位，第 5.6 节）
├─ CategorySider.tsx    分类侧栏
├─ RecordFormDrawer.tsx 新增／编辑抽屉
└─ listState.ts         列表状态的保存与恢复（sessionStorage）
docs/lowcode-engine-demo/reports/T10.md 与 reports/T10/
```

**不新增依赖。** 不改契约。不改 `workbench/**`、`console/**`、`shared/**`（只 import）、`engine/seed.ts`。

## 2. 权限（`rules/dataScope.ts`，PRD 2.4）

```ts
/** 当前用户在某端对某台账能看到菜单：该端菜单已注册、菜单及祖先 status 均为 normal、用户任一角色 menuIds 含该菜单 */
export function canEnterLedger(state: DemoState, ledger: LedgerFunction, terminal: Terminal): boolean;
/** 已启用且已授权的操作：正式版 list 中启用 ∩ 该端按钮 status=normal ∩ 用户任一角色 buttonPermKeys 含其 permKey */
export function allowedOps(state: DemoState, ledger: LedgerFunction, terminal: Terminal): LedgerOpKey[];
/** 数据范围：多个角色取最宽。all 全部；deptAndChildren 创建部门为本部门或下级；dept 创建部门为本部门；self 创建人为本人 */
export function canSeeRecord(state: DemoState, record: LedgerRecord): boolean;
```

`view` 操作不在 `allowedOps` 中时，列表仍可见（菜单权限决定能否进入），但行内没有「查看」。

## 3. 查询（`rules/recordQuery.ts`，PRD 2.7、3.4、4.1、5.5）

```ts
export function matchFilter(record: LedgerRecord, refKey: string, value: FilterValue, form: FormConfig): boolean;
export function compareRecords(a: LedgerRecord, b: LedgerRecord, sort: RecordQuery['sort'], form: FormConfig): number;
```

- 筛选匹配逐条按 2.7 表与「层级选择规则」：文本包含（去首尾空白）；记录 ID 精确；数值范围含边界、可单填；年月日按日（开始日 00:00:00 至结束日 23:59:59）；年月日时分按分钟（结束分钟含第 59 秒）；选择器、分类树、人员、部门按标识命中任一，选父不含子；状态、当前任务节点名称、办理人填任何条件都无匹配。已填条件时，空值记录不匹配。key 的格式为 `sys:<key>` 或 `f:<fieldId>`（与 T07 `refKey` 一致）。
- 排序：升序、降序都把空值放最后；同值（含都为空）按记录 ID 降序（3.4）。
- `queryRecords` 的顺序：未删除 → 本台账 → `canSeeRecord` → 分类（`resolveCategoryNodes` + `effectiveCountScope` + `matchCategory`，用**当前正式版**快照）→ 字段条件 → 排序 → 分页。分类选择失效（节点已不存在）时按「全部」处理，由页面提示（第 5.2 节）。
- `getCategoryCounts`：未删除 → 本台账 → `canSeeRecord` → `countCategories`。**不受字段条件影响**（5.5）。返回 `CategoryCount[]`。

## 4. 保存记录的规则流水线（`rules/recordSave/`）

```ts
// types.ts
export interface RecordSaveContext {
  state: Readonly<DemoState>;       // 只读：规则不直接改状态，写入通过返回值
  ledger: LedgerFunction;
  form: FormConfig;                 // 当前正式版表单
  mode: 'create' | 'edit';
  values: FormValues;               // 已规范化
  existing: LedgerRecord | null;    // 编辑时为原记录
  user: User; now: DateTimeStr;
}
export interface RuleOutcome {
  /** fieldId → 错误文案；任一规则有错误则整体 VALIDATION */
  fieldErrors?: Record<ID, string>;
  /** 系统字段的写入，如 businessNo */
  sysPatch?: Partial<LedgerRecord['sys']>;
  /** 计数器写入（T12 的取号计数），key 同 DemoState.serialCounters */
  counterPatch?: Record<string, number>;
  /** 整体失败（如取号失败且必填），直接抛出 */
  error?: ServiceError;
}
export type SaveRule = (ctx: RecordSaveContext) => RuleOutcome;

// index.ts
/** 先跑校验类规则（dateCompare、uniqueness），汇总 fieldErrors；有错误就返回，不跑写值类规则。
 *  再跑写值类规则（serialNo），合并 sysPatch；遇 error 立即返回。 */
export function runSaveRules(ctx: RecordSaveContext): { fieldErrors: Record<ID, string>; sysPatch: Partial<LedgerRecord['sys']>; counterPatch: Record<string, number>; error?: ServiceError };
```

`serialNo.ts`、`uniqueness.ts`、`dateCompare.ts` 各导出一个 `SaveRule`（`serialNoRule`、`uniquenessRule`、`dateCompareRule`），**T10 的实现都是 `() => ({})`**，文件头注释写明「由 T12／T13／T14 实现」。`index.ts` 里的调用顺序固定写好，W7 的任务只改各自的文件，不改 `index.ts`。

`saveRecord` 的步骤。**注意 `updateState` 的实现**：它先深拷贝当前状态再执行回调，回调里如果再调用 `updateState`（`nextRecordId`、`nextId`、`checkFault` 移除一次性规则都会这样做），外层提交时会把内层的写入覆盖掉。所以：

- 第 1～4 步在 `updateState` **之外**，基于 `getState()` 只读地完成，规则里允许调用 `checkFault`；
- 第 5 步写入放在**一次** `updateState` 里，回调中直接改 `draft`（记录 ID 直接 `draft.sequences.recordId += 1`，计数器按 `counterPatch` 写入），回调里不要再调用 `nextRecordId`、`nextId`、`checkFault`；
- `publish`、`deleteRecord` 等其他写操作同样遵守。

步骤：

1. 台账存在且已发布、`canEnterLedger`，否则 `FORBIDDEN`「当前无权执行此操作，请返回并刷新列表」（4.1 原文）。
2. 新增需要 `add`、编辑需要 `edit` 在 `allowedOps` 中，否则同上。
3. 编辑：记录不存在或已删除 → `NOT_FOUND`「记录已删除」（4.1 原文）；`canSeeRecord` 不通过 → `FORBIDDEN` 同上；`baseRev !== record.rev` → `CONFLICT`「记录已更新，请刷新并核对后再保存」（2.5 原文）。
4. `normalizeFormValues` → `validateFormValues`（按当前正式版表单）→ `runSaveRules`。有字段错误 → `VALIDATION`，message「请修正表单中的错误后再保存」（自拟），`issues` 为每个字段一条 `{ target: fieldId, message }`。
5. 写入（2.6）：
   - 新增：`id` 取 `draft.sequences.recordId + 1` 并写回；`createDeptId`、`updateDeptId` 为用户部门；`createBy`、`updateBy` 为用户；`createTime`、`updateTime` 为 `now`；`businessNo` 取 `sysPatch.businessNo ?? null`；`version = currentVersion`；`rev = 1`。
   - 编辑：只写**本次可见、可录入**的字段值，其他字段（停用字段、正式版已没有的字段）原值保留。若规范化后的值与原记录完全相同 → 不更新任何系统字段，直接返回原记录（2.6「仅在主记录实际变更并保存成功时一起更新」）。否则更新 `updateDeptId`、`updateBy`、`updateTime`、`version = currentVersion`，`rev + 1`。`businessNo` 保持原值（编辑不补号）。
6. 返回保存后的记录。

`deleteRecord`：需要 `delete` 权限和数据范围（同上文案）；已删除 → `NOT_FOUND`「记录已删除」；成功后 `deleted = true`，明细不删（查询时随主记录退出）。

`getRuntimeMeta(code, 'web')`：台账不存在或 `currentVersion === 0` → `NOT_FOUND`「台账不存在或尚未发布」（自拟）；`canEnterLedger` 为 false → `FORBIDDEN`「当前无权访问该台账」（自拟）。返回当前正式版和 `allowedOps`。

`getRecord`：需能进入台账、记录未删除且 `canSeeRecord`，否则对应 `NOT_FOUND` 或 `FORBIDDEN`。

## 5. 页面

### 5.1 Web 台账（`LedgerPage.tsx`，路由 `/lowcode-engine/ledger/:code`，原型 rId162）

- `PageContainer` 标题为正式版菜单名称。进入时 `getRuntimeMeta`，失败时整页显示错误文案和「返回」按钮。
- 布局：左侧分类侧栏（第 5.2 节，`category` 为空或 `showTree=false` 时不显示），右侧查询区 + 列表。
- **查询区**：正式版中 `filterable` 且 `filterSpecOf(...).kind !== 'none'` 的列，按列序用 T07 的 `FilterControl` 紧凑排列，加「查询」「重置」。没有筛选项时不显示查询区。数值、日期起止的校验文案按 4.1「查询异常」表：「请输入有效数值」「最小值不能大于最大值」「开始日期不能晚于结束日期」「开始时间不能晚于结束时间」（若 `FilterControl` 已有就沿用，没有则在本页提交前校验）。「查询」保留分类、排序、每页条数，回到第 1 页；「重置」清空字段条件，其余同上。
- **工具栏**：`add` 在 `allowedOps` 中时显示「新增」。
- **列表**：用 `@/components/CommonTable`（若它不支持所需能力，改用 antd `Table` 并在报告说明）。
  - 列取正式版 `list.columns`，跳过来源字段停用或已不存在的列（5.1）；列宽、首列固定按配置；表头固定，数据区纵向滚动（`scroll.y`），超宽横向滚动。
  - 单元格：自定义字段 `formatFieldValue`，系统字段 `formatSystemValue`（T06）；文本超过 20 字显示前 20 字加「…」，悬浮 `Tooltip` 显示全文；「版本」列用 `Tag`：「当前版本」蓝色、「历史版本」默认色；「版本」列头加 `InfoCircleOutlined`，悬浮「当前版本：最近一次保存时使用的是当前正式配置；历史版本：配置已更新，该记录尚未按新配置保存。」（4.1 原文）。
  - 只有时间列（创建时间、最近更新时间、表单日期时间字段）显示排序控件。临时排序不写回配置，回到第 1 页。
  - 操作列：按 `allowedOps` 显示「查看」「编辑」「删除」，顺序按正式版 `rowOps`；都没有时操作栏留空。
  - 分页：10、20、50、100，默认取正式版 `pageSize`。
  - 状态：加载中「正在加载台账…」；失败「台账加载失败，请重新查询」并保留条件；在「全部」且无字段条件时零条「暂无台账记录」，否则「未找到符合条件的记录」（均为 4.1 原文）。
- **删除**：`Modal.confirm`，内容「确定删除这条记录？删除后，本记录及其明细将退出业务查询。」，按钮「删除」「取消」（4.1 原文）。成功后刷新；本页因此为空时回退到上一页。
- 每次写入成功后同时刷新列表和分类计数。

### 5.2 分类侧栏（`CategorySider.tsx`）

- 宽 240，顶部搜索框「请输入分类名称」；「全部」在最上、「未分类」在最下；节点按来源顺序；默认选中「全部」。
- `showCount` 时显示计数，加载中显示 `Spin`，实际为 0 才显示 0（5.5）。
- 切换分类：保留字段条件、排序、每页条数，回到第 1 页。
- 刷新后已选节点不存在：选回「全部」，`message.warning('原分类已失效，可到『未分类』查看并重新归类')`（5.5 原文）。

### 5.3 新增、编辑（`RecordFormDrawer.tsx`）

- `Drawer`（宽用 `size`，约 800），标题「新增{菜单名称}」「编辑{菜单名称}」（自拟）。内容为 T06 的 `FormRenderer`，`mode` 为 `create` 或 `edit`；新增初始值用 `initialValues`，编辑回填记录值。
- 底部「取消」「保存」（提交中「保存中…」）。先在前端 `validateFormValues`，有错不提交；通过后 `saveRecord`。
- 结果：成功 → 新增提示「创建成功」，编辑提示「保存成功」（自拟），关闭抽屉并刷新列表和计数。`VALIDATION` → 把 issues 显示到对应字段，抽屉保留输入。`CONFLICT`、`NOT_FOUND`、`FORBIDDEN` → `message.error` 显示错误文案，`NOT_FOUND` 时关闭抽屉并刷新列表。`FAILED` →「保存失败：{原因}。请核对后重试」（4.1 原文），保留输入。
- **为 W7 预留的两条约定**（W7 的任务不再改这个抽屉）：
  - `FAILED` 的 `message` 若以「。」结尾，说明它已是完整提示（如 T12 的取号失败、T15 的明细初始化失败），**原样显示**，不再套「保存失败：…」；
  - 新增成功后，若正式版表单里有可见的单据编号字段且返回记录的 `sys.businessNo` 为 `null`，用 `message.warning('记录已保存，业务编号未生成。')`（5.2 原文）代替「创建成功」。
- **编辑期间发布了新版**（5.1 异常表最后一行）：保存返回 `VALIDATION` 时，重新 `getRuntimeMeta`；若正式版本号比抽屉打开时大，抽屉顶部显示 `Alert type="warning"`「台账配置已更新，已按新版表单重新显示，请核对后重新保存」（自拟），用新版表单重新渲染，保留已填的值（按 fieldId），再显示字段错误。

### 5.4 列表状态（`listState.ts`）

分类、字段条件、排序、页码、每页条数存 `sessionStorage`（key `lowcode-runtime:{code}`，读写用 try/catch）。从详情返回时恢复。恢复后如记录已不可见，正常显示当前条件下的列表即可。

### 5.5 删除、维护时的通用异常

按 4.1「页面通用异常」表：记录已删除 →「记录已删除」并刷新；权限失效 →「当前无权执行此操作，请返回并刷新列表」并重新 `getRuntimeMeta` 刷新入口。

### 5.6 记录详情（`RecordPage.tsx`，路由 `/lowcode-engine/ledger/:code/record/:recordId`）

- `PageContainer`，标题「{菜单名称}详情」（自拟），返回到列表（恢复第 5.4 节状态）。
- 内容为 `FormRenderer mode="view"`，按正式版分组只读展示。
- 有 `edit` 权限时右上「编辑」，打开同一个 `RecordFormDrawer`，保存后刷新详情。
- 读取失败：「记录加载失败，请重新加载」（4.1 原文），带「重新加载」「返回」。

## 6. 发布时的存量兼容检查（`rules/publishCompat.ts`，5.1「改版与历史数据」表、VR-06）

```ts
export function validatePublishCompat(snapshot: ConfigSnapshot, published: ConfigSnapshot | null, records: LedgerRecord[]): ValidationIssue[];
```

- 数值字段：正式版有单位，草稿改了或清空了单位，且本台账有任一未删除记录该字段有值 → `{ tab: 'form', target: fieldId, message: '{字段名称}已有数据，不能修改或清除单位，请新建字段' }`（自拟，依据 5.1「有存量值的字段不可改换或清除单位，新单位使用新字段」）。
- 首发或字段是新增的：不检查。

在 T09 的 `validateForPublish` 末尾加一行调用（需要把台账记录传进去：`PublishValidationInput` 增加可选的 `records?: LedgerRecord[]`，`service/publish.ts` 调用处传入本台账记录）。只改这两处。

## 7. 文案对齐（`rules/formValues.ts`）

T06 自拟的几条录入文案，改为 4.1「录入异常」表原文，并同步修改 T06 的测试断言：

| 情况 | 改为 |
|---|---|
| 数值不符合整数位、小数位、负数 | 「{字段名称}须为{允许范围和精度}，请修改后再保存」。允许范围和精度：不允许小数时为「{numberRangeText} 的整数」，允许小数时为「{numberRangeText}，最多 2 位小数」。例：「巡检次数须为 0 至 99 的整数，请修改后再保存」 |
| 附件格式不支持 | 「不支持该文件格式，请选择支持的文件」 |
| 附件超过大小 | 「文件超过单件大小限制，请重新选择」，控件提示行已显示 20 MB 上限 |
| 附件数量超限 | 「最多可上传 {上限} 个文件，请减少后再提交」 |

`category.ts`：`resolveCategoryNodes` 对自定义来源同样丢弃孤儿节点（`parentId` 指向不存在的节点），补一条测试。

## 8. 种子与演示身份

- L1「巡检点台账」已发布 V2，25 条记录，Web 菜单 `w-inspect-ledger`。
- 张三（信息部，「台账配置人员」，全部数据、全部操作）；李四两位（「业务用户（全部数据）」）；王五（动力车间，「业务用户（本部门只读）」，只有查看按钮，数据范围本部门）；赵六（权限管理员，无业务菜单）。

## 9. 验收

### 9.1 自动验收（Jest）

1. `canEnterLedger`、`allowedOps`：张三对 L1 有 add、view、edit、delete；王五只有 view；赵六进不去；把 L1 的 Web 菜单置为 `disabled` 后张三也进不去；关闭配置里的「删除」并发布（或直接改正式版快照）后张三没有 delete。
2. `canSeeRecord`：王五只看到创建部门为动力车间的记录（用种子数，报告里写出条数）。
3. `matchFilter`：2.7 表逐行至少一例，包括数值单填、0 值、日期按日的含尾、按分钟的含第 59 秒、选父不含子、空值不匹配、状态条件无匹配。
4. `compareRecords`：空值在升序、降序都排最后；同值按 ID 降序。
5. `queryRecords`：L1 全部 25 条；所属区域分类「LNG罐区」5 条；「未分类」5 条；分类 + 巡检点名称关键词同时生效；分页第 2 页条数正确。`getCategoryCounts` 不受字段条件影响。
6. `runSaveRules`：三个空规则下返回空结果；用测试里临时构造的规则验证「有字段错误时不跑写值规则」「error 立即返回」。
7. `saveRecord`：新增写入 2.6 全部系统字段、`version=2`；编辑改一个字段后 `updateBy`、`updateTime`、`version`、`rev` 更新，`createTime` 不变；编辑不改任何值时系统字段不变；`baseRev` 落后 → `CONFLICT`；王五新增 → `FORBIDDEN`；必填为空 → `VALIDATION` 且 issue 定位到字段；停用字段的原值在编辑后保留。
8. `deleteRecord`：删除后查询不到，`getRecord` → `NOT_FOUND`「记录已删除」。
9. `validatePublishCompat`：有值的数值字段改单位 → 报错；无值时不报；首发不报。`publish` 集成：这种草稿发布返回 `VALIDATION`。
10. 文案对齐后的 `formValues` 测试全部通过；`resolveCategoryNodes` 丢弃孤儿节点。

### 9.2 界面验收（Orca 内置浏览器；📸 截图）

走查前 `node scripts/lowcode/dev.mjs` 启动并以 admin / ant.design 登录，重置演示数据。从左侧「业务端台账 → 智能巡检 / 巡检点台账」进入。

1. 📸 列表：左侧分类树（全部 25、生产区域…、未分类 5，按配置的统计范围），查询区为配置的筛选项，列表 6 列，表头固定，「版本」列头有提示图标，V1 记录显示「历史版本」、V2 记录显示「当前版本」，默认最近更新时间降序、每页 50 条。
2. 输入巡检点名称关键词并选一个最近更新时间范围查询：两个条件同时生效；切换分类后条件保留、回到第 1 页；「重置」后条件清空、分类保留。数值或日期起止颠倒时显示对应文案。
3. 点「最近更新时间」表头切换升序：排序改变、回到第 1 页；非时间列没有排序控件。
4. 📸 「新增」：抽屉为正式表单，带默认值；必填为空保存时字段下出现错误；填好保存 →「创建成功」，列表和分类计数刷新，新记录「版本」为「当前版本」。
5. 📸 「查看」进入详情：按分组只读；「编辑」改一个字段保存，最近更新时间变化；返回列表后分类、条件、页码恢复。
6. 「删除」：确认框文案正确，删除后列表和计数刷新。
7. 并发：打开编辑抽屉后，在另一个标签页编辑同一条并保存，再回来保存 →「记录已更新，请刷新并核对后再保存」。
8. 📸 权限：演示面板切到王五 → 只看到动力车间的记录，计数也只算这些；没有「新增」「编辑」「删除」。切到赵六 → 左侧菜单没有该台账，直接访问地址显示「当前无权访问该台账」。切回张三。
9. 改版：在工作台给 L1 新增一个必填单行文本字段并加入列表、发布为 V3。回到列表：旧记录都显示「历史版本」；编辑一条旧记录只改「备注」保存 → 报新字段必填；补填后保存成功，该记录变为「当前版本」。
10. 编辑期间发布：打开一条记录的编辑抽屉，在另一个标签页把某字段改为必填并发布；回来保存 → 抽屉顶部出现「台账配置已更新…」并按新版表单显示，补填后保存成功。
11. 单位兼容：工作台把一个有数据的数值字段改单位后发布 → 发布被拦截，提示「…已有数据，不能修改或清除单位，请新建字段」。（L1 没有数值字段时，先新增数值字段并发布、录入一条值，再改单位。）
12. 失败注入：`queryRecords` 失败 →「台账加载失败，请重新查询」，条件保留；`saveRecord` 失败 →「保存失败：{原因}。请核对后重试」，输入保留。
13. 浏览器控制台无运行时异常；`npx antd lint src/pages/lowcode-engine --format json` 中本任务改动或新建的文件没有 deprecated 项。

### 9.3 合并后冒烟：1.5 全流程走查（协调者执行，不是本任务的验收）

W6 合并后，协调者按 PRD 1.5 走一遍「设备台账」主流程和改版流程：
1. 控制台在「设备完整性」下新增台账「设备管理演示」，启用 APP；表单：设备名称（单行，必填）、所属区域（选择器，所属区域字典）、负责人（单行）、运行状态（选择器，设备状态字典）、检查日期（日期）、附件；列表：这些字段，设备名称可筛选并设为 APP 主标题，所属区域、负责人为副标题，最近更新时间可筛选；分类树引用「所属区域」。发布 V1。
2. 从左侧菜单进入，新增 3 条记录，按关键词和时间段查询，按分类查看计数。
3. 改版：新增必填「保养周期」，调整列表列，分类改为引用「运行状态」，发布 V2。确认框有分类来源变更提示。
4. 旧记录显示「历史版本」，编辑时必须补填保养周期，保存后变为「当前版本」；分类按运行状态归类。

## 10. 不要做的事

- 不做表单批量操作、明细、APP 端，不实现三个预留规则的内容。
- 预留文件的名称、导出名、`index.ts` 的调用顺序必须与第 4 节完全一致（W7 的三个任务依赖它们）。
- 第 5.3 节「为 W7 预留的两条约定」和 `SERVICE_OPS` 的两个伪操作必须做，W7 的任务依赖它们。
- 不改契约、不新增依赖、不改种子。
