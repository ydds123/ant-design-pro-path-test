import type {
  BusinessSourceType,
  ConfigSnapshot,
  DemoState,
  Dept,
  FieldConfig,
  IconOption,
  LedgerFunction,
  LedgerRecord,
  ListColumn,
  OptionItem,
  OptionSource,
  PlatformMenu,
  PublishedVersion,
  Role,
  User,
} from './types';

// ============================================================
// 固定标识
// ============================================================

const L1_ID = 'L1';
const L2_ID = 'L2';
const L3_ID = 'L3';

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
// 组织与角色
// ============================================================

function depts(): Dept[] {
  return [
    {
      id: 'd-root',
      name: '示例化工有限公司',
      parentId: null,
      order: 10,
      enabled: true,
    },
    {
      id: 'd-equip',
      name: '设备部',
      parentId: 'd-root',
      order: 10,
      enabled: true,
    },
    {
      id: 'd-prod',
      name: '生产部',
      parentId: 'd-root',
      order: 20,
      enabled: true,
    },
    {
      id: 'd-power',
      name: '动力车间',
      parentId: 'd-prod',
      order: 10,
      enabled: true,
    },
    {
      id: 'd-safe',
      name: '安环部',
      parentId: 'd-root',
      order: 30,
      enabled: true,
    },
    {
      id: 'd-it',
      name: '信息部',
      parentId: 'd-root',
      order: 40,
      enabled: true,
    },
  ];
}

function users(): User[] {
  return [
    {
      id: 'u-zhangsan',
      name: '张三',
      deptId: 'd-it',
      roleIds: ['r-config'],
      enabled: true,
    },
    {
      id: 'u-lisi',
      name: '李四',
      deptId: 'd-equip',
      roleIds: ['r-biz-all'],
      enabled: true,
    },
    {
      id: 'u-lisi2',
      name: '李四',
      deptId: 'd-prod',
      roleIds: ['r-biz-all'],
      enabled: true,
    },
    {
      id: 'u-wangwu',
      name: '王五',
      deptId: 'd-power',
      roleIds: ['r-biz-dept'],
      enabled: true,
    },
    {
      id: 'u-zhaoliu',
      name: '赵六',
      deptId: 'd-safe',
      roleIds: ['r-admin'],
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
];

function roles(): Role[] {
  const allBusinessMenus = [
    'w-permit',
    'w-monitor',
    'w-inspect-task',
    'w-inspect-ledger',
    'w-hazard-plan',
    'w-health-factor',
    'a-permit-mgr',
    'a-inspect-task',
    'a-inspect-ledger',
    'a-hazard-plan',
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
      ],
      buttonPermKeys: ['ledger:LDG0001:view', 'ledger:LDG0001:app:view'],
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
      logic: 'normal',
      refFieldId: null,
      defaultValue: null,
    },
    [FIELD.updateTime]: {
      id: FIELD.updateTime,
      type: 'system',
      name: '最近更新时间',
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
        maxDepth: 'unlimited',
        duplicateRule: 'allow',
        countScope: 'self',
        showTree: true,
        showCount: true,
      },
    },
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
          logic: 'normal',
          refFieldId: null,
          defaultValue: null,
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
                  sourceRef: {
                    kind: 'field',
                    fieldId: L3_FIELD.registrar,
                  },
                },
                {
                  targetFieldId: L3_FIELD.rectifyDate,
                  sourceRef: {
                    kind: 'field',
                    fieldId: L3_FIELD.registerDate,
                  },
                },
              ],
            },
          ],
          logicRules: [],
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
          logic: 'after',
          refFieldId: L3_FIELD.registerDate,
          defaultValue: null,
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
  };
}

function ledgers(): LedgerFunction[] {
  return [
    {
      id: L1_ID,
      code: 'LDG0001',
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
// 组装
// ============================================================

export function createSeedState(): DemoState {
  return {
    schemaVersion: 2,
    platform: {
      menus: [...webMenus(), ...appMenus()],
      icons: icons(),
      optionSources: optionSources(),
      businessData: businessData(),
      depts: depts(),
      users: users(),
      roles: roles(),
    },
    ledgers: ledgers(),
    records: records(),
    detailRows: [],
    serialCounters: {},
    sequences: { recordId: 10025, ledgerCode: 3, generic: 0 },
    demo: {
      currentUserId: 'u-zhangsan',
      latencyMs: [300, 600],
      faults: [],
    },
  };
}
