import { useState, useEffect } from 'react';
type Snapshot<T> = { key: string; data: T } | { key: string; error: unknown };

export function useCatalogRead<T>(scope: string, read: (signal: AbortSignal) => Promise<T>) {
  const [version, setVersion] = useState(0);
  const [snapshot, setSnapshot] = useState<Snapshot<T>>();
  const key = JSON.stringify([scope, version]);
  useEffect(() => {
    if (!scope) return;
    const controller = new AbortController();
    read(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setSnapshot({ key, data });
      },
      (error) => {
        if (!controller.signal.aborted) setSnapshot({ key, error });
      },
    );
    return () => controller.abort();
  }, [scope, key, read]);
  const current = snapshot?.key === key ? snapshot : undefined;
  return {
    data: current && 'data' in current ? current.data : undefined,
    error: current && 'error' in current ? current.error : undefined,
    retry: () => setVersion((v) => v + 1),
  };
}
