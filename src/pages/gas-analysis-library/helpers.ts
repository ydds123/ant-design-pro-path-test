import {
  DEFAULT_DETECTION_UNITS,
  DEFAULT_TOXIC_SOURCE,
  GAS_TYPE_DOMAIN,
  GAS_TYPE_LABEL,
  TOXIC_LIMIT_META,
  UNIT_OPTIONS,
} from './constants';
import type {
  BoundRange,
  CombustibleConfig,
  DetectionUnitConfig,
  GasAnalysisItem,
  GasFilters,
  GasType,
  OxygenConfig,
  ToxicConfig,
} from './data.d';

/** 配置域的固定顺序：与「气体类型」多选器一致（可燃 → 有毒 → 氧气，富氧跟在氧气后面） */
export const GAS_TYPE_ORDER: GasType[] = ['combustible', 'toxic', 'oxygen'];

export const sortGasTypes = (types: readonly GasType[] = []): GasType[] =>
  GAS_TYPE_ORDER.filter((type) => types.includes(type));

export const createEmptyRange = (): BoundRange => ({ inclusive: true });

/** 合并边界：缺失的字段用默认值补齐，不改变已有取值 */
const mergeRange = (base?: BoundRange, patch?: BoundRange): BoundRange => ({
  value: patch?.value ?? base?.value,
  inclusive: patch?.inclusive ?? base?.inclusive ?? true,
});

/**
 * 兼容早期「富氧只存数字」的数据形态：数字按默认「包含边界」补齐成 BoundRange。
 */
const toRange = (value: unknown, fallback?: BoundRange): BoundRange => {
  if (value && typeof value === 'object') {
    return mergeRange(fallback, value as BoundRange);
  }
  if (typeof value === 'number') {
    return { value, inclusive: fallback?.inclusive ?? true };
  }
  return fallback ?? { inclusive: true };
};

/**
 * 兼容旧数据：富氧以前是独立的 `enriched` + `enrichedRange`，
 * 现在合并进氧气判断，取原富氧范围的上限作为「富氧环境下最大氧含量」。
 */
interface LegacyEnrichedFields {
  enriched?: boolean;
  enrichedRange?: { min?: BoundRange; max?: BoundRange; unit?: string };
}

const pickLegacyEnrichedMax = (
  gas: GasAnalysisItem & LegacyEnrichedFields,
): BoundRange | undefined => {
  const legacy = gas as GasAnalysisItem & LegacyEnrichedFields;
  if (!legacy.enriched || !legacy.enrichedRange) {
    return undefined;
  }
  return toRange(legacy.enrichedRange.max, undefined);
};

/** 空白表单：所有配置域都带一份默认值，勾选类型时不需要再从零补字段 */
export const createEmptyGas = (): GasAnalysisItem => ({
  id: '',
  name: '',
  casNo: '',
  types: [],
  combustible: {
    lel: createEmptyRange(),
    uel: createEmptyRange(),
  },
  oxygen: {
    min: createEmptyRange(),
    max: createEmptyRange(),
    enrichedMax: createEmptyRange(),
  },
  toxic: {
    source: DEFAULT_TOXIC_SOURCE,
    limits: {},
  },
  updatedAt: '',
});

/** 用默认值补齐一条已有记录，保证「是否包含」「单位」等分组字段不会缺键 */
export const withConfigDefaults = (
  gas?: GasAnalysisItem | null,
): GasAnalysisItem => {
  const base = createEmptyGas();
  if (!gas) {
    return base;
  }

  return {
    ...base,
    ...gas,
    types: sortGasTypes(gas.types ?? []),
    combustible: {
      lel: mergeRange(base.combustible?.lel, gas.combustible?.lel),
      uel: mergeRange(base.combustible?.uel, gas.combustible?.uel),
    },
    oxygen: {
      min: mergeRange(base.oxygen?.min, gas.oxygen?.min),
      max: mergeRange(base.oxygen?.max, gas.oxygen?.max),
      enrichedMax: gas.oxygen?.enrichedMax
        ? mergeRange(base.oxygen?.enrichedMax, gas.oxygen?.enrichedMax)
        : pickLegacyEnrichedMax(gas),
    },
    toxic: {
      source: gas.toxic?.source ?? DEFAULT_TOXIC_SOURCE,
      limits: { ...gas.toxic?.limits },
    },
  };
};

/**
 * 保存前归一化：未勾选的类型不写入配置域，富氧上限留空就不写入。
 * 编辑期允许先把参数填好再勾类型，保存时只保留真正生效的配置。
 */
