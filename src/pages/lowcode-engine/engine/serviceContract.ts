/**
 * 低代码引擎 demo · 假后端接口契约（v3.0，由 Claude 维护；v3.0 控制台功能类型/状态列与筛选、停用/启用/删除（12-18）；v2.6v2.6 getUserSignature（FX14）；v2.5 WorkflowDocRow.pendingOperationKey、签字提交结构与校验照现有 APP、ApprovalForm 签字字段；v2.4v2.4 台账内审批列表：WorkflowDocQuery 按台账限定并带台账筛选、行带记录（UX2，2026-12-17）；v2.3 ApprovalForm 增加 operations、defaultBackTargetId、pendingOperation，退回/终止/转办原因必填；v2.1v2.1 流程参与人可查看、WorkflowDocRow 补 taskId/instanceId/ledgerCode、listAddableWorkflowLedgers、getWorkflowRecordView、listPosts 实现；v2.0 流程审批按附图重做：集中页 listWorkflowDocs、审批进度、暂存、转办、签字、岗位；v1.4.1 getWorkflowDetail 增加 terminal、补齐 R3 已用字段；v1.1 新增 listRoles、updateRole；v1.2 新增 listBusinessData；v1.3 新增流程与审批；v1.4 PublishPreview.workflowChanged）
 *
 * - 页面只能通过 LedgerService 读写数据，禁止直接访问 localStorage 或 store。
 * - 每个方法都是 async：先模拟 latency，再检查 FaultRule，再执行。
 * - 失败统一抛 ServiceError，页面按 PRD 2.5 显示失败文案并保留输入。
 * - 方法后的【Txx】表示由哪个任务实现；T01 为尚未实现的方法写占位，
 *   占位抛 ServiceError('NOT_IMPLEMENTED')。
 */
import type {
  ApprovalNode,
  AttachmentValue,
  BusinessSourceType,
  ConfigSnapshot,
  DateTimeStr,
  Dept,
  DetailRow,
  FaultRule,
  FieldValue,
  FormConfig,
  IconOption,
  ID,
  LedgerFunction,
  LedgerOpKey,
  LedgerRecord,
  NodeOperation,
  OptionItem,
  OptionSource,
  PlatformMenu,
  Post,
  PublishedVersion,
  Role,
  SignMethod,
  Terminal,
  User,
  WorkflowAction,
  WorkflowConfig,
  WorkflowEdge,
  WorkflowInstance,
  WorkflowNode,
  WorkflowTask,
} from './types';

export type ServiceErrorCode =
  | 'FAILED' // 明确失败，message 为原因
  | 'TIMEOUT' // 结果未明（2.5：先查结果再重试）
  | 'CONFLICT' // 草稿或记录版本冲突
  | 'FORBIDDEN' // 权限失效
  | 'VALIDATION' // 校验失败，issues 给出定位
  | 'NOT_FOUND' // 对象已删除或已移动
  | 'NOT_IMPLEMENTED';

/** 校验问题定位：页签 / 字段 / 列 / 配置项 */
export interface ValidationIssue {
  tab?: 'menu' | 'form' | 'list' | 'workflow';
  /** 定位目标，如 fieldId、'webParentId'、'list.columns'、'list.category' */
  target: string;
  message: string;
}

export class ServiceError extends Error {
  constructor(
    public code: ServiceErrorCode,
    message: string,
    public issues: ValidationIssue[] = [],
  ) {
    super(message);
  }
}

// ------------------------------------------------------------
// 控制台（3.1）
// ------------------------------------------------------------

export interface ConsoleQuery {
  name?: string;
  editable?: 'all' | 'editable' | 'readonly';
  terminals?: 'all' | 'web' | 'web+app';
  /** v3.0 功能类型：ledger 台账；ledgerWorkflow 台账+审批流（按当前正式版，未发布按草稿的「是否涉及审批」） */
  functionType?: 'all' | 'ledger' | 'ledgerWorkflow';
  /** v3.0 状态 */
  status?: 'all' | 'active' | 'disabled';
}

