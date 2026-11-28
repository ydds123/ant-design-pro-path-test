import { DEFAULT_DETECTION_UNITS, UNIT_OPTIONS } from './constants';
import type { DetectionUnitConfig, DetectionUnitKey } from './data.d';

/**
 * 检测单位配置的存取。
 *
 * 单位从「每条气体各存一份」改成「全库一份」，因此不适合再挂在 gas 记录里。
 * 原型阶段落在 localStorage（key 见下），接入后端时把它换成独立的配置接口即可，
 * 上层的读写函数与归一化逻辑不用动。
 */
export const DETECTION_UNITS_STORAGE_KEY =
  'gas-analysis-library:detection-units';

const UNIT_VALUES = UNIT_OPTIONS.map((option) => option.value);

/**
 * 逐字段兜底：字典外或缺失的值回落到默认单位，
 * 避免历史数据 / 手工改过的 localStorage 把界面写坏。
 */
export const normalizeDetectionUnits = (
  value: unknown,
): DetectionUnitConfig => {
  const source = (value ?? {}) as Partial<Record<DetectionUnitKey, unknown>>;
  const pick = (key: DetectionUnitKey): string => {
    const candidate = source[key];
    return typeof candidate === 'string' && UNIT_VALUES.includes(candidate)
      ? candidate
      : DEFAULT_DETECTION_UNITS[key];
  };
  return {
    combustible: pick('combustible'),
    toxic: pick('toxic'),
    oxygen: pick('oxygen'),
  };
};

export const readDetectionUnits = (): DetectionUnitConfig => {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_DETECTION_UNITS };
  }
  try {
    const raw = window.localStorage.getItem(DETECTION_UNITS_STORAGE_KEY);
    return raw
      ? normalizeDetectionUnits(JSON.parse(raw))
      : { ...DEFAULT_DETECTION_UNITS };
  } catch {
    return { ...DEFAULT_DETECTION_UNITS };
  }
};

export const writeDetectionUnits = (units: DetectionUnitConfig): void => {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(
      DETECTION_UNITS_STORAGE_KEY,
      JSON.stringify(normalizeDetectionUnits(units)),
    );
  } catch {
    // localStorage 不可用（隐私模式 / 配额）时静默降级为会话内生效
  }
};
