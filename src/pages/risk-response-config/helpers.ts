import type { RiskLevel, RiskResponseItem, StatusRing, TargetType } from './data';

export type ResponseFilter = 'all' | 'enabled' | 'disabled';

export interface FiltersState {
  keyword: string;
  modules: string[];
  targetTypes: TargetType[];
  statusRings: StatusRing[];
  responseFilter: ResponseFilter;
}

export const filterItems = (
  items: RiskResponseItem[],
  filters: FiltersState,
): RiskResponseItem[] => {
  const keyword = filters.keyword.trim();

  return items.filter((item) => {
    const matchesKeyword =
      keyword.length === 0 ||
      item.module.includes(keyword) ||
      item.itemName.includes(keyword) ||
      item.fullItemName.includes(keyword) ||
      item.note?.includes(keyword);

    const matchesModules =
      filters.modules.length === 0 || filters.modules.includes(item.module);

    const matchesTargetTypes =
      filters.targetTypes.length === 0 ||
      filters.targetTypes.some((targetType) => item.targetType.includes(targetType));

    const matchesStatusRings =
      filters.statusRings.length === 0 ||
      filters.statusRings.includes(item.statusRing);

    const matchesResponseFilter =
      filters.responseFilter === 'all' ||
      (filters.responseFilter === 'enabled' && item.enabled) ||
      (filters.responseFilter === 'disabled' && !item.enabled);

    return (
      matchesKeyword &&
      matchesModules &&
      matchesTargetTypes &&
      matchesStatusRings &&
      matchesResponseFilter
    );
  });
};

export const applyBatchEnabled = (
  items: RiskResponseItem[],
  ids: string[],
  enabled: boolean,
): RiskResponseItem[] => {
  const idSet = new Set(ids);

  return items.map((item) => {
    if (!idSet.has(item.id)) {
      return item;
    }

    const nextItem: RiskResponseItem = {
      ...item,
      enabled,
    };

    if (!enabled) {
      delete nextItem.riskLevel;
    }

    return nextItem;
  });
};

export const applyBatchRiskLevel = (
  items: RiskResponseItem[],
  ids: string[],
  riskLevel: RiskLevel,
): RiskResponseItem[] => {
  const idSet = new Set(ids);

  return items.map((item) => {
    if (!idSet.has(item.id)) {
      return item;
    }

    return {
      ...item,
      enabled: true,
      riskLevel,
    };
  });
};

export const updateSingleItem = (
  items: RiskResponseItem[],
  id: string,
  patch: Partial<RiskResponseItem>,
): RiskResponseItem[] => {
  return items.map((item) => {
    if (item.id !== id) {
      return item;
    }

    const nextItem: RiskResponseItem = {
      ...item,
      ...patch,
    };

    if (nextItem.enabled === false) {
      delete nextItem.riskLevel;
    }

    return nextItem;
  });
};