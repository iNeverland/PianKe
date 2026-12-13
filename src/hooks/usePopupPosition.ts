import { useLayoutEffect, type RefObject } from 'react';

/** 在当前滚动容器内展开，空间不足时向上打开，避免聚焦选项带动整个页面滚动。 */
export function usePopupPosition(open: boolean, ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const popup = ref.current;
    const anchor = popup?.parentElement;
    if (!open || !popup || !anchor) return;

    const container = anchor.closest<HTMLElement>('.modal-content, .editor-scroll, .main-content');
    function place() {
      if (!popup || !anchor) return;
      const bounds = container?.getBoundingClientRect();
      const rect = anchor.getBoundingClientRect();
      const right = (bounds?.left ?? 0) + (container?.clientWidth ?? window.innerWidth);
      const bottom = (bounds?.top ?? 0) + (container?.clientHeight ?? window.innerHeight);
      const below = bottom - rect.bottom - 14;
      const above = rect.top - (bounds?.top ?? 0) - 14;
      const flip = below < popup.scrollHeight && above > below;
      popup.classList.toggle('opens-up', flip);
      popup.style.setProperty('--popup-space', Math.max(0, flip ? above : below) + 'px');
      popup.style.left = Math.min(0, right - rect.left - popup.offsetWidth - 8) + 'px';
    }

    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [open, ref]);
}
