import { clipboard, ClipboardItem, desktopCapturer, globalShortcut, ipcMain, nativeImage, screen, type BrowserWindow } from 'electron';
import { randomUUID } from 'node:crypto';
import { closeCropWindow, getCropData, getCropMovieId, getCropMovies, getCropWindowWebContents, startCropWindow } from './cropWindow.js';
import { closeMoviePickerWindow, getMoviePickerWebContents, showMoviePickerWindow } from './moviePickerWindow.js';
import { showScreenToast } from './toast.js';
import { assertTrustedSender } from '../../utils/senderGuard.js';
import type { ScreenshotMoviePickerItem } from '../../../shared/types/index.js';

type MainWindowGetter = () => BrowserWindow | null;

let screenshotAccelerator: string | null = null;
interface CroppedImage { dataUrl: string; recordIds: Map<string, string> }
let pendingCrop: CroppedImage | null = null;
let pendingUpload: { id: string; complete: (error?: string) => void } | null = null;

function showUploadError(error: unknown): void {
  const message = error instanceof Error ? error.message : '截图保存失败';
  showScreenToast(`${message}，可重试`);
}

function registerScreenshotShortcut(accelerator: string, getMainWindow: MainWindowGetter): boolean {
  if (screenshotAccelerator) {
    globalShortcut.unregister(screenshotAccelerator);
    screenshotAccelerator = null;
  }

  const ok = globalShortcut.register(accelerator, () => {
    const mainWindow = getMainWindow();
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
      mainWindow.webContents.send('screenshot:trigger');
    }
  });
  if (ok) {
    screenshotAccelerator = accelerator;
  }
  return ok;
}

export function unregisterScreenshotShortcut(): void {
  if (screenshotAccelerator) {
    globalShortcut.unregister(screenshotAccelerator);
    screenshotAccelerator = null;
  }
}

export function registerScreenshotHandlers(baseDir: string, getMainWindow: MainWindowGetter): void {
  // 只接受我们自己的 toAccelerator() 能生成的形式，且必须带至少一个修饰键
  // （否则会出现把单个字母抢成全局快捷键的情况）。渲染进程传入非法串时
  // globalShortcut.register 会抛异常，而抛异常会让渲染侧的 then 不执行。
  const ACCELERATOR_PATTERN = /^(?:(?:Ctrl|Shift|Alt|Option|Command|Cmd|CommandOrControl|Meta|Super)\+)+[A-Za-z0-9]$/;

  ipcMain.handle('shortcut:register', (event, accelerator: unknown) => {
    assertTrustedSender(event);
    if (typeof accelerator !== 'string' || !ACCELERATOR_PATTERN.test(accelerator)) {
      throw new Error('非法的快捷键格式');
    }
    return registerScreenshotShortcut(accelerator, getMainWindow);
  });
  ipcMain.handle('shortcut:unregister', (event) => {
    assertTrustedSender(event);
    return unregisterScreenshotShortcut();
  });

  ipcMain.handle('screen-toast:show', (event, message: string, duration?: number) => {
    assertTrustedSender(event);
    showScreenToast(message, duration);
  });

  ipcMain.handle('desktop-capturer:getPrimaryScreenSnapshot', async (event) => {
    assertTrustedSender(event);
    const primaryDisplay = screen.getPrimaryDisplay();
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: {
        width: primaryDisplay.bounds.width,
        height: primaryDisplay.bounds.height,
      },
    });

    const primaryDisplayId = String(primaryDisplay.id);
    const source =
      sources.find((s) => s.display_id === primaryDisplayId) ||
      sources.find((s) => s.name === 'Entire Screen' || s.name.includes('Screen')) ||
      sources[0];

    if (!source || source.thumbnail.isEmpty()) {
      return null;
    }

    // macOS 的完整显示器缩略图包含菜单栏与 Dock；默认只交给裁剪窗口可用的工作区。
    if (process.platform === 'darwin') {
      const imageSize = source.thumbnail.getSize();
      const scaleX = imageSize.width / primaryDisplay.bounds.width;
      const scaleY = imageSize.height / primaryDisplay.bounds.height;
      const workArea = primaryDisplay.workArea;
      const cropX = Math.max(0, Math.round((workArea.x - primaryDisplay.bounds.x) * scaleX));
      const cropY = Math.max(0, Math.round((workArea.y - primaryDisplay.bounds.y) * scaleY));
      const cropWidth = Math.min(imageSize.width - cropX, Math.round(workArea.width * scaleX));
      const cropHeight = Math.min(imageSize.height - cropY, Math.round(workArea.height * scaleY));

      return source.thumbnail.crop({ x: cropX, y: cropY, width: cropWidth, height: cropHeight }).toDataURL();
    }

    return source.thumbnail.toDataURL();
  });

  ipcMain.handle('crop:start', (event, movieId: string | null, fullScreenDataUrl: string, movies?: ScreenshotMoviePickerItem[]) => {
    assertTrustedSender(event);
    if (pendingUpload || (pendingCrop && (getCropWindowWebContents() || getMoviePickerWebContents()))) {
      showScreenToast('请先保存或取消当前截图');
      return;
    }
    pendingCrop = null;
    closeMoviePickerWindow();
    startCropWindow(baseDir, movieId, fullScreenDataUrl, Array.isArray(movies) ? movies : []);
  });

  ipcMain.handle('crop:get-data', (event) => {
    assertTrustedSender(event, getCropWindowWebContents());
    return getCropData();
  });
  ipcMain.handle('crop:cancel', (event) => {
    assertTrustedSender(event, getCropWindowWebContents());
    if (pendingUpload) return;
    pendingCrop = null;
    return closeCropWindow();
  });
  ipcMain.handle('crop:save', async (event, croppedDataUrl: string) => {
    assertTrustedSender(event, getCropWindowWebContents());
    if (pendingUpload) return false;
    const crop = pendingCrop?.dataUrl === croppedDataUrl ? pendingCrop : { dataUrl: croppedDataUrl, recordIds: new Map<string, string>() };
    pendingCrop = crop;
    const cropMovieId = getCropMovieId();
    if (!cropMovieId) {
      const movies = getCropMovies();
      closeCropWindow();
      setTimeout(() => {
        if (pendingCrop !== crop) return;
        showMoviePicker(baseDir, movies).catch((err) => {
          if (pendingCrop === crop) pendingCrop = null;
          console.error('[screenshot] movie picker failed:', err);
          showScreenToast('影片选择器打开失败');
        });
      }, 120);
      return true;
    }

    try {
      await saveScreenshotToMovie(cropMovieId, crop, getMainWindow);
      pendingCrop = null;
      closeCropWindow();
      return true;
    } catch (err) {
      console.error('[screenshot] save failed:', err);
      showUploadError(err);
      return false;
    }
  });

  ipcMain.handle('screenshot:movie-picker-select', async (event, movieId: string) => {
    assertTrustedSender(event, getMoviePickerWebContents());
    const crop = pendingCrop;
    if (!crop || pendingUpload) return false;

    try {
      await saveScreenshotToMovie(movieId, crop, getMainWindow);
      pendingCrop = null;
      closeMoviePickerWindow();
      return true;
    } catch (err) {
      console.error('[screenshot] save failed:', err);
      showUploadError(err);
      return false;
    }
  });

  ipcMain.handle('screenshot:upload-result', (event, id: string, error?: string) => {
    assertTrustedSender(event);
    if (pendingUpload?.id === id) pendingUpload.complete(error);
  });

  ipcMain.handle('screenshot:movie-picker-cancel', (event) => {
    assertTrustedSender(event, getMoviePickerWebContents());
    if (pendingUpload) return;
    // 走到这里说明用户已经裁剪好了图，只是没选影片。直接丢掉会是静默的数据丢失，
    // 给一句明确的反馈，免得用户以为截图还在。
    const discarded = Boolean(pendingCrop);
    pendingCrop = null;
    closeMoviePickerWindow();
    if (discarded) showScreenToast('未选择影片，本次截图已放弃');
  });
}

