import { useCallback, useEffect, useRef, useState } from 'react';
import type { ServiceError } from '../engine/serviceContract';

export interface ServiceRequestState<T> {
  data: T | undefined;
  loading: boolean;
  error: ServiceError | undefined;
  reload: () => void;
}

/**
 * 页面通用读取 hook：统一加载中 / 成功 / 失败三态。
 * - deps 变化或调用 reload 时重新请求；
 * - 请求失败时保留上一次成功的 data；
 * - 组件卸载或新请求发出后，丢弃旧请求的结果（防竞态）。
 */
export function useServiceRequest<T>(
  fn: () => Promise<T>,
  deps: unknown[],
): ServiceRequestState<T> {
  const [data, setData] = useState<T>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ServiceError>();
  const [tick, setTick] = useState(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const requestRef = useRef(0);

  useEffect(() => {
    requestRef.current += 1;
    const requestId = requestRef.current;
    setLoading(true);
    setError(undefined);
    fnRef.current().then(
      (result) => {
        if (requestRef.current !== requestId) {
          return;
        }
        setData(result);
        setLoading(false);
      },
      (failure: ServiceError) => {
        if (requestRef.current !== requestId) {
          return;
        }
        setError(failure);
        setLoading(false);
      },
    );
    return () => {
      requestRef.current += 1;
    };
  }, [...deps, tick]);

  const reload = useCallback(() => {
    setTick((value) => value + 1);
  }, []);

  return { data, loading, error, reload };
}
