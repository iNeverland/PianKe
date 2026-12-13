import { cloudApi } from '@/lib/cloudApi';
import { getHomePosterCorners, saveHomePosterCorners, type HomePosterCorners } from '@/lib/homePosterCorners';
import ActionButton from '@/components/common/ActionButton';
import Panel from '@/components/common/Panel';
import { useState, useEffect, useRef } from 'react';
import { platform } from '@/platform';
import { showErrorToast, showToast } from '@/components/common/Toast';
import Header from '@/components/layout/Header';
import AppIcon from '@/components/common/AppIcon';
import { getShortcutConfig, getShortcutKey, saveShortcutConfig, toDisplayText, toAccelerator, getDefaultConfig, type ShortcutConfig } from '@/hooks/useScreenshotShortcut';

function getStoredTheme(): 'system' | 'dark' | 'light' {
  const stored = localStorage.getItem('film-log-theme');
  return stored === 'dark' || stored === 'light' || stored === 'system' ? stored : 'system';
}

export default function Settings() {
  const [theme, setTheme] = useState<'system' | 'dark' | 'light'>(getStoredTheme);
  const [posterCorners, setPosterCorners] = useState(getHomePosterCorners);
  const [screenshotShortcut, setScreenshotShortcut] = useState<ShortcutConfig>(getShortcutConfig);
  const [capturing, setCapturing] = useState(false);
  const [appVersion, setAppVersion] = useState(__APP_VERSION__);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const previousShortcutRef = useRef<ShortcutConfig | null>(null);

  useEffect(() => {
    platform.updater.getState().then((state) => setAppVersion(state.currentVersion)).catch(() => {});
  }, []);

  // 按键捕获模式：监听下一次有效按键组合
  useEffect(() => {
    if (!capturing) return;

    const restorePreviousShortcut = () => {
      const previous = previousShortcutRef.current;
      previousShortcutRef.current = null;
      if (previous && platform.name === 'electron') {
        void platform.registerShortcut(toAccelerator(previous));
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      // ESC 退出捕获模式
      if (e.key === 'Escape') {
        restorePreviousShortcut();
        setCapturing(false);
        return;
      }

      // 忽略纯修饰键
      if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;

      // 使用物理键位，macOS 的 Option 不会将字母转换为特殊字符。
      const key = getShortcutKey(e);
      if (!key) return;

      // 至少需要一个修饰键
      if (!e.ctrlKey && !e.shiftKey && !e.altKey && !e.metaKey) {
        showToast('请使用组合键（Ctrl/Shift/Alt + 字母或数字）');
        return;
      }

      const newConfig: ShortcutConfig = {
        ctrl: e.ctrlKey,
        shift: e.shiftKey,
        alt: e.altKey,
        meta: e.metaKey,
        key,
      };

      const accel = toAccelerator(newConfig);

      // 检查与现有快捷键冲突
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && key === 'n') {
        showToast('与现有快捷键冲突，请更换');
        return;
      }

      // 注册到主进程。旧快捷键已注销，防止本次按键直接触发截图。
      if (platform.name === 'electron') {
        void platform.registerShortcut(accel).then((ok) => {
          if (!ok) {
            showErrorToast('快捷键注册失败，可能被系统占用，请更换');
            restorePreviousShortcut();
          } else {
            previousShortcutRef.current = null;
            saveShortcutConfig(newConfig);
            setScreenshotShortcut(newConfig);
            showToast('快捷键已更新');
          }
        }).catch(() => {
          // 主进程抛异常（组合键非法、窗口已销毁等）时 then 不会执行，
          // 若不在这里复位就会永久卡在「等待按键…」，且旧快捷键已被注销。
          showErrorToast('快捷键注册失败，请重试或换一个组合');
          restorePreviousShortcut();
        }).finally(() => setCapturing(false));
      } else {
        // 非桌面端没有全局快捷键，仅保存本地配置。
        previousShortcutRef.current = null;
        saveShortcutConfig(newConfig);
        setScreenshotShortcut(newConfig);
        setCapturing(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      restorePreviousShortcut();
    };
  }, [capturing]);

  async function beginShortcutCapture() {
    if (capturing) return;
    previousShortcutRef.current = screenshotShortcut;
    try {
      await platform.unregisterShortcut();
      setCapturing(true);
    } catch {
      previousShortcutRef.current = null;
      showErrorToast('快捷键暂停失败，请重试');
    }
  }

  function applyTheme(mode: 'system' | 'dark' | 'light') {
    setTheme(mode);
    localStorage.setItem('film-log-theme', mode);

    if (mode === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else if (mode === 'light') {
      document.documentElement.setAttribute('data-theme', 'light');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }

    // 同步平台原生主题（Electron 为 nativeTheme，浏览器预览为 no-op）
    platform.setTheme(mode);
  }

  function applyPosterCorners(corners: HomePosterCorners) {
    try {
      saveHomePosterCorners(corners);
      setPosterCorners(corners);
    } catch {
      showErrorToast('首页海报样式保存失败，请重试');
    }
  }

  async function handleExportExcel() {
    if (exportingExcel) return;
    setExportingExcel(true);
    try {
      const result = await cloudApi.movie.exportExcel();
      if (result) {
        showToast(`Excel 已导出（${result.movieCount} 部影视，${result.diaryCount} 条日记，${result.watchRecordCount} 条追剧记录）`, 5000);
      }
    } catch (err: any) {
      showErrorToast(err.message || 'Excel 导出失败');
    } finally {
      setExportingExcel(false);
    }
  }

  async function handleCheckUpdate() {
    if (checkingUpdate) return;
    setCheckingUpdate(true);

    try {
      const result = await platform.updater.check('manual');
      if (result.status === 'not-available') {
        showToast('当前已是最新版本');
      } else if (result.status === 'disabled') {
        showToast('开发环境不支持检查更新');
      } else if (result.status === 'error') {
        showErrorToast(result.message || '检查更新失败，请稍后重试');
      }
    } catch {
      showErrorToast('检查更新失败，请稍后重试');
    } finally {
      setCheckingUpdate(false);
    }
  }

  return (
    <div data-page-ready>
      <Header title="设置" subtitle="管理你的影片库和偏好" showAdd={false} />

      {/* 外观 */}
      <Panel className="settings-section">
        <div className="settings-section-title">外观</div>
        <div className="settings-row">
          <div>
            <div className="settings-row-label">主题模式</div>
            <div className="settings-row-desc">跟随系统或手动选择深色/浅色</div>
          </div>
          <div className="theme-switcher" role="radiogroup" aria-label="主题模式">
            <button
              type="button"
              role="radio"
              aria-checked={theme === 'system'}
              className={`theme-option${theme === 'system' ? ' active' : ''}`}
              onClick={() => applyTheme('system')}
            >
              <AppIcon name="screen" className="w-3.5 h-3.5" />
              <span className="control-text">系统</span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={theme === 'dark'}
              className={`theme-option${theme === 'dark' ? ' active' : ''}`}
              onClick={() => applyTheme('dark')}
            >
              <AppIcon name="moon" className="w-3.5 h-3.5" />
              <span className="control-text">深色</span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={theme === 'light'}
              className={`theme-option${theme === 'light' ? ' active' : ''}`}
              onClick={() => applyTheme('light')}
            >
              <AppIcon name="sun" className="w-3.5 h-3.5" />
              <span className="control-text">浅色</span>
            </button>
          </div>
        </div>
        <div className="settings-row">
          <div>
            <div className="settings-row-label" id="poster-corners-label">首页海报样式</div>
            <div className="settings-row-desc">应用于「最近观看」和「全部影视」</div>
          </div>
          <div className="theme-switcher" role="radiogroup" aria-labelledby="poster-corners-label">
            {(['rounded', 'square'] as const).map((corners) => (
              <label key={corners} className={`theme-option${posterCorners === corners ? ' active' : ''}`}>
                <input
                  className="sr-only"
                  type="radio"
                  name="home-poster-corners"
                  value={corners}
                  checked={posterCorners === corners}
                  onChange={() => applyPosterCorners(corners)}
                />
                <span className={`poster-corner-icon ${corners}`} aria-hidden="true" />
                <span className="control-text">{corners === 'rounded' ? '圆角' : '直角'}</span>
              </label>
            ))}
          </div>
        </div>
      </Panel>

      {/* 快捷键 */}
      <Panel className="settings-section">
        <div className="settings-section-title">快捷键</div>
        <div className="settings-row">
          <div className="settings-row-label">添加影视</div>
          <span className="shortcut-hint">{platform.platform === 'darwin' ? '⌘ N' : 'Ctrl + N'}</span>
        </div>
        <div className="settings-row">
          <div>
            <div className="settings-row-label">截图快捷键</div>
            <div className="settings-row-desc">
              {capturing
                ? '请按下新的快捷键组合...（按 ESC 取消）'
                : '截取屏幕画面并保存至照片墙'}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {capturing ? (
              <span className="text-sm text-accent-text font-semibold animate-pulse">等待按键...</span>
            ) : (
              <>
                <span className="text-sm text-text-primary font-semibold bg-bg-elevated px-3 py-1 rounded-md border border-border">
                  {toDisplayText(screenshotShortcut)}
                </span>
                <ActionButton
                  className="btn btn-secondary btn-sm"
                  onClick={() => { void beginShortcutCapture(); }}
                >
                  修改
                </ActionButton>
                <ActionButton
                  className="btn btn-ghost btn-sm text-text-muted"
                  title="恢复默认"
                  onClick={() => {
                    const def = getDefaultConfig();
                    const accel = toAccelerator(def);
                    if (platform.name === 'electron') {
                      platform.registerShortcut(accel).then((ok) => {
                        if (ok) {
                          saveShortcutConfig(def);
                          setScreenshotShortcut(def);
                          showToast('已恢复默认快捷键');
                        } else {
                          showErrorToast('恢复默认失败');
                        }
                      });
                    } else {
                      saveShortcutConfig(def);
                      setScreenshotShortcut(def);
                      showToast('已恢复默认快捷键');
                    }
                  }}
                >
                  重置
                </ActionButton>
              </>
            )}
          </div>
        </div>
      </Panel>

      {/* 数据管理 */}
      <Panel className="settings-section">
        <div className="settings-section-title">数据管理</div>
        <div className="settings-row">
          <div>
            <div className="settings-row-label">导出 Excel</div>
            <div className="settings-row-desc">导出影视清单、自动观影日记和手动追剧记录为 .xlsx；不嵌入海报、截图等图片</div>
          </div>
          <ActionButton className="btn btn-primary btn-sm" onClick={handleExportExcel} disabled={exportingExcel}>
            {exportingExcel ? '导出中…' : '导出'}
          </ActionButton>
        </div>
      </Panel>

      {/* 版本号 */}
      <Panel className="settings-section">
        <div className="settings-section-title">版本号</div>
        <div className="settings-row">
          <div className="settings-row-label">v{appVersion}</div>
          <ActionButton className="btn btn-secondary btn-sm" onClick={() => { void handleCheckUpdate(); }} disabled={checkingUpdate}>
            {checkingUpdate ? '检查中…' : '检查更新'}
          </ActionButton>
        </div>
      </Panel>
    </div>
  );
}
