import { useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';

export interface ContextMenuItem {
  label: string;
  onClick: () => void;
  danger?: boolean;
}

interface ContextMenuProps {
  items: ContextMenuItem[];
  position: { x: number; y: number };
  onClose: () => void;
}

export default function ContextMenu({ items, position, onClose }: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(document.activeElement instanceof HTMLElement ? document.activeElement : null);

  /** 关闭时把焦点还给触发元素（WCAG 2.4.3 焦点顺序） */
  const closeAndRestoreFocus = useCallback(() => {
    onClose();
    const target = returnFocusRef.current;
    if (target && document.contains(target)) target.focus();
  }, [onClose]);

  // 首帧前按未缩放的尺寸定位，避免在窗口边缘先闪到外面再跳回来。
  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    const place = () => {
      menu.style.left = Math.max(8, Math.min(position.x, window.innerWidth - menu.offsetWidth - 8)) + 'px';
      menu.style.top = Math.max(8, Math.min(position.y, window.innerHeight - menu.offsetHeight - 8)) + 'px';
    };
    place();
    menu.querySelector<HTMLButtonElement>('.context-menu-item')?.focus({ preventScroll: true });
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [position.x, position.y]);

  useEffect(() => {
    const handleClickOutside = (e: Event) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAndRestoreFocus();
    };
    /** ↑↓ / Home / End 在菜单项之间移动焦点（ARIA APG menu 模式） */
    const handleArrowKeys = (e: KeyboardEvent) => {
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
      const nodes = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('.context-menu-item') ?? []);
      if (!nodes.length) return;
      e.preventDefault();
      const current = nodes.indexOf(document.activeElement as HTMLButtonElement);
      const next = e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? nodes.length - 1
          : e.key === 'ArrowDown'
            ? (current + 1 + nodes.length) % nodes.length
            : (current - 1 + nodes.length) % nodes.length;
      nodes[next]?.focus();
    };

    document.addEventListener('pointerdown', handleClickOutside);
    document.addEventListener('focusin', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    document.addEventListener('keydown', handleArrowKeys);

    return () => {
      document.removeEventListener('pointerdown', handleClickOutside);
      document.removeEventListener('focusin', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
      document.removeEventListener('keydown', handleArrowKeys);
    };
  }, [onClose, closeAndRestoreFocus]);

  const menu = (
    <div
      ref={menuRef}
      className="context-menu"
      role="menu"
      aria-label="影片操作"
      style={{
        position: 'fixed',
        left: position.x,
        top: position.y,
        zIndex: 2000,
      }}
    >
      {items.map((item, i) => (
        <button
          key={i}
          type="button"
          role="menuitem"
          className={`context-menu-item${item.danger ? ' danger' : ''}`}
          onClick={() => {
            item.onClick();
            closeAndRestoreFocus();
          }}
        >
          <span className="control-text">{item.label}</span>
        </button>
      ))}
    </div>
  );

  return createPortal(menu, document.body);
}
