import { feedbackMessage } from '@/lib/feedback';
import { useState, useEffect, useRef } from 'react';
import { usePresence } from '@/hooks/usePresence';
import AppIcon from '@/components/common/AppIcon';

type ToastSeverity = 'info' | 'error';

interface ToastItem {
  duration: number;
  message: string;
  severity: ToastSeverity;
  action?: { label: string; onClick: () => void };
}

const listeners = new Set<(toast: ToastItem) => void>();

export function showToast(message: string, duration = 2500, severity: ToastSeverity = 'info') {
  listeners.forEach(fn => fn({ message, severity, duration }));
}

/**
 * 错误提示：屏幕阅读器需要立即播报（role="alert" / aria-live="assertive"），
 * 因此单独导出，避免调用方漏传 severity；停留时间也更长（WCAG 4.1.3、2.2.1）。
 */
export function showErrorToast(message: string, duration = 5000) {
  showToast(feedbackMessage(message), duration, 'error');
}

export function showToastWithAction(
  message: string,
  actionLabel: string,
  onAction: () => void,
  duration = 4000
) {
  listeners.forEach(fn => fn({ message, severity: 'info', duration, action: { label: actionLabel, onClick: onAction } }));
}

export default function Toast() {
  const [toast, setToast] = useState<ToastItem | null>(null);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const visible = usePresence(open, ref);

  useEffect(() => {
    const handler = (item: ToastItem) => {
      setToast(item);
      setOpen(true);
    };
    listeners.add(handler);
    return () => { listeners.delete(handler); };
  }, []);

  useEffect(() => {
    if (!visible) setToast(null);
    if (!toast || !open) return;
    const timer = setTimeout(() => setOpen(false), toast.duration);
    return () => clearTimeout(timer);
  }, [toast, open, visible]);

  if (!visible || !toast) return null;

  const isError = toast.severity === 'error';

  return (
    <div
      ref={ref}
      inert={!open}
      className="toast"
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      aria-atomic="true"
    >
      <div className="toast-content">
        <span>{toast.message}</span>
        {toast.action && (
          <button
            className="toast-action-btn"
            onClick={() => {
              setOpen(false);
              toast.action?.onClick();
            }}
          >
            {toast.action.label}
          </button>
        )}
        <button type="button" className="toast-close-btn" onClick={() => setOpen(false)} aria-label="关闭提示" title="关闭提示">
          <AppIcon name="close" className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
}