export interface ConsoleRow {
  /** 菜单 id；未首发草稿行用 `draft:<ledgerId>` */
  key: string;
  menuId: ID | null;
  ledgerId: ID | null;
  name: string;
  editable: boolean | null; // null=未标记
  terminalsLabel: 'Web' | 'Web＋APP' | '';
  currentVersionLabel: string; // V3 或 —
  updatedAtLabel: string; // yyyy-MM-dd HH:mm 或 —（2.5 日期时间到分钟）
  ops: Array<'add' | 'edit' | 'versionNotes' | 'enable' | 'disable' | 'delete'>;
  /** v3.0 台账行才有，菜单目录行为 null */
  functionType: 'ledger' | 'ledgerWorkflow' | null;
  status: 'active' | 'disabled' | null;
  isDraftOnly: boolean;
  /** 已发布台账存在未发布的草稿改动（R3 起已用，v1.4.1 补入契约文本） */
  hasUnpublishedDraft?: boolean;
  children?: ConsoleRow[];
}

// ------------------------------------------------------------
// 工作台（3.2–3.5）
// ------------------------------------------------------------

export type OpenWorkbenchParams =
  | { mode: 'create'; webParentId: ID | null }
  | { mode: 'edit'; ledgerId: ID };

export interface WorkbenchData {
  ledger: LedgerFunction | null; // create 模式且未保存时为 null
  snapshot: ConfigSnapshot; // 草稿或当前正式配置
  draftRev: number;
}

export interface SaveDraftResult {
  ledger: LedgerFunction;
  /** 本次保存是否触发了建表，以及结果 */
  tableCreated: 'none' | 'created' | 'failed';
  /** 可存草稿但发布会拦截的提示（如列数超限、主标题缺失） */
  warnings: ValidationIssue[];
}

export interface PublishPreview {
  currentVersionLabel: string; // 「尚未发布」或 V3
  nextVersionLabel: string; // V1 / V4
  categorySourceChanged: boolean;
  pendingDeleteFields: Array<{ fieldId: ID; name: string; impacts: string[] }>;
  /**
   * v1.4：本次发布是否改变审批行为。为真的情况：是否涉及审批改变；
   * 或前后都涉及审批且流程配置有差异；首发且涉及审批。前后都不涉及审批时恒为假。
   */
  workflowChanged: boolean;
  draftRev: number;
}

// ------------------------------------------------------------
// 运行端（4.x、5.x）
// ------------------------------------------------------------

export interface RuntimeMeta {
  ledger: LedgerFunction;
  version: PublishedVersion;
  terminal: Terminal;
  /** 当前用户在本端已授权且配置已启用的操作 */
  allowedOps: LedgerOpKey[];
}

export type FilterValue =
  | { kind: 'text'; keyword: string }
  | { kind: 'exact'; value: string }
  | { kind: 'numberRange'; min?: number; max?: number }
  | { kind: 'dateRange'; start?: DateTimeStr; end?: DateTimeStr }
  | { kind: 'options'; ids: ID[] }
  | { kind: 'bool'; value: boolean };

export interface RecordQuery {
  ledgerId: ID;
  terminal: Terminal;
  /** 'all' | 'uncategorized' | 节点/选项 id */
  category: string;
  /** key = FieldRef 序列化：`sys:createTime` 或 `f:<fieldId>` */
  filters: Record<string, FilterValue>;
  sort: { refKey: string; order: 'desc' | 'asc' };
  page: number;
  pageSize: number;
  /** v1.3：只看当前用户有待办任务的记录（「待我审批」）；不传视为 false */
  todoOnly?: boolean;
}

export interface RecordPage {
  rows: LedgerRecord[];
  total: number;
}

export interface CategoryCount {
  key: string; // 'all' | 'uncategorized' | 节点 id
  count: number;
}