export const normalizeGasForSave = (gas: GasAnalysisItem): GasAnalysisItem => {
  const types = sortGasTypes(gas.types ?? []);
  // 富氧上限选填：没有值就整个字段不写，避免落一份 { value: undefined }
  const enrichedMax = toNumberRange(gas.oxygen?.enrichedMax);
  const hasEnrichedMax = enrichedMax?.value !== undefined;
  return {
    id: gas.id ?? '',
    name: (gas.name ?? '').trim(),
    casNo: (gas.casNo ?? '').trim(),
    types,
    combustible: types.includes('combustible')
      ? {
          lel: toNumberRange(gas.combustible?.lel) ?? createEmptyRange(),
          uel: toNumberRange(gas.combustible?.uel) ?? createEmptyRange(),
        }
      : undefined,
    oxygen: types.includes('oxygen')
      ? {
          min: toNumberRange(gas.oxygen?.min) ?? createEmptyRange(),
          max: toNumberRange(gas.oxygen?.max) ?? createEmptyRange(),
          ...(hasEnrichedMax ? { enrichedMax } : {}),
        }
      : undefined,
    toxic: types.includes('toxic')
      ? {
          source: gas.toxic?.source ?? DEFAULT_TOXIC_SOURCE,
          limits: {
            mac: toNumber(gas.toxic?.limits?.mac),
            pcTwa: toNumber(gas.toxic?.limits?.pcTwa),
            pcStel: toNumber(gas.toxic?.limits?.pcStel),
          },
        }
      : undefined,
    updatedAt: gas.updatedAt,
  };
};

/** CAS 号格式：2-7 位数字 / 2 位数字 / 1 位校验位，如 7783-06-4 */
export const CAS_NO_PATTERN = /^\d{2,7}-\d{2}-\d$/;

export const isValidCasNo = (casNo?: string): boolean => {
  const normalized = casNo?.trim() ?? '';
  return Boolean(normalized) && CAS_NO_PATTERN.test(normalized);
};

/**
 * 判定区间的数学写法，左右两侧都是选填：
 * 4≤数值≤75 / 4≤数值 / 数值≤75；不包含边界时用 <；两侧都空时返回「—」。
 */
export const formatRangeExpression = (
  lower: BoundRange | undefined,
  upper: BoundRange | undefined,
  unit = '',
): string => {
  const lowerValue = lower?.value;
  const upperValue = upper?.value;
  const hasLower = lowerValue !== undefined && lowerValue !== null;
  const hasUpper = upperValue !== undefined && upperValue !== null;

  if (!hasLower && !hasUpper) {
    return '—';
  }

  const lowerSymbol = lower?.inclusive === false ? '<' : '≤';
  const upperSymbol = upper?.inclusive === false ? '<' : '≤';
  const expression = hasLower
    ? `${lowerValue}${lowerSymbol}数值${hasUpper ? `${upperSymbol}${upperValue}` : ''}`
    : `数值${upperSymbol}${upperValue}`;

  return unit ? `${expression} ${unit}` : expression;
};

export interface ParsedRangeExpression {
  min: BoundRange;
  max: BoundRange;
  unit: string;
}

/**
 * `formatRangeExpression` 的逆向解析，用于导入导出往返：
 * `4≤数值≤75 %VOL` / `4<数值` / `数值≤75 %VOL`；`—` 视为没配置。
 */
export const parseRangeExpression = (
  text: string | undefined,
): ParsedRangeExpression | null => {
  const trimmed = (text ?? '').trim();
  if (!trimmed || trimmed === '—') {
    return null;
  }
  const matched =
    /^(?:([\d.]+)\s*([≤<]))?\s*数值\s*(?:([≤<])\s*([\d.]+))?(?:\s+(.*))?$/.exec(
      trimmed,
    );
  if (!matched) {
    return null;
  }
  const [, lowerValue, lowerSymbol, upperSymbol, upperValue, unit] = matched;
  return {
    min: {
      value: lowerValue === undefined ? undefined : Number(lowerValue),
      inclusive: lowerSymbol !== '<',
    },
    max: {
      value: upperValue === undefined ? undefined : Number(upperValue),
      inclusive: upperSymbol !== '<',
    },
    unit: (unit ?? '').trim(),
  };
};

export interface ParsedToxicSummary {
  limits: ToxicConfig['limits'];
  unit: string;
}

/**
 * 解析列表里的有毒摘要，例如 `MAC 6.57 · PC-TWA 26 · PC-STEL 53 ppm`。
 * 没写单位时返回空串，由导入方回落到默认单位。
 */
