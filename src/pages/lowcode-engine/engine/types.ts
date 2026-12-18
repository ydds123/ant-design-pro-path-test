/**
 * 低代码引擎 demo · 数据契约（v3.0，由 Claude 维护；v3.0 用户 12-18 体验反馈：台账状态与逻辑删除、字段节点取值（替换节点默认值）、逻辑选项（替换节点隐藏选项）、日期取值范围（替换 logic）、附件直接显示图片、列表筛选并回列与操作列宽、移除动作状态、结构版本 9；v2.5v2.5 签字照现有 APP（逐笔签字人/时间/方式、人员电子签名库、全局识别方式、多签至少 1 人最多 10 人）、列表筛选独立于列、结构版本 8（2026-12-17 R6 与批次复盘）；v2.3v2.3 节点操作列表（文案、主要/其他、审批后生效）、签字方式（不限/指定、单签/多签）、配置状态标记、结构版本 7（2026-12-17 需求文档 requirements/节点操作配置.md）；v2.2v2.2 取值来源（当前办理人/当前部门/当前时间/固定值）、节点默认值、节点隐藏选项、结构版本 6（2026-12-17 隐患治理验证）；v2.1 部门维度精确匹配、流程参与人可查看、系统字段记录常驻；v2.0 流程与审批按用户 2026-12-16 附图重做：状态字典、四维度交集、岗位、签字、转办、画布坐标；
 *   v1.4.1 补齐 R3 已用字段；v1.2 重构选择器；v1.3 新增流程与审批；
 *   v1.4 审批开关移到菜单配置「是否涉及审批」、结构版本 4、旧数据迁移不再整体重置）
 *
 * 规则：
 * 1. 本文件是全部任务共用的唯一类型来源。T01 原样复制到
 *    src/pages/lowcode-engine/engine/types.ts，之后任何任务不得自行改动；
 *    确需调整时在任务报告里提出，由 Claude 修订契约后统一下发。
 * 2. 草稿与正式版本同构：发布 = 把草稿 ConfigSnapshot 深拷贝为 Vn。
 * 3. 记录值一律按字段稳定 ID（fieldId）存储，不按字段名称。
 * 4. 分类归属不单独存储，直接取「分类来源字段」在记录中的选值。
 */

// ============================================================
// 基础
// ============================================================

export type ID = string;
export type Terminal = 'web' | 'app';
/** 业务时区（Asia/Shanghai）下的时间，格式 YYYY-MM-DD HH:mm:ss */
export type DateTimeStr = string;

// ============================================================
// 平台底座（模拟「菜单管理」「数据字典」「组织」「角色管理」）
// ============================================================

export interface PlatformMenu {
  id: ID;
  /** 属于哪一端的菜单树 */
  terminal: Terminal;
  parentId: ID | null;
  name: string;
  /** 同级排序，越小越靠前 */
  order: number;
  /** directory=目录，menu=页面菜单，button=按钮权限项（控制台、上级选择器一律排除） */
  kind: 'directory' | 'menu' | 'button';
  status: 'normal' | 'disabled';
  /** hardcoded=平台既有功能；engine=台账配置引擎发布注册的台账菜单 */
  maintainedBy: 'hardcoded' | 'engine';
  /** maintainedBy=engine 时指向台账 */
  ledgerId?: ID;
  /** 「菜单管理」是否允许该菜单作为新台账的上级（button 恒为 false） */
  allowChildLedger: boolean;
  /** 仅 Web 树节点使用：该功能支持的端，用于控制台「支持端」列 */
  supportTerminals?: Terminal[];
  /** 图标 key，见 IconOption.key */
  icon?: string;
  /**
   * 同一功能在另一端菜单树中的菜单 id（3.2：从 Web 菜单 A 行内新增并首次启用 APP 时，
   * 若 A 支持 APP 且可作上级，APP 上级带入 A 在 APP 端的对应菜单）
   */
  counterpartId?: ID;
  /** kind=button 时的权限标识，如 ledger:LDG0001:add */
  permKey?: string;
}

export interface IconOption {
  /** 唯一 key，同时是 @ant-design/icons 组件名，如 'ToolOutlined' */
  key: string;
  terminal: Terminal;
  name: string;
  order: number;
}

/**
 * 数据字典（选择器来源类型为「数据字典」时选用）。
 * v1.2：选择器的选择方式改为在字段上配置，selectMode、maxCount 不再使用（保留只为兼容旧种子，读取时忽略）；
 * kind 不再区分，全部视为数据字典。
 */
export interface OptionSource {
  id: ID;
  name: string;
  /** @deprecated v1.2 起全部视为数据字典 */
  kind: 'dict' | 'ticketSelector';
  /** @deprecated v1.2 起选择方式在字段上配置 */
  selectMode: 'single' | 'multiple';
  /** @deprecated v1.2 起不设数量上限 */
  maxCount?: number;
  /** 字典是否有层级 */
  hierarchical: boolean;
  enabled: boolean;
  items: OptionItem[];
}

/**
 * 选择器的 17 种选项来源类型（对齐现有平台「票据配置 → 表单设计」的 sys_option_source）。
 * custom 自定义选项；dict 数据字典；employee 企业员工；dept 企业部门；analysisObject 分析对象；
 * analysisUnit 分析单元；measure 管控措施；area 区域；workPermit 作业票；contractorPerson 承包商人员；
 * mixPerson 部门员工或承包商员工；contractorCompany 承包商公司；empCert 内部员工作业证；
 * contractorCert 承包商员工作业证；mixCert 内部员工作业证或承包商员工作业证；
 * deptOrCompany 部门或者承包商；mobileCamera 移动式摄像头。
 */