export interface SaveRecordInput {
  ledgerId: ID;
  recordId?: ID; // 无则新增
  baseRev?: number; // 编辑时的记录 rev
  values: Record<ID, FieldValue>;
  terminal: Terminal;
}

export interface BatchResultItem {
  targetId: ID;
  ok: boolean;
  message?: string;
}

export interface DuplicateGroup {
  fieldId: ID;
  value: string;
  records: LedgerRecord[];
  hasOutOfScope: boolean;
}

// ------------------------------------------------------------
// 服务总接口
// ------------------------------------------------------------

// ------------------------------------------------------------
// 流程与审批（v1.3）
// ------------------------------------------------------------

/** v2.0：流程审批集中页（Web「业务配置 → 流程审批」、APP「任务列表」） */
export type WorkflowDocTab = 'draft' | 'started' | 'todo' | 'done' | 'all';

/**
 * 页签范围（只含「是否涉及审批」为是的台账，且记录未删除）：
 * draft 我的暂存：我创建、当前没有进行中的实例（未提交、已撤回、退回发起人）；
 * started 我发起的：我提交过的（按最近一次实例）；
 * todo 我的待办：当前 pending 任务的办理人含我，或任务 openToAll；
 * done 我的已办：我做过 approve、back、terminate、transfer 的记录；
 * all 全部：在我数据范围内、且当前端有「查看」权限的记录，加上我参与的记录。
 *
 * v2.1「流程参与人」：最近任一实例的发起人、任一任务的办理人（含实际处理了 openToAll 任务的人、转办接收人）、被抄送人。
 * 参与人对该记录可「查看」「进度」（只读），不受数据范围和按钮权限限制；审批、编辑等其他操作仍按原规则。
 */
export interface WorkflowDocQuery {
  tab: WorkflowDocTab;
  terminal: Terminal;
  /** 匹配单据名称或单据编号 */
  keyword?: string;
  initiatorIds?: ID[];
  nodeNames?: string[];
  statusOptionIds?: ID[];
  /**
   * v2.4 台账内审批列表（涉及审批的台账，其列表页换成页签式审批列表）：只看这个台账。
   * 不传 = 跨台账集中页（行为不变）。
   */
  ledgerId?: ID;
  /** v2.4 仅 ledgerId 有值时生效：台账配置的筛选项与分类树，语义同 RecordQuery.filters / category（category 不传视为 'all'） */
  filters?: Record<string, FilterValue>;
  category?: string;
  /** v2.4 仅 ledgerId 有值时生效：排序同 RecordQuery.sort；不传按 updatedAt 倒序（集中页的默认） */
  sort?: { refKey: string; order: 'desc' | 'asc' };
  page: number;
  pageSize: number;
}

export type WorkflowDocOp =
  | 'view'
  | 'edit'
  | 'submit'
  | 'approve'
  | 'progress'
  | 'withdraw'
  | 'delete';

export interface WorkflowDocRow {
  ledgerId: ID;
  /** v2.1：台账功能编码，跳转编辑、详情用 */
  ledgerCode: string;
  ledgerName: string;
  recordId: ID;
  /** v2.1：最近一次实例 id；从未提交为 null（撤回用） */
  instanceId: ID | null;
  /** v2.1：当前用户可办理的 pending 任务 id；没有为 null（审批用） */
  taskId: ID | null;
  /** 单据名称：WorkflowConfig.document.titleFieldId 的显示值，为空时用台账名称 */
  title: string;
  /** 单据编号：codeFieldId 的显示值，为空时用 sys.businessNo，再为空时为 null */
  code: string | null;
  /** 发起人：最近一次实例的 startedBy；未提交时为创建人 */
  initiatorId: ID;
  initiatorName: string;
  /** 所属部门/区域：deptFieldId 的显示值，为空时用发起人部门 */
  deptName: string;
  currentNodeName: string | null;
  status: {
    optionId: ID;
    label: string;
    color: NonNullable<OptionItem['color']>;
  } | null;
  /** 最近一次提交时间；未提交为 null */
  startedAt: DateTimeStr | null;
  updatedAt: DateTimeStr;
  /** 按实例阶段、当前用户身份和按钮权限算好的可用操作 */
  ops: WorkflowDocOp[];
  /** v2.4 仅 query.ledgerId 有值时返回：该行的完整记录，用来渲染台账配置的业务列和 APP 卡片字段 */
  record?: LedgerRecord;
  /** v2.5 有待生效操作时为其类型（列表、详情、APP 卡片显示「申请终止中」「申请转办中」），否则 null */
  pendingOperationKey: 'terminate' | 'transfer' | null;
}

