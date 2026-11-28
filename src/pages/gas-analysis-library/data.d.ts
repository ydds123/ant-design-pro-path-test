// ═══════════════════════════════════════════════════════════════
// Pure Type Definitions — 禁止运行时值
// ═══════════════════════════════════════════════════════════════

/**
 * 气体类型：决定后续显示哪些风险参数配置域。
 */
export type GasType = 'combustible' | 'oxygen' | 'toxic';

/**
 * 检测单位配置的键：按气体类型各一份，全库共用。
 * 单位不再随单条气体维护，见 `DetectionUnitConfig`。
 */
export type DetectionUnitKey = 'combustible' | 'toxic' | 'oxygen';

/**
 * 检测单位配置：可燃 / 有毒 / 氧气各一个单位，在列表页「检测单位配置」弹窗里维护。
 * 所有气体的判定区间预览、列表摘要与导入导出都读取这一份，避免同一气体各写一套单位。
 */
export interface DetectionUnitConfig {
  combustible: string;
  toxic: string;
  oxygen: string;
}

/**
 * 区间边界：数值与「是否包含边界」成组出现。
 * inclusive=true 表示等于边界值也算合格（≥ / ≤），false 表示严格（> / <）。
 */
export interface BoundRange {
  value?: number;
  inclusive: boolean;
}

/** 可燃配置：维护爆炸范围；单位来自全库「检测单位配置」，不随单条气体维护 */
export interface CombustibleConfig {
  lel: BoundRange;
  uel: BoundRange;
}

/**
 * 氧气配置：维护氧含量安全范围。
 * 富氧不是独立判断，而是氧气判断里的第二个上限：实测值超过「最大氧含量」即为富氧环境，
 * 此时按 `enrichedMax` 判定（条文：富氧环境下不应大于 23.5%）。
 * 单位来自全库「检测单位配置」。
 */
export interface OxygenConfig {
  min: BoundRange;
  max: BoundRange;
  /** 富氧环境下的上限，选填；不填则不做富氧判定 */
  enrichedMax?: BoundRange;
}

/** 有毒配置：检测信息 + 职业接触限值；单位来自全库「检测单位配置」 */
export interface ToxicConfig {
  /** 判定取数来源：系统读取哪个检测结果参与判定 */
  source: string;
  limits: {
    /** 最高容许浓度 */
    mac?: number;
    /** 时间加权平均容许浓度 */
    pcTwa?: number;
    /** 短时间接触容许浓度 */
    pcStel?: number;
  };
}

/** 一条气体分析库记录 */
export interface GasAnalysisItem {
  id: string;
  /** 气体名称 */
  name: string;
  /** CAS 号 */
  casNo: string;
  /** 气体类型（多选，驱动配置域） */
  types: GasType[];
  combustible?: CombustibleConfig;
  oxygen?: OxygenConfig;
  toxic?: ToxicConfig;
  updatedAt?: string;
}

/** 列表筛选条件 */
export interface GasFilters {
  keyword: string;
  types: GasType[];
}
