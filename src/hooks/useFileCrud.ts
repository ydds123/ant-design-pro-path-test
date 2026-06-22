import { request } from '@umijs/max';
import { useCallback, useEffect, useState } from 'react';

interface UseFileCrudResult<T> {
  data: T[];
  loading: boolean;
  save: (item: T) => Promise<void>;
  remove: (id: string) => Promise<void>;
  refresh: () => Promise<void>;
}

export function useFileCrud<T>(
  apiBase: string,
  idAccessor: (item: T) => string,
): UseFileCrudResult<T> {
  const [data, setData] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await request<{ success: boolean; data: T[] }>(apiBase);
      setData(res.data || []);
    } finally {
      setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const save = useCallback(
    async (item: T) => {
      const id = idAccessor(item);
      const exists = data.some((d) => idAccessor(d) === id);
      if (exists) {
        await request(`${apiBase}/${id}`, { method: 'PUT', data: item });
      } else {
        await request(apiBase, { method: 'POST', data: item });
      }
      await refresh();
    },
    [apiBase, data, idAccessor, refresh],
  );

  const remove = useCallback(
    async (id: string) => {
      await request(`${apiBase}/${id}`, { method: 'DELETE' });
      await refresh();
    },
    [apiBase, refresh],
  );

  return { data, loading, save, remove, refresh };
}