export interface WorkflowDocPage {
  rows: WorkflowDocRow[];
  total: number;
  /** 各页签数量（APP 页签角标、首页待办数） */
  tabCounts: Record<WorkflowDocTab, number>;
}

export interface WorkflowDocFilters {
  initiators: Array<{ id: ID; name: string }>;
  nodeNames: string[];
  statuses: Array<{ optionId: ID; label: string }>;
}

/** 审批进度 · 流程节点：按实例启动版本的流程图着色 */
export interface ProgressNode {
  node: WorkflowNode;
  /** done 已完成；active 进行中；pending 未完成；skipped 未经过（条件分支没走到） */
  state: 'done' | 'active' | 'pending' | 'skipped';
  /** 最近一次处理：办理人、动作、意见、时间（被退回后重走的节点取最近一次） */
  handlerNames: string[];
  actionLabel: string | null;
  comment: string | null;
  arrivedAt: DateTimeStr | null;
  completedAt: DateTimeStr | null;
  /** 如「12分38秒」「1小时23分」；进行中为已耗时 */
  durationText: string | null;
  /** 审批节点的可参与审批人员数（按当前记录值解析）；openToAll 时为 null */
  candidateCount: number | null;
  openToAll: boolean;
  modeLabel: string | null;
}

/** 审批进度 · 流转记录：一行一个处理环节（会签多人各一行），按抵达时间排序 */
export interface FlowRecordRow {
  seq: number;
  nodeName: string;
  handlerName: string;
  /** 已办理：动作中文（提交、同意、退回、撤回、终止、转办、抄送）；未办理：办理中、待办理 */
  actionLabel: string;
  state: 'done' | 'active' | 'pending';
  comment: string | null;
  arrivedAt: DateTimeStr | null;
  completedAt: DateTimeStr | null;
  durationText: string | null;
  attachments: AttachmentValue[];
  /** v2.5 逐笔：签字人、签名图、签字时间、方式 */
  signatures: WorkflowAction['signatures'];
}

export interface WorkflowDetail {
  /** 最近一次实例；从未提交时为 null（此时 nodes 按当前正式版画出，全部 pending） */
  instance: WorkflowInstance | null;
  definition: WorkflowConfig;
  nodes: ProgressNode[];
  /** traversed：本次实例走过的连线，画为绿色 */
  edges: Array<WorkflowEdge & { traversed: boolean }>;
  /** 全部实例的流转记录 */
  records: FlowRecordRow[];
}

export interface NodeCandidatePage {
  total: number;
  openToAll: boolean;
  rows: Array<{
    userId: ID;
    name: string;
    deptName: string;
    postNames: string[];
  }>;
}

