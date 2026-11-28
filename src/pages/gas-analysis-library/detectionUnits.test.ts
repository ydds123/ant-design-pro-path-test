import { DEFAULT_DETECTION_UNITS, UNIT_OPTIONS } from './constants';
import {
  DETECTION_UNITS_STORAGE_KEY,
  normalizeDetectionUnits,
  readDetectionUnits,
  writeDetectionUnits,
} from './detectionUnits';

describe('检测单位配置', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('默认值来自产品口径，且都落在全局单位字典里', () => {
    expect(DEFAULT_DETECTION_UNITS).toEqual({
      combustible: 'ppm',
      toxic: 'ppm',
      oxygen: '%VOL',
    });
    const values = UNIT_OPTIONS.map((option) => option.value);
    Object.values(DEFAULT_DETECTION_UNITS).forEach((unit) => {
      expect(values).toContain(unit);
    });
  });

  it('字典外的值与缺失字段回落到默认，合法值原样保留', () => {
    expect(normalizeDetectionUnits(undefined)).toEqual(DEFAULT_DETECTION_UNITS);
    expect(normalizeDetectionUnits('not-an-object')).toEqual(
      DEFAULT_DETECTION_UNITS,
    );
    expect(
      normalizeDetectionUnits({
        combustible: '%LEL',
        toxic: 'ppm²',
        oxygen: 3,
      }),
    ).toEqual({ combustible: '%LEL', toxic: 'ppm', oxygen: '%VOL' });
  });

  it('写进 localStorage 后能读回，坏数据回落默认', () => {
    writeDetectionUnits({
      combustible: '%VOL',
      toxic: 'mg/m³',
      oxygen: '%LEL',
    });
    expect(readDetectionUnits()).toEqual({
      combustible: '%VOL',
      toxic: 'mg/m³',
      oxygen: '%LEL',
    });

    window.localStorage.setItem(DETECTION_UNITS_STORAGE_KEY, '{坏的 JSON');
    expect(readDetectionUnits()).toEqual(DEFAULT_DETECTION_UNITS);
  });
});
