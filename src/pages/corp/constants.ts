import type { DataNode } from 'antd/es/tree';

// ===================== Tree Data =====================

/** Device category tree for left-side navigation */
export const DEVICE_CATEGORY_TREE: DataNode[] = [
  {
    key: 'key_',
    title: '关键设备',
    selectable: false,
    children: [
      { key: 'key_反应器', title: '反应器（反应釜）' },
      { key: 'key_换热器', title: '换热器' },
      { key: 'key_塔类', title: '塔类设备' },
      { key: 'key_高危机泵', title: '高危机泵' },
      { key: 'key_压缩机', title: '压缩机' },
    ],
  },
  {
    key: 'te_',
    title: '特种设备',
    selectable: false,
    children: [
      { key: 'te_锅炉', title: '锅炉' },
      { key: 'te_起重机械', title: '起重机械' },
      { key: 'te_电梯', title: '电梯' },
      { key: 'te_场内机动车辆', title: '场（厂）内机动车辆' },
      { key: 'te_压力容器', title: '压力容器' },
    ],
  },
];

/** Safety device type tree */
export const SAFETY_DEVICE_TREE: DataNode[] = [
  { key: 'sd_安全阀', title: '安全阀' },
  { key: 'sd_爆破片', title: '爆破片' },
  { key: 'sd_安全仪表联锁', title: '安全仪表联锁' },
];

// ===================== Cascading Select Options =====================

/** First-level equipment category options */
export const DEVICE_CATEGORY_OPTIONS = [
  { label: '关键设备', value: '关键设备' },
  { label: '特种设备', value: '特种设备' },
  { label: '安全设备设施', value: '安全设备设施' },
] as const;

/** Unified category options (equipment + safety devices) */
export const UNIFIED_CATEGORY_OPTIONS = [
  { label: '全部', value: '' },
  { label: '关键设备', value: '关键设备' },
  { label: '特种设备', value: '特种设备' },
  { label: '安全设备设施', value: '安全设备设施' },
] as const;

/** Cascading dropdown options */
export const DEVICE_TYPE_OPTIONS: Record<
  string,
  { label: string; value: string }[]
> = {
  关键设备: [
    { label: '反应器（反应釜）', value: '反应器' },
    { label: '换热器', value: '换热器' },
    { label: '塔类设备', value: '塔类' },
    { label: '高危机泵', value: '高危机泵' },
    { label: '压缩机', value: '压缩机' },
  ],
  特种设备: [
    { label: '锅炉', value: '锅炉' },
    { label: '起重机械', value: '起重机械' },
    { label: '电梯', value: '电梯' },
    { label: '场（厂）内机动车辆', value: '场内机动车辆' },
    { label: '压力容器', value: '压力容器' },
  ],
  安全设备设施: [
    { label: '安全阀', value: '安全阀' },
    { label: '爆破片', value: '爆破片' },
    { label: '安全仪表联锁', value: '安全仪表联锁' },
  ],
};

/** Safety device type options */
export const SAFETY_DEVICE_TYPE_OPTIONS = [
  { label: '安全阀', value: '安全阀' },
  { label: '爆破片', value: '爆破片' },
  { label: '安全仪表联锁', value: '安全仪表联锁' },
] as const;

// ===================== Status Options =====================

/** Running state options */
export const RUNNING_STATE_OPTIONS = [
  { label: '停用', value: '1' },
  { label: '在用', value: '2' },
  { label: '维修中', value: '3' },
  { label: '报废', value: '4' },
] as const;

/** Running state display map */
export const RUNNING_STATE_MAP: Record<
  string,
  {
    label: string;
    color: string;
    status: 'default' | 'success' | 'processing' | 'error';
  }
> = {
  '1': { label: '停用', color: 'default', status: 'default' },
  '2': { label: '在用', color: 'green', status: 'success' },
  '3': { label: '维修中', color: 'blue', status: 'processing' },
  '4': { label: '报废', color: 'red', status: 'error' },
};

/** Inspection status options */
export const INSPECTION_STATUS_OPTIONS = [
  { label: '正常', value: '0' },
  { label: '异常', value: '1' },
] as const;