export interface ApprovalForm {
  task: WorkflowTask;
  instance: WorkflowInstance;
  record: LedgerRecord;
  /** 实例启动版本的表单 */
  form: FormConfig;
  node: ApprovalNode;
  /** 可退回的目标：start 与本实例已完成的审批节点 */
  backTargets: Array<{ nodeId: ID; nodeName: string }>;
  /**
   * v2.5 签字范围（照现有 targetSigners）：不限签字时为空数组（识别到任何人都可以签）；指定签字时为范围内解析出的人。
   * 现有 APP 在识别页显示这份名单（超过 10 人显示前 10 个，可展开全部）。
   */
  signers: Array<{ userId: ID; name: string }>;
  /** v2.5 全局识别方式（platform.signatureMethod），签字页据此显示「人员识别 / NFC识别人员 / 账户密码识别」 */
  signatureMethod: 'face' | 'nfc' | 'password' | 'mixed';
  /** v2.3 本节点可用的操作（按配置顺序；已按待生效操作等状态过滤） */
  operations: NodeOperation[];
  /** v2.3 退回目标默认值：上一节点（把任务送到本节点的那个节点）；没有则为 start */
  defaultBackTargetId: ID;
  /** v2.3 本任务是审批后生效的审批：显示「XX 申请终止/转办，原因：…」，同意即生效，退回即作废 */
  pendingOperation: WorkflowInstance['pendingOperation'];
}

export interface LedgerService {
  // ---- 平台底座【T01】----
  getCurrentUser(): Promise<{ user: User; roles: Role[]; dept: Dept }>;
  listMenus(terminal: Terminal): Promise<PlatformMenu[]>;
  listIcons(terminal: Terminal): Promise<IconOption[]>;
  listOptionSources(): Promise<OptionSource[]>;
  /** v1.2：13 种业务来源的候选数据，一次全部返回 */
  listBusinessData(): Promise<Record<BusinessSourceType, OptionItem[]>>;
  listDepts(): Promise<Dept[]>;
  listUsers(): Promise<User[]>;
  /** v2.0：岗位 */
  listPosts(): Promise<Post[]>;
  /** 当前用户可见的 Web/APP 侧栏菜单（按角色授权、排除按钮和停用） */
  listVisibleMenus(terminal: Terminal): Promise<PlatformMenu[]>;

  // ---- 演示控制【T01】----
  demoSwitchUser(userId: ID): Promise<void>;
  demoReset(): Promise<void>;
  demoSetFaults(faults: FaultRule[]): Promise<void>;
  /** 模拟另一位配置人员把某台账草稿保存了一次（draftRev+1） */
  demoBumpDraft(ledgerId: ID): Promise<void>;

  // ---- 角色授权【T20】（契约 v1.1 新增，模拟平台「角色管理」）----
  listRoles(): Promise<Role[]>;
  /**
   * 保存一个角色的授权。需要当前用户为「权限管理员」角色（id 为 r-admin），否则 FORBIDDEN。
   * menuIds、buttonPermKeys 整体替换；不存在的菜单 id 或 permKey 丢弃。
   */
  updateRole(input: {
    roleId: ID;
    menuIds: ID[];
    buttonPermKeys: string[];
    dataScope: Role['dataScope'];
    consolePerms: Role['consolePerms'];
  }): Promise<Role>;

  // ---- 控制台【T02】----
  listConsoleTree(query: ConsoleQuery): Promise<ConsoleRow[]>;
  listPublishHistory(ledgerId: ID): Promise<PublishedVersion[]>;
  /** v3.0 启用 / 停用：停用后运行端 Web、APP 菜单隐藏，直接访问路由提示「该功能已停用」；启用恢复 */
  setLedgerStatus(input: {
    ledgerId: ID;
    status: 'active' | 'disabled';
  }): Promise<LedgerFunction>;
  /** v3.0 删除：仅 disabled 可删，否则 CONFLICT「请先停用后再删除」；逻辑删除（写 deletedAt），注销已注册菜单 */
  deleteLedger(ledgerId: ID): Promise<void>;
  /**
   * 控制台点击「新增」「编辑」「版本说明」前复核（3.1 页面异常）：
   * 菜单已移动 → NOT_FOUND，message「菜单位置已变更，请在最新菜单树中重新选择」；
   * 菜单已删除 → NOT_FOUND，message「该菜单已删除，请重新选择上级或台账」；
   * 权限变化 → FORBIDDEN，message「当前无权执行此操作，请核对角色授权」。
   */
  checkConsoleOp(input: {
    rowKey: string;
    op: 'create' | 'add' | 'edit' | 'versionNotes';
  }): Promise<void>;

