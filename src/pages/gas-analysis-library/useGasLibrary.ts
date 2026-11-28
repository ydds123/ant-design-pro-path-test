import { request } from '@umijs/max';
import { useCallback, useEffect, useState } from 'react';
import type { GasAnalysisItem } from './data.d';
import { isValidCasNo, upsertGas } from './helpers';
import { seedGases } from './seed';

const API_BASE = '/api/gas-library';

export interface UseGasLibraryResult {
  items: GasAnalysisItem[];
  loading: boolean;
  /** true 表示保存接口不可用，数据只存在于本地会话 */
  localOnly: boolean;
  saveGas: (gas: GasAnalysisItem, isNew: boolean) => Promise<void>;
  removeGas: (id: string) => Promise<void>;
  reload: () => Promise<void>;
}

/**
 * 气体分析库数据源。
 * 优先走 /api/gas-library（mock 落盘到 mock/data），接口不可用时退化为本地演示数据，
 * 保证原型在任何环境下都能完整体验「配置 → 保存 → 列表回显」。
 */
export function useGasLibrary(): UseGasLibraryResult {
  const [items, setItems] = useState<GasAnalysisItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [localOnly, setLocalOnly] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    try {
      const res = await request<{ success: boolean; data: GasAnalysisItem[] }>(
        API_BASE,
      );
      const data = Array.isArray(res?.data) ? res.data : [];
      setItems(data);
      setLocalOnly(false);
    } catch {
      setItems(seedGases);
      setLocalOnly(true);
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const saveGas = useCallback(
    async (gas: GasAnalysisItem, isNew: boolean) => {
      const normalizedGas = { ...gas, casNo: gas.casNo?.trim() ?? '' };
      if (!isValidCasNo(normalizedGas.casNo)) {
        throw new Error('CAS 号必填且格式形如 7783-06-4');
      }
      if (localOnly) {
        setItems((prev) => upsertGas(prev, normalizedGas));
        return;
      }
      if (isNew) {
        await request(API_BASE, { method: 'POST', data: normalizedGas });
      } else {
        await request(`${API_BASE}/${gas.id}`, {
          method: 'PUT',
          data: normalizedGas,
        });
      }
      await load(true);
    },
    [load, localOnly],
  );

  const removeGas = useCallback(
    async (id: string) => {
      if (localOnly) {
        setItems((prev) => prev.filter((item) => item.id !== id));
        return;
      }
      await request(`${API_BASE}/${id}`, { method: 'DELETE' });
      await load(true);
    },
    [load, localOnly],
  );

  const reload = useCallback(async () => {
    await load();
  }, [load]);

  return { items, loading, localOnly, saveGas, removeGas, reload };
}
