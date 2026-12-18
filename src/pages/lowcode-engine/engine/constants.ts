import type { LedgerService } from './serviceContract';
import type { LedgerOpKey, SelectSourceType, SystemFieldKey } from './types';

/** localStorage 唯一存储键。 */
export const STORAGE_KEY = 'lowcode-demo:v1';

/** 业务时区：与 PRD 2.5 的「HSE 服务端配置的系统业务时区」一致。 */
export const BUSINESS_TZ = 'Asia/Shanghai';

/** 菜单名称上限。待附录 D 确认。 */
export const MENU_NAME_MAX = 50;

/** 附件单件上限 20 MB。待附录 D 确认。 */
export const ATTACHMENT_MAX_BYTES = 20 * 1024 * 1024;

/** APP 台账每批加载条数。待附录 D 确认。 */
export const APP_BATCH_SIZE = 10;

/** 自定义表格可用的列类型。待附录 D 确认。 */
export const DETAIL_COLUMN_TYPES = [
  'text',
  'textarea',
  'number',
  'date',
  'select',
] as const;

/** 附件支持的扩展名（PRD 3.3）。 */
export const ATTACHMENT_EXTS = [
  'DOCX',
  'DOC',
  'PDF',
  'XLSX',
  'XLS',
  'JPG',
  'PNG',
  'JPEG',
  'MP4',
  'ZIP',
  'RAR',
] as const;

export interface SelectSourceTypeOption {
  type: SelectSourceType;
  /** 界面名称，与现有平台「票据配置 → 表单设计」的 sys_option_source 一致 */
  label: string;
}

/**
 * 选择器的 17 种选项来源，顺序同契约 SelectSourceType 的注释。
 * 界面上按这个顺序出下拉（v1.2，见 research/prd-change-selector.md 第 1 节）。
 */
export const SELECT_SOURCE_TYPES: SelectSourceTypeOption[] = [
  { type: 'custom', label: '自定义选项' },
  { type: 'dict', label: '数据字典' },
  { type: 'employee', label: '企业员工' },
  { type: 'dept', label: '企业部门' },
  { type: 'analysisObject', label: '分析对象' },
  { type: 'analysisUnit', label: '分析单元' },
  { type: 'measure', label: '管控措施' },
  { type: 'area', label: '区域' },
  { type: 'workPermit', label: '作业票' },
  { type: 'contractorPerson', label: '承包商人员' },
  { type: 'mixPerson', label: '部门员工或承包商员工' },
  { type: 'contractorCompany', label: '承包商公司' },
  { type: 'empCert', label: '选择内部员工作业证' },
  { type: 'contractorCert', label: '选择承包商员工作业证' },
  { type: 'mixCert', label: '选择内部员工作业证或承包商员工作业证' },
  { type: 'deptOrCompany', label: '部门或者承包商选择器' },
  { type: 'mobileCamera', label: '移动式摄像头' },
];

/** 台账操作的中文名（PRD 3.4、3.5；流程三项启用审批并发布时自动注册）。 */
export const LEDGER_OP_LABELS: Record<LedgerOpKey, string> = {
  add: '新增',
  batchEdit: '表单批量操作',
  view: '查看',
  edit: '编辑',
  delete: '删除',
  submit: '提交',
  approve: '审批',
  approvalRecord: '审批记录',
};

/** 默认状态字典 id（契约 v2.0）。 */
export const WORKFLOW_STATUS_DICT_ID = 'os-wf-status';

/** 默认状态字典的七个选项 id，顺序：草稿、待审批、审批中、已通过、已驳回、已撤回、已终止。 */
export const WORKFLOW_STATUS_OPTION_IDS = {
  draft: 'oi-wf-draft',
  pending: 'oi-wf-pending',
  processing: 'oi-wf-processing',
  approved: 'oi-wf-approved',
  rejected: 'oi-wf-rejected',
  withdrawn: 'oi-wf-withdrawn',
  terminated: 'oi-wf-terminated',
} as const;

/** 隐患治理状态字典 id（契约 v2.2，种子新增）。 */
export const HAZARD_STATUS_DICT_ID = 'os-hazard-status';

/** 隐患状态字典的选项 id 与顺序：待确认、待分配、整改中、待验收、已验收、非隐患、已终止。 */
export const HAZARD_STATUS_OPTION_IDS = {
  pending: 'hs-pending',
  assign: 'hs-assign',
  rectify: 'hs-rectify',
  accept: 'hs-accept',
  done: 'hs-done',
  not: 'hs-not',
  terminated: 'hs-terminated',
} as const;

/** 隐患状态字典选项 id → 中文标签。 */
export const HAZARD_STATUS_LABELS: Record<string, string> = {
  [HAZARD_STATUS_OPTION_IDS.pending]: '待确认',
  [HAZARD_STATUS_OPTION_IDS.assign]: '待分配',
  [HAZARD_STATUS_OPTION_IDS.rectify]: '整改中',
  [HAZARD_STATUS_OPTION_IDS.accept]: '待验收',
  [HAZARD_STATUS_OPTION_IDS.done]: '已验收',
  [HAZARD_STATUS_OPTION_IDS.not]: '非隐患',
  [HAZARD_STATUS_OPTION_IDS.terminated]: '已终止',
};

/** 默认状态字典选项 id → 中文标签（无字典数据时的兜底显示）。 */
export const DEFAULT_WORKFLOW_STATUS_LABELS: Record<string, string> = {
  [WORKFLOW_STATUS_OPTION_IDS.draft]: '草稿',
  [WORKFLOW_STATUS_OPTION_IDS.pending]: '待审批',
  [WORKFLOW_STATUS_OPTION_IDS.processing]: '审批中',
  [WORKFLOW_STATUS_OPTION_IDS.approved]: '已通过',
  [WORKFLOW_STATUS_OPTION_IDS.rejected]: '已驳回',
  [WORKFLOW_STATUS_OPTION_IDS.withdrawn]: '已撤回',
  [WORKFLOW_STATUS_OPTION_IDS.terminated]: '已终止',
};

