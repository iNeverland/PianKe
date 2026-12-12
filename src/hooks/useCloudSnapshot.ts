import { useCallback, useEffect, useRef, useState } from 'react';

/** 先展示已有快照，再同步云端。页面卸载或重新加载后丢弃旧请求的结果。 */
export function useCloudSnapshot<T>(read: (refresh?: boolean) => Promise<T>) {
  const [data, setData] = useState<T>();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const generation = useRef(0);

  const reload = useCallback(async () => {
    const request = ++generation.current;
    const isCurrent = () => request === generation.current;
    setLoading(true);
    setLoadError(false);
    try {
      const snapshot = await read();
      if (isCurrent()) setData(snapshot);
    } catch (error) {
      if (isCurrent()) {
        console.error(error);
        setLoadError(true);
      }
    } finally {
      if (isCurrent()) setLoading(false);
    }
    if (!isCurrent()) return;
    try {
      const fresh = await read(true);
      if (isCurrent()) {
        setData(fresh);
        setLoadError(false);
      }
    } catch { /* 离线时保留当前数据和首次加载的结果。 */ }
  }, [read]);

  useEffect(() => {
    void reload();
    return () => { generation.current++; };
  }, [reload]);

  return { data, loading, loadError, reload };
}