export type SelectSourceType =
  | 'custom'
  | 'dict'
  | 'employee'
  | 'dept'
  | 'analysisObject'
  | 'analysisUnit'
  | 'measure'
  | 'area'
  | 'workPermit'
  | 'contractorPerson'
  | 'mixPerson'
  | 'contractorCompany'
  | 'empCert'
  | 'contractorCert'
  | 'mixCert'
  | 'deptOrCompany'
  | 'mobileCamera';

/** 除 custom、dict、employee、dept 以外的 13 种：候选取 demo 业务数据（DemoState.platform.businessData） */
export type BusinessSourceType = Exclude<
  SelectSourceType,
  'custom' | 'dict' | 'employee' | 'dept'
>;

/** 自定义选项：在字段内维护 */
export interface CustomOption {
  id: ID;
  label: string;
  order: number;
  enabled: boolean;
}

/** 逻辑表单规则：值命中 triggerOptionIds 时显示 targetFieldIds（多选须全部选中才算命中；规则之间为「或」） */
export interface LogicRule {
  id: ID;
  triggerOptionIds: ID[];
  targetFieldIds: ID[];
}

export interface OptionItem {
  id: ID;
  label: string;
  parentId: ID | null;
  order: number;
  /** 停用项：不再作为新候选，历史值仍按名称回显 */
  enabled: boolean;
  /** false 表示仅用于分组、可展开不可选 */
  selectable: boolean;
  /** v2.0：状态类字典项的标签颜色（列表圆点与标签）；其他字典不填 */
  color?: 'default' | 'processing' | 'success' | 'warning' | 'error';
}

export interface Dept {
  id: ID;
  name: string;
  parentId: ID | null;
  order: number;
  enabled: boolean;
  /** v1.3：部门负责人。v2.0 起流程不再使用（改用岗位「部门负责人」），保留仅作展示 */
  leaderId: ID | null;
}

/** v2.0：岗位（模拟平台「岗位管理」） */
export interface Post {
  id: ID;
  name: string;
  order: number;
  enabled: boolean;
}

export interface User {
  id: ID;
  name: string;
  deptId: ID;
  roleIds: ID[];
  /** v2.0：所任岗位 */
  postIds: ID[];
  enabled: boolean;
}

/**
 * 台账操作。v1.3 新增流程三项：submit 提交审批、approve 审批、approvalRecord 审批记录。
 * 流程三项不在列表「工具栏与操作」里配置：台账启用审批流程并发布时自动注册按钮权限项（permKey 规则同其他操作）。
 */
export type LedgerOpKey =
  | 'add'
  | 'batchEdit'
  | 'view'
  | 'edit'
  | 'delete'
  | 'submit'
  | 'approve'
  | 'approvalRecord';

export interface Role {
  id: ID;
  name: string;
  /** 已授权的菜单（两端菜单 id 混存） */
  menuIds: ID[];
  /** 已授权的按钮权限项 permKey */
  buttonPermKeys: string[];
  /** 数据范围：记录按「创建部门」归属 */
  dataScope: 'all' | 'deptAndChildren' | 'dept' | 'self';
  /** 控制台相关权限 */
  consolePerms: {
    enter: boolean;
    create: boolean;
    edit: boolean;
    publish: boolean;
    dedupe: boolean;
  };
  /**
   * demo 简化：为 true 时，首发成功后自动把新台账的菜单和全部按钮权限授予本角色，
   * 免去每次去「角色管理」授权。T20 提供手工授权页后仍保留此开关。
   */
  autoGrantNewLedgers: boolean;
}

// ============================================================
// 台账与配置快照
// ============================================================

export interface LedgerFunction {
  id: ID;
  /** 功能编码：首次成功创建草稿时分配，如 LDG0001，界面不展示 */
  code: string;
  createdAt: DateTimeStr;
  /** 数据表状态：none=未建表；ready=已建表；failed=建表失败可重试 */
  tableStatus: 'none' | 'ready' | 'failed';
  tableName?: string;
  /** 当前草稿；已发布且无待发布改动时为 null（续编时以当前正式配置进入） */
  draft: ConfigSnapshot | null;
  /** 草稿版本号：每次成功保存 +1，用于并发冲突检测（2.3） */
  draftRev: number;
  draftSavedAt?: DateTimeStr;
  draftSavedBy?: ID;
  /** 当前正式版本号，0 表示从未发布 */
  currentVersion: number;
  versions: PublishedVersion[];
  /** 首发后注册的正式菜单 id，改挂上级时沿用 */
  registeredMenuIds: Partial<Record<Terminal, ID>>;
  /** 首发后注册的按钮权限项 permKey，按端、按操作；关闭后重开复用 */
  registeredButtons: Partial<
    Record<Terminal, Partial<Record<LedgerOpKey, string>>>
  >;
  /** v3.0 状态：active 正常；disabled 停用（运行端菜单隐藏、按钮权限保留，记录保留，可重新启用）。迁移补 'active' */
  status: 'active' | 'disabled';
  /** v3.0 逻辑删除时间：仅停用后可删除；删除后控制台不再显示，菜单注销，记录与版本保留在数据里（无恢复入口）。迁移补 null */
  deletedAt: DateTimeStr | null;
}

