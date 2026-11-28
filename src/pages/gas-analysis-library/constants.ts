import type { DetectionUnitConfig, DetectionUnitKey, GasType } from './data.d';

export interface GasTypeOption {
  value: GasType;
  label: string;
  /** 选中后生成的配置域名称 */
  domain: string;
  description: string;
  color: string;
}

/** 气体类型：值是配置域的开关，label 只在类型区出现（顺序与需求稿一致：可燃、有毒、氧气） */
export const GAS_TYPE_OPTIONS: GasTypeOption[] = [
  {
    value: 'combustible',
    label: '可燃',
    domain: '可燃配置',
    description: '维护爆炸下限 / 上限',
    color: 'volcano',
  },
  {
    value: 'toxic',
    label: '有毒',
    domain: '有毒配置',
    description: '维护职业接触限值',
    color: 'magenta',
  },
  {
    value: 'oxygen',
    label: '氧气',
    domain: '氧气配置',
    description: '维护氧含量安全范围',
    color: 'cyan',
  },
];

export const GAS_TYPE_LABEL: Record<GasType, string> = {
  combustible: '可燃',
  oxygen: '氧气',
  toxic: '有毒',
};

/** 类型 → 配置域：用于「已启用配置域」提示与 Tabs 生成 */
export const GAS_TYPE_DOMAIN: Record<GasType, string> = {
  combustible: '可燃配置',
  oxygen: '氧气配置',
  toxic: '有毒配置',
};

export const GAS_TYPE_COLOR: Record<GasType, string> = {
  combustible: 'volcano',
  oxygen: 'cyan',
  toxic: 'magenta',
};

/**
 * 判断类型入口开关：当前三项全开。
 * 若某段时间要先藏起「氧气」，把 `oxygen` 加进 HIDDEN_GAS_TYPES 即可——
 * 隐藏只影响可选入口，已有数据里的氧气配置照常展示、编辑、导出与导入。
 */
export const HIDDEN_GAS_TYPES: GasType[] = [];

export const isGasTypeSelectable = (type: GasType): boolean =>
  !HIDDEN_GAS_TYPES.includes(type);

/** 可选的气体类型：气体类型多选器与列表筛选用同一份 */
export const SELECTABLE_GAS_TYPE_OPTIONS = GAS_TYPE_OPTIONS.filter((option) =>
  isGasTypeSelectable(option.value),
);

/**
 * 单位选项：全局只有一份，可燃 / 氧气 / 富氧 / 检测单位的下拉内容完全一致。
 */
export const UNIT_OPTIONS = [
  { value: '%VOL', label: '%VOL（体积分数）' },
  { value: '%LEL', label: '%LEL（爆炸下限百分比）' },
  { value: 'ppm', label: 'ppm（百万分之一）' },
  { value: 'mg/m³', label: 'mg/m³（毫克每立方米）' },
];

export const TOXIC_SOURCE_OPTIONS = [
  { value: 'detector', label: '气体检测仪显示值' },
  { value: 'lab', label: '实验室分析结果' },
  { value: 'manual', label: '人工录入值' },
];

export const TOXIC_SOURCE_LABEL: Record<string, string> = Object.fromEntries(
  TOXIC_SOURCE_OPTIONS.map((option) => [option.value, option.label]),
);

export const DEFAULT_TOXIC_SOURCE = 'detector';

/**
 * 检测单位配置：可燃 / 有毒 / 氧气各一个，全库共用，在列表页「检测单位配置」弹窗里维护。
 * 默认值按产品口径：可燃、有毒用 ppm，氧气用 %VOL。
 */
export const DEFAULT_DETECTION_UNITS: DetectionUnitConfig = {
  combustible: 'ppm',
  toxic: 'ppm',
  oxygen: '%VOL',
};

export interface DetectionUnitFieldMeta {
  key: DetectionUnitKey;
  /** 弹窗里的字段名 */
  label: string;
  tooltip: string;
}

/** 「检测单位配置」弹窗的三个字段，顺序与气体类型一致：可燃 → 有毒 → 氧气 */
export const DETECTION_UNIT_FIELDS: DetectionUnitFieldMeta[] = [
  {
    key: 'combustible',
    label: '可燃气体检测单位',
    tooltip: '可燃判断（爆炸上下限）与后续可燃检测读数使用的单位。',
  },
  {
    key: 'toxic',
    label: '有毒气体检测单位',
    tooltip: '有毒判断（职业接触限值）使用的单位，同气体的限值与读数共用。',
  },
  {
    key: 'oxygen',
    label: '氧含量检测单位',
    tooltip: '氧气判断（氧含量区间与富氧上限）使用的单位。',
  },
];

export type ToxicLimitKey = 'mac' | 'pcTwa' | 'pcStel';

export interface ToxicLimitMeta {
  key: ToxicLimitKey;
  /** 列表摘要里的简称 */
  label: string;
  /** 表单里的字段名：全称 + 简称 */
  fieldLabel: string;
  fullName: string;
  tooltip: string;
}

/** 职业接触限值只有固定三类，用列表式 Form 即可，不需要表格 CRUD */
export const TOXIC_LIMIT_META: ToxicLimitMeta[] = [
  {
    key: 'mac',
    label: 'MAC',
    fieldLabel: '最高容许浓度（MAC）',
    fullName: '最高容许浓度',
    tooltip: '一个工作日内任何时间均不应超过的有毒化学物质浓度。',
  },
  {
    key: 'pcTwa',
    label: 'PC-TWA',
    fieldLabel: '时间加权平均容许浓度（PC-TWA）',
    fullName: '时间加权平均容许浓度',
    tooltip:
      '以时间为权数规定的 8 小时工作日、40 小时工作周的平均容许接触浓度。',
  },
  {
    key: 'pcStel',
    label: 'PC-STEL',
    fieldLabel: '短时间接触容许浓度（PC-STEL）',
    fullName: '短时间接触容许浓度',
    tooltip: '在遵守 PC-TWA 的前提下，容许短时间（15 分钟）接触的浓度。',
  },
];
