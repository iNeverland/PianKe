import { useLayoutEffect, useState, type RefObject } from 'react';

/** 退出时等浮层自身的过渡结束再卸载。快速重开会取消旧的卸载任务。 */
export function usePresence(open: boolean, ref: RefObject<HTMLElement | null>) {
  const [mounted, setMounted] = useState(open);

  useLayoutEffect(() => {
    if (open) {
      setMounted(true);
      return;
    }
    if (!mounted) return;

    const transitions = ref.current?.getAnimations().filter(a => a instanceof CSSTransition) ?? [];
    if (!transitions.length) {
      setMounted(false);
      return;
    }
    let cancelled = false;
    Promise.allSettled(transitions.map(a => a.finished)).then(() => {
      if (!cancelled) setMounted(false);
    });
    return () => { cancelled = true; };
  }, [open, mounted, ref]);

  return open || mounted;
}