export interface PublishedVersion {
  /** 1、2、3…，展示为 V1、V2… */
  version: number;
  snapshot: ConfigSnapshot;
  publishedAt: DateTimeStr;
  publishedBy: ID;
  /** 版本说明，规范化后 ≤200 字符，可空 */
  note: string;
}

export interface ConfigSnapshot {
  menu: MenuConfig;
  form: FormConfig;
  list: ListConfig;
  /** v1.3：流程与审批，随草稿保存、随版本发布 */
  workflow: WorkflowConfig;
}

// ------------------------------------------------------------
// 流程与审批（v2.0，按用户 2026-12-16 附图重做）
// ------------------------------------------------------------

/**
 * 状态：记录的 sys.status 存「状态字典」里的一项（OptionItem.id），界面只显示字典值。
 * 状态字典是 platform.optionSources 中的数据字典，默认用通用字典 `os-wf-status`
 * （草稿、待审批、审批中、已通过、已驳回、已撤回、已终止），台账可在流程配置中换用其他字典。
 * 写入时机：保存未提交 → 开始节点的状态；到达审批节点 → 该节点的状态；到达结束节点 → 结束节点的状态；
 * v3.0 动作写入的状态（用户 12-18 移除「退回/撤回/终止后状态」配置）：退回 → 退回目标节点的节点状态（退回到发起人即开始节点的状态）；
 * 撤回 → 开始节点的状态；终止 → 不改 sys.status，展示时流程状态一律显示「已终止」（以 WorkflowInstance.status=terminated 为准，灰色）。
 * 权限（能否编辑、删除、撤回、审批）只看实例阶段 WorkflowInstance.status，不看字典值。
 */

/** 审批人员的一个维度。none 表示不参与交集 */
export type AssigneeDimension =
  | { source: 'none' }
  | { source: 'fixed'; ids: ID[] }
  /**
   * 引用表单字段（fieldIds 指向 form.fields 中的字段记录；系统字段「创建人」「创建部门」「最近编辑人」「最近编辑部门」「单据编号」
   * 的字段记录在每个表单中常驻，不在画布上时 removedFromCanvas 为真）：人员维度引用人员类来源的选择器（企业员工、承包商人员、部门员工或承包商员工），
   * 部门维度引用部门类来源的选择器（企业部门、部门或者承包商）；岗位、角色维度不支持
   */
  | { source: 'formField'; fieldIds: ID[] };

/**
 * 审批人员：人员、部门（精确匹配，不含下级部门）、岗位、角色四个维度取交集，source 为 none 的维度不参与。
 * 四个维度都为 none，或交集为空时，任务对所有启用用户开放（WorkflowTask.openToAll）。
 */
export interface AssigneeSpec {
  users: AssigneeDimension;
  depts: AssigneeDimension;
  posts: AssigneeDimension;
  roles: AssigneeDimension;
}

/**
 * 节点上的字段权限（「表单内容」）；未列出的字段视为不可见。
 * 涉及审批时，字段属性里的「必填」不生效：新增、编辑、提交按开始节点的权限，审批按当前审批节点的权限。
 * 分类来源字段（requiredLockedByCategory）在所有节点强制可见、必填。
 */
export interface NodeFieldPermission {
  ref: FieldRef;
  visible: boolean;
  editable: boolean;
  required: boolean;
}

/** 连线条件：字段 等于／不等于 值，行间并且（all）或者（any），最多 10 行 */
export interface WorkflowCondition {
  match: 'all' | 'any';
  rules: Array<{ ref: FieldRef; op: 'eq' | 'ne'; value: FieldValue }>;
}

/** 画布坐标（bpmn-js 图形左上角，单位 px，缩放 100% 时） */
export interface CanvasPosition {
  x: number;
  y: number;
}

interface WorkflowNodeBase {
  /** 稳定 id，改名不变 */
  id: ID;
  name: string;
  position: CanvasPosition;
}

export interface StartNode extends WorkflowNodeBase {
  kind: 'start';
  /** 保存未提交时写入的状态 */
  statusOptionId: ID | null;
  /** 新增、编辑、提交时的表单内容 */
  fieldPermissions: NodeFieldPermission[];
  /* v3.0 删除 fieldDefaults（节点默认值）：改为字段上的「节点取值」，见 NodeValueDefault */
}

