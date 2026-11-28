import { useCallback, useState } from 'react';
import type { DetectionUnitConfig } from './data.d';
import {
  normalizeDetectionUnits,
  readDetectionUnits,
  writeDetectionUnits,
} from './detectionUnits';

export interface UseDetectionUnitsResult {
  units: DetectionUnitConfig;
  saveUnits: (units: DetectionUnitConfig) => void;
}

/**
 * 检测单位配置数据源：可燃 / 有毒 / 氧气各一个单位，全库共用。
 * 保存后写回 localStorage，并让所有引用这份配置的界面（列表摘要、编辑弹窗、导出）立即生效。
 */
export function useDetectionUnits(): UseDetectionUnitsResult {
  const [units, setUnits] = useState<DetectionUnitConfig>(readDetectionUnits);

  const saveUnits = useCallback((next: DetectionUnitConfig) => {
    const normalized = normalizeDetectionUnits(next);
    setUnits(normalized);
    writeDetectionUnits(normalized);
  }, []);

  return { units, saveUnits };
}
