import {
  HAZARD_STATUS_DICT_ID,
  HAZARD_STATUS_OPTION_IDS,
  SEED_POST_IDS,
  WORKFLOW_STATUS_DICT_ID,
  WORKFLOW_STATUS_OPTION_IDS,
} from './constants';
import { autoLayout } from './rules/workflowLayout';
import { ensureSystemFieldRecords } from './rules/workflowSystemFields';
import {
  buildHazardDemoRecords,
  buildHazardSeedSnapshot,
  HAZARD_SEED_APP_MENU_ID,
  HAZARD_SEED_LEDGER_CODE,
  HAZARD_SEED_LEDGER_ID,
  HAZARD_SEED_WEB_MENU_ID,
} from './seedHazard';
import { sampleSignatureImage } from './seedSignatures';
import type {
  AssigneeSpec,
  BusinessSourceType,
  ConfigSnapshot,
  DemoState,
  Dept,
  FieldConfig,
  IconOption,
  LedgerFunction,
  LedgerOpKey,
  LedgerRecord,
  ListColumn,
  NodeFieldPermission,
  OptionItem,
  OptionRef,
  OptionSource,
  PlatformMenu,
  Post,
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

// ============================================================
// 固定标识
// ============================================================

const L1_ID = 'L1';
const L2_ID = 'L2';
const L3_ID = 'L3';
const L4_ID = 'L4';
const L5_ID = HAZARD_SEED_LEDGER_ID;

const FIELD = {
  name: 'fld-l1-name',
  area: 'fld-l1-area',
  cycle: 'fld-l1-cycle',
  start: 'fld-l1-start',
  note: 'fld-l1-note',
  updateTime: 'fld-sys-update-time',
} as const;

/** 自定义字段列名：f_<6 位十六进制>_<13 位毫秒时间戳>（PRD 3.3）。 */
const COLUMN = {
  name: 'f_5b21e7_1762390800000',
  area: 'f_7c3d02_1762390860000',
  cycle: 'f_9e14ab_1762390920000',
  start: 'f_1a6f83_1762390980000',
  note: 'f_4d90c5_1764062400000',
} as const;

const L2_FIELD = { item: 'fld-l2-item' } as const;
const L2_COLUMN = { item: 'f_8c2e41_1764901200000' } as const;

const L3_FIELD = {
  desc: 'fld-l3-desc',
  registrar: 'fld-l3-registrar',
  registerDate: 'fld-l3-register-date',
  level: 'fld-l3-hazard-level',
  rectifyMode: 'fld-l3-rectify-mode',
  rectifier: 'fld-l3-rectifier',
  rectifyDate: 'fld-l3-rectify-date',
  superviseUnit: 'fld-l3-supervise-unit',
} as const;

const L3_COLUMN = {
  desc: 'f_a13c74_1765400400000',
  registrar: 'f_6b2f90_1765400460000',
  registerDate: 'f_2e7d15_1765400520000',
  level: 'f_2c9e57_1765500000000',
  rectifyMode: 'f_9c4a38_1765400580000',
  rectifier: 'f_0d81be_1765400640000',
  rectifyDate: 'f_5f27c6_1765400700000',
  superviseUnit: 'f_7b14d8_1765500060000',
} as const;

const L4_FIELD = {
  device: 'fld-l4-device',
  level: 'fld-l4-level',
  planDate: 'fld-l4-plan-date',
  content: 'fld-l4-content',
  remark: 'fld-l4-remark',
  createDept: 'fld-l4-create-dept',
  businessNo: 'fld-l4-business-no',
} as const;

const L4_COLUMN = {
  device: 'f_5e8a21_1765600000000',
  level: 'f_8b3c54_1765600060000',
  planDate: 'f_2d7f90_1765600120000',
  content: 'f_6a19e4_1765600180000',
  remark: 'f_0c47b2_1765600240000',
} as const;

const L4_WORKFLOW_NODE = {
  start: 'wf-l4-start',
  dept: 'wf-l4-dept',
  condition: 'wf-l4-cond',
  equip: 'wf-l4-equip',
  cc: 'wf-l4-cc',
  end: 'wf-l4-end',
  endTerminate: 'wf-l4-end-terminate',
  terminateApproval: 'wf-l4-terminate-approval',
} as const;

const L4_BUTTON_OPS: Array<{
  op: LedgerOpKey;
  name: string;
  order: number;
}> = [
  { op: 'add', name: '新增', order: 10 },
  { op: 'batchEdit', name: '表单批量操作', order: 15 },
  { op: 'view', name: '查看', order: 20 },
  { op: 'edit', name: '编辑', order: 30 },
  { op: 'delete', name: '删除', order: 40 },
  { op: 'submit', name: '提交', order: 50 },
  { op: 'approve', name: '审批', order: 60 },
  { op: 'approvalRecord', name: '审批记录', order: 70 },
];

/** L4「设备检修申请」的按钮权限项（含流程三项）。 */
function l4Buttons(terminal: Terminal, menuId: string): PlatformMenu[] {
  return L4_BUTTON_OPS.map(({ op, name, order }) => ({
    id: `${menuId}-${op}`,
    terminal,
    parentId: menuId,
    name: `设备检修申请-${name}`,
    order,
    kind: 'button',
    status: 'normal',
    maintainedBy: 'engine',
    allowChildLedger: false,
    permKey:
      terminal === 'web' ? `ledger:LDG0004:${op}` : `ledger:LDG0004:app:${op}`,
  }));
}

const L5_BUTTON_OPS: Array<{
  op: LedgerOpKey;
  name: string;
  order: number;
}> = [
  { op: 'add', name: '新增', order: 10 },
  { op: 'batchEdit', name: '表单批量操作', order: 15 },
  { op: 'view', name: '查看', order: 20 },
  { op: 'edit', name: '编辑', order: 30 },
  { op: 'delete', name: '删除', order: 40 },
];

/** L5「隐患治理」的按钮权限项（流程未启用，仅列表里的五项操作）。 */
function l5Buttons(terminal: Terminal, menuId: string): PlatformMenu[] {
  return L5_BUTTON_OPS.map(({ op, name, order }) => ({
    id: `${menuId}-${op}`,
    terminal,
    parentId: menuId,
    name: `隐患治理-${name}`,
    order,
    kind: 'button',
    status: 'normal',
    maintainedBy: 'engine',
    allowChildLedger: false,
    permKey:
      terminal === 'web'
        ? `ledger:${HAZARD_SEED_LEDGER_CODE}:${op}`
        : `ledger:${HAZARD_SEED_LEDGER_CODE}:app:${op}`,
  }));
}

// ============================================================
// 菜单
// ============================================================

function webMenus(): PlatformMenu[] {
  return [
    {
      id: 'w-platform',
      terminal: 'web',
      parentId: null,
      name: '平台底座',
      order: 10,
      kind: 'directory',
      status: 'normal',
      maintainedBy: 'hardcoded',
      allowChildLedger: false,
      supportTerminals: ['web'],
      icon: 'AppstoreOutlined',
    },
    {
      id: 'w-menu-mgr',
      terminal: 'web',
      parentId: 'w-platform',
      name: '菜单管理',
      order: 10,
      kind: 'menu',
      status: 'normal',
      maintainedBy: 'hardcoded',
      allowChildLedger: false,
      supportTerminals: ['web'],
    },
    {
      id: 'w-console',
      terminal: 'web',
      parentId: 'w-platform',
      name: '台账配置引擎',
      order: 20,
      kind: 'menu',
      status: 'normal',
      maintainedBy: 'hardcoded',
      allowChildLedger: false,
      supportTerminals: ['web'],
    },
    {
      id: 'w-dict',
      terminal: 'web',
      parentId: 'w-platform',
      name: '数据字典管理',
      order: 30,
      kind: 'menu',
      status: 'normal',
      maintainedBy: 'hardcoded',
      allowChildLedger: false,
      supportTerminals: ['web'],
    },
    {
      id: 'w-role',
      terminal: 'web',
      parentId: 'w-platform',
      name: '角色管理',
      order: 40,
      kind: 'menu',
      status: 'normal',
      maintainedBy: 'hardcoded',
      allowChildLedger: false,
      supportTerminals: ['web'],
    },
    {
      id: 'w-ops',
      terminal: 'web',
      parentId: null,
      name: '作业安全',
      order: 20,
      kind: 'directory',
      status: 'normal',
      maintainedBy: 'hardcoded',
      allowChildLedger: true,
      supportTerminals: ['web', 'app'],
      icon: 'SafetyCertificateOutlined',
      counterpartId: 'a-ops',
    },
    {
      id: 'w-permit',
      terminal: 'web',
      parentId: 'w-ops',
      name: '作业许可管理',
      order: 10,
      kind: 'menu',
      status: 'normal',
      maintainedBy: 'hardcoded',
      allowChildLedger: true,
      supportTerminals: ['web', 'app'],
      counterpartId: 'a-permit-mgr',
    },
    {
      id: 'w-permit-add',
      terminal: 'web',
      parentId: 'w-permit',
      name: '新增作业票',
      order: 10,
      kind: 'button',
      status: 'normal',
      maintainedBy: 'hardcoded',
      allowChildLedger: false,
      permKey: 'work:permit:add',
    },
    {
      id: 'w-monitor',
      terminal: 'web',
      parentId: 'w-ops',
      name: '作业过程监控',
      order: 20,
      kind: 'menu',
      status: 'normal',
      maintainedBy: 'hardcoded',
      allowChildLedger: false,
      supportTerminals: ['web'],
    },
    {
      id: 'w-inspect',
      terminal: 'web',
      parentId: null,
      name: '智能巡检',
      order: 30,
      kind: 'directory',
      status: 'normal',
      maintainedBy: 'hardcoded',
      allowChildLedger: true,
      supportTerminals: ['web', 'app'],
      icon: 'EnvironmentOutlined',
      counterpartId: 'a-inspect',
    },
    {
      id: 'w-inspect-task',
      terminal: 'web',
      parentId: 'w-inspect',
      name: '巡检任务管理',
      order: 10,
      kind: 'menu',
      status: 'normal',
      maintainedBy: 'hardcoded',
      allowChildLedger: false,
      supportTerminals: ['web', 'app'],
    },
    {
      id: 'w-inspect-ledger',
      terminal: 'web',
      parentId: 'w-inspect',
      name: '巡检点台账',
      order: 20,
      kind: 'menu',
      status: 'normal',
      maintainedBy: 'engine',
      ledgerId: L1_ID,
      allowChildLedger: true,
      supportTerminals: ['web', 'app'],
      icon: 'ScheduleOutlined',
      counterpartId: 'a-inspect-ledger',
    },
    {
      id: 'w-inspect-ledger-add',
      terminal: 'web',
      parentId: 'w-inspect-ledger',
      name: '巡检点台账-新增',
      order: 10,
      kind: 'button',
      status: 'normal',
      maintainedBy: 'engine',
      allowChildLedger: false,
      permKey: 'ledger:LDG0001:add',
    },
    {
      id: 'w-inspect-ledger-batch',
      terminal: 'web',
      parentId: 'w-inspect-ledger',
      name: '巡检点台账-表单批量操作',
      order: 15,
      kind: 'button',
      status: 'normal',
      maintainedBy: 'engine',
      allowChildLedger: false,
      permKey: 'ledger:LDG0001:batchEdit',
    },
    {
      id: 'w-inspect-ledger-view',
      terminal: 'web',
      parentId: 'w-inspect-ledger',
      name: '巡检点台账-查看',
      order: 20,
      kind: 'button',
      status: 'normal',
      maintainedBy: 'engine',
      allowChildLedger: false,
      permKey: 'ledger:LDG0001:view',
    },
    {
      id: 'w-inspect-ledger-edit',
      terminal: 'web',
      parentId: 'w-inspect-ledger',
      name: '巡检点台账-编辑',
      order: 30,
      kind: 'button',
      status: 'normal',
      maintainedBy: 'engine',
      allowChildLedger: false,
      permKey: 'ledger:LDG0001:edit',
    },
    {
      id: 'w-inspect-ledger-delete',
      terminal: 'web',
      parentId: 'w-inspect-ledger',
      name: '巡检点台账-删除',
      order: 40,
      kind: 'button',
      status: 'normal',
      maintainedBy: 'engine',
      allowChildLedger: false,
      permKey: 'ledger:LDG0001:delete',
    },
    {
      id: 'w-equip',
      terminal: 'web',
      parentId: null,
      name: '设备完整性',
      order: 40,
      kind: 'directory',
      status: 'normal',
      maintainedBy: 'hardcoded',
      allowChildLedger: true,
      supportTerminals: ['web', 'app'],
      icon: 'BuildOutlined',
      counterpartId: 'a-equip',
    },
    {
      id: 'w-equip-mgr',
      terminal: 'web',
      parentId: 'w-equip',
      name: '设备管理',
      order: 10,
      kind: 'directory',
      status: 'normal',
      maintainedBy: 'hardcoded',
      allowChildLedger: true,
      supportTerminals: ['web'],
    },
    {
      id: 'w-equip-repair',
      terminal: 'web',
      parentId: 'w-equip-mgr',
      name: '设备检修申请',
      order: 10,
      kind: 'menu',
      status: 'normal',
      maintainedBy: 'engine',
      ledgerId: L4_ID,
      allowChildLedger: true,
      supportTerminals: ['web', 'app'],
      icon: 'BuildOutlined',
      counterpartId: 'a-equip-repair',
    },
    ...l4Buttons('web', 'w-equip-repair'),
    {
      id: 'w-hazard',
      terminal: 'web',
      parentId: null,
      name: '隐患排查治理',
      order: 50,
      kind: 'directory',
      status: 'normal',
      maintainedBy: 'hardcoded',
      allowChildLedger: true,
      supportTerminals: ['web', 'app'],
      icon: 'AlertOutlined',
      counterpartId: 'a-hazard',
    },
    {
      id: 'w-hazard-plan',
      terminal: 'web',
      parentId: 'w-hazard',
      name: '隐患排查计划',
      order: 10,
      kind: 'menu',
      status: 'normal',
      maintainedBy: 'hardcoded',
      allowChildLedger: false,
      supportTerminals: ['web', 'app'],
      counterpartId: 'a-hazard-plan',
    },
    {
      id: HAZARD_SEED_WEB_MENU_ID,
      terminal: 'web',
      parentId: 'w-hazard',
      name: '隐患治理',
      order: 20,
      kind: 'menu',
      status: 'normal',
      maintainedBy: 'engine',
      ledgerId: L5_ID,
      allowChildLedger: true,
      supportTerminals: ['web', 'app'],
      icon: 'AlertOutlined',
      counterpartId: HAZARD_SEED_APP_MENU_ID,
    },
    ...l5Buttons('web', HAZARD_SEED_WEB_MENU_ID),
    {
      id: 'w-health',
      terminal: 'web',
      parentId: null,
      name: '职业健康',
      order: 60,
      kind: 'directory',
      status: 'normal',
      maintainedBy: 'hardcoded',
      allowChildLedger: true,
      supportTerminals: ['web'],
      icon: 'ExperimentOutlined',
    },
    {
      id: 'w-health-factor',
      terminal: 'web',
      parentId: 'w-health',
      name: '职业病危害因素',
      order: 10,
      kind: 'menu',
      status: 'normal',
      maintainedBy: 'hardcoded',
      allowChildLedger: false,
      supportTerminals: ['web'],
    },
    {
      id: 'w-alarm',
      terminal: 'web',
      parentId: null,
      name: '报警管理',
      order: 70,
      kind: 'directory',
      status: 'disabled',
      maintainedBy: 'hardcoded',
      allowChildLedger: true,
      supportTerminals: ['web'],
      icon: 'FireOutlined',
    },
    {
      id: 'w-alarm-record',
      terminal: 'web',
      parentId: 'w-alarm',
      name: '报警记录',
      order: 10,
      kind: 'menu',
      status: 'normal',
      maintainedBy: 'hardcoded',
      allowChildLedger: false,
      supportTerminals: ['web'],
    },
  ];
}

function appMenus(): PlatformMenu[] {
  return [
    {
      id: 'a-ops',
      terminal: 'app',
      parentId: null,
      name: '作业管理',
      order: 10,
      kind: 'directory',
      status: 'normal',
      maintainedBy: 'hardcoded',
      allowChildLedger: true,
      counterpartId: 'w-ops',
    },
    {
      id: 'a-permit-mgr',
      terminal: 'app',
      parentId: 'a-ops',
      name: '作业许可管理',
      order: 10,
      kind: 'menu',
      status: 'normal',
      maintainedBy: 'hardcoded',
      allowChildLedger: true,
      counterpartId: 'w-permit',
    },
    {
      id: 'a-inspect',
      terminal: 'app',
      parentId: null,
      name: '巡检',
      order: 20,
      kind: 'directory',
      status: 'normal',
      maintainedBy: 'hardcoded',
      allowChildLedger: true,
      counterpartId: 'w-inspect',
    },
    {
      id: 'a-inspect-task',
      terminal: 'app',
      parentId: 'a-inspect',
      name: '巡检任务',
      order: 10,
      kind: 'menu',
      status: 'normal',
      maintainedBy: 'hardcoded',
      allowChildLedger: false,
    },
    {
      id: 'a-inspect-ledger',
      terminal: 'app',
      parentId: 'a-inspect',
      name: '巡检点台账',
      order: 20,
      kind: 'menu',
      status: 'normal',
      maintainedBy: 'engine',
      ledgerId: L1_ID,
      allowChildLedger: true,
      icon: 'ScheduleOutlined',
      counterpartId: 'w-inspect-ledger',
    },
    {
      id: 'a-inspect-ledger-add',
      terminal: 'app',
      parentId: 'a-inspect-ledger',
      name: '巡检点台账-新增',
      order: 10,
      kind: 'button',
      status: 'normal',
      maintainedBy: 'engine',
      allowChildLedger: false,
      permKey: 'ledger:LDG0001:app:add',
    },
    {
      id: 'a-inspect-ledger-batch',
      terminal: 'app',
      parentId: 'a-inspect-ledger',
      name: '巡检点台账-表单批量操作',
      order: 15,
      kind: 'button',
      status: 'normal',
      maintainedBy: 'engine',
      allowChildLedger: false,
      permKey: 'ledger:LDG0001:app:batchEdit',
    },
    {
      id: 'a-inspect-ledger-view',
      terminal: 'app',
      parentId: 'a-inspect-ledger',
      name: '巡检点台账-查看',
      order: 20,
      kind: 'button',
      status: 'normal',
      maintainedBy: 'engine',
      allowChildLedger: false,
      permKey: 'ledger:LDG0001:app:view',
    },
    {
      id: 'a-inspect-ledger-edit',
      terminal: 'app',
      parentId: 'a-inspect-ledger',
      name: '巡检点台账-编辑',
      order: 30,
      kind: 'button',
      status: 'normal',
      maintainedBy: 'engine',
      allowChildLedger: false,
      permKey: 'ledger:LDG0001:app:edit',
    },
    {
      id: 'a-inspect-ledger-delete',
      terminal: 'app',
      parentId: 'a-inspect-ledger',
      name: '巡检点台账-删除',
      order: 40,
      kind: 'button',
      status: 'normal',
      maintainedBy: 'engine',
      allowChildLedger: false,
      permKey: 'ledger:LDG0001:app:delete',
    },
    {
      id: 'a-equip',
      terminal: 'app',
      parentId: null,
      name: '设备',
      order: 30,
      kind: 'directory',
      status: 'normal',
      maintainedBy: 'hardcoded',
      allowChildLedger: true,
      counterpartId: 'w-equip',
    },
    {
      id: 'a-equip-repair',
      terminal: 'app',
      parentId: 'a-equip',
      name: '设备检修申请',
      order: 10,
      kind: 'menu',
      status: 'normal',
      maintainedBy: 'engine',
      ledgerId: L4_ID,
      allowChildLedger: true,
      icon: 'ToolOutlined',
      counterpartId: 'w-equip-repair',
    },
    ...l4Buttons('app', 'a-equip-repair'),
    {
      id: 'a-hazard',
      terminal: 'app',
      parentId: null,
      name: '隐患',
      order: 40,
      kind: 'directory',
      status: 'normal',
      maintainedBy: 'hardcoded',
      allowChildLedger: true,
      counterpartId: 'w-hazard',
    },
    {
      id: 'a-hazard-plan',
      terminal: 'app',
      parentId: 'a-hazard',
      name: '隐患排查计划',
      order: 10,
      kind: 'menu',
      status: 'normal',
      maintainedBy: 'hardcoded',
      allowChildLedger: false,
      counterpartId: 'w-hazard-plan',
    },
    {
      id: HAZARD_SEED_APP_MENU_ID,
      terminal: 'app',
      parentId: 'a-hazard',
      name: '隐患治理',
      order: 20,
      kind: 'menu',
      status: 'normal',
      maintainedBy: 'engine',
      ledgerId: L5_ID,
      allowChildLedger: true,
      icon: 'AlertOutlined',
      counterpartId: HAZARD_SEED_WEB_MENU_ID,
    },
    ...l5Buttons('app', HAZARD_SEED_APP_MENU_ID),
    {
      id: 'a-mine',
      terminal: 'app',
      parentId: null,
      name: '我的',
      order: 50,
      kind: 'directory',
      status: 'normal',
      maintainedBy: 'hardcoded',
      allowChildLedger: false,
    },
  ];
}

// ============================================================
// 图标库
// ============================================================

const WEB_ICONS: Array<[string, string]> = [
  ['AppstoreOutlined', '应用'],
  ['ToolOutlined', '工具'],
  ['SafetyCertificateOutlined', '安全'],
  ['AlertOutlined', '警示'],
  ['FileTextOutlined', '文档'],
  ['DatabaseOutlined', '数据'],
  ['SettingOutlined', '设置'],
  ['TeamOutlined', '人员'],
  ['ScheduleOutlined', '计划'],
  ['EnvironmentOutlined', '位置'],
  ['FireOutlined', '消防'],
  ['ExperimentOutlined', '检测'],
  ['DashboardOutlined', '仪表'],
  ['ProfileOutlined', '台账'],
  ['BuildOutlined', '设备'],
  ['AuditOutlined', '审核'],
];

function icons(): IconOption[] {
  const web = WEB_ICONS.map(([key, name], index) => ({
    key,
    terminal: 'web' as const,
    name,
    order: (index + 1) * 10,
  }));
  const app = WEB_ICONS.slice(0, 12).map(([key, name], index) => ({
    key,
    terminal: 'app' as const,
    name: `${name}（移动端）`,
    order: (index + 1) * 10,
  }));
  return [...web, ...app];
}

// ============================================================
// 选项来源
// ============================================================

/** 默认流程状态字典 `os-wf-status`（契约 v2.0，Q-通用说明决定 1）。 */
export function createSeedStatusSource(): OptionSource {
  return {
    id: WORKFLOW_STATUS_DICT_ID,
    name: '流程状态（通用）',
    kind: 'dict',
    selectMode: 'single',
    hierarchical: false,
    enabled: true,
    items: [
      {
        id: WORKFLOW_STATUS_OPTION_IDS.draft,
        label: '草稿',
        parentId: null,
        order: 10,
        enabled: true,
        selectable: true,
        color: 'default',
      },
      {
        id: WORKFLOW_STATUS_OPTION_IDS.pending,
        label: '待审批',
        parentId: null,
        order: 20,
        enabled: true,
        selectable: true,
        color: 'warning',
      },
      {
        id: WORKFLOW_STATUS_OPTION_IDS.processing,
        label: '审批中',
        parentId: null,
        order: 30,
        enabled: true,
        selectable: true,
        color: 'processing',
      },
      {
        id: WORKFLOW_STATUS_OPTION_IDS.approved,
        label: '已通过',
        parentId: null,
        order: 40,
        enabled: true,
        selectable: true,
        color: 'success',
      },
      {
        id: WORKFLOW_STATUS_OPTION_IDS.rejected,
        label: '已驳回',
        parentId: null,
        order: 50,
        enabled: true,
        selectable: true,
        color: 'error',
      },
      {
        id: WORKFLOW_STATUS_OPTION_IDS.withdrawn,
        label: '已撤回',
        parentId: null,
        order: 60,
        enabled: true,
        selectable: true,
        color: 'default',
      },
      {
        id: WORKFLOW_STATUS_OPTION_IDS.terminated,
        label: '已终止',
        parentId: null,
        order: 70,
        enabled: true,
        selectable: true,
        color: 'error',
      },
    ],
  };
}

/** 隐患状态字典 `os-hazard-status`（契约 v2.2）：不分层级、启用。 */
export function createSeedHazardStatusSource(): OptionSource {
  return {
    id: HAZARD_STATUS_DICT_ID,
    name: '隐患状态',
    kind: 'dict',
    selectMode: 'single',
    hierarchical: false,
    enabled: true,
    items: [
      {
        id: HAZARD_STATUS_OPTION_IDS.pending,
        label: '待确认',
        parentId: null,
        order: 10,
        enabled: true,
        selectable: true,
      },
      {
        id: HAZARD_STATUS_OPTION_IDS.assign,
        label: '待分配',
        parentId: null,
        order: 20,
        enabled: true,
        selectable: true,
      },
      {
        id: HAZARD_STATUS_OPTION_IDS.rectify,
        label: '整改中',
        parentId: null,
        order: 30,
        enabled: true,
        selectable: true,
      },
      {
        id: HAZARD_STATUS_OPTION_IDS.accept,
        label: '待验收',
        parentId: null,
        order: 40,
        enabled: true,
        selectable: true,
      },
      {
        id: HAZARD_STATUS_OPTION_IDS.done,
        label: '已验收',
        parentId: null,
        order: 50,
        enabled: true,
        selectable: true,
      },
      {
        id: HAZARD_STATUS_OPTION_IDS.not,
        label: '非隐患',
        parentId: null,
        order: 60,
        enabled: true,
        selectable: true,
      },
      {
        id: HAZARD_STATUS_OPTION_IDS.terminated,
        label: '已终止',
        parentId: null,
        order: 70,
        enabled: true,
        selectable: true,
      },
    ],
  };
}

function optionSources(): OptionSource[] {
  return [
    {
      id: 'src-equip-status',
      name: '设备状态',
      kind: 'dict',
      selectMode: 'single',
      hierarchical: false,
      enabled: true,
      items: [
        {
          id: 'oi-es-normal',
          label: '正常',
          parentId: null,
          order: 10,
          enabled: true,
          selectable: true,
        },
        {
          id: 'oi-es-repair',
          label: '维修中',
          parentId: null,
          order: 20,
          enabled: true,
          selectable: true,
        },
        {
          id: 'oi-es-off',
          label: '停用',
          parentId: null,
          order: 30,
          enabled: true,
          selectable: true,
        },
        {
          id: 'oi-es-scrap',
          label: '已报废',
          parentId: null,
          order: 40,
          enabled: false,
          selectable: true,
        },
      ],
    },
    {
      id: 'src-area',
      name: '所属区域',
      kind: 'dict',
      selectMode: 'single',
      hierarchical: true,
      enabled: true,
      items: [
        {
          id: 'oi-area-prod',
          label: '生产区域',
          parentId: null,
          order: 10,
          enabled: true,
          selectable: true,
        },
        {
          id: 'oi-area-lng',
          label: 'LNG罐区',
          parentId: 'oi-area-prod',
          order: 10,
          enabled: true,
          selectable: true,
        },
        {
          id: 'oi-area-gas',
          label: '气化区',
          parentId: 'oi-area-prod',
          order: 20,
          enabled: true,
          selectable: true,
        },
        {
          id: 'oi-area-comp',
          label: '压缩机区',
          parentId: 'oi-area-prod',
          order: 30,
          enabled: true,
          selectable: true,
        },
        {
          id: 'oi-area-load',
          label: '装卸区',
          parentId: 'oi-area-prod',
          order: 40,
          enabled: true,
          selectable: true,
        },
        {
          id: 'oi-area-util',
          label: '公用工程',
          parentId: null,
          order: 20,
          enabled: true,
          selectable: true,
        },
        {
          id: 'oi-area-water',
          label: '循环水站',
          parentId: 'oi-area-util',
          order: 10,
          enabled: true,
          selectable: true,
        },
        {
          id: 'oi-area-air',
          label: '空压站',
          parentId: 'oi-area-util',
          order: 20,
          enabled: false,
          selectable: true,
        },
        {
          id: 'oi-area-power',
          label: '变配电所',
          parentId: 'oi-area-util',
          order: 30,
          enabled: false,
          selectable: true,
        },
        {
          id: 'oi-area-aux',
          label: '辅助设施',
          parentId: null,
          order: 30,
          enabled: true,
          selectable: true,
        },
        {
          id: 'oi-area-ctrl',
          label: '中控室',
          parentId: 'oi-area-aux',
          order: 10,
          enabled: true,
          selectable: true,
        },
        {
          id: 'oi-area-store',
          label: '仓库',
          parentId: 'oi-area-aux',
          order: 20,
          enabled: true,
          selectable: true,
        },
      ],
    },
    {
      id: 'src-cycle',
      name: '巡检周期',
      kind: 'dict',
      selectMode: 'single',
      hierarchical: false,
      enabled: true,
      items: [
        {
          id: 'oi-cycle-shift',
          label: '每班',
          parentId: null,
          order: 10,
          enabled: true,
          selectable: true,
        },
        {
          id: 'oi-cycle-day',
          label: '每日',
          parentId: null,
          order: 20,
          enabled: true,
          selectable: true,
        },
        {
          id: 'oi-cycle-week',
          label: '每周',
          parentId: null,
          order: 30,
          enabled: true,
          selectable: true,
        },
        {
          id: 'oi-cycle-month',
          label: '每月',
          parentId: null,
          order: 40,
          enabled: true,
          selectable: true,
        },
      ],
    },
    {
      id: 'src-equip-type',
      name: '设备类型',
      kind: 'ticketSelector',
      selectMode: 'multiple',
      maxCount: 3,
      hierarchical: false,
      enabled: true,
      items: [
        {
          id: 'oi-et-pump',
          label: '消防泵',
          parentId: null,
          order: 10,
          enabled: true,
          selectable: true,
        },
        {
          id: 'oi-et-comp',
          label: '压缩机',
          parentId: null,
          order: 20,
          enabled: true,
          selectable: true,
        },
        {
          id: 'oi-et-tank',
          label: '储罐',
          parentId: null,
          order: 30,
          enabled: true,
          selectable: true,
        },
        {
          id: 'oi-et-heat',
          label: '换热器',
          parentId: null,
          order: 40,
          enabled: true,
          selectable: true,
        },
        {
          id: 'oi-et-valve',
          label: '阀门',
          parentId: null,
          order: 50,
          enabled: true,
          selectable: true,
        },
        {
          id: 'oi-et-meter',
          label: '仪表',
          parentId: null,
          order: 60,
          enabled: true,
          selectable: true,
        },
      ],
    },
    {
      id: 'src-rectify',
      name: '整改方式',
      kind: 'dict',
      selectMode: 'single',
      hierarchical: false,
      enabled: true,
      items: [
        {
          id: 'oi-rc-now',
          label: '即查即改',
          parentId: null,
          order: 10,
          enabled: true,
          selectable: true,
        },
        {
          id: 'oi-rc-due',
          label: '限期整改',
          parentId: null,
          order: 20,
          enabled: true,
          selectable: true,
        },
      ],
    },
    {
      id: 'src-material',
      name: '介质类别',
      kind: 'dict',
      selectMode: 'single',
      hierarchical: false,
      enabled: false,
      items: [
        {
          id: 'oi-mt-gas',
          label: '可燃气体',
          parentId: null,
          order: 10,
          enabled: true,
          selectable: true,
        },
        {
          id: 'oi-mt-toxic',
          label: '有毒气体',
          parentId: null,
          order: 20,
          enabled: true,
          selectable: true,
        },
      ],
    },
    createSeedStatusSource(),
    createSeedHazardStatusSource(),
  ];
}

// ============================================================
// 13 种业务来源的候选数据（契约 v1.2：platform.businessData）
// ============================================================

/** 平铺候选：id 前缀 + 名称，按 10、20… 排序。 */
function flatBusinessItems(prefix: string, labels: string[]): OptionItem[] {
  return labels.map((label, index) => ({
    id: `${prefix}-${index + 1}`,
    label,
    parentId: null,
    order: (index + 1) * 10,
    enabled: true,
    selectable: true,
  }));
}

/** 区域：复制种子字典「所属区域」的树，id 加 area- 前缀区分。 */
function areaBusinessItems(): OptionItem[] {
  const source = optionSources().find((item) => item.id === 'src-area');
  return (source?.items ?? []).map((item) => ({
    ...item,
    id: `area-${item.id}`,
    parentId: item.parentId === null ? null : `area-${item.parentId}`,
  }));
}

function businessData(): Record<BusinessSourceType, OptionItem[]> {
  return {
    analysisObject: flatBusinessItems('bd-analysis-object', [
      '储罐区',
      '压缩机房',
      '装卸站台',
      '循环水站',
      '中控室',
    ]),
    analysisUnit: flatBusinessItems('bd-analysis-unit', [
      'LNG储罐 T-101',
      '压缩机 K-201',
      '装车泵 P-301',
      '换热器 E-401',
      '消防泵房 XF-01',
    ]),
    measure: flatBusinessItems('bd-measure', [
      '双人巡检',
      '在线监测',
      '定期校验',
      '隔离上锁',
      '防爆检测',
      '视频监控',
    ]),
    area: areaBusinessItems(),
    workPermit: flatBusinessItems('bd-work-permit', [
      '2026-12-001 动火作业票',
      '2026-12-002 受限空间作业票',
      '2026-12-003 高处作业票',
      '2026-12-004 临时用电作业票',
    ]),
    contractorPerson: flatBusinessItems('bd-contractor-person', [
      '陈建国（宁波安达工程有限公司）',
      '王海涛（宁波安达工程有限公司）',
      '刘海峰（江苏恒泰防腐工程有限公司）',
      '周文斌（上海华谊检修有限公司）',
    ]),
    mixPerson: flatBusinessItems('bd-mix-person', [
      '员工 - 李四',
      '员工 - 王五',
      '承包商 - 陈建国',
      '承包商 - 刘海峰',
    ]),
    contractorCompany: flatBusinessItems('bd-contractor-company', [
      '宁波安达工程有限公司',
      '江苏恒泰防腐工程有限公司',
      '上海华谊检修有限公司',
    ]),
    empCert: flatBusinessItems('bd-emp-cert', [
      '张三 - 高压电工作业证',
      '李四 - 低压电工作业证',
      '王五 - 高处作业证',
      '赵六 - 焊接与热切割作业证',
    ]),
    contractorCert: flatBusinessItems('bd-contractor-cert', [
      '陈建国 - 高处作业证',
      '王海涛 - 动火作业证',
      '刘海峰 - 有限空间作业证',
    ]),
    mixCert: flatBusinessItems('bd-mix-cert', [
      '张三 - 高压电工作业证',
      '王五 - 高处作业证',
      '陈建国 - 高处作业证',
      '刘海峰 - 有限空间作业证',
    ]),
    deptOrCompany: flatBusinessItems('bd-dept-or-company', [
      '设备部',
      '生产部',
      '安环部',
      '动力车间',
      '宁波安达工程有限公司',
    ]),
    mobileCamera: flatBusinessItems('bd-mobile-camera', [
      '移动布控球 01',
      '移动布控球 02',
      '移动布控球 03',
      '临时检修区布控球',
      '罐区出入口布控球',
    ]),
  };
}

// ============================================================
// 岗位、组织与角色
// ============================================================

/** 平台岗位种子（契约 v2.0）：部门负责人、安全主管、设备主管、班组长、安全员。 */
export function createSeedPosts(): Post[] {
  return [
    {
      id: SEED_POST_IDS.deptLeader,
      name: '部门负责人',
      order: 10,
      enabled: true,
    },
    {
      id: SEED_POST_IDS.safetyManager,
      name: '安全主管',
      order: 20,
      enabled: true,
    },
    {
      id: SEED_POST_IDS.equipManager,
      name: '设备主管',
      order: 30,
      enabled: true,
    },
    {
      id: SEED_POST_IDS.teamLeader,
      name: '班组长',
      order: 40,
      enabled: true,
    },
    {
      id: SEED_POST_IDS.safetyOfficer,
      name: '安全员',
      order: 50,
      enabled: true,
    },
  ];
}

function depts(): Dept[] {
  return [
    {
      id: 'd-root',
      name: '示例化工有限公司',
      parentId: null,
      order: 10,
      enabled: true,
      leaderId: null,
    },
    {
      id: 'd-equip',
      name: '设备部',
      parentId: 'd-root',
      order: 10,
      enabled: true,
      leaderId: 'u-lisi',
    },
    {
      id: 'd-prod',
      name: '生产部',
      parentId: 'd-root',
      order: 20,
      enabled: true,
      leaderId: 'u-lisi2',
    },
    {
      id: 'd-power',
      name: '动力车间',
      parentId: 'd-prod',
      order: 10,
      enabled: true,
      leaderId: 'u-wangwu',
    },
    {
      id: 'd-safe',
      name: '安环部',
      parentId: 'd-root',
      order: 30,
      enabled: true,
      leaderId: 'u-zhaoliu',
    },
    {
      id: 'd-it',
      name: '信息部',
      parentId: 'd-root',
      order: 40,
      enabled: true,
      leaderId: 'u-sunqi',
    },
  ];
}

/** 供结构迁移复用部门种子（负责人映射）。 */
export function createSeedDepartments(): Dept[] {
  return depts();
}

export function createSeedUsers(): User[] {
  return users();
}

function users(): User[] {
  return [
    {
      id: 'u-zhangsan',
      name: '张三',
      deptId: 'd-it',
      roleIds: ['r-config'],
      postIds: [],
      enabled: true,
    },
    {
      id: 'u-lisi',
      name: '李四',
      deptId: 'd-equip',
      roleIds: ['r-biz-all'],
      postIds: [SEED_POST_IDS.deptLeader, SEED_POST_IDS.equipManager],
      enabled: true,
    },
    {
      id: 'u-lisi2',
      name: '李四',
      deptId: 'd-prod',
      roleIds: ['r-biz-all'],
      postIds: [SEED_POST_IDS.deptLeader],
      enabled: true,
    },
    {
      id: 'u-wangwu',
      name: '王五',
      deptId: 'd-power',
      roleIds: ['r-biz-dept'],
      postIds: [SEED_POST_IDS.deptLeader, SEED_POST_IDS.teamLeader],
      enabled: true,
    },
    {
      id: 'u-zhaoliu',
      name: '赵六',
      deptId: 'd-safe',
      roleIds: ['r-admin'],
      postIds: [SEED_POST_IDS.deptLeader, SEED_POST_IDS.safetyManager],
      enabled: true,
    },
    {
      id: 'u-sunqi',
      name: '孙七',
      deptId: 'd-it',
      roleIds: ['r-biz-all'],
      postIds: [SEED_POST_IDS.deptLeader],
      enabled: true,
    },
    {
      id: 'u-sunba',
      name: '孙八',
      deptId: 'd-safe',
      roleIds: ['r-biz-all'],
      postIds: [SEED_POST_IDS.safetyOfficer],
      enabled: true,
    },
  ];
}

const LEDGER_BUTTONS = [
  'ledger:LDG0001:add',
  'ledger:LDG0001:batchEdit',
  'ledger:LDG0001:view',
  'ledger:LDG0001:edit',
  'ledger:LDG0001:delete',
  'ledger:LDG0001:app:add',
  'ledger:LDG0001:app:batchEdit',
  'ledger:LDG0001:app:view',
  'ledger:LDG0001:app:edit',
  'ledger:LDG0001:app:delete',
  'ledger:LDG0004:add',
  'ledger:LDG0004:batchEdit',
  'ledger:LDG0004:view',
  'ledger:LDG0004:edit',
  'ledger:LDG0004:delete',
  'ledger:LDG0004:submit',
  'ledger:LDG0004:approve',
  'ledger:LDG0004:approvalRecord',
  'ledger:LDG0004:app:add',
  'ledger:LDG0004:app:batchEdit',
  'ledger:LDG0004:app:view',
  'ledger:LDG0004:app:edit',
  'ledger:LDG0004:app:delete',
  'ledger:LDG0004:app:submit',
  'ledger:LDG0004:app:approve',
  'ledger:LDG0004:app:approvalRecord',
  'ledger:LDG0005:add',
  'ledger:LDG0005:batchEdit',
  'ledger:LDG0005:view',
  'ledger:LDG0005:edit',
  'ledger:LDG0005:delete',
  'ledger:LDG0005:app:add',
  'ledger:LDG0005:app:batchEdit',
  'ledger:LDG0005:app:view',
  'ledger:LDG0005:app:edit',
  'ledger:LDG0005:app:delete',
];

function roles(): Role[] {
  const allBusinessMenus = [
    'w-permit',
    'w-monitor',
    'w-inspect-task',
    'w-inspect-ledger',
    'w-equip-repair',
    'w-hazard-plan',
    HAZARD_SEED_WEB_MENU_ID,
    'w-health-factor',
    'a-permit-mgr',
    'a-inspect-task',
    'a-inspect-ledger',
    'a-equip-repair',
    'a-hazard-plan',
    HAZARD_SEED_APP_MENU_ID,
  ];
  return [
    {
      id: 'r-config',
      name: '台账配置人员',
      menuIds: [
        'w-menu-mgr',
        'w-console',
        'w-dict',
        'w-role',
        ...allBusinessMenus,
      ],
      buttonPermKeys: LEDGER_BUTTONS,
      dataScope: 'all',
      consolePerms: {
        enter: true,
        create: true,
        edit: true,
        publish: true,
        dedupe: true,
      },
      autoGrantNewLedgers: true,
    },
    {
      id: 'r-biz-all',
      name: '业务用户（全部数据）',
      menuIds: allBusinessMenus,
      buttonPermKeys: LEDGER_BUTTONS,
      dataScope: 'all',
      consolePerms: {
        enter: false,
        create: false,
        edit: false,
        publish: false,
        dedupe: false,
      },
      autoGrantNewLedgers: true,
    },
    {
      id: 'r-biz-dept',
      name: '业务用户（本部门只读）',
      menuIds: [
        'w-inspect-task',
        'w-inspect-ledger',
        'a-inspect-task',
        'a-inspect-ledger',
        'w-hazard-plan',
        'a-hazard-plan',
        HAZARD_SEED_WEB_MENU_ID,
        HAZARD_SEED_APP_MENU_ID,
      ],
      buttonPermKeys: [
        'ledger:LDG0001:view',
        'ledger:LDG0001:app:view',
        `ledger:${HAZARD_SEED_LEDGER_CODE}:view`,
        `ledger:${HAZARD_SEED_LEDGER_CODE}:app:view`,
      ],
      dataScope: 'deptAndChildren',
      consolePerms: {
        enter: false,
        create: false,
        edit: false,
        publish: false,
        dedupe: false,
      },
      autoGrantNewLedgers: false,
    },
    {
      id: 'r-admin',
      name: '权限管理员',
      menuIds: ['w-menu-mgr', 'w-console', 'w-dict', 'w-role'],
      buttonPermKeys: [],
      dataScope: 'all',
      consolePerms: {
        enter: true,
        create: false,
        edit: false,
        publish: false,
        dedupe: false,
      },
      autoGrantNewLedgers: false,
    },
  ];
}

// ============================================================
// 种子台账 L1 / L2
// ============================================================

function l1Fields(withNote: boolean): Record<string, FieldConfig> {
  const fields: Record<string, FieldConfig> = {
    [FIELD.name]: {
      id: FIELD.name,
      type: 'text',
      name: '巡检点名称',
      status: 'enabled',
      pendingDelete: false,
      removedFromCanvas: false,
      required: true,
      widthRatio: 50,
      tipHtml: '',
      createdAt: '2026-11-10 09:10:00',
      binding: { kind: 'column', column: COLUMN.name, columnStatus: 'ready' },
      maxLength: 32,
      defaultValue: '',
      unique: false,
    },
    [FIELD.area]: {
      id: FIELD.area,
      type: 'select',
      name: '所属区域',
      status: 'enabled',
      pendingDelete: false,
      removedFromCanvas: false,
      required: false,
      widthRatio: 50,
      tipHtml: '',
      createdAt: '2026-11-10 09:11:00',
      binding: { kind: 'column', column: COLUMN.area, columnStatus: 'ready' },
      sourceType: 'dict',
      sourceId: 'src-area',
      customOptions: [],
      personRange: null,
      deptRange: null,
      selectMode: 'single',
      defaultOptionIds: [],
      conditionalDefaults: [],
      logicRules: [],
      optionRules: [],
      valueDefault: { mode: 'manual', nodeId: null },
    },
    [FIELD.cycle]: {
      id: FIELD.cycle,
      type: 'select',
      name: '巡检周期',
      status: 'enabled',
      pendingDelete: false,
      removedFromCanvas: false,
      required: false,
      widthRatio: 50,
      tipHtml: '',
      createdAt: '2026-11-10 09:12:00',
      binding: { kind: 'column', column: COLUMN.cycle, columnStatus: 'ready' },
      sourceType: 'dict',
      sourceId: 'src-cycle',
      customOptions: [],
      personRange: null,
      deptRange: null,
      selectMode: 'single',
      defaultOptionIds: [],
      conditionalDefaults: [],
      logicRules: [],
      optionRules: [],
      valueDefault: { mode: 'manual', nodeId: null },
    },
    [FIELD.start]: {
      id: FIELD.start,
      type: 'datetime',
      name: '启用日期',
      status: 'enabled',
      pendingDelete: false,
      removedFromCanvas: false,
      required: false,
      widthRatio: 50,
      tipHtml: '',
      createdAt: '2026-11-10 09:13:00',
      binding: { kind: 'column', column: COLUMN.start, columnStatus: 'ready' },
      format: 'date',
      range: { min: null, max: null },
      rangeMessage: '',
      defaultValue: null,
      valueDefault: { mode: 'manual', nodeId: null },
    },
    [FIELD.updateTime]: {
      id: FIELD.updateTime,
      type: 'system',
      name: '最近编辑时间',
      status: 'enabled',
      pendingDelete: false,
      removedFromCanvas: false,
      required: false,
      widthRatio: 100,
      tipHtml: '',
      createdAt: '2026-11-10 09:09:00',
      binding: { kind: 'system', systemKey: 'updateTime' },
      systemKey: 'updateTime',
    },
  };
  if (withNote) {
    fields[FIELD.note] = {
      id: FIELD.note,
      type: 'textarea',
      name: '备注',
      status: 'enabled',
      pendingDelete: false,
      removedFromCanvas: false,
      required: false,
      widthRatio: 100,
      tipHtml: '',
      createdAt: '2026-11-25 14:00:00',
      binding: { kind: 'column', column: COLUMN.note, columnStatus: 'ready' },
      maxLength: 512,
      defaultValue: '',
      unique: false,
    };
  }
  return fields;
}

function l1Columns(withStartDate: boolean): ListColumn[] {
  const columns: ListColumn[] = [
    {
      ref: { kind: 'field', fieldId: FIELD.name },
      width: 160,
      filterable: true,
      appStyle: 'title',
    },
    {
      ref: { kind: 'field', fieldId: FIELD.area },
      width: 160,
      filterable: true,
      appStyle: 'subtitle',
    },
    {
      ref: { kind: 'field', fieldId: FIELD.cycle },
      width: 160,
      filterable: true,
      appStyle: 'subtitle',
    },
  ];
  if (withStartDate) {
    columns.push({
      ref: { kind: 'field', fieldId: FIELD.start },
      width: 160,
      filterable: true,
      appStyle: 'hidden',
    });
  }
  columns.push(
    {
      ref: { kind: 'system', key: 'updateTime' },
      width: 160,
      filterable: true,
      appStyle: 'hidden',
    },
    {
      ref: { kind: 'system', key: 'version' },
      width: 160,
      filterable: false,
      appStyle: 'subtitle',
    },
  );
  return columns;
}

/** 不涉及审批的台账使用空流程配置（契约 v3.0 必填字段齐全）。 */
export function createEmptyWorkflowConfig(): WorkflowConfig {
  return {
    statusSourceId: WORKFLOW_STATUS_DICT_ID,
    document: { titleFieldId: null, codeFieldId: null, deptFieldId: null },
    nodes: [],
    edges: [],
  };
}

function l1Snapshot(withNote: boolean): ConfigSnapshot {
  return {
    menu: {
      name: '巡检点台账',
      status: 'normal',
      supportApp: true,
      webParentId: 'w-inspect',
      appParentId: 'a-inspect',
      webIcon: 'ScheduleOutlined',
      appIcon: 'ScheduleOutlined',
      involveApproval: false,
    },
    form: {
      canvas: [
        {
          kind: 'group',
          id: 'grp-l1-basic',
          name: '基本信息',
          fieldIds: withNote
            ? [
                FIELD.name,
                FIELD.area,
                FIELD.cycle,
                FIELD.start,
                FIELD.note,
                FIELD.updateTime,
              ]
            : [
                FIELD.name,
                FIELD.area,
                FIELD.cycle,
                FIELD.start,
                FIELD.updateTime,
              ],
        },
      ],
      fields: l1Fields(withNote),
    },
    list: {
      columns: l1Columns(withNote),
      rowOpsWidth: 160,
      pageSize: 50,
      fixFirstColumn: true,
      defaultSort: {
        ref: { kind: 'system', key: 'updateTime' },
        order: 'desc',
      },
      toolbarOps: [
        { key: 'add', enabled: true },
        { key: 'batchEdit', enabled: true },
      ],
      rowOps: [
        { key: 'view', enabled: true },
        { key: 'edit', enabled: true },
        { key: 'delete', enabled: true },
      ],
      // 演示用：两端都开启表单批量操作，白名单勾「巡检周期」「启用日期」，
      // 进台账即可演示批量修改，无需先在工作台配置（FX3 第 3 节）。
      batchWhitelist: {
        web: [FIELD.cycle, FIELD.start],
        app: [FIELD.cycle, FIELD.start],
      },
      category: {
        source: 'selector',
        fieldId: FIELD.area,
        structure: 'flat',
        maxDepth: 4,
        duplicateRule: 'allow',
        countScope: 'self',
        showTree: true,
        showCount: true,
      },
    },
    workflow: createEmptyWorkflowConfig(),
  };
}

function l1Versions(): PublishedVersion[] {
  return [
    {
      version: 1,
      snapshot: l1Snapshot(false),
      publishedAt: '2026-11-10 09:30:00',
      publishedBy: 'u-zhangsan',
      note: '首次上线巡检点台账',
    },
    {
      version: 2,
      snapshot: l1Snapshot(true),
      publishedAt: '2026-11-25 16:05:12',
      publishedBy: 'u-zhangsan',
      note: '新增备注字段；列表增加启用日期列，便于按启用时间筛选',
    },
  ];
}

function l2Draft(): ConfigSnapshot {
  return {
    menu: {
      name: '设备点检',
      status: 'normal',
      supportApp: false,
      webParentId: 'w-equip-mgr',
      appParentId: null,
      webIcon: 'BuildOutlined',
      appIcon: null,
      involveApproval: false,
    },
    form: {
      canvas: [
        {
          kind: 'group',
          id: 'grp-l2-basic',
          name: '基本信息',
          fieldIds: [L2_FIELD.item],
        },
      ],
      fields: {
        [L2_FIELD.item]: {
          id: L2_FIELD.item,
          type: 'text',
          name: '点检项目',
          status: 'enabled',
          pendingDelete: false,
          removedFromCanvas: false,
          required: false,
          widthRatio: 50,
          tipHtml: '',
          createdAt: '2026-12-05 14:10:00',
          binding: {
            kind: 'column',
            column: L2_COLUMN.item,
            columnStatus: 'pending',
          },
          maxLength: 32,
          defaultValue: '',
          unique: false,
        },
      },
    },
    list: {
      columns: [],
      rowOpsWidth: 160,
      pageSize: 50,
      fixFirstColumn: true,
      defaultSort: {
        ref: { kind: 'system', key: 'updateTime' },
        order: 'desc',
      },
      toolbarOps: [
        { key: 'add', enabled: true },
        { key: 'batchEdit', enabled: false },
      ],
      rowOps: [
        { key: 'view', enabled: true },
        { key: 'edit', enabled: true },
        { key: 'delete', enabled: true },
      ],
      batchWhitelist: { web: [], app: [] },
      category: null,
    },
    workflow: createEmptyWorkflowConfig(),
  };
}

function l3Draft(): ConfigSnapshot {
  return {
    menu: {
      name: '隐患登记',
      status: 'normal',
      supportApp: false,
      webParentId: 'w-hazard',
      appParentId: null,
      webIcon: 'AlertOutlined',
      appIcon: null,
      involveApproval: false,
    },
    form: {
      canvas: [
        {
          kind: 'group',
          id: 'grp-l3-basic',
          name: '基本信息',
          fieldIds: [
            L3_FIELD.desc,
            L3_FIELD.registrar,
            L3_FIELD.registerDate,
            L3_FIELD.level,
            L3_FIELD.rectifyMode,
            L3_FIELD.rectifier,
            L3_FIELD.rectifyDate,
            L3_FIELD.superviseUnit,
          ],
        },
      ],
      fields: {
        [L3_FIELD.desc]: {
          id: L3_FIELD.desc,
          type: 'text',
          name: '隐患描述',
          status: 'enabled',
          pendingDelete: false,
          removedFromCanvas: false,
          required: true,
          widthRatio: 100,
          tipHtml: '',
          createdAt: '2026-12-08 09:30:00',
          binding: {
            kind: 'column',
            column: L3_COLUMN.desc,
            columnStatus: 'ready',
          },
          maxLength: 32,
          defaultValue: '',
          unique: false,
        },
        [L3_FIELD.registrar]: {
          id: L3_FIELD.registrar,
          type: 'text',
          name: '登记人',
          status: 'enabled',
          pendingDelete: false,
          removedFromCanvas: false,
          required: true,
          widthRatio: 50,
          tipHtml: '',
          createdAt: '2026-12-08 09:31:00',
          binding: {
            kind: 'column',
            column: L3_COLUMN.registrar,
            columnStatus: 'ready',
          },
          maxLength: 32,
          defaultValue: '',
          unique: false,
        },
        [L3_FIELD.registerDate]: {
          id: L3_FIELD.registerDate,
          type: 'datetime',
          name: '登记日期',
          status: 'enabled',
          pendingDelete: false,
          removedFromCanvas: false,
          required: true,
          widthRatio: 50,
          tipHtml: '',
          createdAt: '2026-12-08 09:32:00',
          binding: {
            kind: 'column',
            column: L3_COLUMN.registerDate,
            columnStatus: 'ready',
          },
          format: 'date',
          range: { min: null, max: null },
          rangeMessage: '',
          defaultValue: null,
          valueDefault: { mode: 'manual', nodeId: null },
        },
        [L3_FIELD.level]: {
          id: L3_FIELD.level,
          type: 'select',
          name: '隐患等级',
          status: 'enabled',
          pendingDelete: false,
          removedFromCanvas: false,
          required: true,
          widthRatio: 50,
          tipHtml: '',
          createdAt: '2026-12-08 09:32:30',
          binding: {
            kind: 'column',
            column: L3_COLUMN.level,
            columnStatus: 'ready',
          },
          sourceType: 'custom',
          sourceId: null,
          customOptions: [
            {
              id: 'co-l3-general',
              label: '一般隐患',
              order: 10,
              enabled: true,
            },
            { id: 'co-l3-major', label: '重大隐患', order: 20, enabled: true },
          ],
          personRange: null,
          deptRange: null,
          selectMode: 'single',
          defaultOptionIds: [],
          conditionalDefaults: [],
          logicRules: [
            {
              id: 'lr-l3-major',
              triggerOptionIds: ['co-l3-major'],
              targetFieldIds: [L3_FIELD.superviseUnit],
            },
          ],
          optionRules: [],
          valueDefault: { mode: 'manual', nodeId: null },
        },
        [L3_FIELD.rectifyMode]: {
          id: L3_FIELD.rectifyMode,
          type: 'select',
          name: '整改方式',
          status: 'enabled',
          pendingDelete: false,
          removedFromCanvas: false,
          required: false,
          widthRatio: 50,
          tipHtml: '',
          createdAt: '2026-12-08 09:33:00',
          binding: {
            kind: 'column',
            column: L3_COLUMN.rectifyMode,
            columnStatus: 'ready',
          },
          sourceType: 'dict',
          sourceId: 'src-rectify',
          customOptions: [],
          personRange: null,
          deptRange: null,
          selectMode: 'single',
          defaultOptionIds: [],
          conditionalDefaults: [
            {
              id: 'cdr-l3-now',
              triggerOptionId: 'oi-rc-now',
              assignments: [
                {
                  targetFieldId: L3_FIELD.rectifier,
                  source: {
                    kind: 'field',
                    ref: {
                      kind: 'field',
                      fieldId: L3_FIELD.registrar,
                    },
                  },
                },
                {
                  targetFieldId: L3_FIELD.rectifyDate,
                  source: {
                    kind: 'field',
                    ref: {
                      kind: 'field',
                      fieldId: L3_FIELD.registerDate,
                    },
                  },
                },
              ],
            },
          ],
          logicRules: [],
          optionRules: [],
          valueDefault: { mode: 'manual', nodeId: null },
        },
        [L3_FIELD.rectifier]: {
          id: L3_FIELD.rectifier,
          type: 'text',
          name: '整改人',
          status: 'enabled',
          pendingDelete: false,
          removedFromCanvas: false,
          required: false,
          widthRatio: 50,
          tipHtml: '',
          createdAt: '2026-12-08 09:34:00',
          binding: {
            kind: 'column',
            column: L3_COLUMN.rectifier,
            columnStatus: 'ready',
          },
          maxLength: 32,
          defaultValue: '',
          unique: false,
        },
        [L3_FIELD.rectifyDate]: {
          id: L3_FIELD.rectifyDate,
          type: 'datetime',
          name: '整改日期',
          status: 'enabled',
          pendingDelete: false,
          removedFromCanvas: false,
          required: false,
          widthRatio: 50,
          tipHtml: '',
          createdAt: '2026-12-08 09:35:00',
          binding: {
            kind: 'column',
            column: L3_COLUMN.rectifyDate,
            columnStatus: 'ready',
          },
          format: 'date',
          range: {
            min: {
              kind: 'field',
              fieldId: L3_FIELD.registerDate,
              offset: { value: 0, unit: 'day' },
            },
            max: null,
          },
          rangeMessage: '',
          defaultValue: null,
          valueDefault: { mode: 'manual', nodeId: null },
        },
        [L3_FIELD.superviseUnit]: {
          id: L3_FIELD.superviseUnit,
          type: 'text',
          name: '挂牌督办单位',
          status: 'enabled',
          pendingDelete: false,
          removedFromCanvas: false,
          required: true,
          widthRatio: 50,
          tipHtml: '',
          createdAt: '2026-12-08 09:36:00',
          binding: {
            kind: 'column',
            column: L3_COLUMN.superviseUnit,
            columnStatus: 'ready',
          },
          maxLength: 32,
          defaultValue: '',
          unique: false,
        },
      },
    },
    list: {
      columns: [
        {
          ref: { kind: 'field', fieldId: L3_FIELD.desc },
          width: 200,
          filterable: true,
          appStyle: 'title',
        },
        {
          ref: { kind: 'field', fieldId: L3_FIELD.rectifyMode },
          width: 160,
          filterable: true,
          appStyle: 'hidden',
        },
        {
          ref: { kind: 'field', fieldId: L3_FIELD.rectifier },
          width: 160,
          filterable: true,
          appStyle: 'hidden',
        },
        {
          ref: { kind: 'system', key: 'updateTime' },
          width: 160,
          filterable: true,
          appStyle: 'hidden',
        },
      ],
      rowOpsWidth: 160,
      pageSize: 50,
      fixFirstColumn: true,
      defaultSort: {
        ref: { kind: 'system', key: 'updateTime' },
        order: 'desc',
      },
      toolbarOps: [
        { key: 'add', enabled: true },
        { key: 'batchEdit', enabled: false },
      ],
      rowOps: [
        { key: 'view', enabled: true },
        { key: 'edit', enabled: true },
        { key: 'delete', enabled: true },
      ],
      batchWhitelist: { web: [], app: [] },
      category: null,
    },
    workflow: createEmptyWorkflowConfig(),
  };
}

function l4LevelValue(level: 'general' | 'major'): OptionRef[] {
  return [
    {
      sourceId: `custom:${L4_FIELD.level}`,
      id: level === 'major' ? 'co-l4-major' : 'co-l4-general',
      label: level === 'major' ? '重大' : '一般',
    },
  ];
}

function l4FieldPermissions(
  mode: 'start' | 'dept' | 'equip',
): NodeFieldPermission[] {
  const entries: Array<{
    fieldId: string;
    editable: boolean;
    required: boolean;
  }> = [
    {
      fieldId: L4_FIELD.device,
      editable: mode === 'start',
      required: false,
    },
    {
      fieldId: L4_FIELD.level,
      editable: mode === 'start',
      required: mode === 'start',
    },
    {
      fieldId: L4_FIELD.planDate,
      editable: mode === 'start',
      required: mode === 'start',
    },
    {
      fieldId: L4_FIELD.content,
      editable: mode === 'start',
      required: false,
    },
    {
      fieldId: L4_FIELD.remark,
      editable: mode !== 'start',
      required: mode === 'equip',
    },
  ];
  return entries.map((item) => ({
    ref: { kind: 'field', fieldId: item.fieldId },
    visible: true,
    editable: item.editable,
    required: item.required,
  }));
}

function emptySpec(): AssigneeSpec {
  return {
    users: { source: 'none' },
    depts: { source: 'none' },
    posts: { source: 'none' },
    roles: { source: 'none' },
  };
}

function l4Workflow(): WorkflowConfig {
  const nodes: WorkflowNode[] = [
    {
      id: L4_WORKFLOW_NODE.start,
      kind: 'start',
      name: '申请阶段',
      position: { x: 0, y: 0 },
      statusOptionId: WORKFLOW_STATUS_OPTION_IDS.draft,
      fieldPermissions: l4FieldPermissions('start'),
    },
    {
      id: L4_WORKFLOW_NODE.dept,
      kind: 'approval',
      name: '部门负责人审批',
      position: { x: 0, y: 0 },
      defaultComment: '同意。',
      statusOptionId: WORKFLOW_STATUS_OPTION_IDS.pending,
      fieldPermissions: l4FieldPermissions('dept'),
      operations: [
        {
          key: 'approve',
          label: '审批',
          category: 'primary',
          effectAfterNodeId: null,
        },
        {
          key: 'draft',
          label: '暂存',
          category: 'primary',
          effectAfterNodeId: null,
        },
        {
          key: 'back',
          label: '退回',
          category: 'other',
          effectAfterNodeId: null,
        },
        {
          key: 'terminate',
          label: '申请终止',
          category: 'other',
          effectAfterNodeId: L4_WORKFLOW_NODE.terminateApproval,
        },
        {
          key: 'transfer',
          label: '转办',
          category: 'other',
          effectAfterNodeId: null,
        },
      ],
      operationsConfigured: true,
      fieldPermissionsConfigured: true,
      assignee: {
        users: { source: 'none' },
        depts: { source: 'formField', fieldIds: [L4_FIELD.createDept] },
        posts: { source: 'fixed', ids: [SEED_POST_IDS.deptLeader] },
        roles: { source: 'none' },
      },
      sign: {
        required: false,
        scope: 'any',
        signers: emptySpec(),
        multiple: false,
      },
      mode: 'any',
      ratio: null,
    },
    {
      id: L4_WORKFLOW_NODE.condition,
      kind: 'condition',
      name: '是否重大检修',
      position: { x: 0, y: 0 },
    },
    {
      id: L4_WORKFLOW_NODE.equip,
      kind: 'approval',
      name: '设备部审批',
      position: { x: 0, y: 0 },
      defaultComment: '',
      statusOptionId: WORKFLOW_STATUS_OPTION_IDS.processing,
      fieldPermissions: l4FieldPermissions('equip'),
      operations: [
        {
          key: 'approve',
          label: '审批',
          category: 'primary',
          effectAfterNodeId: null,
        },
        {
          key: 'draft',
          label: '暂存',
          category: 'primary',
          effectAfterNodeId: null,
        },
        {
          key: 'back',
          label: '退回',
          category: 'other',
          effectAfterNodeId: null,
        },
        {
          key: 'terminate',
          label: '终止',
          category: 'other',
          effectAfterNodeId: null,
        },
      ],
      operationsConfigured: true,
      fieldPermissionsConfigured: true,
      assignee: {
        users: { source: 'none' },
        depts: { source: 'fixed', ids: ['d-equip'] },
        posts: { source: 'fixed', ids: [SEED_POST_IDS.equipManager] },
        roles: { source: 'none' },
      },
      sign: {
        required: true,
        scope: 'any',
        signers: emptySpec(),
        multiple: false,
      },
      mode: 'any',
      ratio: null,
    },
    {
      id: L4_WORKFLOW_NODE.cc,
      kind: 'cc',
      name: '抄送安环部',
      position: { x: 0, y: 0 },
      recipients: {
        users: { source: 'fixed', ids: ['u-zhaoliu'] },
        depts: { source: 'none' },
        posts: { source: 'none' },
        roles: { source: 'none' },
      },
    },
    {
      id: L4_WORKFLOW_NODE.end,
      kind: 'end',
      name: '通过',
      position: { x: 0, y: 0 },
      result: 'approved',
      statusOptionId: WORKFLOW_STATUS_OPTION_IDS.approved,
    },
    {
      id: L4_WORKFLOW_NODE.endTerminate,
      kind: 'end',
      name: '终止',
      position: { x: 0, y: 0 },
      result: 'terminated',
      statusOptionId: WORKFLOW_STATUS_OPTION_IDS.terminated,
    },
    {
      id: L4_WORKFLOW_NODE.terminateApproval,
      kind: 'approval',
      name: '终止审批',
      position: { x: 0, y: 0 },
      defaultComment: '同意。',
      statusOptionId: WORKFLOW_STATUS_OPTION_IDS.processing,
      fieldPermissions: l4FieldPermissions('dept'),
      operations: [
        {
          key: 'approve',
          label: '审批',
          category: 'primary',
          effectAfterNodeId: null,
        },
        {
          key: 'draft',
          label: '暂存',
          category: 'primary',
          effectAfterNodeId: null,
        },
        {
          key: 'back',
          label: '退回',
          category: 'other',
          effectAfterNodeId: null,
        },
      ],
      operationsConfigured: true,
      fieldPermissionsConfigured: true,
      assignee: {
        users: { source: 'none' },
        depts: { source: 'none' },
        posts: { source: 'fixed', ids: [SEED_POST_IDS.safetyManager] },
        roles: { source: 'none' },
      },
      sign: {
        required: false,
        scope: 'any',
        signers: emptySpec(),
        multiple: false,
      },
      mode: 'any',
      ratio: null,
    },
  ];
  const config: WorkflowConfig = {
    statusSourceId: WORKFLOW_STATUS_DICT_ID,
    document: {
      titleFieldId: L4_FIELD.device,
      codeFieldId: L4_FIELD.businessNo,
      deptFieldId: L4_FIELD.createDept,
    },
    nodes,
    edges: [
      {
        id: 'wfe-l4-start-dept',
        sourceId: L4_WORKFLOW_NODE.start,
        targetId: L4_WORKFLOW_NODE.dept,
        condition: null,
        isDefault: false,
      },
      {
        id: 'wfe-l4-dept-condition',
        sourceId: L4_WORKFLOW_NODE.dept,
        targetId: L4_WORKFLOW_NODE.condition,
        condition: null,
        isDefault: false,
      },
      {
        id: 'wfe-l4-dept-terminate-approval',
        sourceId: L4_WORKFLOW_NODE.dept,
        targetId: L4_WORKFLOW_NODE.terminateApproval,
        condition: null,
        isDefault: false,
      },
      {
        id: 'wfe-l4-condition-major',
        sourceId: L4_WORKFLOW_NODE.condition,
        targetId: L4_WORKFLOW_NODE.equip,
        condition: {
          match: 'all',
          rules: [
            {
              ref: { kind: 'field', fieldId: L4_FIELD.level },
              op: 'eq',
              value: l4LevelValue('major'),
            },
          ],
        },
        isDefault: false,
      },
      {
        id: 'wfe-l4-condition-default',
        sourceId: L4_WORKFLOW_NODE.condition,
        targetId: L4_WORKFLOW_NODE.end,
        condition: null,
        isDefault: true,
      },
      {
        id: 'wfe-l4-equip-cc',
        sourceId: L4_WORKFLOW_NODE.equip,
        targetId: L4_WORKFLOW_NODE.cc,
        condition: null,
        isDefault: false,
      },
      {
        id: 'wfe-l4-cc-end',
        sourceId: L4_WORKFLOW_NODE.cc,
        targetId: L4_WORKFLOW_NODE.end,
        condition: null,
        isDefault: false,
      },
    ],
  };
  const laidOut = autoLayout(config);
  // 条件节点的默认出线从菱形底部绕到结束节点，避免与「检修等级 等于 重大」标签叠在一起。
  const conditionNode = laidOut.nodes.find(
    (node) => node.id === L4_WORKFLOW_NODE.condition,
  );
  const endNode = laidOut.nodes.find(
    (node) => node.id === L4_WORKFLOW_NODE.end,
  );
  const defaultEdge = laidOut.edges.find(
    (edge) => edge.id === 'wfe-l4-condition-default',
  );
  if (conditionNode && endNode && defaultEdge) {
    const bottomY = endNode.position.y + 18;
    defaultEdge.waypoints = [
      {
        x: conditionNode.position.x + 25,
        y: conditionNode.position.y + 50,
      },
      { x: conditionNode.position.x + 25, y: bottomY },
      { x: endNode.position.x, y: bottomY },
    ];
  }
  // 抄送 → 通过 的连线从抄送节点底部绕到结束节点右侧，避免竖直穿过设备部审批节点。
  const ccNode = laidOut.nodes.find((node) => node.id === L4_WORKFLOW_NODE.cc);
  const ccEndEdge = laidOut.edges.find((edge) => edge.id === 'wfe-l4-cc-end');
  if (ccNode && endNode && ccEndEdge) {
    const ccBottomY = endNode.position.y + 18;
    ccEndEdge.waypoints = [
      { x: ccNode.position.x + 50, y: ccNode.position.y + 80 },
      { x: ccNode.position.x + 50, y: ccBottomY },
      { x: endNode.position.x + 36, y: ccBottomY },
    ];
  }
  return laidOut;
}

function l4Snapshot(): ConfigSnapshot {
  const fields: Record<string, FieldConfig> = {
    [L4_FIELD.device]: {
      id: L4_FIELD.device,
      type: 'text',
      name: '检修设备',
      status: 'enabled',
      pendingDelete: false,
      removedFromCanvas: false,
      required: true,
      widthRatio: 50,
      tipHtml: '',
      createdAt: '2026-12-10 09:00:00',
      binding: {
        kind: 'column',
        column: L4_COLUMN.device,
        columnStatus: 'ready',
      },
      maxLength: 32,
      defaultValue: '',
      unique: false,
    },
    [L4_FIELD.level]: {
      id: L4_FIELD.level,
      type: 'select',
      name: '检修等级',
      status: 'enabled',
      pendingDelete: false,
      removedFromCanvas: false,
      required: true,
      widthRatio: 50,
      tipHtml: '',
      createdAt: '2026-12-10 09:01:00',
      binding: {
        kind: 'column',
        column: L4_COLUMN.level,
        columnStatus: 'ready',
      },
      sourceType: 'custom',
      sourceId: null,
      customOptions: [
        { id: 'co-l4-general', label: '一般', order: 10, enabled: true },
        { id: 'co-l4-major', label: '重大', order: 20, enabled: true },
      ],
      personRange: null,
      deptRange: null,
      selectMode: 'single',
      defaultOptionIds: [],
      conditionalDefaults: [],
      logicRules: [],
      optionRules: [],
      valueDefault: { mode: 'manual', nodeId: null },
    },
    [L4_FIELD.planDate]: {
      id: L4_FIELD.planDate,
      type: 'datetime',
      name: '计划日期',
      status: 'enabled',
      pendingDelete: false,
      removedFromCanvas: false,
      required: false,
      widthRatio: 50,
      tipHtml: '',
      createdAt: '2026-12-10 09:02:00',
      binding: {
        kind: 'column',
        column: L4_COLUMN.planDate,
        columnStatus: 'ready',
      },
      format: 'date',
      range: { min: null, max: null },
      rangeMessage: '',
      defaultValue: null,
      valueDefault: { mode: 'manual', nodeId: null },
    },
    [L4_FIELD.content]: {
      id: L4_FIELD.content,
      type: 'textarea',
      name: '检修内容',
      status: 'enabled',
      pendingDelete: false,
      removedFromCanvas: false,
      required: false,
      widthRatio: 100,
      tipHtml: '',
      createdAt: '2026-12-10 09:03:00',
      binding: {
        kind: 'column',
        column: L4_COLUMN.content,
        columnStatus: 'ready',
      },
      maxLength: 512,
      defaultValue: '',
      unique: false,
    },
    [L4_FIELD.remark]: {
      id: L4_FIELD.remark,
      type: 'textarea',
      name: '审批说明',
      status: 'enabled',
      pendingDelete: false,
      removedFromCanvas: false,
      required: false,
      widthRatio: 100,
      tipHtml: '',
      createdAt: '2026-12-10 09:04:00',
      binding: {
        kind: 'column',
        column: L4_COLUMN.remark,
        columnStatus: 'ready',
      },
      maxLength: 512,
      defaultValue: '',
      unique: false,
    },
    // 流程引用的系统字段：创建部门（部门维度引用）与单据编号（document.codeFieldId）。
    // 不放在画布上，只作为字段记录存在，避免改变业务表单的展示。
    [L4_FIELD.createDept]: {
      id: L4_FIELD.createDept,
      type: 'system',
      name: '创建部门',
      status: 'enabled',
      pendingDelete: false,
      removedFromCanvas: true,
      required: false,
      widthRatio: 50,
      tipHtml: '',
      createdAt: '2026-12-10 09:05:00',
      binding: { kind: 'system', systemKey: 'createDept' },
      systemKey: 'createDept',
    },
    [L4_FIELD.businessNo]: {
      id: L4_FIELD.businessNo,
      type: 'system',
      name: '单据编号',
      status: 'enabled',
      pendingDelete: false,
      removedFromCanvas: true,
      required: false,
      widthRatio: 50,
      tipHtml: '',
      createdAt: '2026-12-10 09:06:00',
      binding: { kind: 'system', systemKey: 'businessNo' },
      systemKey: 'businessNo',
    },
  };
  return {
    menu: {
      name: '设备检修申请',
      status: 'normal',
      supportApp: true,
      webParentId: 'w-equip-mgr',
      appParentId: 'a-equip',
      webIcon: 'BuildOutlined',
      appIcon: 'ToolOutlined',
      involveApproval: true,
    },
    form: {
      canvas: [
        {
          kind: 'group',
          id: 'grp-l4-repair',
          name: '检修信息',
          fieldIds: [
            L4_FIELD.device,
            L4_FIELD.level,
            L4_FIELD.planDate,
            L4_FIELD.content,
            L4_FIELD.remark,
          ],
        },
      ],
      fields,
    },
    list: {
      columns: [
        {
          ref: { kind: 'field', fieldId: L4_FIELD.device },
          width: 200,
          filterable: false,
          appStyle: 'title',
        },
        {
          ref: { kind: 'field', fieldId: L4_FIELD.level },
          width: 120,
          filterable: false,
          appStyle: 'subtitle',
        },
        {
          ref: { kind: 'field', fieldId: L4_FIELD.planDate },
          width: 140,
          filterable: false,
          appStyle: 'subtitle',
        },
        {
          ref: { kind: 'system', key: 'createDept' },
          width: 160,
          filterable: false,
          appStyle: 'subtitle',
        },
        {
          ref: { kind: 'system', key: 'createBy' },
          width: 120,
          filterable: false,
          appStyle: 'subtitle',
        },
        {
          ref: { kind: 'system', key: 'status' },
          width: 120,
          filterable: true,
          appStyle: 'hidden',
        },
        {
          ref: { kind: 'system', key: 'taskNodeName' },
          width: 180,
          filterable: true,
          appStyle: 'hidden',
        },
        {
          ref: { kind: 'system', key: 'taskAssignee' },
          width: 180,
          filterable: true,
          appStyle: 'hidden',
        },
        {
          ref: { kind: 'system', key: 'updateTime' },
          width: 180,
          filterable: false,
          appStyle: 'hidden',
        },
      ],
      rowOpsWidth: 160,
      pageSize: 50,
      fixFirstColumn: true,
      defaultSort: {
        ref: { kind: 'system', key: 'updateTime' },
        order: 'desc',
      },
      toolbarOps: [
        { key: 'add', enabled: true },
        { key: 'batchEdit', enabled: true },
      ],
      rowOps: [
        { key: 'view', enabled: true },
        { key: 'edit', enabled: true },
        { key: 'delete', enabled: true },
      ],
      batchWhitelist: {
        web: [L4_FIELD.level, L4_FIELD.planDate],
        app: [L4_FIELD.level, L4_FIELD.planDate],
      },
      category: null,
    },
    workflow: l4Workflow(),
  };
}

function hazardLedger(): LedgerFunction {
  return {
    id: L5_ID,
    code: HAZARD_SEED_LEDGER_CODE,
    status: 'active',
    deletedAt: null,
    createdAt: '2026-12-12 09:00:00',
    tableStatus: 'ready',
    tableName: `ldg_${HAZARD_SEED_LEDGER_CODE.toLowerCase()}`,
    draft: null,
    draftRev: 1,
    currentVersion: 1,
    versions: [
      {
        version: 1,
        snapshot: buildHazardSeedSnapshot(),
        publishedAt: '2026-12-12 09:30:00',
        publishedBy: 'u-zhangsan',
        note: '首次上线隐患治理',
      },
    ],
    registeredMenuIds: {
      web: HAZARD_SEED_WEB_MENU_ID,
      app: HAZARD_SEED_APP_MENU_ID,
    },
    registeredButtons: {
      web: {
        add: `ledger:${HAZARD_SEED_LEDGER_CODE}:add`,
        batchEdit: `ledger:${HAZARD_SEED_LEDGER_CODE}:batchEdit`,
        view: `ledger:${HAZARD_SEED_LEDGER_CODE}:view`,
        edit: `ledger:${HAZARD_SEED_LEDGER_CODE}:edit`,
        delete: `ledger:${HAZARD_SEED_LEDGER_CODE}:delete`,
      },
      app: {
        add: `ledger:${HAZARD_SEED_LEDGER_CODE}:app:add`,
        batchEdit: `ledger:${HAZARD_SEED_LEDGER_CODE}:app:batchEdit`,
        view: `ledger:${HAZARD_SEED_LEDGER_CODE}:app:view`,
        edit: `ledger:${HAZARD_SEED_LEDGER_CODE}:app:edit`,
        delete: `ledger:${HAZARD_SEED_LEDGER_CODE}:app:delete`,
      },
    },
  };
}

function ledgers(): LedgerFunction[] {
  return [
    {
      id: L1_ID,
      code: 'LDG0001',
      status: 'active',
      deletedAt: null,
      createdAt: '2026-11-10 09:20:00',
      tableStatus: 'ready',
      tableName: 'ldg_ldg0001',
      draft: null,
      draftRev: 6,
      currentVersion: 2,
      versions: l1Versions(),
      registeredMenuIds: { web: 'w-inspect-ledger', app: 'a-inspect-ledger' },
      registeredButtons: {
        web: {
          add: 'ledger:LDG0001:add',
          batchEdit: 'ledger:LDG0001:batchEdit',
          view: 'ledger:LDG0001:view',
          edit: 'ledger:LDG0001:edit',
          delete: 'ledger:LDG0001:delete',
        },
        app: {
          add: 'ledger:LDG0001:app:add',
          batchEdit: 'ledger:LDG0001:app:batchEdit',
          view: 'ledger:LDG0001:app:view',
          edit: 'ledger:LDG0001:app:edit',
          delete: 'ledger:LDG0001:app:delete',
        },
      },
    },
    {
      id: L2_ID,
      code: 'LDG0002',
      status: 'active',
      deletedAt: null,
      createdAt: '2026-12-05 14:05:00',
      tableStatus: 'ready',
      tableName: 'ldg_ldg0002',
      draft: l2Draft(),
      draftRev: 3,
      draftSavedAt: '2026-12-05 14:20:00',
      draftSavedBy: 'u-zhangsan',
      currentVersion: 0,
      versions: [],
      registeredMenuIds: {},
      registeredButtons: {},
    },
    {
      id: L3_ID,
      code: 'LDG0003',
      status: 'active',
      deletedAt: null,
      createdAt: '2026-12-08 09:25:00',
      tableStatus: 'ready',
      tableName: 'ldg_ldg0003',
      draft: l3Draft(),
      draftRev: 2,
      draftSavedAt: '2026-12-08 09:40:00',
      draftSavedBy: 'u-zhangsan',
      currentVersion: 0,
      versions: [],
      registeredMenuIds: {},
      registeredButtons: {},
    },
    {
      id: L4_ID,
      code: 'LDG0004',
      status: 'active',
      deletedAt: null,
      createdAt: '2026-12-10 09:00:00',
      tableStatus: 'ready',
      tableName: 'ldg_ldg0004',
      draft: null,
      draftRev: 1,
      currentVersion: 1,
      versions: [
        {
          version: 1,
          snapshot: l4Snapshot(),
          publishedAt: '2026-12-10 09:20:00',
          publishedBy: 'u-zhangsan',
          note: '首次上线设备检修申请',
        },
      ],
      registeredMenuIds: {
        web: 'w-equip-repair',
        app: 'a-equip-repair',
      },
      registeredButtons: {
        web: {
          add: 'ledger:LDG0004:add',
          batchEdit: 'ledger:LDG0004:batchEdit',
          view: 'ledger:LDG0004:view',
          edit: 'ledger:LDG0004:edit',
          delete: 'ledger:LDG0004:delete',
          submit: 'ledger:LDG0004:submit',
          approve: 'ledger:LDG0004:approve',
          approvalRecord: 'ledger:LDG0004:approvalRecord',
        },
        app: {
          add: 'ledger:LDG0004:app:add',
          batchEdit: 'ledger:LDG0004:app:batchEdit',
          view: 'ledger:LDG0004:app:view',
          edit: 'ledger:LDG0004:app:edit',
          delete: 'ledger:LDG0004:app:delete',
          submit: 'ledger:LDG0004:app:submit',
          approve: 'ledger:LDG0004:app:approve',
          approvalRecord: 'ledger:LDG0004:app:approvalRecord',
        },
      },
    },
    hazardLedger(),
  ];
}

// ============================================================
// L1 的 25 条记录
// ============================================================

interface SeedRow {
  name: string;
  /** 区域选项 id；null 表示未分类 */
  area: string | null;
  version: 1 | 2;
  creator: 'u-lisi' | 'u-lisi2' | 'u-wangwu';
  createdAt: string;
  startDate: string;
  note?: string;
}

const AREA_LABEL: Record<string, string> = {
  'oi-area-lng': 'LNG罐区',
  'oi-area-gas': '气化区',
  'oi-area-comp': '压缩机区',
  'oi-area-load': '装卸区',
  'oi-area-water': '循环水站',
  'oi-area-air': '空压站',
  'oi-area-power': '变配电所',
  'oi-area-ctrl': '中控室',
  'oi-area-store': '仓库',
};

const CYCLE_LABEL: Record<string, string> = {
  'oi-cycle-shift': '每班',
  'oi-cycle-day': '每日',
  'oi-cycle-week': '每周',
  'oi-cycle-month': '每月',
};

const DEPT_OF: Record<SeedRow['creator'], string> = {
  'u-lisi': 'd-equip',
  'u-lisi2': 'd-prod',
  'u-wangwu': 'd-power',
};

const SEED_ROWS: SeedRow[] = [
  {
    name: 'LNG罐区东侧巡检点',
    area: 'oi-area-lng',
    version: 1,
    creator: 'u-lisi',
    createdAt: '2026-10-02 08:15:00',
    startDate: '2026-09-01',
  },
  {
    name: 'LNG罐区西侧巡检点',
    area: 'oi-area-lng',
    version: 1,
    creator: 'u-lisi2',
    createdAt: '2026-10-04 09:20:00',
    startDate: '2026-09-01',
  },
  {
    name: '气化区北侧巡检点',
    area: 'oi-area-gas',
    version: 1,
    creator: 'u-wangwu',
    createdAt: '2026-10-06 10:05:00',
    startDate: '2026-09-05',
  },
  {
    name: '压缩机区巡检点',
    area: 'oi-area-comp',
    version: 1,
    creator: 'u-lisi',
    createdAt: '2026-10-09 13:40:00',
    startDate: '2026-09-10',
  },
  {
    name: '装卸区巡检点',
    area: 'oi-area-load',
    version: 1,
    creator: 'u-lisi2',
    createdAt: '2026-10-12 08:30:00',
    startDate: '2026-09-12',
  },
  {
    name: '循环水站巡检点',
    area: 'oi-area-water',
    version: 1,
    creator: 'u-wangwu',
    createdAt: '2026-10-15 11:10:00',
    startDate: '2026-09-15',
  },
  {
    name: '空压站巡检点',
    area: 'oi-area-air',
    version: 1,
    creator: 'u-lisi',
    createdAt: '2026-10-18 14:25:00',
    startDate: '2026-09-18',
  },
  {
    name: '中控室巡检点',
    area: 'oi-area-ctrl',
    version: 1,
    creator: 'u-lisi2',
    createdAt: '2026-10-21 09:00:00',
    startDate: '2026-09-20',
  },
  {
    name: '仓库巡检点',
    area: 'oi-area-store',
    version: 1,
    creator: 'u-wangwu',
    createdAt: '2026-10-24 15:45:00',
    startDate: '2026-09-22',
  },
  {
    name: '厂区东门巡检点',
    area: null,
    version: 1,
    creator: 'u-lisi',
    createdAt: '2026-10-27 08:50:00',
    startDate: '2026-09-25',
  },
  {
    name: '厂区西门巡检点',
    area: null,
    version: 2,
    creator: 'u-lisi2',
    createdAt: '2026-10-30 10:20:00',
    startDate: '2026-09-28',
  },
  {
    name: '变配电所巡检点',
    area: 'oi-area-power',
    version: 2,
    creator: 'u-wangwu',
    createdAt: '2026-11-02 09:35:00',
    startDate: '2026-10-08',
    note: '原为空压站旁配电室，现按变配电所归口',
  },
  {
    name: '3号罐区东侧巡检点',
    area: 'oi-area-lng',
    version: 2,
    creator: 'u-lisi',
    createdAt: '2026-11-04 08:10:00',
    startDate: '2026-10-10',
    note: '罐区东侧围堰内',
  },
  {
    name: '3号罐区东侧巡检点',
    area: 'oi-area-lng',
    version: 2,
    creator: 'u-lisi2',
    createdAt: '2026-11-06 09:55:00',
    startDate: '2026-10-10',
    note: '与上一条同名，用于验证同名区分',
  },
  {
    name: '气化区东侧巡检点',
    area: 'oi-area-gas',
    version: 2,
    creator: 'u-wangwu',
    createdAt: '2026-11-08 13:05:00',
    startDate: '2026-10-12',
  },
  {
    name: '压缩机区南侧巡检点',
    area: 'oi-area-comp',
    version: 2,
    creator: 'u-lisi',
    createdAt: '2026-11-11 10:40:00',
    startDate: '2026-10-15',
  },
  {
    name: '装卸区东侧巡检点',
    area: 'oi-area-load',
    version: 2,
    creator: 'u-lisi2',
    createdAt: '2026-11-13 08:25:00',
    startDate: '2026-10-18',
  },
  {
    name: '循环水站北侧巡检点',
    area: 'oi-area-water',
    version: 2,
    creator: 'u-wangwu',
    createdAt: '2026-11-16 14:15:00',
    startDate: '2026-10-20',
  },
  {
    name: '空压站南侧巡检点',
    area: 'oi-area-air',
    version: 2,
    creator: 'u-lisi',
    createdAt: '2026-11-18 09:30:00',
    startDate: '2026-10-22',
  },
  {
    name: '中控室值班室巡检点',
    area: 'oi-area-ctrl',
    version: 2,
    creator: 'u-lisi2',
    createdAt: '2026-11-20 11:50:00',
    startDate: '2026-10-25',
  },
  {
    name: '仓库南门巡检点',
    area: 'oi-area-store',
    version: 2,
    creator: 'u-wangwu',
    createdAt: '2026-11-23 08:05:00',
    startDate: '2026-10-28',
  },
  {
    name: 'LNG罐区北侧巡检点',
    area: 'oi-area-lng',
    version: 2,
    creator: 'u-lisi',
    createdAt: '2026-11-25 15:20:00',
    startDate: '2026-11-01',
  },
  {
    name: '气化区南侧巡检点',
    area: 'oi-area-gas',
    version: 2,
    creator: 'u-lisi2',
    createdAt: '2026-11-27 09:10:00',
    startDate: '2026-11-03',
  },
  {
    name: '装卸区南侧巡检点',
    area: 'oi-area-load',
    version: 2,
    creator: 'u-wangwu',
    createdAt: '2026-11-29 13:35:00',
    startDate: '2026-11-05',
  },
  {
    name: '仓库西侧巡检点',
    area: 'oi-area-store',
    version: 2,
    creator: 'u-lisi',
    createdAt: '2026-12-01 08:40:00',
    startDate: '2026-11-08',
  },
];

function records(): LedgerRecord[] {
  return SEED_ROWS.map((row, index) => {
    const cycleId = [
      'oi-cycle-shift',
      'oi-cycle-day',
      'oi-cycle-week',
      'oi-cycle-month',
    ][index % 4];
    const values: LedgerRecord['values'] = {
      [FIELD.name]: row.name,
      [FIELD.area]: row.area
        ? [{ sourceId: 'src-area', id: row.area, label: AREA_LABEL[row.area] }]
        : null,
      [FIELD.cycle]: [
        { sourceId: 'src-cycle', id: cycleId, label: CYCLE_LABEL[cycleId] },
      ],
      [FIELD.start]: row.startDate,
    };
    if (row.version === 2) {
      values[FIELD.note] = row.note ?? '';
    }
    // V1 的记录在同一份数据上未再保存过，最近更新时间等于创建时间。
    const updateTime =
      row.version === 1 ? row.createdAt : modifyTime(row.createdAt, index);
    return {
      id: String(10001 + index),
      ledgerId: L1_ID,
      values,
      sys: {
        createDeptId: DEPT_OF[row.creator],
        createBy: row.creator,
        updateDeptId: DEPT_OF[row.creator],
        updateBy: row.creator,
        createTime: row.createdAt,
        updateTime,
        businessNo: null,
        version: row.version,
        status: null,
        taskNodeName: null,
        taskAssignee: null,
        workflowInstanceId: null,
      },
      deleted: false,
      rev: row.version,
    };
  });
}

/**
 * V2 记录的最近更新时间：既晚于创建时间，也晚于 V2 发布（2026-11-25 16:05:12），
 * 否则会出现「V2 还没发布就已按 V2 保存」的矛盾数据。
 */
function modifyTime(createdAt: string, index: number): string {
  const created = new Date(`${createdAt.replace(' ', 'T')}+08:00`).getTime();
  const published = new Date('2026-11-25T16:05:12+08:00').getTime();
  const base = Math.max(
    created + 60 * 60 * 1000,
    published + (index % 5) * 30 * 60 * 1000,
  );
  const beijing = new Date(base + 8 * 60 * 60 * 1000);
  return beijing.toISOString().slice(0, 19).replace('T', ' ');
}

// ============================================================
// L4「设备检修申请」的 14 条记录与流程数据（契约 v2.0）
// ============================================================

function l4Values(
  device: string,
  level: 'general' | 'major',
  planDate: string,
  content: string,
  remark: string | null,
): LedgerRecord['values'] {
  return {
    [L4_FIELD.device]: device,
    [L4_FIELD.level]: l4LevelValue(level),
    [L4_FIELD.planDate]: planDate,
    [L4_FIELD.content]: content,
    [L4_FIELD.remark]: remark,
  };
}

interface L4RecordSeed {
  id: string;
  device: string;
  level: 'general' | 'major';
  planDate: string;
  content: string;
  remark: string | null;
  createBy: string;
  createDeptId: string;
  updateBy: string;
  createTime: string;
  updateTime: string;
  status: string;
  taskNodeName: string | null;
  taskAssignee: string[] | null;
  workflowInstanceId: string | null;
  rev: number;
}

function l4Record(seed: L4RecordSeed): LedgerRecord {
  return {
    id: seed.id,
    ledgerId: L4_ID,
    values: l4Values(
      seed.device,
      seed.level,
      seed.planDate,
      seed.content,
      seed.remark,
    ),
    sys: {
      createDeptId: seed.createDeptId,
      createBy: seed.createBy,
      updateDeptId: seed.createDeptId,
      updateBy: seed.updateBy,
      createTime: seed.createTime,
      updateTime: seed.updateTime,
      businessNo: null,
      version: 1,
      status: seed.status,
      taskNodeName: seed.taskNodeName,
      taskAssignee: seed.taskAssignee,
      workflowInstanceId: seed.workflowInstanceId,
    },
    deleted: false,
    rev: seed.rev,
  };
}

function l4Records(): LedgerRecord[] {
  return [
    l4Record({
      id: '10026',
      device: '1号反应釜',
      level: 'general',
      planDate: '2026-12-18',
      content: '更换搅拌桨密封并清理釜内残留',
      remark: null,
      createBy: 'u-zhangsan',
      createDeptId: 'd-it',
      updateBy: 'u-zhangsan',
      createTime: '2026-12-15 08:30:00',
      updateTime: '2026-12-15 08:30:00',
      status: WORKFLOW_STATUS_OPTION_IDS.draft,
      taskNodeName: null,
      taskAssignee: null,
      workflowInstanceId: null,
      rev: 1,
    }),
    l4Record({
      id: '10027',
      device: '2号空压机',
      level: 'general',
      planDate: '2026-12-20',
      content: '更换空气滤芯并检查油位',
      remark: null,
      createBy: 'u-lisi2',
      createDeptId: 'd-prod',
      updateBy: 'u-lisi2',
      createTime: '2026-12-15 09:00:00',
      updateTime: '2026-12-15 09:05:00',
      status: WORKFLOW_STATUS_OPTION_IDS.draft,
      taskNodeName: null,
      taskAssignee: null,
      workflowInstanceId: null,
      rev: 1,
    }),
    l4Record({
      id: '10028',
      device: '3号装车泵',
      level: 'general',
      planDate: '2026-12-19',
      content: '更换机械密封',
      remark: null,
      createBy: 'u-zhangsan',
      createDeptId: 'd-it',
      updateBy: 'u-zhangsan',
      createTime: '2026-12-15 09:20:00',
      updateTime: '2026-12-15 09:25:00',
      status: WORKFLOW_STATUS_OPTION_IDS.pending,
      taskNodeName: '部门负责人审批',
      taskAssignee: ['u-sunqi'],
      workflowInstanceId: 'wfi-l4-01',
      rev: 2,
    }),
    l4Record({
      id: '10029',
      device: 'LNG储罐 T-101',
      level: 'general',
      planDate: '2026-12-22',
      content: '储罐根部阀检修，动火作业配合',
      remark: null,
      createBy: 'u-zhangsan',
      createDeptId: 'd-root',
      updateBy: 'u-zhangsan',
      createTime: '2026-12-15 10:00:00',
      updateTime: '2026-12-15 10:05:00',
      status: WORKFLOW_STATUS_OPTION_IDS.pending,
      taskNodeName: '部门负责人审批',
      taskAssignee: [],
      workflowInstanceId: 'wfi-l4-02',
      rev: 2,
    }),
    l4Record({
      id: '10030',
      device: '3号装车泵',
      level: 'major',
      planDate: '2026-12-19',
      content: '更换机械密封并做动平衡',
      remark: null,
      createBy: 'u-wangwu',
      createDeptId: 'd-power',
      updateBy: 'u-wangwu',
      createTime: '2026-12-15 11:00:00',
      updateTime: '2026-12-15 11:10:00',
      status: WORKFLOW_STATUS_OPTION_IDS.pending,
      taskNodeName: '部门负责人审批',
      taskAssignee: ['u-zhaoliu'],
      workflowInstanceId: 'wfi-l4-03',
      rev: 3,
    }),
    l4Record({
      id: '10031',
      device: '循环水泵 P-201',
      level: 'major',
      planDate: '2026-12-12',
      content: '电机轴承更换及对中',
      remark: '同意实施检修，作业过程请落实监护、双人确认并做好能量隔离。',
      createBy: 'u-lisi2',
      createDeptId: 'd-prod',
      updateBy: 'u-lisi2',
      createTime: '2026-12-10 08:30:00',
      updateTime: '2026-12-10 09:10:00',
      status: WORKFLOW_STATUS_OPTION_IDS.processing,
      taskNodeName: '设备部审批',
      taskAssignee: ['u-lisi'],
      workflowInstanceId: 'wfi-l4-04',
      rev: 3,
    }),
    l4Record({
      id: '10032',
      device: '变配电所 2 号柜',
      level: 'major',
      planDate: '2026-12-21',
      content: '更换柜内指示灯及接线检查',
      remark: '同意实施检修，请落实监护。',
      createBy: 'u-wangwu',
      createDeptId: 'd-power',
      updateBy: 'u-wangwu',
      createTime: '2026-12-16 14:00:00',
      updateTime: '2026-12-16 14:30:00',
      status: WORKFLOW_STATUS_OPTION_IDS.processing,
      taskNodeName: '设备部审批',
      taskAssignee: ['u-lisi'],
      workflowInstanceId: 'wfi-l4-05',
      rev: 3,
    }),
    l4Record({
      id: '10033',
      device: '3号反应釜 R-301',
      level: 'major',
      planDate: '2026-12-19',
      content: '更换机械密封',
      remark: '同意实施检修，作业过程请落实监护、双人确认并做好能量隔离。',
      createBy: 'u-zhangsan',
      createDeptId: 'd-it',
      updateBy: 'u-lisi',
      createTime: '2026-12-14 08:30:00',
      updateTime: '2026-12-14 10:05:00',
      status: WORKFLOW_STATUS_OPTION_IDS.approved,
      taskNodeName: null,
      taskAssignee: null,
      workflowInstanceId: 'wfi-l4-06',
      rev: 3,
    }),
    l4Record({
      id: '10034',
      device: '2号空压机',
      level: 'general',
      planDate: '2026-12-20',
      content: '更换空气滤芯并检查油位',
      remark: null,
      createBy: 'u-lisi2',
      createDeptId: 'd-prod',
      updateBy: 'u-lisi2',
      createTime: '2026-12-13 09:00:00',
      updateTime: '2026-12-13 09:35:00',
      status: WORKFLOW_STATUS_OPTION_IDS.approved,
      taskNodeName: null,
      taskAssignee: null,
      workflowInstanceId: 'wfi-l4-07',
      rev: 2,
    }),
    l4Record({
      id: '10035',
      device: '1号装车泵',
      level: 'major',
      planDate: '2026-12-22',
      content: '更换机械密封并试压',
      remark: '返工补充检修方案后同意实施。',
      createBy: 'u-wangwu',
      createDeptId: 'd-power',
      updateBy: 'u-lisi',
      createTime: '2026-12-11 08:30:00',
      updateTime: '2026-12-11 11:30:00',
      status: WORKFLOW_STATUS_OPTION_IDS.approved,
      taskNodeName: null,
      taskAssignee: null,
      workflowInstanceId: 'wfi-l4-08',
      rev: 4,
    }),
    l4Record({
      id: '10036',
      device: '1号反应釜',
      level: 'general',
      planDate: '2026-12-18',
      content: '更换搅拌桨密封并清理釜内残留',
      remark: null,
      createBy: 'u-zhangsan',
      createDeptId: 'd-it',
      updateBy: 'u-sunqi',
      createTime: '2026-12-15 13:00:00',
      updateTime: '2026-12-15 13:35:00',
      status: WORKFLOW_STATUS_OPTION_IDS.rejected,
      taskNodeName: null,
      taskAssignee: ['u-zhangsan'],
      workflowInstanceId: 'wfi-l4-09',
      rev: 2,
    }),
    l4Record({
      id: '10037',
      device: '循环水泵 P-202',
      level: 'general',
      planDate: '2026-12-23',
      content: '更换轴承',
      remark: null,
      createBy: 'u-zhangsan',
      createDeptId: 'd-it',
      updateBy: 'u-zhangsan',
      createTime: '2026-12-16 14:00:00',
      updateTime: '2026-12-16 14:20:00',
      status: WORKFLOW_STATUS_OPTION_IDS.withdrawn,
      taskNodeName: null,
      taskAssignee: null,
      workflowInstanceId: 'wfi-l4-10',
      rev: 2,
    }),
    l4Record({
      id: '10038',
      device: 'LNG储罐 T-102',
      level: 'major',
      planDate: '2026-12-24',
      content: '储罐附件检修',
      remark: null,
      createBy: 'u-lisi2',
      createDeptId: 'd-prod',
      updateBy: 'u-lisi',
      createTime: '2026-12-17 08:30:00',
      updateTime: '2026-12-17 09:15:00',
      status: WORKFLOW_STATUS_OPTION_IDS.terminated,
      taskNodeName: null,
      taskAssignee: null,
      workflowInstanceId: 'wfi-l4-11',
      rev: 3,
    }),
    l4Record({
      id: '10039',
      device: '2号反应釜 R-302',
      level: 'major',
      planDate: '2026-12-25',
      content: '搅拌轴密封更换，需办理终止手续',
      remark: '设备不具备检修条件。',
      createBy: 'u-zhangsan',
      createDeptId: 'd-it',
      updateBy: 'u-sunqi',
      createTime: '2026-12-18 08:30:00',
      updateTime: '2026-12-18 09:40:00',
      status: WORKFLOW_STATUS_OPTION_IDS.processing,
      taskNodeName: '终止审批',
      taskAssignee: ['u-zhaoliu'],
      workflowInstanceId: 'wfi-l4-12',
      rev: 3,
    }),
  ];
}

function l4WorkflowInstances(): WorkflowInstance[] {
  return [
    {
      id: 'wfi-l4-01',
      ledgerId: L4_ID,
      recordId: '10028',
      definitionVersion: 1,
      status: 'running',
      currentNodeId: L4_WORKFLOW_NODE.dept,
      startedBy: 'u-zhangsan',
      startedAt: '2026-12-15 09:25:00',
      pendingOperation: null,
      endedAt: null,
    },
    {
      id: 'wfi-l4-02',
      ledgerId: L4_ID,
      recordId: '10029',
      definitionVersion: 1,
      status: 'running',
      currentNodeId: L4_WORKFLOW_NODE.dept,
      startedBy: 'u-zhangsan',
      startedAt: '2026-12-15 10:05:00',
      pendingOperation: null,
      endedAt: null,
    },
    {
      id: 'wfi-l4-03',
      ledgerId: L4_ID,
      recordId: '10030',
      definitionVersion: 1,
      status: 'running',
      currentNodeId: L4_WORKFLOW_NODE.dept,
      startedBy: 'u-wangwu',
      startedAt: '2026-12-15 11:00:00',
      pendingOperation: null,
      endedAt: null,
    },
    {
      id: 'wfi-l4-04',
      ledgerId: L4_ID,
      recordId: '10031',
      definitionVersion: 1,
      status: 'running',
      currentNodeId: L4_WORKFLOW_NODE.equip,
      startedBy: 'u-lisi2',
      startedAt: '2026-12-10 08:35:00',
      pendingOperation: null,
      endedAt: null,
    },
    {
      id: 'wfi-l4-05',
      ledgerId: L4_ID,
      recordId: '10032',
      definitionVersion: 1,
      status: 'running',
      currentNodeId: L4_WORKFLOW_NODE.equip,
      startedBy: 'u-wangwu',
      startedAt: '2026-12-16 14:05:00',
      pendingOperation: null,
      endedAt: null,
    },
    {
      id: 'wfi-l4-06',
      ledgerId: L4_ID,
      recordId: '10033',
      definitionVersion: 1,
      status: 'approved',
      currentNodeId: null,
      startedBy: 'u-zhangsan',
      startedAt: '2026-12-14 08:35:00',
      pendingOperation: null,
      endedAt: '2026-12-14 10:05:00',
    },
    {
      id: 'wfi-l4-07',
      ledgerId: L4_ID,
      recordId: '10034',
      definitionVersion: 1,
      status: 'approved',
      currentNodeId: null,
      startedBy: 'u-lisi2',
      startedAt: '2026-12-13 09:05:00',
      pendingOperation: null,
      endedAt: '2026-12-13 09:35:00',
    },
    {
      id: 'wfi-l4-08',
      ledgerId: L4_ID,
      recordId: '10035',
      definitionVersion: 1,
      status: 'approved',
      currentNodeId: null,
      startedBy: 'u-wangwu',
      startedAt: '2026-12-11 08:35:00',
      pendingOperation: null,
      endedAt: '2026-12-11 11:30:00',
    },
    {
      id: 'wfi-l4-09',
      ledgerId: L4_ID,
      recordId: '10036',
      definitionVersion: 1,
      status: 'back',
      currentNodeId: null,
      startedBy: 'u-zhangsan',
      startedAt: '2026-12-15 13:05:00',
      pendingOperation: null,
      endedAt: '2026-12-15 13:35:00',
    },
    {
      id: 'wfi-l4-10',
      ledgerId: L4_ID,
      recordId: '10037',
      definitionVersion: 1,
      status: 'withdrawn',
      currentNodeId: null,
      startedBy: 'u-zhangsan',
      startedAt: '2026-12-16 14:05:00',
      pendingOperation: null,
      endedAt: '2026-12-16 14:20:00',
    },
    {
      id: 'wfi-l4-11',
      ledgerId: L4_ID,
      recordId: '10038',
      definitionVersion: 1,
      status: 'terminated',
      currentNodeId: null,
      startedBy: 'u-lisi2',
      startedAt: '2026-12-17 08:35:00',
      pendingOperation: null,
      endedAt: '2026-12-17 09:15:00',
    },
    {
      id: 'wfi-l4-12',
      ledgerId: L4_ID,
      recordId: '10039',
      definitionVersion: 1,
      status: 'running',
      currentNodeId: L4_WORKFLOW_NODE.terminateApproval,
      startedBy: 'u-zhangsan',
      startedAt: '2026-12-18 08:35:00',
      pendingOperation: {
        key: 'terminate',
        fromNodeId: L4_WORKFLOW_NODE.dept,
        requestedBy: 'u-sunqi',
        requestedAt: '2026-12-18 09:40:00',
        comment: '设备不具备检修条件，申请终止',
        targetUserId: null,
        approvalNodeId: L4_WORKFLOW_NODE.terminateApproval,
      },
      endedAt: null,
    },
  ];
}

function l4Task(input: {
  id: string;
  instanceId: string;
  nodeId: string;
  nodeName: string;
  status: WorkflowTask['status'];
  assigneeIds: string[];
  openToAll?: boolean;
  approvedByIds?: string[];
  createdAt: string;
  completedAt?: string | null;
}): WorkflowTask {
  return {
    id: input.id,
    instanceId: input.instanceId,
    nodeId: input.nodeId,
    nodeName: input.nodeName,
    status: input.status,
    assigneeIds: input.assigneeIds,
    openToAll: input.openToAll === true,
    mode: 'any',
    ratio: null,
    approvedByIds: input.approvedByIds ?? [],
    createdAt: input.createdAt,
    completedAt: input.completedAt ?? null,
  };
}

function l4WorkflowTasks(): WorkflowTask[] {
  return [
    l4Task({
      id: 'wft-l4-01-dept',
      instanceId: 'wfi-l4-01',
      nodeId: L4_WORKFLOW_NODE.dept,
      nodeName: '部门负责人审批',
      status: 'pending',
      assigneeIds: ['u-sunqi'],
      createdAt: '2026-12-15 09:25:00',
    }),
    l4Task({
      id: 'wft-l4-02-dept',
      instanceId: 'wfi-l4-02',
      nodeId: L4_WORKFLOW_NODE.dept,
      nodeName: '部门负责人审批',
      status: 'pending',
      assigneeIds: [],
      openToAll: true,
      createdAt: '2026-12-15 10:05:00',
    }),
    l4Task({
      id: 'wft-l4-03-dept',
      instanceId: 'wfi-l4-03',
      nodeId: L4_WORKFLOW_NODE.dept,
      nodeName: '部门负责人审批',
      status: 'pending',
      assigneeIds: ['u-zhaoliu'],
      createdAt: '2026-12-15 11:00:00',
    }),
    l4Task({
      id: 'wft-l4-04-dept',
      instanceId: 'wfi-l4-04',
      nodeId: L4_WORKFLOW_NODE.dept,
      nodeName: '部门负责人审批',
      status: 'completed',
      assigneeIds: ['u-lisi2'],
      approvedByIds: ['u-lisi2'],
      createdAt: '2026-12-10 08:35:00',
      completedAt: '2026-12-10 09:10:00',
    }),
    l4Task({
      id: 'wft-l4-04-equip',
      instanceId: 'wfi-l4-04',
      nodeId: L4_WORKFLOW_NODE.equip,
      nodeName: '设备部审批',
      status: 'pending',
      assigneeIds: ['u-lisi'],
      createdAt: '2026-12-10 09:10:00',
    }),
    l4Task({
      id: 'wft-l4-05-dept',
      instanceId: 'wfi-l4-05',
      nodeId: L4_WORKFLOW_NODE.dept,
      nodeName: '部门负责人审批',
      status: 'completed',
      assigneeIds: ['u-wangwu'],
      approvedByIds: ['u-wangwu'],
      createdAt: '2026-12-16 14:05:00',
      completedAt: '2026-12-16 14:30:00',
    }),
    l4Task({
      id: 'wft-l4-05-equip',
      instanceId: 'wfi-l4-05',
      nodeId: L4_WORKFLOW_NODE.equip,
      nodeName: '设备部审批',
      status: 'pending',
      assigneeIds: ['u-lisi'],
      createdAt: '2026-12-16 14:30:00',
    }),
    l4Task({
      id: 'wft-l4-06-dept',
      instanceId: 'wfi-l4-06',
      nodeId: L4_WORKFLOW_NODE.dept,
      nodeName: '部门负责人审批',
      status: 'completed',
      assigneeIds: ['u-sunqi'],
      approvedByIds: ['u-sunqi'],
      createdAt: '2026-12-14 08:35:00',
      completedAt: '2026-12-14 09:10:00',
    }),
    l4Task({
      id: 'wft-l4-06-equip',
      instanceId: 'wfi-l4-06',
      nodeId: L4_WORKFLOW_NODE.equip,
      nodeName: '设备部审批',
      status: 'completed',
      assigneeIds: ['u-lisi'],
      approvedByIds: ['u-lisi'],
      createdAt: '2026-12-14 09:10:00',
      completedAt: '2026-12-14 10:05:00',
    }),
    l4Task({
      id: 'wft-l4-07-dept',
      instanceId: 'wfi-l4-07',
      nodeId: L4_WORKFLOW_NODE.dept,
      nodeName: '部门负责人审批',
      status: 'completed',
      assigneeIds: ['u-lisi2'],
      approvedByIds: ['u-lisi2'],
      createdAt: '2026-12-13 09:05:00',
      completedAt: '2026-12-13 09:35:00',
    }),
    l4Task({
      id: 'wft-l4-08-dept-1',
      instanceId: 'wfi-l4-08',
      nodeId: L4_WORKFLOW_NODE.dept,
      nodeName: '部门负责人审批',
      status: 'completed',
      assigneeIds: ['u-wangwu'],
      approvedByIds: ['u-wangwu'],
      createdAt: '2026-12-11 08:35:00',
      completedAt: '2026-12-11 09:00:00',
    }),
    l4Task({
      id: 'wft-l4-08-equip-1',
      instanceId: 'wfi-l4-08',
      nodeId: L4_WORKFLOW_NODE.equip,
      nodeName: '设备部审批',
      status: 'cancelled',
      assigneeIds: ['u-lisi'],
      createdAt: '2026-12-11 09:00:00',
      completedAt: '2026-12-11 09:30:00',
    }),
    l4Task({
      id: 'wft-l4-08-dept-2',
      instanceId: 'wfi-l4-08',
      nodeId: L4_WORKFLOW_NODE.dept,
      nodeName: '部门负责人审批',
      status: 'completed',
      assigneeIds: ['u-wangwu'],
      approvedByIds: ['u-wangwu'],
      createdAt: '2026-12-11 09:30:00',
      completedAt: '2026-12-11 10:10:00',
    }),
    l4Task({
      id: 'wft-l4-08-equip-2',
      instanceId: 'wfi-l4-08',
      nodeId: L4_WORKFLOW_NODE.equip,
      nodeName: '设备部审批',
      status: 'completed',
      assigneeIds: ['u-lisi'],
      approvedByIds: ['u-lisi'],
      createdAt: '2026-12-11 10:10:00',
      completedAt: '2026-12-11 11:30:00',
    }),
    l4Task({
      id: 'wft-l4-09-dept',
      instanceId: 'wfi-l4-09',
      nodeId: L4_WORKFLOW_NODE.dept,
      nodeName: '部门负责人审批',
      status: 'cancelled',
      assigneeIds: ['u-sunqi'],
      createdAt: '2026-12-15 13:05:00',
      completedAt: '2026-12-15 13:35:00',
    }),
    l4Task({
      id: 'wft-l4-10-dept',
      instanceId: 'wfi-l4-10',
      nodeId: L4_WORKFLOW_NODE.dept,
      nodeName: '部门负责人审批',
      status: 'cancelled',
      assigneeIds: ['u-sunqi'],
      createdAt: '2026-12-16 14:05:00',
    }),
    l4Task({
      id: 'wft-l4-11-dept',
      instanceId: 'wfi-l4-11',
      nodeId: L4_WORKFLOW_NODE.dept,
      nodeName: '部门负责人审批',
      status: 'completed',
      assigneeIds: ['u-lisi2'],
      approvedByIds: ['u-lisi2'],
      createdAt: '2026-12-17 08:35:00',
      completedAt: '2026-12-17 09:00:00',
    }),
    l4Task({
      id: 'wft-l4-11-equip',
      instanceId: 'wfi-l4-11',
      nodeId: L4_WORKFLOW_NODE.equip,
      nodeName: '设备部审批',
      status: 'cancelled',
      assigneeIds: ['u-lisi'],
      createdAt: '2026-12-17 09:00:00',
      completedAt: '2026-12-17 09:15:00',
    }),
    l4Task({
      id: 'wft-l4-12-dept',
      instanceId: 'wfi-l4-12',
      nodeId: L4_WORKFLOW_NODE.dept,
      nodeName: '部门负责人审批',
      status: 'completed',
      assigneeIds: ['u-sunqi'],
      createdAt: '2026-12-18 08:35:00',
      completedAt: '2026-12-18 09:40:00',
    }),
    l4Task({
      id: 'wft-l4-12-term',
      instanceId: 'wfi-l4-12',
      nodeId: L4_WORKFLOW_NODE.terminateApproval,
      nodeName: '终止审批',
      status: 'pending',
      assigneeIds: ['u-zhaoliu'],
      createdAt: '2026-12-18 09:40:00',
    }),
  ];
}

interface L4ActionSeed {
  id: string;
  instanceId: string;
  recordId: string;
  taskId: string | null;
  nodeId: string;
  nodeName: string;
  action: WorkflowAction['action'];
  operatorId: string;
  comment: string;
  createdAt: string;
  targetNodeId?: string | null;
  targetNodeName?: string | null;
  transferToId?: string | null;
  ccUserIds?: string[];
  signatures?: WorkflowAction['signatures'];
  requestedOperation?: WorkflowAction['requestedOperation'];
}

function l4Action(seed: L4ActionSeed): WorkflowAction {
  return {
    id: seed.id,
    instanceId: seed.instanceId,
    recordId: seed.recordId,
    taskId: seed.taskId,
    nodeId: seed.nodeId,
    nodeName: seed.nodeName,
    action: seed.action,
    operatorId: seed.operatorId,
    comment: seed.comment,
    attachments: [],
    targetNodeId: seed.targetNodeId ?? null,
    targetNodeName: seed.targetNodeName ?? null,
    transferToId: seed.transferToId ?? null,
    ccUserIds: seed.ccUserIds ?? [],
    signatures: seed.signatures ?? [],
    ...(seed.requestedOperation
      ? { requestedOperation: seed.requestedOperation }
      : {}),
    createdAt: seed.createdAt,
  };
}

function l4WorkflowActions(): WorkflowAction[] {
  return [
    l4Action({
      id: 'wfa-l4-01-submit',
      instanceId: 'wfi-l4-01',
      recordId: '10028',
      taskId: null,
      nodeId: L4_WORKFLOW_NODE.start,
      nodeName: '申请阶段',
      action: 'submit',
      operatorId: 'u-zhangsan',
      comment: '',
      createdAt: '2026-12-15 09:25:00',
    }),
    l4Action({
      id: 'wfa-l4-02-submit',
      instanceId: 'wfi-l4-02',
      recordId: '10029',
      taskId: null,
      nodeId: L4_WORKFLOW_NODE.start,
      nodeName: '申请阶段',
      action: 'submit',
      operatorId: 'u-zhangsan',
      comment: '',
      createdAt: '2026-12-15 10:05:00',
    }),
    l4Action({
      id: 'wfa-l4-03-submit',
      instanceId: 'wfi-l4-03',
      recordId: '10030',
      taskId: null,
      nodeId: L4_WORKFLOW_NODE.start,
      nodeName: '申请阶段',
      action: 'submit',
      operatorId: 'u-wangwu',
      comment: '',
      createdAt: '2026-12-15 11:00:00',
    }),
    l4Action({
      id: 'wfa-l4-03-transfer',
      instanceId: 'wfi-l4-03',
      recordId: '10030',
      taskId: 'wft-l4-03-dept',
      nodeId: L4_WORKFLOW_NODE.dept,
      nodeName: '部门负责人审批',
      action: 'transfer',
      operatorId: 'u-wangwu',
      comment: '转办给安环部赵六',
      transferToId: 'u-zhaoliu',
      createdAt: '2026-12-15 11:10:00',
    }),
    l4Action({
      id: 'wfa-l4-04-submit',
      instanceId: 'wfi-l4-04',
      recordId: '10031',
      taskId: null,
      nodeId: L4_WORKFLOW_NODE.start,
      nodeName: '申请阶段',
      action: 'submit',
      operatorId: 'u-lisi2',
      comment: '',
      createdAt: '2026-12-10 08:35:00',
    }),
    l4Action({
      id: 'wfa-l4-04-dept-approve',
      instanceId: 'wfi-l4-04',
      recordId: '10031',
      taskId: 'wft-l4-04-dept',
      nodeId: L4_WORKFLOW_NODE.dept,
      nodeName: '部门负责人审批',
      action: 'approve',
      operatorId: 'u-lisi2',
      comment: '已核实检修方案，提交设备部审批',
      createdAt: '2026-12-10 09:10:00',
    }),
    l4Action({
      id: 'wfa-l4-05-submit',
      instanceId: 'wfi-l4-05',
      recordId: '10032',
      taskId: null,
      nodeId: L4_WORKFLOW_NODE.start,
      nodeName: '申请阶段',
      action: 'submit',
      operatorId: 'u-wangwu',
      comment: '',
      createdAt: '2026-12-16 14:05:00',
    }),
    l4Action({
      id: 'wfa-l4-05-dept-approve',
      instanceId: 'wfi-l4-05',
      recordId: '10032',
      taskId: 'wft-l4-05-dept',
      nodeId: L4_WORKFLOW_NODE.dept,
      nodeName: '部门负责人审批',
      action: 'approve',
      operatorId: 'u-wangwu',
      comment: '同意，提交设备部审批',
      createdAt: '2026-12-16 14:30:00',
    }),
    l4Action({
      id: 'wfa-l4-06-submit',
      instanceId: 'wfi-l4-06',
      recordId: '10033',
      taskId: null,
      nodeId: L4_WORKFLOW_NODE.start,
      nodeName: '申请阶段',
      action: 'submit',
      operatorId: 'u-zhangsan',
      comment: '',
      createdAt: '2026-12-14 08:35:00',
    }),
    l4Action({
      id: 'wfa-l4-06-dept-approve',
      instanceId: 'wfi-l4-06',
      recordId: '10033',
      taskId: 'wft-l4-06-dept',
      nodeId: L4_WORKFLOW_NODE.dept,
      nodeName: '部门负责人审批',
      action: 'approve',
      operatorId: 'u-sunqi',
      comment: '已核实检修方案，提交设备部审批',
      createdAt: '2026-12-14 09:10:00',
    }),
    l4Action({
      id: 'wfa-l4-06-equip-approve',
      instanceId: 'wfi-l4-06',
      recordId: '10033',
      taskId: 'wft-l4-06-equip',
      nodeId: L4_WORKFLOW_NODE.equip,
      nodeName: '设备部审批',
      action: 'approve',
      operatorId: 'u-lisi',
      comment: '同意实施检修，作业过程请落实监护、双人确认并做好能量隔离。',
      createdAt: '2026-12-14 10:05:00',
      signatures: [
        {
          userId: 'u-lisi',
          signerName: '李四',
          image: sampleSignatureImage(),
          signedAt: '2026-12-14 10:05:00',
          method: 'handwrite',
        },
      ],
    }),
    l4Action({
      id: 'wfa-l4-06-cc',
      instanceId: 'wfi-l4-06',
      recordId: '10033',
      taskId: null,
      nodeId: L4_WORKFLOW_NODE.cc,
      nodeName: '抄送安环部',
      action: 'cc',
      operatorId: 'u-lisi',
      comment: '',
      ccUserIds: ['u-zhaoliu'],
      createdAt: '2026-12-14 10:05:00',
    }),
    l4Action({
      id: 'wfa-l4-07-submit',
      instanceId: 'wfi-l4-07',
      recordId: '10034',
      taskId: null,
      nodeId: L4_WORKFLOW_NODE.start,
      nodeName: '申请阶段',
      action: 'submit',
      operatorId: 'u-lisi2',
      comment: '',
      createdAt: '2026-12-13 09:05:00',
    }),
    l4Action({
      id: 'wfa-l4-07-dept-approve',
      instanceId: 'wfi-l4-07',
      recordId: '10034',
      taskId: 'wft-l4-07-dept',
      nodeId: L4_WORKFLOW_NODE.dept,
      nodeName: '部门负责人审批',
      action: 'approve',
      operatorId: 'u-lisi2',
      comment: '同意。',
      createdAt: '2026-12-13 09:35:00',
    }),
    l4Action({
      id: 'wfa-l4-08-submit',
      instanceId: 'wfi-l4-08',
      recordId: '10035',
      taskId: null,
      nodeId: L4_WORKFLOW_NODE.start,
      nodeName: '申请阶段',
      action: 'submit',
      operatorId: 'u-wangwu',
      comment: '',
      createdAt: '2026-12-11 08:35:00',
    }),
    l4Action({
      id: 'wfa-l4-08-dept-approve-1',
      instanceId: 'wfi-l4-08',
      recordId: '10035',
      taskId: 'wft-l4-08-dept-1',
      nodeId: L4_WORKFLOW_NODE.dept,
      nodeName: '部门负责人审批',
      action: 'approve',
      operatorId: 'u-wangwu',
      comment: '同意，提交设备部审批',
      createdAt: '2026-12-11 09:00:00',
    }),
    l4Action({
      id: 'wfa-l4-08-equip-back',
      instanceId: 'wfi-l4-08',
      recordId: '10035',
      taskId: 'wft-l4-08-equip-1',
      nodeId: L4_WORKFLOW_NODE.equip,
      nodeName: '设备部审批',
      action: 'back',
      operatorId: 'u-lisi',
      comment: '检修内容不完整，请补充后重新提交',
      targetNodeId: L4_WORKFLOW_NODE.dept,
      targetNodeName: '部门负责人审批',
      createdAt: '2026-12-11 09:30:00',
    }),
    l4Action({
      id: 'wfa-l4-08-dept-approve-2',
      instanceId: 'wfi-l4-08',
      recordId: '10035',
      taskId: 'wft-l4-08-dept-2',
      nodeId: L4_WORKFLOW_NODE.dept,
      nodeName: '部门负责人审批',
      action: 'approve',
      operatorId: 'u-wangwu',
      comment: '已补充，重新提交设备部审批',
      createdAt: '2026-12-11 10:10:00',
    }),
    l4Action({
      id: 'wfa-l4-08-equip-approve-2',
      instanceId: 'wfi-l4-08',
      recordId: '10035',
      taskId: 'wft-l4-08-equip-2',
      nodeId: L4_WORKFLOW_NODE.equip,
      nodeName: '设备部审批',
      action: 'approve',
      operatorId: 'u-lisi',
      comment: '同意实施',
      createdAt: '2026-12-11 11:30:00',
      signatures: [
        {
          userId: 'u-lisi',
          signerName: '李四',
          image: sampleSignatureImage(),
          signedAt: '2026-12-11 11:30:00',
          method: 'handwrite',
        },
      ],
    }),
    l4Action({
      id: 'wfa-l4-08-cc',
      instanceId: 'wfi-l4-08',
      recordId: '10035',
      taskId: null,
      nodeId: L4_WORKFLOW_NODE.cc,
      nodeName: '抄送安环部',
      action: 'cc',
      operatorId: 'u-lisi',
      comment: '',
      ccUserIds: ['u-zhaoliu'],
      createdAt: '2026-12-11 11:30:00',
    }),
    l4Action({
      id: 'wfa-l4-09-submit',
      instanceId: 'wfi-l4-09',
      recordId: '10036',
      taskId: null,
      nodeId: L4_WORKFLOW_NODE.start,
      nodeName: '申请阶段',
      action: 'submit',
      operatorId: 'u-zhangsan',
      comment: '',
      createdAt: '2026-12-15 13:05:00',
    }),
    l4Action({
      id: 'wfa-l4-09-dept-back',
      instanceId: 'wfi-l4-09',
      recordId: '10036',
      taskId: 'wft-l4-09-dept',
      nodeId: L4_WORKFLOW_NODE.dept,
      nodeName: '部门负责人审批',
      action: 'back',
      operatorId: 'u-sunqi',
      comment: '检修内容不完整，请补充后重新提交',
      targetNodeId: L4_WORKFLOW_NODE.start,
      targetNodeName: '发起人',
      createdAt: '2026-12-15 13:35:00',
    }),
    l4Action({
      id: 'wfa-l4-10-submit',
      instanceId: 'wfi-l4-10',
      recordId: '10037',
      taskId: null,
      nodeId: L4_WORKFLOW_NODE.start,
      nodeName: '申请阶段',
      action: 'submit',
      operatorId: 'u-zhangsan',
      comment: '',
      createdAt: '2026-12-16 14:05:00',
    }),
    l4Action({
      id: 'wfa-l4-10-withdraw',
      instanceId: 'wfi-l4-10',
      recordId: '10037',
      taskId: null,
      nodeId: L4_WORKFLOW_NODE.start,
      nodeName: '申请阶段',
      action: 'withdraw',
      operatorId: 'u-zhangsan',
      comment: '计划调整，撤回申请',
      createdAt: '2026-12-16 14:20:00',
    }),
    l4Action({
      id: 'wfa-l4-11-submit',
      instanceId: 'wfi-l4-11',
      recordId: '10038',
      taskId: null,
      nodeId: L4_WORKFLOW_NODE.start,
      nodeName: '申请阶段',
      action: 'submit',
      operatorId: 'u-lisi2',
      comment: '',
      createdAt: '2026-12-17 08:35:00',
    }),
    l4Action({
      id: 'wfa-l4-11-dept-approve',
      instanceId: 'wfi-l4-11',
      recordId: '10038',
      taskId: 'wft-l4-11-dept',
      nodeId: L4_WORKFLOW_NODE.dept,
      nodeName: '部门负责人审批',
      action: 'approve',
      operatorId: 'u-lisi2',
      comment: '已核实检修方案，提交设备部审批',
      createdAt: '2026-12-17 09:00:00',
    }),
    l4Action({
      id: 'wfa-l4-11-equip-terminate',
      instanceId: 'wfi-l4-11',
      recordId: '10038',
      taskId: 'wft-l4-11-equip',
      nodeId: L4_WORKFLOW_NODE.equip,
      nodeName: '设备部审批',
      action: 'terminate',
      operatorId: 'u-lisi',
      comment: '检修条件不具备，终止流程',
      createdAt: '2026-12-17 09:15:00',
    }),
    l4Action({
      id: 'wfa-l4-12-submit',
      instanceId: 'wfi-l4-12',
      recordId: '10039',
      taskId: null,
      nodeId: L4_WORKFLOW_NODE.start,
      nodeName: '申请阶段',
      action: 'submit',
      operatorId: 'u-zhangsan',
      comment: '',
      createdAt: '2026-12-18 08:35:00',
    }),
    l4Action({
      id: 'wfa-l4-12-terminate-request',
      instanceId: 'wfi-l4-12',
      recordId: '10039',
      taskId: 'wft-l4-12-dept',
      nodeId: L4_WORKFLOW_NODE.dept,
      nodeName: '部门负责人审批',
      action: 'request',
      requestedOperation: 'terminate',
      operatorId: 'u-sunqi',
      comment: '设备不具备检修条件，申请终止',
      createdAt: '2026-12-18 09:40:00',
    }),
  ];
}

// ============================================================
// 组装
// ============================================================

export function createSeedState(): DemoState {
  const state: DemoState = {
    schemaVersion: 9,
    platform: {
      menus: [...webMenus(), ...appMenus()],
      icons: icons(),
      optionSources: optionSources(),
      businessData: businessData(),
      depts: depts(),
      users: users(),
      roles: roles(),
      posts: createSeedPosts(),
      signatureMethod: 'face',
      userSignatures: { 'u-lisi': sampleSignatureImage() },
    },
    ledgers: ledgers(),
    records: [...records(), ...l4Records()],
    detailRows: [],
    workflowInstances: l4WorkflowInstances(),
    workflowTasks: l4WorkflowTasks(),
    workflowActions: l4WorkflowActions(),
    serialCounters: {},
    sequences: { recordId: 10039, ledgerCode: 5, generic: 0 },
    demo: {
      currentUserId: 'u-zhangsan',
      latencyMs: [300, 600],
      faults: [],
    },
  };
  // v2.1：每个台账（含草稿与全部正式版本快照）都补齐五个常驻系统字段记录。
  for (const ledger of state.ledgers) {
    if (ledger.draft) {
      ledger.draft.form = ensureSystemFieldRecords(ledger.draft.form);
    }
    for (const version of ledger.versions) {
      version.snapshot.form = ensureSystemFieldRecords(version.snapshot.form);
    }
  }
  const hazard = state.ledgers.find((ledger) => ledger.id === L5_ID);
  const hazardSnapshot = hazard?.versions[0]?.snapshot;
  if (hazard && hazardSnapshot) {
    const built = buildHazardDemoRecords({
      state,
      ledger: hazard,
      snapshot: hazardSnapshot,
      startIndex: 0,
      count: 200,
      startSequence: state.sequences.recordId,
    });
    if (built) {
      state.records.push(...built.records);
      state.sequences.recordId = built.nextSequence;
    }
  }
  return state;
}