export interface ApprovalNode extends WorkflowNodeBase {
  kind: 'approval';
  /** 默认审批意见：审批确认时预填 */
  defaultComment: string;
  /** 到达本节点时写入的状态 */
  statusOptionId: ID | null;
  fieldPermissions: NodeFieldPermission[];
  /* v3.0 删除 fieldDefaults，见 NodeValueDefault */
  /**
   * v2.3 节点操作（需求 requirements/节点操作配置.md §1、§3）：列表里有的才提供，顺序即按钮顺序。
   * 新建节点默认 [审批(主要), 暂存(主要)]；迁移时审批、暂存固定加入，原开关为真的 back/terminate/transfer 依次加入（其他操作）。
   */
  operations: NodeOperation[];
  /** v2.3「节点操作配置」入口状态：默认 false（待配置），在弹窗里点过确定即 true（已配置）。迁移：原来开了任一开关为 true */
  operationsConfigured: boolean;
  /** v2.3「表单内容」入口状态：默认 false（待配置），在表单内容弹窗里点过确定即 true（已配置）。迁移：原来有任一字段可见为 true */
  fieldPermissionsConfigured: boolean;
  /** 审批人员。v2.3：发布时四个维度至少一个有数据（需求 §2.1）；运行时交集为空仍按 openToAll 兜底 */
  assignee: AssigneeSpec;
  /**
   * v2.3 签字（用户 2026-12-17）：是否需要签字 → 签字方式 → 单签 / 多签。
   * - scope = any「不限签字」：不限制签字人，办理时由办理人（或现场任何人）手写签字，不做人员校验；
   * - scope = designated「指定签字」：签字人须在 signers 解析的范围内，每个维度可「指定」（自定义）或「引用表单字段」，规则同审批人员；
   *   发布时四个维度至少一个有数据；
   * - multiple = false 单签：一人签一笔；true 多签（v2.5 照现有 APP，research/sign-existing.md §3）：同一台设备轮流签，
   *   至少 1 人、最多 10 人、同一人不能重复；指定签字时每个签字人须在范围内；**不要求范围内的人全部签完**。
   * 迁移：sameAsApprover=true → scope any；false → designated（signers 原样）；multiple=false。
   */
  sign: {
    required: boolean;
    scope: 'any' | 'designated';
    signers: AssigneeSpec;
    multiple: boolean;
  };
  /** 节点转流方式：any 任意一人审批通过；ratio 指定比例人数审批通过 */
  mode: 'any' | 'ratio';
  /** mode=ratio 时 1–100，其余为 null；任务 openToAll 时按 any 处理 */
  ratio: number | null;
}

export type NodeOperationKey =
  | 'approve'
  | 'draft'
  | 'transfer'
  | 'terminate'
  | 'back';

/**
 * v2.3 节点操作项。
 * - label：按钮文案，1–6 个字，默认为操作名（审批、暂存、转办、终止、退回）；
 * - category：primary 主要操作（直接显示为按钮，一个节点最多 2 个）；other 其他操作（收进「更多」）。默认：审批、暂存为主要，其余为其他；
 * - effectAfterNodeId：审批后生效。仅 transfer、terminate 可设，其余恒为 null。值为当前节点的「下一级节点」（当前节点出线直接指向的审批节点或条件节点）。
 *   设置后：点这个操作（填原因、转办还要选接收人）不会立即生效，而是流转到该节点（条件节点按出线求值，命中的必须是审批节点），
 *   该审批节点「审批」通过后操作才生效（终止：实例终止并写终止后状态；转办：回到发起节点，任务改给接收人）；
 *   在该审批节点「退回」则操作作废，回到发起节点原办理人。
 *   正常「审批」流转时，从当前节点出发要跳过这些目标：跳过后没有可走的出线时报错
 *   「流程配置异常，当前节点的下一级节点中至少有一个不能被配置成审批后生效节点」。
 */
export interface NodeOperation {
  key: NodeOperationKey;
  label: string;
  category: 'primary' | 'other';
  effectAfterNodeId: ID | null;
}

/** 条件节点：分支条件写在出线上，按出线顺序取第一条命中的，否则走默认出线 */
export interface ConditionNode extends WorkflowNodeBase {
  kind: 'condition';
}

export interface CcNode extends WorkflowNodeBase {
  kind: 'cc';
  recipients: AssigneeSpec;
}

export interface EndNode extends WorkflowNodeBase {
  kind: 'end';
  /** approved 流程结束（通过）；terminated 终止 */
  result: 'approved' | 'terminated';
  statusOptionId: ID | null;
}

export type WorkflowNode =
  | StartNode
  | ApprovalNode
  | ConditionNode
  | CcNode
  | EndNode;

export interface WorkflowEdge {
  id: ID;
  sourceId: ID;
  targetId: ID;
  condition: WorkflowCondition | null;
  isDefault: boolean;
  /** 连线折点（来自 bpmn-js 的 waypoints）；为空时按正交路由自动生成 */
  waypoints?: CanvasPosition[];
}

