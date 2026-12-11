/**
 * 低代码引擎 demo · 数据契约（v1，由 Claude 维护）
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

/** 数据字典或票据配置选择器（选择器组件的「选项来源」） */
export interface OptionSource {
  id: ID;
  name: string;
  kind: 'dict' | 'ticketSelector';
  /** 来源本身的选择方式，选择器组件沿用 */
  selectMode: 'single' | 'multiple';
  /** 多选时的数量上限，undefined 表示不限 */
  maxCount?: number;
  /** 来源是否有层级 */
  hierarchical: boolean;
  enabled: boolean;
  items: OptionItem[];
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
}

export interface Dept {
  id: ID;
  name: string;
  parentId: ID | null;
  order: number;
  enabled: boolean;
}

export interface User {
  id: ID;
  name: string;
  deptId: ID;
  roleIds: ID[];
  enabled: boolean;
}

export type LedgerOpKey = 'add' | 'batchEdit' | 'view' | 'edit' | 'delete';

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

export interface DateTimeField extends FieldBase {
  type: 'datetime';
  format: 'date' | 'datetime';
  logic: 'normal' | 'notBeforeNow' | 'after' | 'before';
  refFieldId: ID | null;
  /** 仅 logic=normal 生效；离开 normal 时保留不生效 */
  defaultValue: DateTimeStr | null;
}

export interface SerialNoField extends FieldBase {
  type: 'serialNo';
  prefix: string; // 可空，填写时 1–32
  suffix: string;
  vars: Array<'Y' | 'M' | 'D' | 'SEQ'>;
  ruleSource: 'createTime';
}

export interface ConditionalDefaultRule {
  id: ID;
  triggerOptionId: ID;
  assignments: Array<{ targetFieldId: ID; sourceRef: FieldRef }>;
}

export interface SelectField extends FieldBase {
  type: 'select';
  sourceId: ID | null;
  defaultOptionIds: ID[];
  conditionalDefaults: ConditionalDefaultRule[];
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
  maxDepth: 'unlimited' | 2 | 3 | 4 | 5;
  duplicateRule: 'forbidSameLevel' | 'allow';
  countScope: 'self' | 'selfAndChildren';
  showTree: boolean;
  showCount: boolean;
}

export interface ListConfig {
  columns: ListColumn[];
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
  sourceId: ID; // 选择器来源 id；分类树组件用字段 id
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
  /** 结构版本，结构不兼容时提示重置 */
  schemaVersion: 1;
  platform: {
    menus: PlatformMenu[];
    icons: IconOption[];
    optionSources: OptionSource[];
    depts: Dept[];
    users: User[];
    roles: Role[];
  };
  ledgers: LedgerFunction[];
  records: LedgerRecord[];
  detailRows: DetailRow[];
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