/** 种子岗位 id（契约 v2.0）。 */
export const SEED_POST_IDS = {
  deptLeader: 'post-dept-leader',
  safetyManager: 'post-safety-manager',
  equipManager: 'post-equip-manager',
  teamLeader: 'post-team-leader',
  safetyOfficer: 'post-safety-officer',
} as const;

/** 来源类型的中文名；未命中时返回类型本身。 */
export function selectSourceTypeLabel(type: SelectSourceType | null): string {
  return SELECT_SOURCE_TYPES.find((item) => item.type === type)?.label ?? '—';
}

export interface SystemFieldMeta {
  key: SystemFieldKey;
  /** 界面展示名，PRD 2.6 */
  label: string;
  filterable: boolean;
  /** 表单控件类型，供列表配置与表单渲染使用 */
  widget: 'text' | 'datetime' | 'dept' | 'user' | 'version';
}

/**
 * 可加入列表／卡片的 12 个系统字段，顺序与 PRD 2.6 表一致。
 * 「修改时间」在界面显示为「最近编辑时间」；「版本」作为记录保存时的
 * 配置版本，在界面显示为「数据版本」，不可筛选。
 */
export const SYSTEM_FIELDS: SystemFieldMeta[] = [
  { key: 'id', label: '记录 ID', filterable: true, widget: 'text' },
  { key: 'createDept', label: '创建部门', filterable: true, widget: 'dept' },
  { key: 'createBy', label: '创建人', filterable: true, widget: 'user' },
  { key: 'updateDept', label: '修改部门', filterable: true, widget: 'dept' },
  { key: 'updateBy', label: '修改人', filterable: true, widget: 'user' },
  {
    key: 'createTime',
    label: '创建时间',
    filterable: true,
    widget: 'datetime',
  },
  {
    key: 'updateTime',
    label: '最近编辑时间',
    filterable: true,
    widget: 'datetime',
  },
  { key: 'businessNo', label: '业务编号', filterable: true, widget: 'text' },
  { key: 'status', label: '流程状态', filterable: true, widget: 'text' },
  {
    key: 'taskNodeName',
    label: '当前节点',
    filterable: true,
    widget: 'text',
  },
  {
    key: 'taskAssignee',
    label: '当前办理人',
    filterable: true,
    widget: 'text',
  },
  {
    key: 'version',
    label: '数据版本',
    filterable: false,
    widget: 'version',
  },
];

/**
 * 演示面板失败注入下拉的选项：契约里的全部方法名 + 伪操作。
 * 类型强制覆盖 LedgerService 的每个方法，漏一个键就编译失败。
 */
export const SERVICE_OPS: Record<keyof LedgerService, string> & {
  createTable: string;
  createColumn: string;
  assignSerialNo: string;
  initDetailRows: string;
} = {
  // 平台底座
  getCurrentUser: '获取当前用户',
  listMenus: '读取菜单',
  listIcons: '读取图标库',
  listOptionSources: '读取选项来源',
  listBusinessData: '读取业务数据',
  listDepts: '读取部门',
  listUsers: '读取人员',
  listPosts: '读取岗位',
  listVisibleMenus: '读取可见菜单',
  // 演示控制
  demoSwitchUser: '切换当前用户',
  demoReset: '重置演示数据',
  demoSetFaults: '设置失败注入',
  demoBumpDraft: '模拟他人保存草稿',
  // 角色授权
  listRoles: '读取角色',
  updateRole: '保存角色授权',
  // 控制台
  listConsoleTree: '读取控制台树',
  listPublishHistory: '读取发布历史',
  setLedgerStatus: '启用/停用台账',
  deleteLedger: '删除台账',
  checkConsoleOp: '校验控制台操作',
  // 工作台与草稿
  openWorkbench: '打开工作台',
  saveDraft: '保存草稿',
  retryCreateTable: '重试建表',
  // 发布
  preparePublish: '发布前检查',
  publish: '发布',
  // 运行端
  getRuntimeMeta: '读取台账元信息',
  queryRecords: '查询记录',
  getCategoryCounts: '统计分类',
  getRecord: '读取记录',
  saveRecord: '保存记录',
  deleteRecord: '删除记录',
  // 批量
  batchUpdateRecords: '批量修改记录',
  // 明细
  listDetailRows: '读取明细',
  saveDetailRows: '保存明细',
  batchUpdateDetailRows: '批量修改明细',
  // 重复清理
  listDuplicateGroups: '读取重复分组',
  purgeDuplicateRecords: '清理重复记录',
  // 流程与审批
  submitRecord: '提交审批',
  saveTaskDraft: '暂存审批表单',
  approveTask: '同意',
  saveUserSignature: '保存电子签名',
  getUserSignature: '读取电子签名',
  backTask: '退回',
  terminateTask: '终止',
  transferTask: '转办',
  withdrawInstance: '撤回',
  listWorkflowDocs: '读取流程审批列表',
  listWorkflowDocFilters: '读取流程审批筛选项',
  listNodeCandidates: '读取可参与审批人员',
  getWorkflowDetail: '读取审批记录',
  listAddableWorkflowLedgers: '读取可新增审批台账',
  getWorkflowRecordView: '读取流程审批记录详情',
  getApprovalForm: '读取审批表单',
  // 伪操作
  createTable: '建表',
  createColumn: '建列',
  assignSerialNo: '单据取号',
  initDetailRows: '明细初始化',
};
