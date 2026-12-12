import { useState, useRef, useLayoutEffect, useId } from 'react';
import { usePresence } from '@/hooks/usePresence';
import { usePopupPosition } from '@/hooks/usePopupPosition';
import AppIcon from './AppIcon';

interface CustomSelectProps {
  ariaLabel: string;
  value: string;
  onChange: (value: string) => void;
  options: { label: string; value: string }[];
  className?: string;
}

export default function CustomSelect({ ariaLabel, value, onChange, options, className = '' }: CustomSelectProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const visible = usePresence(open, menuRef);
  usePopupPosition(open, menuRef);
  const menuId = useId();

  useLayoutEffect(() => {
    if (!open) return;
    const selected = ref.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]');
    const target = selected ?? menuRef.current?.querySelector<HTMLButtonElement>('[role="option"]');
    target?.focus({ preventScroll: true });
    const menu = menuRef.current;
    if (menu && target) menu.scrollTop = Math.max(0, target.offsetTop - (menu.clientHeight - target.offsetHeight) / 2);
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', handleClick);
    return () => document.removeEventListener('pointerdown', handleClick);
  }, [open]);

  const selectedLabel = options.find((o) => o.value === value)?.label || value;
  // 无值时不显示内容：供 CSS 用浅灰线条表示空态（见 index.css「空态浅灰」段落）
  const isEmpty = !selectedLabel;

  function closeMenu() {
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>): void {
    if (open && event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeMenu();
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    if (!open) {
      setOpen(true);
      return;
    }
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="option"]'));
    const index = items.findIndex(item => item === document.activeElement);
    const step = event.key === 'ArrowDown' ? 1 : -1;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (index + step + items.length) % items.length;
    items[next]?.focus();
  }

  return (
    <div
      ref={ref}
      className={`custom-select ${className}`}
      onKeyDown={handleKeyDown}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        className={`custom-select-trigger${isEmpty ? ' is-empty' : ''}`}
        onClick={() => setOpen(!open)}
        aria-label={`${ariaLabel}，${selectedLabel}`}
        aria-controls={open ? menuId : undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="custom-select-label">{selectedLabel}</span>
        <AppIcon name="chevronDown" className="custom-select-chevron" />
      </button>
      {visible && (
        <div ref={menuRef} inert={!open} id={menuId} className="custom-select-menu" role="listbox" aria-label={ariaLabel}>
          {options.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className={`custom-select-item ${opt.value === value ? 'active' : ''}`}
              role="option"
              tabIndex={-1}
              aria-selected={opt.value === value}
              onClick={() => {
                onChange(opt.value);
                closeMenu();
              }}
            >
              <span className="control-text">{opt.label}</span>
              {opt.value === value && (
                <AppIcon name="check" className="custom-select-check" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