export const parseToxicSummary = (
  text: string | undefined,
): ParsedToxicSummary | null => {
  const trimmed = (text ?? '').trim();
  if (!trimmed || trimmed === '—') {
    return null;
  }
  const limits: ToxicConfig['limits'] = {};
  TOXIC_LIMIT_META.forEach((meta) => {
    const matched = new RegExp(`${meta.label}\\s*[:：]?\\s*([\\d.]+)`).exec(
      trimmed,
    );
    if (matched) {
      limits[meta.key] = Number(matched[1]);
    }
  });
  if (Object.keys(limits).length === 0) {
    return null;
  }
  const unit =
    UNIT_OPTIONS.map((option) => option.value)
      .filter((value) => trimmed.endsWith(value))
      .sort((a, b) => b.length - a.length)[0] ?? '';
  return { limits, unit };
};

export interface GasSummaryLine {
  /** 来源配置域 */
  key: GasType;
  label: string;
  text: string;
}

const hasValue = (range?: BoundRange): boolean =>
  range?.value !== undefined && range?.value !== null;

/**
 * 氧气判断的完整写法：常规区间 + 可选的富氧说明。
 * `19.5≤数值≤21 %VOL（富氧环境 数值≤23.5 %VOL）`
 */
export const formatOxygenExpression = (
  config: OxygenConfig | undefined,
  unit: string,
): string => {
  const base = formatRangeExpression(config?.min, config?.max, unit);
  if (!hasValue(config?.enrichedMax)) {
    return base;
  }
  const note = formatRangeExpression(undefined, config?.enrichedMax, unit);
  return `${base}（富氧环境 ${note}）`;
};

/** `formatOxygenExpression` 的逆向解析，用于导入导出往返 */
export const parseOxygenExpression = (
  text: string | undefined,
): {
  min: BoundRange;
  max: BoundRange;
  enrichedMax?: BoundRange;
  unit: string;
} | null => {
  const trimmed = (text ?? '').trim();
  if (!trimmed || trimmed === '—') {
    return null;
  }
  const [rangePart, ...rest] = trimmed.split('（');
  const parsed = parseRangeExpression(rangePart);
  if (!parsed) {
    return null;
  }
  const notePart = rest
    .join('（')
    .replace(/）\s*$/, '')
    .replace(/^富氧环境\s*/, '');
  const enriched = notePart ? parseRangeExpression(notePart) : null;
  return {
    min: parsed.min,
    max: parsed.max,
    enrichedMax: enriched?.max,
    unit: parsed.unit,
  };
};

const formatNumber = (value?: number): string =>
  value === undefined || value === null ? '—' : String(value);

/**
 * 列表页的「判定依据」摘要：一个配置域一行，避免把 JSON 平铺到单元格。
 * 单位不在气体记录里，由「检测单位配置」按类型传入（不传则用默认配置）。
 */
export const buildGasSummary = (
  item: GasAnalysisItem,
  units: DetectionUnitConfig = DEFAULT_DETECTION_UNITS,
): GasSummaryLine[] => {
  const lines: GasSummaryLine[] = [];

  if (item.types.includes('combustible')) {
    const config = item.combustible;
    lines.push({
      key: 'combustible',
      label: GAS_TYPE_LABEL.combustible,
      text: config
        ? formatRangeExpression(config.lel, config.uel, units.combustible)
        : '未维护爆炸范围',
    });
  }

  if (item.types.includes('toxic')) {
    const config = item.toxic;
    const limitText = config
      ? TOXIC_LIMIT_META.filter(
          (meta) => config.limits?.[meta.key] !== undefined,
        )
          .map(
            (meta) => `${meta.label} ${formatNumber(config.limits[meta.key])}`,
          )
          .join(' · ')
      : '';
    lines.push({
      key: 'toxic',
      label: GAS_TYPE_LABEL.toxic,
      text: limitText
        ? `${limitText} ${units.toxic}`.trim()
        : '未维护职业接触限值',
    });
  }

  if (item.types.includes('oxygen')) {
    const config = item.oxygen;
    lines.push({
      key: 'oxygen',
      label: GAS_TYPE_LABEL.oxygen,
      text: config
        ? formatOxygenExpression(config, units.oxygen)
        : '未维护氧含量范围',
    });
  }

  return lines;
};

/** 已启用的配置域，用于 Tabs 数量与底部提示 */
export const summarizeEnabledDomains = (
  types: readonly GasType[] = [],
): string[] => sortGasTypes(types).map((type) => GAS_TYPE_DOMAIN[type]);