/** Inspection status display map */
export const INSPECTION_STATUS_MAP: Record<
  string,
  { label: string; color: string; status: 'success' | 'error' }
> = {
  '0': { label: '正常', color: 'green', status: 'success' },
  '1': { label: '异常', color: 'red', status: 'error' },
};

// ===================== Conditional Field Options =====================

/** Whether yes/no options */
export const YES_NO_OPTIONS = [
  { label: '是', value: '1' },
  { label: '否', value: '0' },
] as const;

/** Old equipment type options */
export const OLD_EQUIPMENT_TYPE_OPTIONS = [
  { label: 'Ⅰ类', value: '1' },
  { label: 'Ⅱ类', value: '2' },
  { label: 'Ⅲ类', value: '3' },
] as const;

/** Cycle unit options */
export const CYCLE_UNIT_OPTIONS = [
  { label: '年', value: '1' },
  { label: '月', value: '2' },
  { label: '日', value: '3' },
] as const;

/** Cycle unit display map */
export const CYCLE_UNIT_MAP: Record<string, string> = {
  '1': '年',
  '2': '月',
  '3': '日',
};

// ===================== Common Domain Options =====================

/** Hazardous chemicals common options */
export const HAZARDOUS_CHEMICAL_OPTIONS = [
  { label: '甲醇', value: '甲醇' },
  { label: '一氧化碳', value: '一氧化碳' },
  { label: '氢气', value: '氢气' },
  { label: '甲烷', value: '甲烷' },
  { label: '二甲醚', value: '二甲醚' },
  { label: '乙醇', value: '乙醇' },
  { label: '水', value: '水' },
  { label: '重质组分', value: '重质组分' },
] as const;

/** Common running departments in mock data */
export const DEPARTMENT_OPTIONS = [
  { label: '合成车间', value: '合成车间' },
  { label: '精馏车间', value: '精馏车间' },
  { label: '公用车间', value: '公用车间' },
  { label: '维修车间', value: '维修车间' },
  { label: '仓储部', value: '仓储部' },
  { label: '办公室', value: '办公室' },
  { label: '设备管理部', value: '设备管理部' },
  { label: '质检部', value: '质检部' },
] as const;

// ===================== Tree Key Prefixes =====================

export const TREE_KEY_PREFIX = {
  key: 'key_',
  special: 'te_',
  safety: 'sd_',
} as const;

// ===================== Reverse Lookup Helpers =====================

// ===================== Equipment Type-Specific Enums =====================

export const REACTOR_TYPE_OPTIONS = [
  { label: '管式', value: '管式' },
  { label: '釜式', value: '釜式' },
  { label: '塔式', value: '塔式' },
  { label: '固定床', value: '固定床' },
  { label: '流化床', value: '流化床' },
  { label: '其他', value: '其他' },
] as const;

export const OPERATION_MODE_OPTIONS = [
  { label: '连续式', value: '连续式' },
  { label: '间歇式', value: '间歇式' },
  { label: '半连续式', value: '半连续式' },
] as const;

export const HEAT_EXCHANGE_TYPE_OPTIONS = [
  { label: '管壳式', value: '管壳式' },
  { label: '板式', value: '板式' },
  { label: '螺旋板式', value: '螺旋板式' },
  { label: '板翅式', value: '板翅式' },
  { label: '其他', value: '其他' },
] as const;

export const HEAT_EXCHANGE_RUNNING_WAY_OPTIONS = [
  { label: '加热', value: '加热' },
  { label: '预热', value: '预热' },
  { label: '过热', value: '过热' },
  { label: '冷却', value: '冷却' },
  { label: '冷凝', value: '冷凝' },
  { label: '蒸发', value: '蒸发' },
  { label: '再沸', value: '再沸' },
  { label: '其他', value: '其他' },
] as const;

export const TOWER_TYPE_OPTIONS = [
  { label: '板式塔', value: '板式塔' },
  { label: '填料塔', value: '填料塔' },
] as const;

