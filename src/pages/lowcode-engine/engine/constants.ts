import type { LedgerService } from './serviceContract';
import type { SystemFieldKey } from './types';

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
 * 「修改时间」在界面统一显示为「最近更新时间」；「版本」不可筛选。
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
    label: '最近更新时间',
    filterable: true,
    widget: 'datetime',
  },
  { key: 'businessNo', label: '业务编号', filterable: true, widget: 'text' },
  { key: 'status', label: '状态', filterable: true, widget: 'text' },
  {
    key: 'taskNodeName',
    label: '当前任务节点名称',
    filterable: true,
    widget: 'text',
  },
  {
    key: 'taskAssignee',
    label: '当前任务节点办理人',
    filterable: true,
    widget: 'text',
  },
  { key: 'version', label: '版本', filterable: false, widget: 'version' },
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
  listDepts: '读取部门',
  listUsers: '读取人员',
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
  // 伪操作
  createTable: '建表',
  createColumn: '建列',
  assignSerialNo: '单据取号',
  initDetailRows: '明细初始化',
};