  // ---- 工作台与草稿【T03；表单/列表的局部保存复用】----
  openWorkbench(params: OpenWorkbenchParams): Promise<WorkbenchData>;
  saveDraft(input: {
    ledgerId: ID | null;
    snapshot: ConfigSnapshot;
    baseDraftRev: number;
  }): Promise<SaveDraftResult>;
  retryCreateTable(ledgerId: ID): Promise<LedgerFunction>;

  // ---- 发布【T09】----
  preparePublish(ledgerId: ID): Promise<PublishPreview>;
  publish(input: {
    ledgerId: ID;
    baseDraftRev: number;
    note: string;
  }): Promise<PublishedVersion>;

  // ---- 运行端主记录【T10】----
  getRuntimeMeta(ledgerCode: string, terminal: Terminal): Promise<RuntimeMeta>;
  queryRecords(query: RecordQuery): Promise<RecordPage>;
  getCategoryCounts(
    query: Omit<
      RecordQuery,
      'page' | 'pageSize' | 'sort' | 'category' | 'filters'
    >,
  ): Promise<CategoryCount[]>;
  getRecord(ledgerId: ID, recordId: ID): Promise<LedgerRecord>;
  saveRecord(input: SaveRecordInput): Promise<LedgerRecord>;
  deleteRecord(ledgerId: ID, recordId: ID): Promise<void>;

  // ---- 批量【T16】----
  batchUpdateRecords(input: {
    ledgerId: ID;
    terminal: Terminal;
    recordIds: ID[];
    values: Record<ID, FieldValue>;
  }): Promise<BatchResultItem[]>;

  // ---- 自定义表格明细【T15】----
  listDetailRows(recordId: ID, fieldId: ID): Promise<DetailRow[]>;
  saveDetailRows(input: {
    recordId: ID;
    fieldId: ID;
    rows: DetailRow[];
  }): Promise<DetailRow[]>;
  batchUpdateDetailRows(input: {
    recordId: ID;
    fieldId: ID;
    rowIds: ID[];
    cells: Record<ID, unknown>;
    terminal: Terminal;
  }): Promise<BatchResultItem[]>;

