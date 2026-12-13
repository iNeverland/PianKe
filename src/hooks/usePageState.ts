import { createContext, useContext, useLayoutEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';

export type PageMemory = Map<string, Map<string, unknown>>;
export const PageContext = createContext<PageMemory | null>(null);

// 仅保留本次登录的浏览状态。每条历史记录独立恢复，避免其他页面继承筛选条件。
export function usePageState<T>(name: string, initial: T) {
  const memory = useContext(PageContext)!;
  const { key } = useLocation();
  const [value, setValue] = useState<T>(() => (memory.get(key)?.get(name) as T | undefined) ?? initial);
  useLayoutEffect(() => {
    const entry = memory.get(key) ?? new Map();
    entry.set(name, value);
    memory.set(key, entry);
  }, [memory, key, name, value]);
  return [value, setValue] as const;
}
