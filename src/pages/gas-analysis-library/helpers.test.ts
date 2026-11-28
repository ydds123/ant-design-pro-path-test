import { DEFAULT_DETECTION_UNITS, UNIT_OPTIONS } from './constants';
import type { GasAnalysisItem } from './data.d';
import {
  buildGasSummary,
  collectConfigIssues,
  createEmptyGas,
  filterGases,
  formatOxygenExpression,
  formatRangeExpression,
  isValidCasNo,
  normalizeGasForSave,
  parseOxygenExpression,
  parseRangeExpression,
  parseToxicSummary,
  sortGasTypes,
  summarizeEnabledDomains,
  upsertGas,
  withConfigDefaults,
} from './helpers';
import { seedGases } from './seed';

describe('gas-analysis-library helpers', () => {
  it('单位选项全局只有一份，可燃 / 有毒 / 氧气共用同一份下拉', () => {
    expect(UNIT_OPTIONS.map((option) => option.value)).toEqual([
      '%VOL',
      '%LEL',
      'ppm',
      'mg/m³',
    ]);
  });

  it('检测单位配置有默认值：可燃、有毒用 ppm，氧气用 %VOL', () => {
    expect(DEFAULT_DETECTION_UNITS).toEqual({
      combustible: 'ppm',
      toxic: 'ppm',
      oxygen: '%VOL',
    });
  });

  it('按固定顺序排列气体类型，避免 Tabs 顺序随勾选顺序漂移', () => {
    expect(sortGasTypes(['toxic', 'combustible'])).toEqual([
      'combustible',
      'toxic',
    ]);
    expect(sortGasTypes([])).toEqual([]);
  });

  it('已启用配置域由类型推导', () => {
    expect(summarizeEnabledDomains(['toxic', 'oxygen', 'combustible'])).toEqual(
      ['可燃配置', '有毒配置', '氧气配置'],
    );
    expect(summarizeEnabledDomains([])).toEqual([]);
  });

  it('空白表单已带好各配置域的「是否包含」，单位不再写进气体记录', () => {
    const empty = createEmptyGas();
    expect(empty.types).toEqual([]);
    expect(empty.combustible?.lel.inclusive).toBe(true);
    expect(empty.oxygen?.enrichedMax).toEqual({ inclusive: true });
    expect(empty.toxic?.source).toBe('detector');
    // 单位是全库配置，气体记录里不再有 unit 字段
    expect(empty.combustible).not.toHaveProperty('unit');
    expect(empty.oxygen).not.toHaveProperty('unit');
    expect(empty.toxic).not.toHaveProperty('unit');
  });

  it('已有记录缺失分组字段时用默认值补齐，并把旧的富氧范围迁移成富氧上限', () => {
    const partial = {
      id: 'gas-x',
      name: '测试气体',
      types: ['oxygen'],
      enriched: true,
      oxygen: { max: { value: 23.5 } },
      enrichedRange: { min: { value: 23.5 }, max: 30 },
    } as unknown as GasAnalysisItem;

    const filled = withConfigDefaults(partial);
    expect(filled.oxygen?.min.inclusive).toBe(true);
    expect(filled.oxygen?.max.value).toBe(23.5);
    expect(filled.oxygen?.max.inclusive).toBe(true);
    // 旧数据的富氧范围只取上限，落到氧气判断里
    expect(filled.oxygen?.enrichedMax).toEqual({
      value: 30,
      inclusive: true,
    });
  });

  it('保存时裁掉未启用类型的配置域', () => {
    const gas: GasAnalysisItem = {
      ...createEmptyGas(),
      id: 'gas-1',
      name: '  甲烷  ',
      casNo: ' 74-82-8 ',
      types: ['toxic', 'combustible'],
      combustible: {
        lel: { value: 5, inclusive: true },
        uel: { value: 15, inclusive: false },
      },
      oxygen: {
        min: { value: 19.5, inclusive: true },
        max: { value: 23.5, inclusive: true },
        enrichedMax: { value: 30, inclusive: true },
      },
    };

    const saved = normalizeGasForSave(gas);
    expect(saved.name).toBe('甲烷');
    expect(saved.casNo).toBe('74-82-8');
    expect(saved.types).toEqual(['combustible', 'toxic']);
    expect(saved.combustible).toBeDefined();
    expect(saved.toxic).toBeDefined();
    // 没勾氧气 → 氧气判断（含富氧上限）整体裁掉
    expect(saved.oxygen).toBeUndefined();
  });

  it('富氧上限是选填：留空就不写入', () => {
    const saved = normalizeGasForSave({
      ...createEmptyGas(),
      types: ['oxygen'],
      oxygen: {
        min: { value: 19.5, inclusive: true },
        max: { value: 21, inclusive: true },
        enrichedMax: { inclusive: true },
      },
    });
    expect(saved.oxygen?.enrichedMax).toBeUndefined();
  });

  it('数值字段落库统一转成数字，避免手输带出字符串', () => {
    const saved = normalizeGasForSave({
      ...createEmptyGas(),
      id: 'gas-string',
      name: '字符串输入',
      types: ['combustible', 'toxic', 'oxygen'],
      combustible: {
        lel: { value: '4' as unknown as number, inclusive: true },
        uel: { value: '75' as unknown as number, inclusive: false },
      },
      oxygen: {
        min: { value: '19.5' as unknown as number, inclusive: true },
        max: { value: '21' as unknown as number, inclusive: true },
        enrichedMax: { value: '23.5' as unknown as number, inclusive: true },
      },
      toxic: {
        source: 'detector',
        limits: { mac: '6.57' as unknown as number },
      },
    });

    expect(saved.combustible?.lel).toEqual({ value: 4, inclusive: true });
    expect(saved.combustible?.uel).toEqual({ value: 75, inclusive: false });
    expect(saved.oxygen?.enrichedMax).toEqual({
      value: 23.5,
      inclusive: true,
    });
    expect(saved.toxic?.limits.mac).toBe(6.57);
  });

  it('区间比较按数字算：字符串输入不会退化成字典序比较', () => {
    expect(
      collectConfigIssues({
        ...createEmptyGas(),
        name: '字符串区间',
        casNo: '74-82-8',
        types: ['combustible'],
        combustible: {
          lel: { value: '5' as unknown as number, inclusive: true },
          uel: { value: '10' as unknown as number, inclusive: true },
        },
      }),
    ).toEqual([]);
  });

  it('CAS 号必填且必须符合格式', () => {
    expect(isValidCasNo('')).toBe(false);
    expect(isValidCasNo(undefined)).toBe(false);
    expect(isValidCasNo('7783-06-4')).toBe(true);
    expect(isValidCasNo('7783064')).toBe(false);
  });

  it('判定区间按数学写法展示，两侧选填，是否包含决定 ≤ 还是 <', () => {
    const lower = (value: number, inclusive = true) => ({ value, inclusive });

    // 两侧都填
    expect(formatRangeExpression(lower(4), lower(75), '%VOL')).toBe(
      '4≤数值≤75 %VOL',
    );
    // 只有下限 / 只有上限
    expect(formatRangeExpression(lower(4), undefined, '%VOL')).toBe(
      '4≤数值 %VOL',
    );
    expect(formatRangeExpression(undefined, lower(75), '%VOL')).toBe(
      '数值≤75 %VOL',
    );
    // 是否包含只管等号：不勾选就是严格大于 / 小于
    expect(
      formatRangeExpression(lower(4, false), lower(75, false), '%VOL'),
    ).toBe('4<数值<75 %VOL');
    expect(formatRangeExpression(lower(4, false), lower(75), '%VOL')).toBe(
      '4<数值≤75 %VOL',
    );
    // 两侧都空
    expect(formatRangeExpression(undefined, undefined, '%VOL')).toBe('—');
  });

  it('判定区间能导出 → 导入往返', () => {
    const lower = (value: number, inclusive = true) => ({ value, inclusive });

    const text = formatRangeExpression(lower(4), lower(75, false), '%VOL');
    expect(text).toBe('4≤数值<75 %VOL');
    expect(parseRangeExpression(text)).toEqual({
      min: { value: 4, inclusive: true },
      max: { value: 75, inclusive: false },
      unit: '%VOL',
    });

    // 单边写法
    expect(parseRangeExpression('4≤数值 %VOL')).toEqual({
      min: { value: 4, inclusive: true },
      max: { value: undefined, inclusive: true },
      unit: '%VOL',
    });
    expect(parseRangeExpression('数值≤75 %VOL')?.min.value).toBeUndefined();

    // 空值与非法文本
    expect(parseRangeExpression('—')).toBeNull();
    expect(parseRangeExpression('')).toBeNull();
    expect(parseRangeExpression('随便写点什么')).toBeNull();
  });

  it('有毒摘要能反解出三类限值与单位', () => {
    expect(parseToxicSummary('MAC 6.57 · PC-TWA 26 · PC-STEL 53 ppm')).toEqual({
      limits: { mac: 6.57, pcTwa: 26, pcStel: 53 },
      unit: 'ppm',
    });
    expect(parseToxicSummary('PC-TWA 20 · PC-STEL 30 mg/m³')).toEqual({
      limits: { pcTwa: 20, pcStel: 30 },
      unit: 'mg/m³',
    });
    expect(parseToxicSummary('—')).toBeNull();
  });

  it('配置域校验覆盖必填与区间方向', () => {
    expect(
      collectConfigIssues({ ...createEmptyGas(), name: '', types: [] }),
    ).toEqual(['请填写气体名称', '请填写 CAS 号', '请至少选择一种气体类型']);

    const reversed = collectConfigIssues({
      ...createEmptyGas(),
      name: '甲烷',
      casNo: '74-82-8',
      types: ['combustible', 'oxygen', 'toxic'],
      combustible: {
        lel: { value: 15, inclusive: true },
        uel: { value: 5, inclusive: true },
      },
      oxygen: {
        min: { value: 23.5, inclusive: true },
        max: { value: 19.5, inclusive: true },
      },
      toxic: { source: 'detector', limits: {} },
    });
    expect(reversed).toEqual([
      '爆炸下限必须小于爆炸上限',
      '最小氧含量必须小于最大氧含量',
      '请至少填写一项职业接触限值（MAC / PC-TWA / PC-STEL）',
    ]);
  });

  it('富氧上限按条文约束：必须大于最大氧含量，留空则不校验', () => {
    const withEnriched = (max: number, enrichedMax?: number) =>
      collectConfigIssues({
        ...createEmptyGas(),
        name: '氧气',
        casNo: '7782-44-7',
        types: ['oxygen'],
        oxygen: {
          min: { value: 19.5, inclusive: true },
          max: { value: max, inclusive: true },
          enrichedMax:
            enrichedMax === undefined
              ? { inclusive: true }
              : { value: enrichedMax, inclusive: true },
        },
      });

    // 条文：19.5%~21% 正常，富氧环境下不应大于 23.5%
    expect(withEnriched(21, 23.5)).toEqual([]);
    expect(withEnriched(21)).toEqual([]);
    expect(withEnriched(21, 20)).toEqual([
      '富氧环境下最大氧含量应大于最大氧含量',
    ]);
  });

  it('列表摘要一个配置域一行，单位来自检测单位配置', () => {
    const lines = buildGasSummary(seedGases[2], DEFAULT_DETECTION_UNITS);
    // 富氧已并入氧气判断，同一行里带括号说明
    expect(lines.map((line) => line.key)).toEqual(['oxygen']);
    expect(lines[0].text).toBe('19.5≤数值≤21 %VOL（富氧环境 数值≤23.5 %VOL）');

    const toxicLines = buildGasSummary(seedGases[0], DEFAULT_DETECTION_UNITS);
    expect(toxicLines[0].text).toBe('MAC 6.57 · PC-TWA 26 · PC-STEL 53 ppm');

    // 可燃默认单位是 ppm；换一份配置后同一份数据换单位展示
    const combustibleLines = buildGasSummary(
      seedGases[1],
      DEFAULT_DETECTION_UNITS,
    );
    expect(combustibleLines[0].text).toBe('5≤数值≤15 ppm');
    expect(
      buildGasSummary(seedGases[1], {
        ...DEFAULT_DETECTION_UNITS,
        combustible: '%VOL',
      })[0].text,
    ).toBe('5≤数值≤15 %VOL');
  });

  it('氧气判断（含富氧说明）能导出 → 导入往返', () => {
    const text = formatOxygenExpression(
      {
        min: { value: 19.5, inclusive: true },
        max: { value: 21, inclusive: true },
        enrichedMax: { value: 23.5, inclusive: false },
      },
      '%VOL',
    );
    expect(text).toBe('19.5≤数值≤21 %VOL（富氧环境 数值<23.5 %VOL）');
    expect(parseOxygenExpression(text)).toEqual({
      min: { value: 19.5, inclusive: true },
      max: { value: 21, inclusive: true },
      enrichedMax: { value: 23.5, inclusive: false },
      unit: '%VOL',
    });

    // 没填富氧上限时只有常规区间
    const plain = formatOxygenExpression(
      {
        min: { value: 19.5, inclusive: true },
        max: { value: 21, inclusive: true },
      },
      '%VOL',
    );
    expect(plain).toBe('19.5≤数值≤21 %VOL');
    expect(parseOxygenExpression(plain)?.enrichedMax).toBeUndefined();
  });

  it('筛选支持名称、CAS 号与多选类型', () => {
    expect(filterGases(seedGases, { keyword: '硫化', types: [] })).toHaveLength(
      1,
    );
    expect(
      filterGases(seedGases, { keyword: '74-82', types: [] }),
    ).toHaveLength(1);
    expect(
      filterGases(seedGases, { keyword: '', types: ['oxygen'] }),
    ).toHaveLength(1);
    expect(
      filterGases(seedGases, { keyword: '', types: ['combustible'] }),
    ).toHaveLength(3);
    expect(filterGases(seedGases, { keyword: '', types: [] })).toHaveLength(
      seedGases.length,
    );
  });

  it('保存与删除在本地数据上一致生效', () => {
    const added = upsertGas(seedGases, {
      ...createEmptyGas(),
      id: 'gas-new',
      name: '氨',
    });
    expect(added).toHaveLength(seedGases.length + 1);

    const updated = upsertGas(added, {
      ...createEmptyGas(),
      id: 'gas-new',
      name: '氨气',
    });
    expect(updated).toHaveLength(seedGases.length + 1);
    expect(updated.find((item) => item.id === 'gas-new')?.name).toBe('氨气');
  });
});
