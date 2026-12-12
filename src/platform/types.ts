import type {
  AppUpdateState,
  ScreenshotMoviePickerItem,
  TmdbDetails,
  TmdbPosterResult,
  TmdbSearchResult,
  UpdateCheckSource,
} from '@shared/types/index';

// Electron 预加载桥和浏览器预览共用同一套接口。
type ThemeMode = 'dark' | 'light' | 'system';

interface PlatformWindow {
  minimize(): Promise<void>;
  maximize(): Promise<void>;
  close(): Promise<void>;
  isMaximized(): Promise<boolean>;
  /** 返回取消订阅函数；桌面端由主进程推送最大化状态变化。 */
  onMaximizeChange(callback: (isMaximized: boolean) => void): () => void;
}

interface PlatformUpdater {
  getState(): Promise<AppUpdateState>;
  check(source?: UpdateCheckSource): Promise<AppUpdateState>;
  download(): Promise<boolean>;
  /** 返回取消订阅函数。 */
  onStateChange(callback: (state: AppUpdateState) => void): () => void;
}

interface PlatformTmdb {
  search(query: string): Promise<TmdbSearchResult[]>;
  getDetails(mediaType: '电影' | '剧集', id: number): Promise<TmdbDetails>;
  getPoster(posterPath: string): Promise<TmdbPosterResult>;
}

export interface Platform {
  /** 实现标识，便于 UI 按平台做渐进适配（如隐藏标题栏）。 */
  readonly name: 'electron' | 'web';
  /** 底层平台标识：Electron 为 process.platform；浏览器预览为 'web'。 */
  readonly platform: string;

  setTheme(mode: ThemeMode): Promise<void>;

  window: PlatformWindow;
  updater: PlatformUpdater;
  tmdb: PlatformTmdb;

  onScreenshotTrigger(callback: () => void): () => void;
  registerShortcut(accelerator: string): Promise<boolean>;
  unregisterShortcut(): Promise<void>;
  showScreenToast(message: string, duration?: number): Promise<void>;
  getPrimaryScreenSnapshot(): Promise<string | null>;
  startCrop(
    movieId: string | null,
    fullScreenDataUrl: string,
    movies?: ScreenshotMoviePickerItem[]
  ): Promise<void>;
  onScreenshotCropped(callback: (movieId: string, dataUrl: string, recordId: string) => Promise<void>): () => void;
}
