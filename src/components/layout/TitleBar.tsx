import { useState, useEffect } from 'react';
import { Copy, Minus, Square, X } from 'lucide-react';
import api from '@/lib/api';
import { platform } from '@/platform';

export default function TitleBar() {
  const [isMaximized, setIsMaximized] = useState(false);
  const isMac = api.platform === 'darwin';

  useEffect(() => {
    if (isMac) return;
    const win = api.window;
    if (!win) return;
    let active = true;
    void win.isMaximized?.().then((value) => {
      if (active) setIsMaximized(value);
    }).catch(() => {});
    const unsubscribe = win.onMaximizeChange?.((value: boolean) => {
      if (active) setIsMaximized(value);
    });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [isMac]);

  // 浏览器预览没有窗口边框与窗口控制按钮，整条标题栏不渲染。
  if (platform.name !== 'electron') return null;

  const handleMinimize = () => api.window?.minimize?.();
  const handleMaximize = () => api.window?.maximize?.();
  const handleClose = () => api.window?.close?.();

  return (
    <div className={`titlebar${isMac ? ' titlebar-mac' : ''}`}>
      <div className="titlebar-drag" />
      {!isMac && (
        <div className="titlebar-controls">
          <button className="titlebar-btn" onClick={handleMinimize} title="最小化" aria-label="最小化">
            <Minus width={12} height={12} strokeWidth={1.5} aria-hidden="true" />
          </button>
          <button className="titlebar-btn" onClick={handleMaximize} title={isMaximized ? '还原' : '最大化'} aria-label={isMaximized ? '还原' : '最大化'}>
            {isMaximized ? (
              <Copy width={12} height={12} strokeWidth={1.5} aria-hidden="true" />
            ) : (
              <Square width={12} height={12} strokeWidth={1.5} aria-hidden="true" />
            )}
          </button>
          <button className="titlebar-btn titlebar-btn-close" onClick={handleClose} title="关闭" aria-label="关闭">
            <X width={12} height={12} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