  // ---- 流程与审批（v2.0）----
  /** 提交审批：只有创建人；记录当前没有进行中的实例。按开始节点的表单内容校验必填 */
  submitRecord(input: {
    ledgerId: ID;
    recordId: ID;
    terminal: Terminal;
  }): Promise<LedgerRecord>;
  /** 审批弹窗「暂存」：只写当前节点可编辑字段，不校验必填、不流转，rev+1 */
  saveTaskDraft(input: {
    taskId: ID;
    terminal: Terminal;
    baseRev: number;
    values: Record<ID, FieldValue>;
  }): Promise<LedgerRecord>;
  /**
   * 同意：values 只含当前节点可编辑字段；按实例启动版本的表单与节点权限校验必填。
   * v2.5 需签字时：单签恰好 1 笔；多签 1–10 笔且 userId 不重复；指定签字时每笔 userId 须在范围内；
   * 每笔 userId 须有电子签名（platform.userSignatures），image 由服务端按签名库填入，signedAt 为提交时间。
   * 单签时（现有 APP：单条签字记录覆盖办理人）流转记录的 operator 仍为当前登录人，签字人记在 signatures 里。
   */
  approveTask(input: {
    taskId: ID;
    terminal: Terminal;
    baseRev: number;
    values: Record<ID, FieldValue>;
    comment: string;
    attachments: AttachmentValue[];
    ccUserIds: ID[];
    /** v2.5 只传签字人与识别方式，签名图和时间由服务端填 */
    signatures: Array<{ userId: ID; method: SignMethod }>;
  }): Promise<LedgerRecord>;
  /** v2.5 补录电子签名（现有「还没有签名,去添加?」→ 手写签名页「保存」）：写入 platform.userSignatures[userId]，已有则覆盖 */
  saveUserSignature(input: { userId: ID; image: string }): Promise<void>;
  /** v2.6 读取电子签名（签字步骤判断「还没有签名,去添加?」用），没有返回 null；签字组件不再直接读 platform 状态 */
  getUserSignature(userId: ID): Promise<string | null>;
  /** v2.3：以下三个动作的 comment 即「原因」，必填（trim 后非空）；节点 operations 里要有对应项。
   * terminate、transfer 的操作项设了 effectAfterNodeId 时不立即生效，改为记一条 request 并流转到目标节点（见 NodeOperation）。 */
  /** 退回：节点 operations.back 为真；targetNodeId 为 start 节点（退回发起人）或本实例已完成的审批节点 */
  backTask(input: {
    taskId: ID;
    terminal: Terminal;
    targetNodeId: ID;
    comment: string;
    attachments: AttachmentValue[];
  }): Promise<LedgerRecord>;
  /** 终止：节点 operations.terminate 为真 */
  terminateTask(input: {
    taskId: ID;
    terminal: Terminal;
    comment: string;
    attachments: AttachmentValue[];
  }): Promise<LedgerRecord>;
  /** 转办：节点 operations.transfer 为真；把我在本任务中的办理身份交给 targetUserId（openToAll 任务转办后变为只给对方） */
  transferTask(input: {
    taskId: ID;
    terminal: Terminal;
    targetUserId: ID;
    comment: string;
  }): Promise<LedgerRecord>;
  /** 撤回：仅发起人，实例 running 时 */
  withdrawInstance(input: {
    instanceId: ID;
    terminal: Terminal;
    comment: string;
  }): Promise<LedgerRecord>;
  /** 流程审批集中页 */
  listWorkflowDocs(query: WorkflowDocQuery): Promise<WorkflowDocPage>;
  /** v2.4：传 ledgerId 时只返回该台账的发起人、节点名称、状态候选 */
  listWorkflowDocFilters(
    terminal: Terminal,
    ledgerId?: ID,
  ): Promise<WorkflowDocFilters>;
  /** 审批进度：记录在数据范围内且当前端有「审批记录」权限；或当前用户是流程参与人（v2.1） */
  getWorkflowDetail(
    ledgerId: ID,
    recordId: ID,
    terminal: Terminal,
  ): Promise<WorkflowDetail>;
  /** 可参与审批人员：按当前记录值解析该节点的审批人员（APP「可参与审批人员」、Web 进度节点悬浮） */
  listNodeCandidates(input: {
    ledgerId: ID;
    recordId: ID;
    nodeId: ID;
    terminal: Terminal;
    keyword?: string;
    page: number;
    pageSize: number;
  }): Promise<NodeCandidatePage>;
  /** v2.1：集中页「新增」可选的台账：涉及审批、已发布、当前端有新增权限 */
  listAddableWorkflowLedgers(
    terminal: Terminal,
  ): Promise<Array<{ ledgerId: ID; ledgerCode: string; ledgerName: string }>>;
  /**
   * v2.1：集中页「查看」的只读数据：记录与最近一次实例启动版本的表单（从未提交则用当前正式版）。
   * 权限同 getWorkflowDetail：数据范围内且当前端有「查看」权限，或流程参与人。
   */
  getWorkflowRecordView(
    ledgerId: ID,
    recordId: ID,
    terminal: Terminal,
  ): Promise<{ ledgerName: string; record: LedgerRecord; form: FormConfig }>;
  /** 审批表单：实例启动版本的表单、当前节点、记录 */
  getApprovalForm(taskId: ID): Promise<ApprovalForm>;

  // ---- 唯一性与重复清理【T13】----
  listDuplicateGroups(
    ledgerId: ID,
    fieldId: ID,
    keyword?: string,
  ): Promise<DuplicateGroup[]>;
  purgeDuplicateRecords(ledgerId: ID, recordIds: ID[]): Promise<void>;
}
