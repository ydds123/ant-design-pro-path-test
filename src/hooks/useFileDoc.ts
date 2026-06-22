import { request } from '@umijs/max';
import { useCallback, useEffect, useState } from 'react';

interface UseFileDocResult<T> {
  data: T | null;
  loading: boolean;
  save: (doc: T) => Promise<void>;
  refresh: () => Promise<void>;
}

export function useFileDoc<T>(apiBase: string): UseFileDocResult<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await request<{ success: boolean; data: T }>(apiBase);
      setData(res.data);
    } finally {
      setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const save = useCallback(
    async (doc: T) => {
      await request(apiBase, { method: 'PUT', data: doc });
      setData(doc);
    },
    [apiBase],
  );

  return { data, loading, save, refresh };
}