const isFilled = (value?: number): boolean =>
  value !== undefined && value !== null;

/**
 * 数值字段统一转成数字：浏览器里手输的值可能是字符串，
 * 直接落库会让 JSON 变成 "6.57"，比较大小也会退化成字符串比较。
 */
const toNumber = (value: unknown): number | undefined => {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
};

const toNumberRange = (range?: BoundRange): BoundRange | undefined =>
  range
    ? { value: toNumber(range.value), inclusive: range.inclusive !== false }
    : undefined;

/**
 * 区间校验：左右两侧都是选填，至少填一侧；两侧都填时需要满足小 < 大。
 */
const validateBoundPair = (
  lower: BoundRange | undefined,
  upper: BoundRange | undefined,
  lowerLabel: string,
  upperLabel: string,
): string | null => {
  const low = toNumber(lower?.value);
  const high = toNumber(upper?.value);
  const hasLow = isFilled(low);
  const hasHigh = isFilled(high);

  if (!hasLow && !hasHigh) {
    return `请至少填写${lowerLabel}或${upperLabel}`;
  }
  if (hasLow && hasHigh && (low as number) >= (high as number)) {
    return `${lowerLabel}必须小于${upperLabel}`;
  }
  return null;
};

export const validateCombustible = (
  config?: CombustibleConfig,
): string | null =>
  validateBoundPair(config?.lel, config?.uel, '爆炸下限', '爆炸上限');

/**
 * 氧气判断：常规区间（至少填一侧、下限 < 上限）+ 选填的富氧上限。
 * 富氧上限按条文（富氧环境下不应大于 23.5%）必须大于常规上限，否则这条规则没有意义。
 */
export const validateOxygen = (config?: OxygenConfig): string | null => {
  const pairIssue = validateBoundPair(
    config?.min,
    config?.max,
    '最小氧含量',
    '最大氧含量',
  );
  if (pairIssue) {
    return pairIssue;
  }
  const max = toNumber(config?.max?.value);
  const enrichedMax = toNumber(config?.enrichedMax?.value);
  if (enrichedMax !== undefined && max !== undefined && enrichedMax <= max) {
    return '富氧环境下最大氧含量应大于最大氧含量';
  }
  return null;
};

export const validateToxic = (config?: ToxicConfig): string | null => {
  const filled = TOXIC_LIMIT_META.some((meta) =>
    isFilled(config?.limits?.[meta.key]),
  );
  return filled ? null : '请至少填写一项职业接触限值（MAC / PC-TWA / PC-STEL）';
};

/** 编辑期整体校验，用于保存前的兜底检查与测试 */
export const collectConfigIssues = (gas: GasAnalysisItem): string[] => {
  const issues: string[] = [];
  if (!(gas.name ?? '').trim()) {
    issues.push('请填写气体名称');
  }
  const casNo = (gas.casNo ?? '').trim();
  if (!casNo) {
    issues.push('请填写 CAS 号');
  } else if (!CAS_NO_PATTERN.test(casNo)) {
    issues.push('CAS 号格式形如 7783-06-4');
  }
  if (gas.types.length === 0) {
    issues.push('请至少选择一种气体类型');
  }
  if (gas.types.includes('combustible')) {
    const issue = validateCombustible(gas.combustible);
    if (issue) issues.push(issue);
  }
  if (gas.types.includes('oxygen')) {
    const oxygenIssue = validateOxygen(gas.oxygen);
    if (oxygenIssue) issues.push(oxygenIssue);
  }
  if (gas.types.includes('toxic')) {
    const toxicIssue = validateToxic(gas.toxic);
    if (toxicIssue) issues.push(toxicIssue);
  }
  return issues;
};

export const filterGases = (
  items: readonly GasAnalysisItem[],
  filters: GasFilters,
): GasAnalysisItem[] => {
  const keyword = filters.keyword.trim().toLowerCase();

  return items.filter((item) => {
    const matchesKeyword =
      keyword.length === 0 ||
      item.name.toLowerCase().includes(keyword) ||
      (item.casNo ?? '').toLowerCase().includes(keyword);
    const matchesTypes =
      filters.types.length === 0 ||
      filters.types.some((type) => item.types.includes(type));
    return matchesKeyword && matchesTypes;
  });
};

export const upsertGas = (
  items: readonly GasAnalysisItem[],
  gas: GasAnalysisItem,
): GasAnalysisItem[] => {
  const exists = items.some((item) => item.id === gas.id);
  return exists
    ? items.map((item) => (item.id === gas.id ? gas : item))
    : [...items, gas];
};