async function saveScreenshotToMovie(
  movieId: string,
  crop: CroppedImage,
  getMainWindow: MainWindowGetter
): Promise<void> {
  const mainWindow = getMainWindow();
  if (!mainWindow || mainWindow.isDestroyed() || mainWindow.webContents.isDestroyed()) {
    throw new Error('应用窗口不可用');
  }
  const id = randomUUID();
  const recordId = crop.recordIds.get(movieId) ?? randomUUID().replace(/-/g, '').slice(0, 15);
  crop.recordIds.set(movieId, recordId);
  await new Promise<void>((resolve, reject) => {
    const complete = (error?: string) => {
      clearTimeout(timer);
      pendingUpload = null;
      if (error) reject(new Error(error));
      else resolve();
    };
    const timer = setTimeout(() => complete('截图上传超时'), 120_000);
    pendingUpload = { id, complete };
    try {
      mainWindow.webContents.send('screenshot:cropped', id, movieId, crop.dataUrl, recordId);
    } catch {
      complete('应用窗口不可用');
    }
  });
  try {
    const image = nativeImage.createFromDataURL(crop.dataUrl);
    if (!image.isEmpty()) {
      const png = new Blob([Uint8Array.from(image.toPNG())], { type: 'image/png' });
      await clipboard.write([new ClipboardItem({ 'image/png': png })]);
      showScreenToast('截图已保存，并已复制到剪贴板');
      return;
    }
  } catch (error) {
    console.warn('[screenshot] clipboard write failed:', error);
  }
  showScreenToast('截图已保存');
}

async function showMoviePicker(baseDir: string, movies: ScreenshotMoviePickerItem[]): Promise<void> {
  if (!movies.length) {
    pendingCrop = null;
    showScreenToast('没有可选的影片');
    return;
  }

  showMoviePickerWindow(baseDir, movies);
}