export interface WorkflowConfig {
  /** 状态字典（optionSource id），默认 `os-wf-status`；用户 12-17 起在「菜单配置」选择 */
  statusSourceId: ID;
  /* v3.0 删除 actionStatus，规则见 sys.status 注释 */
  /** 流程审批集中页的取值：单据名称、单据编号、所属部门/区域取哪个字段；null 时分别用台账名称、业务编号、发起人部门 */
  document: {
    titleFieldId: ID | null;
    codeFieldId: ID | null;
    deptFieldId: ID | null;
  };
  /** 恰好一个 start；至少一个 end；连线无环；每个节点都能从 start 到达 */
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

/** 流程实例：一条记录每提交一次产生一个。status 是内部阶段，只用于权限，不在界面显示 */
export interface WorkflowInstance {
  id: ID;
  ledgerId: ID;
  recordId: ID;
  /** 启动时的台账正式版本号；审批过程按该版本的 workflow 与 form 执行 */
  definitionVersion: number;
  status: 'running' | 'approved' | 'back' | 'withdrawn' | 'terminated';
  currentNodeId: ID | null;
  /**
   * v2.3 待生效操作（审批后生效）：从 fromNodeId 发起，流转到审批节点 approvalNodeId 等待审批；
   * 该节点同意后生效并清空，退回则作废、回到 fromNodeId 并清空。迁移补 null。
   */
  pendingOperation: null | {
    key: 'terminate' | 'transfer';
    fromNodeId: ID;
    requestedBy: ID;
    requestedAt: DateTimeStr;
    comment: string;
    /** transfer 的接收人；terminate 为 null */
    targetUserId: ID | null;
    approvalNodeId: ID;
  };
  startedBy: ID;
  startedAt: DateTimeStr;
  endedAt: DateTimeStr | null;
}

export interface WorkflowTask {
  id: ID;
  instanceId: ID;
  nodeId: ID;
  nodeName: string;
  status: 'pending' | 'completed' | 'cancelled';
  /** 解析后的办理人；openToAll 时为空数组 */
  assigneeIds: ID[];
  /** 审批人员交集为空（或四维度都未配置）时为真：所有启用用户可见、可办理 */
  openToAll: boolean;
  mode: 'any' | 'ratio';
  ratio: number | null;
  /** 已同意的人 */
  approvedByIds: ID[];
  createdAt: DateTimeStr;
  completedAt: DateTimeStr | null;
}

/** 流转记录：一次动作一条 */
/** v2.5 签字识别方式：人脸、定位卡（NFC）、账号密码；handwrite 仅用于迁移来的旧签字 */
export type SignMethod = 'face' | 'nfc' | 'password' | 'handwrite';

export interface WorkflowAction {
  id: ID;
  instanceId: ID;
  recordId: ID;
  taskId: ID | null;
  nodeId: ID;
  nodeName: string;
  /** v2.3 新增 request：发起需审批后生效的操作（流转记录显示「申请终止」「申请转办」，requestedOperation 记录是哪个） */
  action:
    | 'submit'
    | 'approve'
    | 'back'
    | 'withdraw'
    | 'terminate'
    | 'transfer'
    | 'cc'
    | 'request';
  requestedOperation?: 'terminate' | 'transfer';
  operatorId: ID;
  comment: string;
  attachments: AttachmentValue[];
  /** back 的目标；退回发起人时为 start 节点 */
  targetNodeId: ID | null;
  targetNodeName: string | null;
  /** transfer 的接收人 */
  transferToId: ID | null;
  /** cc 的抄送对象（抄送节点或审批时手动抄送） */
  ccUserIds: ID[];
  /**
   * 签字（v2.5 照现有 APP）：每笔一个签字人。image 为 PNG dataURL，取自签字人的电子签名（platform.userSignatures）；
   * method 为识别方式（demo 为模拟）；迁移：signerName 取用户姓名（找不到为「现场签字」），signedAt 取本动作 createdAt，method 为 handwrite。
   */
  signatures: Array<{
    userId: ID;
    signerName: string;
    image: string;
    signedAt: DateTimeStr;
    method: SignMethod;
  }>;
  createdAt: DateTimeStr;
}

export interface MenuConfig {
  /** 配置方式固定「独立配置」，不存 */
  name: string;
  status: 'normal' | 'disabled';
  /** Web 恒为支持 */
  supportApp: boolean;
  webParentId: ID | null;
  appParentId: ID | null;
  webIcon: string | null;
  appIcon: string | null;
  /**
   * v1.4：菜单配置基础信息「是否涉及审批」（是／否，默认否）。
   * 唯一的审批开关：否时运行端无审批（记录 sys.status 为 null），流程页签只显示引导；
   * 是时发布要通过流程校验并注册提交、审批、审批记录按钮。
   */
  involveApproval: boolean;
}

// ------------------------------------------------------------
// 表单
// ------------------------------------------------------------

/** 画布节点：分组（内含普通字段）或独立放置的自带结构组件（如自定义表格） */
export type CanvasNode =
  | { kind: 'group'; id: ID; name: string; fieldIds: ID[] }
  | { kind: 'standalone'; fieldId: ID };

export interface FormConfig {
  canvas: CanvasNode[];
  /** 全部字段（含已移出画布的系统字段记录、待删除字段），按 id 索引 */
  fields: Record<ID, FieldConfig>;
}

export type SystemFieldKey =
  | 'id'
  | 'createDept'
  | 'createBy'
  | 'updateDept'
  | 'updateBy'
  | 'createTime'
  | 'updateTime'
  | 'businessNo'
  | 'status'
  | 'taskNodeName'
  | 'taskAssignee'
  | 'version';

export type FieldType =
  | 'system'
  | 'text'
  | 'textarea'
  | 'number'
  | 'datetime'
  | 'serialNo'
  | 'select'
  | 'categoryTree'
  | 'attachment'
  | 'richText'
  | 'customTable'
  | 'map';

export type FieldBinding =
  /** 系统默认字段：只读绑定原系统字段，不建列 */
  | { kind: 'system'; systemKey: SystemFieldKey }
  /** 自定义字段：按 f_<名称哈希>_<创建时间戳> 建列，建列后列名固定 */
  | {
      kind: 'column';
      column: string;
      columnStatus: 'pending' | 'ready' | 'failed';
    }
  /** 不落主表列：自定义表格（明细独立存储） */
  | { kind: 'none' };

interface FieldBase {
  id: ID;
  name: string;
  status: 'enabled' | 'disabled';
  /** 草稿中标记待删除，发布成功后清除字段与历史值（5.1） */
  pendingDelete: boolean;
  /** 系统默认字段被移出画布：字段记录保留，仅不在表单展示 */
  removedFromCanvas: boolean;
  required: boolean;
  widthRatio: 50 | 100;
  /** 提示内容（富文本 HTML），业务端只读 */
  tipHtml: string;
  createdAt: DateTimeStr;
  binding: FieldBinding;
}

export interface SystemField extends FieldBase {
  type: 'system';
  systemKey: SystemFieldKey;
}

export interface TextField extends FieldBase {
  type: 'text';
  maxLength: number; // 1–100，默认 32
  defaultValue: string;
  unique: boolean;
}

export interface TextareaField extends FieldBase {
  type: 'textarea';
  maxLength: number; // 1–2000，默认 512
  defaultValue: string;
  unique: boolean;
}

export interface NumberField extends FieldBase {
  type: 'number';
  intDigits: number; // 1–10，默认 10
  unit: string;
  allowDecimal: boolean; // 开启后 0–2 位小数
  allowNegative: boolean; // 默认 true
  defaultValue: number | null;
}

/**
 * v3.0 日期取值边界：当前时间，或参照另一个日期字段加偏移（offset 可为 0 或负数）。边界一律**含等于**。
 */
export type DateBound =
  | { kind: 'now' }
  | {
      kind: 'field';
      fieldId: ID;
      offset: { value: number; unit: 'hour' | 'day' };
    };

/**
 * v3.0 字段「节点取值」（替换 v2.2 节点默认值，用户 12-18）：仅人员类选择器（employee、contractorPerson、mixPerson）和日期字段可配；
 * 台账涉及审批时才可选。取值：人员 = 该节点的办理人（开始节点为提交人；多人会签取实际点「审批」的人）；日期 = 该节点的办理时间（审批/提交时间）。
 * 写入：字段在该节点可编辑时，办理人打开表单即预填（可改）；不可编辑或不可见时，该节点提交/审批成功时服务端写入（覆盖为本次办理人/时间）。
 * 节点被删除时置回 manual（引用清理计入删除节点的影响清单）。
 */
export interface NodeValueDefault {
  mode: 'manual' | 'node';
  /** mode=node 时为开始节点或审批节点 id */
  nodeId: ID | null;
}

export interface DateTimeField extends FieldBase {
  type: 'datetime';
  format: 'date' | 'datetime';
  /**
   * v3.0 取值范围（替换 logic/refFieldId，用户 12-18）：min 最早、max 最晚，都可为 null（不限）。
   * 迁移：normal → 都 null；notBeforeNow → min now；after → min 参照字段 offset 0；before → max 参照字段 offset 0（由严格改为含等于）。
   * 校验：选择器里超出范围的日期时间置灰；保存、提交、审批时再校验（需签字的节点在签字步骤之前拦截）；参照字段未填 → 「请先填写{参照字段}」。
   */
  range: { min: DateBound | null; max: DateBound | null };
  /** v3.0 超出范围提示，空串 = 自动生成（如「作业延期时间不能晚于开始作业时间后 72 小时」），≤100 字 */
  rangeMessage: string;
  /** 手动默认值；须在范围内，否则不预填 */
  defaultValue: DateTimeStr | null;
  /** v3.0 默认值取值方式，迁移补 { mode: 'manual', nodeId: null } */
  valueDefault: NodeValueDefault;
}

export interface SerialNoField extends FieldBase {
  type: 'serialNo';
  prefix: string; // 可空，填写时 1–32
  suffix: string;
  vars: Array<'Y' | 'M' | 'D' | 'SEQ'>;
  ruleSource: 'createTime';
}

/**
 * 取值来源（v2.2）：条件默认和节点默认值共用。
 * - field：拷贝另一个字段或系统字段的值（v2.1 及以前的 sourceRef，规则不变：同类型字段或允许的系统字段）；
 * - currentUser：当前操作人（新增时是录入人，审批时是办理人）。目标：人员类选择器（employee、mixPerson）写用户 id；文本、多行写姓名；
 * - currentDept：当前操作人的部门。目标：部门类选择器（dept、deptOrCompany）写部门 id；文本、多行写部门名称；
 * - now：当前时间。目标：日期字段，format=date 写当天，datetime 写到秒；
 * - fixed：固定值。目标：文本、多行、数值、日期，以及 custom、dict 选择器（value 为 OptionRef[]，与记录值同构；单选只取第一个）。
 * 写入前按目标字段的候选范围校验（例如人员选择器的人员范围）；不在范围内的不写，也不报错。
 */
export type ValueSource =
  | { kind: 'field'; ref: FieldRef }
  | { kind: 'currentUser' }
  | { kind: 'currentDept' }
  | { kind: 'now' }
  | { kind: 'fixed'; value: FieldValue };

export interface ValueAssignment {
  targetFieldId: ID;
  source: ValueSource;
}

/**
 * 条件默认：选中 triggerOptionId 时，给目标为空的字段赋值；不连锁触发。v2.2：sourceRef 改为 source（迁移 v5→v6 转换）。
 * v2.2：服务端在新增、编辑、暂存、提交、审批保存时也执行一遍（以本次提交后的值判断触发），目标在当前节点不可见或不可编辑也照写，
 * 作为系统带入；客户端预填只为让用户当场看到。这样「属地确认选了自行整改 → 整改责任人」这类目标在后续节点的规则才能落库。
 */
export interface ConditionalDefaultRule {
  id: ID;
  triggerOptionId: ID;
  assignments: ValueAssignment[];
}

export interface SelectField extends FieldBase {
  type: 'select';
  /** 选项来源类型；新拖入时为 null */
  sourceType: SelectSourceType | null;
  /** sourceType='dict' 时为数据字典 id（OptionSource.id），其他类型为 null */
  sourceId: ID | null;
  /** sourceType='custom' 时的选项；新选「自定义选项」时预置一条「自定义1」 */
  customOptions: CustomOption[];
  /** sourceType='employee' 时的人员范围；null 或两个数组都为空表示不限 */
  personRange: { deptIds: ID[]; roleIds: ID[] } | null;
  /** sourceType='dept' 时的部门范围；null 或空数组表示不限 */
  deptRange: { deptIds: ID[] } | null;
  /** 选择方式在字段上配置；sourceType='area' 时只能 single；不设数量上限 */
  selectMode: 'single' | 'multiple';
  /** 仅 custom、dict、analysisObject、analysisUnit、measure 可配 */
  defaultOptionIds: ID[];
  /** 仅 custom、dict 可配 */
  conditionalDefaults: ConditionalDefaultRule[];
  /** 逻辑表单，仅 custom、dict 可配 */
  logicRules: LogicRule[];
  /**
   * v3.0 逻辑选项（替换 v2.3 节点隐藏选项，用户 12-18），仅 custom、dict 可配；在表单设计器字段属性里配置，所有节点、无流程台账都生效。
   * 某选项配了规则时，只有 conditions 全部满足（且）才提供该选项；不满足时候选里去掉，记录里已有的值照常回显。
   * 条件字段只能是本表单的 custom、dict 选择器（不能是自己）；op：in 等于任一，notIn 不等于任一。迁移补 []。
   */
  optionRules: OptionVisibilityRule[];
  /** v3.0 默认值取值方式（仅人员类来源可选 node），迁移补 { mode: 'manual', nodeId: null } */
  valueDefault: NodeValueDefault;
}

export interface OptionVisibilityRule {
  id: ID;
  optionId: ID;
  conditions: Array<{ fieldId: ID; op: 'in' | 'notIn'; optionIds: ID[] }>;
}

export interface CategoryNode {
  id: ID;
  label: string;
  parentId: ID | null;
  order: number;
}

/** 分类树组件：固定单选，选项由配置人员自定义新增；每张表最多一个 */
export interface CategoryTreeField extends FieldBase {
  type: 'categoryTree';
  nodes: CategoryNode[];
  defaultOptionIds: ID[];
  conditionalDefaults: ConditionalDefaultRule[];
  /** 逻辑表单规则；分类树固定单选，规则触发项为分类节点（R3 起已用，v1.4.1 补入契约文本） */
  logicRules?: LogicRule[];
  /** 被列表「自定义新增分类」引用时为 true，此时 required 锁定为 true */
  requiredLockedByCategory: boolean;
  /** 锁定前用户自己保存的必填值，解除锁定时恢复 */
  requiredBeforeLock: boolean;
}

export interface AttachmentField extends FieldBase {
  type: 'attachment';
  maxCount: number; // 1–10，默认 10
  accept: string[]; // 默认全选 11 种
  forcePhoto: boolean;
  /** v3.0 仅 accept 只含图片类型时可配：列表、详情直接显示图片缩略图（点开预览），而不是文件名；默认 true，迁移补 true */
  displayImages: boolean;
}

export interface RichTextField extends FieldBase {
  type: 'richText';
}

export interface DetailColumn {
  id: ID;
  name: string;
  type: 'text' | 'textarea' | 'number' | 'date' | 'select';
  sourceId?: ID;
  appPosition: 'group' | 'listTitle' | 'detail';
  required: boolean;
  editable: boolean;
  batchEditable: boolean;
  /** 已移除列：只隐藏、保值（5.6） */
  removed: boolean;
}

export interface CustomTableField extends FieldBase {
  type: 'customTable';
  columns: DetailColumn[];
  /** 预置行：colId → 值 */
  presetRows: Array<Record<ID, unknown>>;
}

export interface MapField extends FieldBase {
  type: 'map';
  enablePoint: boolean;
  enableArea: boolean;
}

export type FieldConfig =
  | SystemField
  | TextField
  | TextareaField
  | NumberField
  | DateTimeField
  | SerialNoField
  | SelectField
  | CategoryTreeField
  | AttachmentField
  | RichTextField
  | CustomTableField
  | MapField;

// ------------------------------------------------------------
// 列表
// ------------------------------------------------------------

/** 列表、排序、条件默认来源等处对字段的引用 */
export type FieldRef =
  | { kind: 'system'; key: SystemFieldKey }
  | { kind: 'field'; fieldId: ID };

export interface ListColumn {
  ref: FieldRef;
  width: number; // 80–600，新列 160
  /** v3.0 筛选项并回列（用户 12-18，图 13）：勾选即作为筛选项，筛选区顺序 = 列顺序；可筛选类型规则同 v2.5（新增附件：按文件名包含关键字） */
  filterable: boolean;
  appStyle: 'title' | 'subtitle' | 'hidden';
}

export interface OpSwitch<K extends LedgerOpKey> {
  key: K;
  enabled: boolean;
}

export interface CategoryConfig {
  source: 'custom' | 'selector';
  /** custom 时为分类树组件 fieldId；selector 时为被引用的单选选择器 fieldId */
  fieldId: ID | null;
  /** 仅 custom 生效 */
  structure: 'flat' | 'tree';
  /** 1–4 层，必须明确限制（历史值统一收敛为 4 层） */
  maxDepth: 1 | 2 | 3 | 4;
  duplicateRule: 'forbidSameLevel' | 'allow';
  countScope: 'self' | 'selfAndChildren';
  showTree: boolean;
  showCount: boolean;
}

export interface ListConfig {
  columns: ListColumn[];
  /*
   * v3.0 删除 filters：迁移时 filters 里的字段若已是列 → 该列 filterable=true；不是列的 → 追加为列（宽 160、appStyle hidden、filterable true）。
   */
  /** v3.0 操作列宽（px，80–400），「列与显示」里默认一行「操作」，只能调宽度、不能删除和排序（固定在最右）；迁移补 160 */
  rowOpsWidth: number;
  pageSize: 10 | 20 | 50 | 100;
  fixFirstColumn: boolean;
  defaultSort: { ref: FieldRef; order: 'desc' | 'asc' };
  toolbarOps: Array<OpSwitch<'add' | 'batchEdit'>>;
  rowOps: Array<OpSwitch<'view' | 'edit' | 'delete'>>;
  batchWhitelist: Record<Terminal, ID[]>;
  category: CategoryConfig | null;
}

// ============================================================
// 正式记录与明细
// ============================================================

/** 选择类值：保存名称快照，来源停用或切换后仍能回显历史名称（5.8） */
export interface OptionRef {
  /**
   * 来源键：dict 为字典 id；custom 为 `custom:{fieldId}`；employee、dept 及 13 种业务来源为来源类型本身
   * （如 'employee'、'area'）；分类树组件为字段 id。
   */
  sourceId: ID;
  id: ID;
  label: string;
}

export interface AttachmentValue {
  id: ID;
  fileName: string;
  ext: string;
  size: number; // 字节
}

export interface MapValue {
  mode: 'point' | 'area';
  /** 底图坐标（0–1 比例），point 一个点，area 多边形顶点 */
  points: Array<{ x: number; y: number }>;
}

export type FieldValue =
  | string
  | number
  | OptionRef[]
  | AttachmentValue[]
  | MapValue
  | null;

export interface LedgerRecord {
  /** 记录 ID，数字字符串，如 10001 */
  id: ID;
  ledgerId: ID;
  values: Record<ID, FieldValue>;
  sys: {
    createDeptId: ID;
    createBy: ID;
    updateDeptId: ID;
    updateBy: ID;
    createTime: DateTimeStr;
    updateTime: DateTimeStr;
    businessNo: string | null;
    /** 保存时生效的正式版本号；null 显示「—」 */
    version: number | null;
    /** v2.0：流程状态，存状态字典的选项 id；不涉及审批的台账为 null（显示「—」） */
    status: ID | null;
    /** v1.3：当前任务节点名称 */
    taskNodeName: string | null;
    /** v1.3：当前任务节点办理人（用户 id）；任务 openToAll 时为空数组（显示「所有人」） */
    taskAssignee: ID[] | null;
    /** v1.3：最近一次提交的流程实例 */
    workflowInstanceId: ID | null;
  };
  deleted: boolean;
  /** 乐观锁，每次主记录保存 +1（2.5「记录已更新」） */
  rev: number;
}

export interface DetailRow {
  id: ID;
  recordId: ID;
  fieldId: ID;
  cells: Record<ID, unknown>;
  order: number;
  deleted: boolean;
  updatedAt: DateTimeStr;
}

// ============================================================
// demo 根状态（localStorage 唯一存储对象）
// ============================================================

/** service 中所有可注入失败的操作名，与 contracts/service.ts 方法名一致 */
export type ServiceOp = string;

export interface FaultRule {
  id: ID;
  op: ServiceOp;
  mode: 'fail' | 'timeout' | 'conflict' | 'forbidden';
  message: string;
  /** true=触发一次后自动移除 */
  once: boolean;
}

export interface DemoState {
  /**
   * 结构版本。v1.2 为 2，v1.3 为 3，v1.4 为 4，v2.0 为 5，v2.2 为 6，v2.3 为 7，v2.5 为 8，v3.0 为 9。
   * v1.4 起：版本 ≥2 的本地数据逐级迁移到当前版本，保留全部台账、配置、记录；
   * 只有 v1 或无法解析的数据才重置，重置前把原始数据备份到 `${STORAGE_KEY}:backup`。
   */
  schemaVersion: 9;
  platform: {
    menus: PlatformMenu[];
    icons: IconOption[];
    optionSources: OptionSource[];
    /** v1.2：13 种业务来源的候选数据（区域为层级数据） */
    businessData: Record<BusinessSourceType, OptionItem[]>;
    depts: Dept[];
    users: User[];
    roles: Role[];
    /** v2.0 */
    posts: Post[];
    /**
     * v2.5 全局签字识别方式（对应现有 WT_SIGNATURE_METHOD）：face 人脸 / nfc 定位卡 / password 账号密码 / mixed 混合（签字页可切换）。
     * 演示面板可改；迁移补 'face'。
     */
    signatureMethod: 'face' | 'nfc' | 'password' | 'mixed';
    /** v2.5 人员电子签名库：userId → PNG dataURL。识别到的人没有签名时先手写补录（现有「还没有签名,去添加?」）。迁移补 {} */
    userSignatures: Record<ID, string>;
  };
  ledgers: LedgerFunction[];
  records: LedgerRecord[];
  detailRows: DetailRow[];
  /** v1.3 流程运行数据 */
  workflowInstances: WorkflowInstance[];
  workflowTasks: WorkflowTask[];
  workflowActions: WorkflowAction[];
  /** 单据编号计数器：key=`${ledgerId}:${fieldId}:${周期片段}` */
  serialCounters: Record<string, number>;
  /** 自增序列：记录 ID、功能编码等 */
  sequences: { recordId: number; ledgerCode: number; generic: number };
  demo: {
    currentUserId: ID;
    latencyMs: [number, number];
    faults: FaultRule[];
  };
}
