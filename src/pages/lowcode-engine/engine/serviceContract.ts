/**
 * 低代码引擎 demo · 假后端接口契约（v1.4.1，由 Claude 维护；v1.4.1 getWorkflowDetail 增加 terminal、补齐 R3 已用字段；v1.1 新增 listRoles、updateRole；v1.2 新增 listBusinessData；v1.3 新增流程与审批；v1.4 PublishPreview.workflowChanged）
 *
 * - 页面只能通过 LedgerService 读写数据，禁止直接访问 localStorage 或 store。
 * - 每个方法都是 async：先模拟 latency，再检查 FaultRule，再执行。
 * - 失败统一抛 ServiceError，页面按 PRD 2.5 显示失败文案并保留输入。
 * - 方法后的【Txx】表示由哪个任务实现；T01 为尚未实现的方法写占位，
 *   占位抛 ServiceError('NOT_IMPLEMENTED')。
 */
import type {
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
  OptionItem,
  OptionSource,
  PlatformMenu,
  PublishedVersion,
  Role,
  Terminal,
  User,
  WorkflowAction,
  WorkflowConfig,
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
  ops: Array<'add' | 'edit' | 'versionNotes'>;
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

export interface TodoItem {
  task: WorkflowTask;
  instance: WorkflowInstance;
  ledgerId: ID;
  ledgerName: string;
  ledgerCode: string;
  recordId: ID;
  /** 记录摘要：APP 主标题字段的显示值，没有则为记录 ID */
  recordLabel: string;
}

export interface WorkflowDetail {
  instances: WorkflowInstance[];
  tasks: WorkflowTask[];
  actions: WorkflowAction[];
  /** key 为实例 id */
  definitions: Record<ID, WorkflowConfig>;
}

export interface ApprovalForm {
  task: WorkflowTask;
  instance: WorkflowInstance;
  record: LedgerRecord;
  /** 实例启动版本的表单 */
  form: FormConfig;
  node: Extract<WorkflowNode, { kind: 'approval' }>;
  /** 可退回的目标：start 与本实例已完成的审批节点 */
  backTargets: Array<{ nodeId: ID; nodeName: string }>;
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

  // ---- 流程与审批【P04】（v1.3）----
  /** 提交审批：记录须为 null／draft／back／cancel 状态；selectedAssignees 为「发起人自选」节点的选人 */
  submitRecord(input: {
    ledgerId: ID;
    recordId: ID;
    terminal: Terminal;
    selectedAssignees: Record<ID, ID[]>;
  }): Promise<LedgerRecord>;
  /** 同意：values 只含当前节点可编辑字段；按实例启动版本的表单与节点权限校验 */
  approveTask(input: {
    taskId: ID;
    terminal: Terminal;
    baseRev: number;
    values: Record<ID, FieldValue>;
    comment: string;
    attachments: AttachmentValue[];
  }): Promise<LedgerRecord>;
  /** 退回：targetNodeId 为 start 节点（退回发起人）或本实例已完成的审批节点 */
  backTask(input: {
    taskId: ID;
    terminal: Terminal;
    targetNodeId: ID;
    comment: string;
    attachments: AttachmentValue[];
  }): Promise<LedgerRecord>;
  /** 撤回：仅发起人，实例 running 时 */
  withdrawInstance(input: {
    instanceId: ID;
    terminal: Terminal;
    comment: string;
  }): Promise<LedgerRecord>;
  /** 终止：仅当前办理人 */
  terminateTask(input: {
    taskId: ID;
    terminal: Terminal;
    comment: string;
    attachments: AttachmentValue[];
  }): Promise<LedgerRecord>;
  /** 当前用户的待办；ledgerId 为空时返回全部台账 */
  listTodo(input: {
    ledgerId: ID | null;
    terminal: Terminal;
  }): Promise<TodoItem[]>;
  /** 记录的流程详情：全部实例、任务、审批记录，以及各实例启动版本的流程配置 */
  /** v1.4.1 增加 terminal：按当前端的「审批记录」按钮权限判断，并要求记录在数据范围内 */
  getWorkflowDetail(
    ledgerId: ID,
    recordId: ID,
    terminal: Terminal,
  ): Promise<WorkflowDetail>;
  /** 审批表单：实例启动版本的表单、当前节点字段权限、记录 */
  getApprovalForm(taskId: ID): Promise<ApprovalForm>;

  // ---- 唯一性与重复清理【T13】----
  listDuplicateGroups(
    ledgerId: ID,
    fieldId: ID,
    keyword?: string,
  ): Promise<DuplicateGroup[]>;
  purgeDuplicateRecords(ledgerId: ID, recordIds: ID[]): Promise<void>;
}