export const PRODUCTION_CELL_OPTIONS = [
  { label: '精馏', value: '精馏' },
  { label: '吸收', value: '吸收' },
  { label: '萃取', value: '萃取' },
  { label: '洗涤', value: '洗涤' },
  { label: '干燥', value: '干燥' },
  { label: '再生', value: '再生' },
  { label: '其他', value: '其他' },
] as const;

export const TOWER_PRESSURE_TYPE_OPTIONS = [
  { label: '减压塔', value: '减压塔' },
  { label: '常压塔', value: '常压塔' },
  { label: '加压塔', value: '加压塔' },
] as const;

export const LIQUID_LEVEL_UNIT_OPTIONS = [
  { label: 'm', value: 'm' },
  { label: 'mm', value: 'mm' },
  { label: '%', value: '%' },
] as const;

export const PUMP_TYPE_OPTIONS = [
  { label: '高温泵', value: '高温泵' },
  { label: '液态烃输送泵', value: '液态烃输送泵' },
  { label: 'C5输送泵', value: 'C5输送泵' },
  { label: '有毒介质输送泵', value: '有毒介质输送泵' },
] as const;

export const PUMP_SEALING_FORM_OPTIONS = [
  { label: '双端面机械密封', value: '双端面机械密封' },
  { label: '干气密封', value: '干气密封' },
  { label: '磁力驱动密封', value: '磁力驱动密封' },
  { label: '其他', value: '其他' },
] as const;

export const COMPRESSOR_TYPE_OPTIONS = [
  { label: '离心式', value: '离心式' },
  { label: '往复式', value: '往复式' },
  { label: '螺杆式', value: '螺杆式' },
  { label: '涡旋式', value: '涡旋式' },
] as const;

export const COMPRESSOR_SEALING_FORM_OPTIONS = [
  { label: '双端面机械密封', value: '双端面机械密封' },
  { label: '干气密封', value: '干气密封' },
  { label: '迷宫密封', value: '迷宫密封' },
  { label: '浮环密封', value: '浮环密封' },
  { label: '其他', value: '其他' },
] as const;

export const BOILER_SPEC_TYPE_OPTIONS = [
  { label: '电站锅炉', value: '电站锅炉' },
  { label: '工业锅炉', value: '工业锅炉' },
] as const;

export const MOTOR_VEHICLE_TYPE_OPTIONS = [
  { label: '内燃', value: '内燃' },
  { label: '电动', value: '电动' },
] as const;

export const CONTAINER_TYPE_OPTIONS = [
  { label: 'Ⅰ类', value: 'Ⅰ类' },
  { label: 'Ⅱ类', value: 'Ⅱ类' },
  { label: 'Ⅲ类', value: 'Ⅲ类' },
] as const;

export const SAFETY_VALVE_TYPE_OPTIONS = [
  { label: '弹簧式', value: '弹簧式' },
  { label: '重锤式', value: '重锤式' },
  { label: '脉冲式', value: '脉冲式' },
] as const;

export const PRESSURE_RATING_OPTIONS = [
  { label: '高压', value: '高压' },
  { label: '中压', value: '中压' },
  { label: '低压', value: '低压' },
] as const;

export const BURST_DISC_TYPE_OPTIONS = [
  { label: '正拱形', value: '正拱形' },
  { label: '反拱形', value: '反拱形' },
  { label: '平板型', value: '平板型' },
] as const;

/** 安全装置专用周期单位（只含年/月，无日） */
export const CYCLE_UNIT_SHORT_OPTIONS = [
  { label: '年', value: '1' },
  { label: '月', value: '2' },
] as const;

/** Device type labels for table display */
export const DEVICE_TYPE_LABEL_MAP: Record<string, string> = {
  反应器: '反应器（反应釜）',
  换热器: '换热器',
  塔类: '塔类设备',
  高危机泵: '高危机泵',
  压缩机: '压缩机',
  锅炉: '锅炉',
  起重机械: '起重机械',
  电梯: '电梯',
  场内机动车辆: '场（厂）内机动车辆',
  压力容器: '压力容器',
};
