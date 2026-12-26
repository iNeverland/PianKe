import { cloudApi } from '@/lib/cloudApi';
import ActionButton from '@/components/common/ActionButton';
import Panel from '@/components/common/Panel';
import { Input } from '@arco-design/web-react';
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { platform } from '@/platform';
import { getPeriodInputWidth, getSegmentInputWidth } from '@/lib/segmentInput';
import { countWatched, groupSegments, nextPeriodSegment, parseSegmentText, renamePeriod, type SegmentGroup } from '@/lib/segmentGroups';
import type { MovieMetadata, DiaryEntry, ProgressSegment, WatchRecord, ScreenshotInfo } from '@shared/types/index';
import { getLocalDateStr, getLocalTimeStr } from '@shared/utils/date';
import StarRating from '@/components/common/StarRating';
import Modal from '@/components/common/Modal';

import { showErrorToast, showToast, showToastWithAction } from '@/components/common/Toast';
import LoadingSkeleton from '@/components/common/LoadingSkeleton';
import ErrorState from '@/components/common/ErrorState';
import Header, { BackButton } from '@/components/layout/Header';
import ScreenshotImage from '@/components/common/ScreenshotImage';
import ScreenshotThumbnail from '@/components/common/ScreenshotThumbnail';
import FinishWatchingModal, { type FinishWatchingData } from '@/components/movie/FinishWatchingModal';
import AppIcon from '@/components/common/AppIcon';

type DetailMedia = Awaited<ReturnType<typeof cloudApi.movie.getDetailMedia>>;

function DetailImage({ id, file, portrait = false }: { id: string; file: string; portrait?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    const load = () => {
      void cloudApi.movie.getDetailImage(id, file).catch(() => null).then(url => {
        if (active) {
          setSrc(url);
          setFailed(!url);
        }
      });
    };
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect();
        load();
      }
    }, { rootMargin: '120px' });
    if (portrait && ref.current) observer.observe(ref.current);
    else load();
    return () => { active = false; observer.disconnect(); };
  }, [id, file, portrait]);
  if (failed && !portrait) return null;
  return (
    <span ref={ref} className={portrait ? 'detail-portrait' : 'detail-backdrop'}>
      {src && !failed && <img src={src} alt="" decoding="async" onError={() => setFailed(true)} />}
    </span>
  );
}

/**
 * 追剧记录按「观看时间倒序」排列，与云端返回的顺序保持一致。
 * 撤销删除与失败回滚都是把记录塞回列表，必须重新排序，
 * 否则那条记录会跑到列表末尾，和它自己的日期对不上。
 */
function sortByWatchMomentDesc(list: WatchRecord[]): WatchRecord[] {
  return [...list].sort((a, b) => `${b.watchDate}${b.watchTime || ''}`.localeCompare(`${a.watchDate}${a.watchTime || ''}`));
}

export default function MovieDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const [movie, setMovie] = useState<MovieMetadata | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [entries, setEntries] = useState<WatchRecord[]>([]);
  const [diaryEntries, setDiaryEntries] = useState<DiaryEntry[]>([]);
  const [posterUrl, setPosterUrl] = useState<string | null>(null);
  const [media, setMedia] = useState<DetailMedia | null>(null);
  const [showAddDiary, setShowAddDiary] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showProgress, setShowProgress] = useState(false);
  const [showFinishWatching, setShowFinishWatching] = useState(false);
  const [updatingProgress, setUpdatingProgress] = useState(false);
  const [localSegs, setLocalSegs] = useState<ProgressSegment[] | null>(null);
  const localSegsRef = useRef(localSegs);
  localSegsRef.current = localSegs;
  // 分段写入串行化：连续改名/删除时，保证服务端最终状态是最后一次编辑，
  // 而不是最后返回的那个响应。
  const segmentsWriteChain = useRef<Promise<void>>(Promise.resolve());
  const segmentsWriteSeq = useRef(0);
  /** 正在改名（点铅笔）的分段下标；为 null 时一律显示为可点击的方块。 */
  const [editingSegment, setEditingSegment] = useState<number | null>(null);
  /** 正在编辑期数的分组（draft 为输入中的字符串，提交时才写回）。 */
  const [editingPeriod, setEditingPeriod] = useState<{ id: string; draft: string } | null>(null);
  /** 综艺进度默认折叠，只展示期号最大的那一期，避免期数过多把卡片撑得很长。 */
  const [segmentExpanded, setSegmentExpanded] = useState(false);
  const [deletingEntryId, setDeletingEntryId] = useState<string | null>(null);
  const [deletingDiaryEntryId, setDeletingDiaryEntryId] = useState<string | null>(null);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [diaryExpanded, setDiaryExpanded] = useState(false);
  const [recordsExpanded, setRecordsExpanded] = useState(false);
  const [diaryForm, setDiaryForm] = useState({ watchDate: getLocalDateStr(), watchTime: getLocalTimeStr(), rating: 0, review: '' });
  const [progressForm, setProgressForm] = useState({ episode: 1 });
  const [screenshots, setScreenshots] = useState<ScreenshotInfo[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  // 待二次确认的截图文件名；null 表示当前没有待确认的删除。
  // 照片墙（缩略图与灯箱）的删除都先写到这里，由确认弹窗统一执行。
  const [deletingScreenshotFile, setDeletingScreenshotFile] = useState<string | null>(null);
  const [editingTimestampFile, setEditingTimestampFile] = useState<string | null>(null);
  const [timestampForm, setTimestampForm] = useState({ episode: '1', hours: '', minutes: '', seconds: '' });

  // 确认弹窗里回显待删除截图的时间戳：背景被遮罩压暗后，多张相似截图难以分辨，
  // 只写"这张截图"容易删错。
  const pendingDeleteShot = deletingScreenshotFile
    ? screenshots.find((shot) => shot.filename === deletingScreenshotFile)
    : undefined;
  const pendingDeleteLabel = pendingDeleteShot ? formatTimestamp(pendingDeleteShot) : '';
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollPos, setScrollPos] = useState({ left: false, right: false });
  const [uploadHovered, setUploadHovered] = useState(false);
  const [wallHovered, setWallHovered] = useState(false);
  const [castOpen, setCastOpen] = useState(false);
  const [uploadingScreenshots, setUploadingScreenshots] = useState(false);
  const castRef = useRef<HTMLDivElement>(null);

  // 点击外部关闭主演弹窗
  useEffect(() => {
    if (!castOpen) return;
    const handler = (e: MouseEvent) => {
      if (castRef.current && !castRef.current.contains(e.target as Node)) setCastOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [castOpen]);

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setScrollPos({
      left: el.scrollLeft > 1,
      right: el.scrollLeft < el.scrollWidth - el.clientWidth - 1,
    });
  }, []);

  function scrollScreenshots(dir: 'left' | 'right') {
    const el = scrollRef.current;
    if (!el) return;
    const itemWidth = el.clientWidth / 3;
    el.scrollBy({ left: dir === 'left' ? -itemWidth : itemWidth, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }

  useEffect(() => {
    if (movie?.mediaType === '综艺' && movie.progress) {
      if (movie.progress.segments) {
        setLocalSegs([...movie.progress.segments]);
      } else {
        // 兼容没有 segments 字段的旧综艺数据
        setLocalSegs(Array.from({ length: movie.progress.totalEpisodes || 1 }, () => ({ period: '', label: '' })));
      }
    }
  }, [movie?.mediaType, movie?.progress?.segments, movie?.progress?.totalEpisodes]);

  useEffect(() => {
    if (!id) return;
    let active = true;
    void loadMovie(() => active);
    return () => { active = false; };
  }, [id]);

  // 截图列表变化时更新箭头状态
  useEffect(() => {
    updateScrollState();
  }, [screenshots, updateScrollState]);

  // 粘贴上传截图（鼠标悬停上传框时 Ctrl+V）
  useEffect(() => {
    if (!uploadHovered || !id) return;
    const handlePaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (!item.type.startsWith('image/')) continue;
        e.preventDefault();
        const file = item.getAsFile();
        if (!file) continue;
        // 直传 File：不再走 base64（省掉两份额外副本）
        try {
          const screenshot = await cloudApi.movie.addScreenshot(id, file);
          appendScreenshot(screenshot);
        } catch (err: any) {
          showErrorToast(err.message || '上传失败');
        }
      }
    };
    document.addEventListener('paste', handlePaste);
    return () => document.removeEventListener('paste', handlePaste);
  }, [uploadHovered, id]);

  // 监听截图快捷键 → 截全屏 → 打开桌面裁剪窗口
  useEffect(() => {
    if (!id) return;

    const captureScreenSnapshot = async (): Promise<string | null> => {
      return platform.getPrimaryScreenSnapshot();
    };

    const handleCapture = async (e: Event) => {
      const detail = (e as CustomEvent).detail as { movieId: string } | undefined;
      if (!detail || detail.movieId !== id) return;

      try {
        const dataUrl = await captureScreenSnapshot();
        if (!dataUrl) {
          platform.showScreenToast('未检测到可捕获的屏幕');
          return;
        }

        // 打开桌面裁剪窗口（普通窗口，不用 fullscreen/transparent）
        await platform.startCrop(id, dataUrl);
      } catch (err: any) {
        console.error('[screenshot] capture failed:', err);
        platform.showScreenToast(err?.message || '截图失败');
      }
    };

    window.addEventListener('screenshot:capture', handleCapture);
    return () => window.removeEventListener('screenshot:capture', handleCapture);
  }, [id]);

  // 截图保存动作由 App 级监听统一处理（详情页之外也能保存）；这里只接收
  // screenshot:saved 事件刷新本页截图列表，避免保存逻辑依赖页面是否挂载。
  useEffect(() => {
    const handleSaved = (e: Event) => {
      const detail = (e as CustomEvent).detail as { movieId: string; screenshot: ScreenshotInfo } | undefined;
      if (!detail || detail.movieId !== id) return;
      appendScreenshot(detail.screenshot);
    };
    window.addEventListener('screenshot:saved', handleSaved);
    return () => window.removeEventListener('screenshot:saved', handleSaved);
  }, [id]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const handleKey = (e: KeyboardEvent) => {
      // 二次确认弹窗打开时，键盘完全交给弹窗处理：
      // 否则 Esc 会在关掉弹窗的同时一并关掉灯箱，左右方向键还会在确认期间切换图片，
      // 让"正在删除哪一张"变得含糊（弹窗的删除目标是打开时捕获的文件名）。
      if (deletingScreenshotFile) return;
      if (e.key === 'Escape') setLightboxIndex(null);
      if (e.key === 'ArrowLeft' && lightboxIndex > 0) setLightboxIndex(lightboxIndex - 1);
      if (e.key === 'ArrowRight' && lightboxIndex < screenshots.length - 1) setLightboxIndex(lightboxIndex + 1);
    };
    document.addEventListener('keydown', handleKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = '';
    };
  }, [lightboxIndex, screenshots.length, deletingScreenshotFile]);

  async function loadMovie(isActive: () => boolean = () => true) {
    if (!id) return;
    setLoadError(false);
    try {
      // 首屏只依赖影片本身；日记、追剧记录和截图在下方独立补齐，避免其中一项
      // 网络慢或失败时让整个详情页持续骨架屏。
      const movieData = await cloudApi.movie.getById(id);
      if (!isActive()) return;
      setMovie(movieData);
      void cloudApi.movie.getDetailMedia(id).then(data => {
        if (isActive()) setMedia(data);
      }).catch(() => {});
      // 加载海报
      if (movieData.posterPath) {
        void cloudApi.movie.getPosterUrl(id, true).then((url) => {
          if (isActive()) setPosterUrl(url);
        }).catch(() => {});
      } else {
        setPosterUrl(null);
      }
      if (movieData.progress) {
        setProgressForm({ episode: movieData.progress.episode });
      }

      void cloudApi.diary.getByMovie(id).then((diaries) => {
        if (isActive()) setDiaryEntries(diaries);
      }).catch(() => {});
      void cloudApi.watchRecord.getByMovie(id).then((records) => {
        if (isActive()) setEntries(records);
      }).catch(() => {});
      void cloudApi.movie.listScreenshots(id).then((shots) => {
        if (isActive()) setScreenshots(shots);
      }).catch(() => {});
    } catch (err: any) {
      if (isActive()) {
        setLoadError(true);
        showErrorToast(err.message || '加载失败');
      }
    }
  }

  async function refreshDiary() {
    if (!id) return;
    try {
      setDiaryEntries(await cloudApi.diary.getByMovie(id));
    } catch {
      // 日记刷新失败不影响刚刚保存的影视状态或进度。
    }
  }

  async function handleDelete() {
    if (!id) return;
    setShowDeleteConfirm(false);
    try {
      await cloudApi.movie.delete(id);
      showToast('已删除');
      navigate('/');
    } catch (err: any) {
      showErrorToast(err.message || '删除失败');
    }
  }

  async function handleAddDiary() {
    if (!id) return;
    try {
      const entry = await cloudApi.watchRecord.add(id, { ...diaryForm, watchTime: diaryForm.watchTime || getLocalTimeStr() });
      setEntries((prev) => [entry, ...prev]);
      setShowAddDiary(false);
      setDiaryForm({ watchDate: getLocalDateStr(), watchTime: getLocalTimeStr(), rating: 0, review: '' });
      showToast('追剧记录已添加');
    } catch (err: any) {
      showErrorToast(err.message || '添加失败');
    }
  }

  async function handleUpdateDiary() {
    if (!id || !editingEntryId) return;
    try {
      const updated = await cloudApi.watchRecord.update(editingEntryId, { ...diaryForm, watchTime: diaryForm.watchTime || getLocalTimeStr() });
      setEntries((prev) => prev.map((e) => (e.id === editingEntryId ? updated : e)));
      setShowAddDiary(false);
      setEditingEntryId(null);
      setDiaryForm({ watchDate: getLocalDateStr(), watchTime: getLocalTimeStr(), rating: 0, review: '' });
      showToast('追剧记录已更新');
    } catch (err: any) {
      showErrorToast(err.message || '更新失败');
    }
  }

  async function handleDeleteEntry(entryId: string) {
    if (!id) return;
    const entryToDelete = entries.find(e => e.id === entryId);
    try {
      // 乐观更新：先从 UI 移除
      setEntries((prev) => prev.filter((e) => e.id !== entryId));
      setDeletingEntryId(null);
      await cloudApi.watchRecord.delete(entryId);
      showToastWithAction('追剧记录已删除', '撤销', async () => {
        try {
          if (entryToDelete) {
            const restored = await cloudApi.watchRecord.add(id, {
              watchDate: entryToDelete.watchDate,
              watchTime: entryToDelete.watchTime,
              rating: entryToDelete.rating,
              review: entryToDelete.review || '',
            });
            setEntries((prev) => sortByWatchMomentDesc([...prev, restored]));
          }
        } catch { showErrorToast('撤销失败'); }
      });
    } catch (err: any) {
      // 回滚
      if (entryToDelete) setEntries((prev) => sortByWatchMomentDesc([...prev, entryToDelete]));
      showErrorToast(err.message || '删除失败');
    }
  }

  async function handleDeleteDiaryEntry(entryId: string) {
    if (!id) return;
    const entryToDelete = diaryEntries.find((entry) => entry.id === entryId);
    try {
      setDiaryEntries((prev) => prev.filter((entry) => entry.id !== entryId));
      setDeletingDiaryEntryId(null);
      await cloudApi.diary.delete(entryId);
      showToast('观影日记已删除');
    } catch (err: any) {
      if (entryToDelete) setDiaryEntries((prev) => [...prev, entryToDelete]);
      showErrorToast(err.message || '删除失败');
    }
  }

  async function handleUpdateProgress() {
    if (!id || !movie?.progress?.totalEpisodes) return;
    const previousMovie = movie;
    const previousEpisode = movie.progress.episode;
    const totalEpisodes = movie.progress.totalEpisodes;
    const clampedEpisode = Math.max(0, Math.min(Math.floor(progressForm.episode), totalEpisodes));
    const reachingLast = clampedEpisode >= totalEpisodes;
    const targetEpisode = reachingLast ? totalEpisodes : clampedEpisode;

    // 先乐观更新界面并关闭弹窗，避免等云端往返期间界面无响应。
    setMovie({ ...movie, progress: { ...movie.progress, episode: targetEpisode } });
    setProgressForm({ episode: targetEpisode });
    setShowProgress(false);
    try {
      // 先持久化进度，再弹出「看完了？」弹窗；取消弹窗不会丢失已到达最后一集的进度。
      const updated = await cloudApi.movie.updateProgress(id, targetEpisode);
      setMovie(updated);
      setProgressForm({ episode: updated.progress?.episode ?? targetEpisode });
      void refreshDiary();
      if (reachingLast) {
        setShowFinishWatching(true);
      } else {
        showToast('进度已更新');
      }
    } catch (err: any) {
      setMovie(previousMovie);
      setProgressForm({ episode: previousEpisode });
      showErrorToast(err.message || '更新失败');
    }
  }

  async function handleNextEpisode() {
    if (!id || !movie?.progress?.totalEpisodes || updatingProgress) return;
    const p = movie.progress;
    const nextEp = Math.min(p.episode + 1, p.totalEpisodes);
    const reachingLast = nextEp >= p.totalEpisodes;

    const previousMovie = movie;
    setMovie({ ...movie, progress: { ...p, episode: nextEp } });
    setProgressForm({ episode: nextEp });
    setUpdatingProgress(true);
    try {
      const updated = await cloudApi.movie.updateProgress(id, nextEp);
      setMovie(updated);
      void refreshDiary();
      if (reachingLast) {
        // 进度已更新到最后一集，弹窗仅用于补录评分/短评；取消不会丢进度。
        setShowFinishWatching(true);
      } else {
        showToast(`进度 第${nextEp}集`);
      }
    } catch (err: any) {
      setMovie(previousMovie);
      setProgressForm({ episode: p.episode });
      showErrorToast(err.message || '更新失败');
    } finally {
      setUpdatingProgress(false);
    }
  }

  async function handleFinishWatching(data: FinishWatchingData) {
    if (!id) return;
    await cloudApi.watchlist.markAsWatched(id, data);
    setShowFinishWatching(false);
    await loadMovie();
    showToast(data.saveRecord ? '追剧记录已保存' : '已标记为已看完');
  }

  async function handleStatusChange(status: '在看' | '已看完' | '想看') {
    if (!id || !movie || status === movie.status) return;
    if (status === '已看完') {
      setShowFinishWatching(true);
      return;
    }
    try {
      // 只发送 status：进度补全与状态日记统一由 cloudApi.movie.update 处理，
      // 避免把整份 movie 快照回写造成其它并发修改丢失。
      const updated = await cloudApi.movie.update(id, { status });
      setMovie(updated);
      void refreshDiary();
      showToast(`状态已更新为「${status}」`);
    } catch (err: any) {
      showErrorToast(err.message || '更新失败');
    }
  }

  function appendScreenshot(screenshot: ScreenshotInfo) {
    setScreenshots((previous) => previous.some((item) => item.filename === screenshot.filename)
      ? previous
      : [...previous, screenshot]);
  }

  async function handleUploadScreenshots(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    if (!files || !id) return;
    const maxFileSize = 30 * 1024 * 1024;
    if (files.length > 20) {
      showToast('一次最多上传 20 张截图');
      e.target.value = '';
      return;
    }
    const validFiles = files.filter((file) => file.type.startsWith('image/') && file.size <= maxFileSize);
    if (validFiles.length !== files.length) showToast('已跳过非图片或超过 30 MB 的文件');
    if (!validFiles.length) {
      e.target.value = '';
      return;
    }
    setUploadingScreenshots(true);
    let failures = 0;
    // 直传 File：省掉 base64 的三份内存副本，避免批量大图把渲染进程撑爆
    // （render-process-gone 后自动 reload，未保存的表单输入会丢）。
    const upload = async (file: File) => {
      try {
        const screenshot = await cloudApi.movie.addScreenshot(id, file);
        appendScreenshot(screenshot);
      } catch {
        failures++;
      }
    };
    try {
      // 并发 2 而不是 3：压缩与上传都会短时占用较多内存，降低峰值比提速更重要。
      for (let offset = 0; offset < validFiles.length; offset += 2) {
        await Promise.all(validFiles.slice(offset, offset + 2).map(upload));
      }
      if (failures) showErrorToast(`${validFiles.length - failures} 张已上传，${failures} 张失败`);
      else showToast(`已上传 ${validFiles.length} 张截图`);
    } finally {
      setUploadingScreenshots(false);
      e.target.value = '';
    }
  }

  async function handleDeleteScreenshot(filename: string) {
    if (!id) return;
    try {
      await cloudApi.movie.deleteScreenshot(id, filename);
      setScreenshots((previous) => previous.filter((shot) => shot.filename !== filename));
      // 清理编辑状态
      if (editingTimestampFile === filename) setEditingTimestampFile(null);
      // 如果删除的是灯箱中当前图片，关闭灯箱或调整索引
      if (lightboxIndex !== null && screenshots[lightboxIndex]?.filename === filename) {
        if (screenshots.length <= 1) {
          setLightboxIndex(null);
        } else {
          setLightboxIndex(Math.min(lightboxIndex, screenshots.length - 2));
        }
      }
      showToast('截图已删除');
    } catch (err: any) {
      showErrorToast(err.message || '删除失败');
    }
  }

  async function handleSaveTimestamp(filename: string) {
    if (!id) return;
    const parseValue = (value: string, min: number, max: number, label: string): number | undefined => {
      if (value === '') return undefined;
      const parsed = Number(value);
      if (!Number.isInteger(parsed) || parsed < min || parsed > max) throw new Error(`${label}应在 ${min}-${max} 之间`);
      return parsed;
    };
    try {
      const info = {
        episode: parseValue(timestampForm.episode || '1', 1, 999, '集数') || 1,
        hours: parseValue(timestampForm.hours, 0, 23, '小时'),
        minutes: parseValue(timestampForm.minutes, 0, 59, '分钟'),
        seconds: parseValue(timestampForm.seconds, 0, 59, '秒数'),
      };
      const updated = await cloudApi.movie.updateScreenshotInfo(id, filename, info);
      setScreenshots((previous) => previous.map((shot) => shot.filename === filename ? updated : shot));
      setEditingTimestampFile(null);
    } catch (err: any) {
      showErrorToast(err.message || '保存失败');
    }
  }

  function startEditTimestamp(shot: ScreenshotInfo) {
    setTimestampForm({
      episode: String(shot.episode ?? 1),
      hours: shot.hours != null ? String(shot.hours) : '',
      minutes: shot.minutes != null ? String(shot.minutes) : '',
      seconds: shot.seconds != null ? String(shot.seconds) : '',
    });
    setEditingTimestampFile(shot.filename);
  }

  function formatTimestamp(shot: ScreenshotInfo): string {
    if (shot.episode == null) return '';
    const h = String(shot.hours ?? 0).padStart(2, '0');
    const m = String(shot.minutes ?? 0).padStart(2, '0');
    const s = String(shot.seconds ?? 0).padStart(2, '0');
    return `第${shot.episode}集 · ${h}:${m}:${s}`;
  }

  // 计算平均个人评分
  const avgPersonalRating = useMemo(() => {
    const rated = entries.filter(e => e.rating > 0);
    if (rated.length === 0) return null;
    const sum = rated.reduce((acc, e) => acc + e.rating, 0);
    return (sum / rated.length).toFixed(1);
  }, [entries]);

  if (!movie) {
    if (loadError) {
      return (
        <div>
          <Header title="影视详情" subtitle="加载失败" showAdd={false} />
          <ErrorState
            description="无法加载这部影视的详情。请检查网络或登录状态后重试。"
            onRetry={() => { void loadMovie(); }}
          />
        </div>
      );
    }
    return <LoadingSkeleton rows={5} />;
  }

  const statusConfig: Record<string, { label: string; cls: string }> = {
    '在看': { label: '追剧中', cls: 'active-watching' },
    '已看完': { label: '已看完', cls: 'active-watched' },
    '想看': { label: '想看', cls: 'active-want' },
  };

  // 进度百分比 = 当前集 / 总集数
  // 显示用取整值；填充宽度必须用精确比例，否则右边缘落在格子中间、最后一格与空格之间就看不到缝
  const progressRatio = movie.progress?.totalEpisodes
    ? movie.progress.episode / movie.progress.totalEpisodes
    : 0;
  const progressPercent = Math.round(progressRatio * 100);

  /*
   * 剧集进度条：统一为"一集一段"的分段样式，不再按集数切换形态。
   * 段间距由 CSS 依据 --episode-count 自适应收窄（见 .progress-segmented），
   * 因此几百集的长剧也不会溢出或被固定间距糊成一片。
   */

  return (
    <div data-page-ready>
      <BackButton
        onClick={() => window.history.state?.idx > 0 ? navigate(-1) : navigate('/', { replace: true })}
        className="mb-6"
      />

      {/* Hero section */}
      {media?.id === movie.id && media.backdrop && (
        <DetailImage key={movie.id + media.backdrop} id={movie.id} file={media.backdrop} />
      )}
      <Panel className="detail-hero">
        {/* Poster */}
        <div className="detail-poster">
          {posterUrl ? (
            <img src={posterUrl} alt={movie.title} decoding="async" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-text-muted bg-bg-elevated">
              <AppIcon name="image" className="w-16 h-16" />
            </div>
          )}
        </div>

        {/* Info */}
        <div className="detail-info">
          {/* Title + actions */}
          <div className="flex items-baseline gap-3 mb-6">
            <h1 className="detail-original-title !mb-0">{movie.title}</h1>
            <button onClick={() => navigate(`/movie/${id}/edit`, { state: location.state })} className="edit-movie" title="编辑" aria-label="编辑">
              <AppIcon name="edit" className="w-4 h-4" />编辑
            </button>
          </div>
          {movie.titleOriginal && (
            <p className="text-text-muted text-sm -mt-2 mb-6">{movie.titleOriginal}</p>
          )}

          {/* Status switcher */}
          <div className="detail-status-switcher">
            {(['在看', '已看完', '想看'] as const).map((s) => (
              <ActionButton
                key={s}
                type="button"
                aria-pressed={movie.status === s}
                onClick={() => handleStatusChange(s)}
                className={`status-btn${movie.status === s ? ` ${statusConfig[s].cls}` : ''}`}
              >
                {statusConfig[s].label}
              </ActionButton>
            ))}
            {movie.status === '在看' && !!movie.progress?.totalEpisodes && (
              <span className="text-xs text-text-secondary">已看 {movie.progress.episode} / {movie.progress.totalEpisodes} 集</span>
            )}
          </div>

          {/* Rating row */}
          <div className="detail-rating-row">
            <div className="detail-public-rating">
              <span className="rating-num">{movie.rating ? movie.rating.toFixed(1) : '—'}</span>
              <span className="rating-label">公众评分</span>
            </div>
            {avgPersonalRating && (
              <>
                <div className="rating-divider" />
                <div className="detail-public-rating">
                  <span className="rating-num">{avgPersonalRating}</span>
                  <span className="rating-label">我的评分</span>
                </div>
              </>
            )}
          </div>

          {/* Meta grid */}
          <div className="detail-meta-grid">
            {movie.director && (
              <div className="meta-item">
                <span className="meta-label">导演</span>
                <span className="meta-value">{movie.director}</span>
              </div>
            )}
            {movie.cast && movie.cast.length > 0 && (
              <div className="meta-item relative" ref={castRef}>
                <span className="meta-label">主演</span>
                <span className="meta-value">
                  {movie.cast.slice(0, 2).join(' / ')}
                  {movie.cast.length > 2 && (
                    <button
                      type="button"
                      className="text-action inline-flex items-center cursor-pointer text-text-muted ml-1 gap-0.5 bg-transparent border-none"
                      onClick={() => setCastOpen(!castOpen)}
                      aria-expanded={castOpen}
                    >
                      <AppIcon name="chevronDown" className={`w-3 h-3 transition-transform ${castOpen ? 'rotate-180' : ''}`} />
                      <span className="text-xs">{castOpen ? '收起' : '更多'}</span>
                    </button>
                  )}
                </span>
                {castOpen && movie.cast.length > 2 && (
                  <div className="cast-popover absolute left-0 top-full z-50 mt-1 p-3 min-w-[180px]">
                    <div className="text-xs text-text-secondary leading-relaxed">
                      {movie.cast.map((name, i) => (
                        <span key={name}>{name}{i < movie.cast.length - 1 ? ' / ' : ''}</span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
            {movie.releaseDate && (
              <div className="meta-item">
                <span className="meta-label">{movie.progress ? '首播' : '上映'}</span>
                <span className="meta-value">{movie.releaseDate}</span>
              </div>
            )}
            {movie.progress?.totalEpisodes ? (
              <div className="meta-item">
                <span className="meta-label">集数</span>
                <span className="meta-value">共{movie.progress.totalEpisodes}集</span>
              </div>
            ) : movie.runtime > 0 ? (
              <div className="meta-item">
                <span className="meta-label">片长</span>
                <span className="meta-value">{movie.runtime}分钟</span>
              </div>
            ) : null}
            {movie.country && (
              <div className="meta-item">
                <span className="meta-label">国家</span>
                <span className="meta-value">{movie.country}</span>
              </div>
            )}
            {[...movie.genre, ...movie.tags.filter(tag => tag !== '置顶')].length > 0 && (
              <div className="meta-item">
                <span className="meta-label">类型</span>
                <span className="meta-value">
                  {[...movie.genre, ...movie.tags.filter(tag => tag !== '置顶')].join(' / ')}
                </span>
              </div>
            )}
          </div>


        </div>
      </Panel>

      {/* Synopsis */}
      {movie.synopsis && (
        <div className="mt-9">
          <h3 className="section-title">剧情简介</h3>
          {movie.synopsis.split(/\n+/).filter(Boolean).map((para, i) => (
            <p key={i} className="detail-synopsis">{para}</p>
          ))}
        </div>
      )}

      {media?.id === movie.id && media.credits.length > 0 && (
        <section className="mt-9">
          <h3 className="section-title">演职员</h3>
          <div className="flex gap-4 overflow-x-auto pb-2" aria-label="演职员照片" tabIndex={0}>
            {media.credits.map(person => (
              <figure key={movie.id + person.file} className="w-24 shrink-0">
                <DetailImage id={movie.id} file={person.file} portrait />
                <figcaption className="mt-2 text-sm truncate" title={person.name}>{person.name}</figcaption>
                <span className="text-xs text-text-muted">{person.role}</span>
              </figure>
            ))}
          </div>
        </section>
      )}
      {media?.id === movie.id && media.videos.length > 0 && (
        <section className="mt-9">
          <div className="flex justify-between items-baseline gap-4">
            <h3 className="section-title">预告片</h3>
            <a className="text-xs text-text-muted hover:text-accent" target="_blank" rel="noopener noreferrer"
              href={`https://search.bilibili.com/all?keyword=${encodeURIComponent([movie.title, movie.releaseDate?.slice(0, 4), '预告片'].join(' '))}`}>
              在 B 站搜预告
            </a>
          </div>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {media.videos.map(video => (
              <a key={video.key} className="flex gap-2 items-center p-3 rounded-lg border border-border hover:text-accent shrink-0 max-w-full"
                title={video.name} href={`https://www.youtube.com/watch?v=${video.key}`} target="_blank" rel="noopener noreferrer">
                <AppIcon name="watching" className="w-5 h-5 shrink-0" />
                <span className="truncate text-sm max-w-60">{video.name}</span>
              </a>
            ))}
          </div>
        </section>
      )}

      {/* Screenshots Photo Wall */}
      <div
        className="mt-9"
        onMouseEnter={() => setWallHovered(true)}
        onMouseLeave={() => setWallHovered(false)}
      >
        {/* 滚动容器 */}
        <div className="relative">
          {/* 左箭头 */}
          {scrollPos.left && wallHovered && (
            <button
              onClick={() => scrollScreenshots('left')}
              aria-label="向左滚动"
              className="absolute -left-3 top-[45%] -translate-y-1/2 z-20 w-8 h-8 rounded-md bg-bg-card border border-border text-text-secondary flex items-center justify-center shadow-md hover:bg-bg-elevated hover:text-text-primary transition-colors cursor-pointer"
            >
              <AppIcon name="chevronLeft" className="w-4 h-4" />
            </button>
          )}

          <div
            ref={scrollRef}
            onScroll={updateScrollState}
            className="flex gap-3 overflow-x-auto"
            style={{ scrollbarWidth: 'none' }}
          >
          {screenshots.map((shot, i) => {
            const tsLabel = formatTimestamp(shot);
            const isEditing = editingTimestampFile === shot.filename;
            return (
            <div
              key={shot.filename}
              className="flex-shrink-0 flex flex-col gap-1.5"
              style={{ width: 'calc((100% - 1.5rem) / 3)' }}
            >
              <div className="relative aspect-video rounded-lg overflow-hidden border border-border group bg-bg-elevated w-full">
                {/* 缩略图本体作为可聚焦按钮；删除按钮提为同级，避免按钮嵌套 */}
                <button
                  type="button"
                  onClick={() => setLightboxIndex(i)}
                  aria-label={`查看第 ${i + 1} 张截图大图`}
                  className="absolute inset-0 w-full h-full p-0 border-none bg-transparent cursor-pointer"
                >
                  <ScreenshotThumbnail
                    filename={shot.filename}
                    alt=""
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </button>
                <ActionButton
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setDeletingScreenshotFile(shot.filename); }}
                  className="hover-reveal screenshot-delete-btn absolute top-1.5 right-1.5 z-10 w-7 h-7 rounded-full bg-black/60 text-white flex items-center justify-center text-sm border-none cursor-pointer"
                  title="删除截图" aria-label={`删除第 ${i + 1} 张截图`}
                >
                  <AppIcon name="close" />
                </ActionButton>
              </div>

              {/* 时间戳区域 */}
              {isEditing ? (
                <div className="screenshot-timestamp-edit" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center gap-1 flex-wrap">
                    <span className="text-[10px] text-text-muted">第</span>
                    <input
                      type="number" min={1} max={999} placeholder="1"
                      value={timestampForm.episode}
                      onChange={(e) => setTimestampForm({ ...timestampForm, episode: e.target.value })}
                      className="screenshot-timestamp-input"
                    />
                    <span className="text-[10px] text-text-muted">集</span>
                    <span className="text-[10px] text-text-muted mx-0.5">·</span>
                    <input
                      type="number" min={0} max={23} placeholder="0"
                      value={timestampForm.hours}
                      onChange={(e) => setTimestampForm({ ...timestampForm, hours: e.target.value })}
                      className="screenshot-timestamp-input"
                      style={{ width: 26 }}
                    />
                    <span className="text-[10px] text-text-muted">:</span>
                    <input
                      type="number" min={0} max={59} placeholder="0"
                      value={timestampForm.minutes}
                      onChange={(e) => setTimestampForm({ ...timestampForm, minutes: e.target.value })}
                      className="screenshot-timestamp-input"
                      style={{ width: 26 }}
                    />
                    <span className="text-[10px] text-text-muted">:</span>
                    <input
                      type="number" min={0} max={59} placeholder="0"
                      value={timestampForm.seconds}
                      onChange={(e) => setTimestampForm({ ...timestampForm, seconds: e.target.value })}
                      className="screenshot-timestamp-input"
                      style={{ width: 26 }}
                    />
                    <button
                      onClick={() => handleSaveTimestamp(shot.filename)}
                      className="w-5 h-5 rounded bg-accent text-on-accent flex items-center justify-center border-none cursor-pointer flex-shrink-0"
                      title="保存" aria-label="保存时间戳"
                    >
                      <AppIcon name="check" className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className={`screenshot-timestamp ${tsLabel ? '' : 'screenshot-timestamp-empty'}`}
                  onClick={() => startEditTimestamp(shot)}
                  title={tsLabel || '点击填写时间戳'}
                  aria-label={tsLabel ? `编辑时间戳：${tsLabel}` : '填写截图时间戳'}
                >
                  {tsLabel || '点击标注 · 第几集 时:分:秒'}
                </button>
              )}
            </div>
          )})}
          <label
            className="flex-shrink-0 cursor-pointer"
            style={{ width: 'calc((100% - 1.5rem) / 3)' }}
            onMouseEnter={() => setUploadHovered(true)}
            onMouseLeave={() => setUploadHovered(false)}
          >
            <div className="aspect-video rounded-lg border border-dashed border-border flex flex-col items-center justify-center hover:border-accent transition-colors gap-1 w-full">
              <AppIcon name="add" className="w-6 h-6 text-text-muted" />
              <span className="text-xs text-text-muted">{uploadingScreenshots ? '上传中…' : uploadHovered ? 'Ctrl+V 粘贴' : '上传截图'}</span>
            </div>
            <input
              type="file"
              accept="image/*"
              multiple
              disabled={uploadingScreenshots}
              className="hidden"
              onChange={handleUploadScreenshots}
            />
          </label>
        </div>

          {/* 右箭头 */}
          {scrollPos.right && wallHovered && (
            <button
              onClick={() => scrollScreenshots('right')}
              aria-label="向右滚动"
              className="absolute -right-3 top-[45%] -translate-y-1/2 z-20 w-8 h-8 rounded-md bg-bg-card border border-border text-text-secondary flex items-center justify-center shadow-md hover:bg-bg-elevated hover:text-text-primary transition-colors cursor-pointer"
            >
              <AppIcon name="chevronRight" className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Screenshot Lightbox */}
      {lightboxIndex !== null && screenshots[lightboxIndex] && (
        <div
          className="fixed inset-0 z-[300] bg-black/80 flex items-center justify-center"
          onClick={() => setLightboxIndex(null)}
        >
          {/* 关闭按钮 */}
          <button
            onClick={() => setLightboxIndex(null)}
            aria-label="关闭灯箱"
            className="absolute top-5 right-5 preview-control w-11 h-11 rounded-full bg-white/10 text-white flex items-center justify-center border-none cursor-pointer hover:bg-white/20 transition-colors z-10"
          >
            <AppIcon name="close" className="w-5 h-5" />
          </button>

          {/* 删除按钮 */}
          <button
            onClick={(e) => { e.stopPropagation(); setDeletingScreenshotFile(screenshots[lightboxIndex].filename); }}
            className="absolute top-5 right-[4.5rem] preview-control w-11 h-11 rounded-full bg-white/10 text-white flex items-center justify-center border-none cursor-pointer hover:bg-white/20 transition-colors z-10"
            title="删除" aria-label="删除当前截图"
          >
            <AppIcon name="trash" className="w-4 h-4" />
          </button>

          {/* 上一张 */}
          {lightboxIndex > 0 && (
            <button
              onClick={(e) => { e.stopPropagation(); setLightboxIndex(lightboxIndex - 1); }}
              aria-label="上一张"
              className="absolute left-5 top-1/2 -translate-y-1/2 preview-control w-11 h-11 rounded-full bg-white/10 text-white flex items-center justify-center border-none cursor-pointer hover:bg-white/20 transition-colors z-10"
            >
              <AppIcon name="chevronLeft" className="w-5 h-5" />
            </button>
          )}

          {/* 下一张 */}
          {lightboxIndex < screenshots.length - 1 && (
            <button
              onClick={(e) => { e.stopPropagation(); setLightboxIndex(lightboxIndex + 1); }}
              aria-label="下一张"
              className="absolute right-5 top-1/2 -translate-y-1/2 preview-control w-11 h-11 rounded-full bg-white/10 text-white flex items-center justify-center border-none cursor-pointer hover:bg-white/20 transition-colors z-10"
            >
              <AppIcon name="chevronRight" className="w-5 h-5" />
            </button>
          )}

          {/* 计数 */}
          <div className="absolute bottom-6 left-1/2 -translate-x-1/2 text-white/80 text-sm bg-black/40 px-3 py-1 rounded-full">
            {lightboxIndex + 1} / {screenshots.length}
          </div>

          {/* 大图（懒加载原图） */}
          <ScreenshotImage
            filename={screenshots[lightboxIndex].filename}
          />
        </div>
      )}

      {/* Progress Card — 综艺：按期分组的进度方块 */}
      {movie.mediaType === '综艺' && localSegs && (() => {
        const segs = localSegs;
        const filled = segs.filter(s => s.label.trim()).length;
        const groups = groupSegments(segs);
        const commitSegs = (newSegs: ProgressSegment[]) => {
          // 同步更新 ref：用户在上一次 render 之前连续点两次时，第二次也能
          // 基于最新值计算，而不是拿到旧闭包。
          localSegsRef.current = newSegs;
          setLocalSegs(newSegs);
          // 回滚目标是「最后一次被服务端确认的状态」，而不是调用前的本地状态：
          // 编辑分段名时 onChange 已经乐观改过本地值，拿本地值回滚会回滚到半成品。
          const confirmed = (movie.progress?.segments ?? []).map((segment) => ({ ...segment }));
          const requestId = ++segmentsWriteSeq.current;
          // 串行化写入：后一次请求一定等前一次完成后再发；只把最新一次响应
          // 应用到界面，避免较旧的响应后到、把刚编辑的分段覆盖回去。
          const write = segmentsWriteChain.current
            .catch(() => undefined)
            .then(async () => {
              try {
                // 只提交 progress：不要 spread 整个 movie 快照，否则会用旧数据
                // 覆盖其它字段（例如并发修改的状态、海报等）。
                const updated = await cloudApi.movie.update(id!, {
                  progress: {
                    episode: newSegs.filter((segment) => segment.label.trim()).length,
                    totalEpisodes: newSegs.length,
                    segments: newSegs,
                  },
                });
                if (requestId === segmentsWriteSeq.current) {
                  setMovie(updated);
                  void refreshDiary();
                }
              } catch (err) {
                if (requestId !== segmentsWriteSeq.current) return;
                // 失败时以服务端最后一次确认的状态为准；取不到再退回本地旧值。
                const latest = await cloudApi.movie.getById(id!).catch(() => null);
                if (latest) setMovie(latest);
                else setLocalSegs(confirmed);
                showErrorToast((err as Error).message || '进度保存失败，请重试');
              }
            });
          segmentsWriteChain.current = write;
        };
        // 新增分段插在所属期的末尾、并继承该期的期号，所以只填「下」「加更上」也不会丢期号。
        const insertAfter = (index: number) => {
          const next = [...segs];
          next.splice(index + 1, 0, { period: segs[index]?.period ?? '', label: '' });
          setLocalSegs(next);
        };
        /**
         * “添加一期”：默认生成下一期（按现有最大数字期号 +1），并立刻成组。
         *
         * 期号本身是自由文本，「第 N 期」只是新建时的默认值：用户若写了「特别篇」这类
         * 自定义期号，它不参与 +1（无法推算），改标题即可，不会被程序改写。
         *
         * 新一期默认带 `上` 分段名。注意本模型里「已看」等价于「分段名非空」，因此新一期
         * 初始显示为已看——这是已知代价，想要“已排期但未看”需要再引入 watched 字段。
         */
        const appendNextPeriod = () => {
          const current = localSegsRef.current ?? segs;
          const segment = nextPeriodSegment(current);
          // 必须走 commitSegs：只改 localSegs 的话界面显示“已添加”，
          // 但刷新/离开页面后这一期就丢了。
          commitSegs([...current, segment]);
          showToast(`已添加「${segment.period}${segment.label}」，标题与方块都可点击改名`);
        };

        /**
         * 展示顺序：最新添加的一期在最上面。
         *
         * 不能按期号数值排：期号现在是自由文本（先导片、特别篇、SP1…），数值推不出先后，
         * 而 `groupSegments` 是按「最早在前」的数据顺序输出的。所以这里反转数组
         * （reverse 不改原数组），让「刚加的那一期」始终出现在卡片顶部。
         */
        const displayGroups = [...groups].reverse();
        // 折叠时只留「最新添加的那一期」：取 maxIndex（组内最后一条记录的下标）最大的组，
        // 它也是 displayGroups 的第一项——所以无论新期号是第 N 期还是纯文字，折叠后都在最上面。
        const latestGroup = groups.reduce<SegmentGroup | null>(
          (latest, group) => (latest === null || group.maxIndex > latest.maxIndex ? group : latest),
          null,
        );
        const collapsible = groups.length > 1;
        const visibleGroups = (collapsible && !segmentExpanded)
          ? (latestGroup ? [latestGroup] : [])
          : displayGroups;

        return (
          <Panel className="stat-card-contained mt-9">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-baseline gap-2">
                <span className="text-sm font-semibold text-text-primary">追剧进度</span>
                <span className="text-xs text-text-muted">{filled}/{segs.length} 已看</span>
              </div>
              {collapsible && (
                <button
                  type="button"
                  className="segment-toggle"
                  onClick={() => setSegmentExpanded(prev => !prev)}
                  aria-expanded={segmentExpanded}
                  aria-label={segmentExpanded ? '仅显示最新一期' : '显示全部期数'}
                >
                  <span className="control-text">{segmentExpanded ? '收起' : `展开全部（${groups.length} 期）`}</span>
                  <AppIcon name={segmentExpanded ? 'chevronUp' : 'chevronDown'} />
                </button>
              )}
            </div>

            <div className="segment-groups">
              {visibleGroups.map(group => (
                <div className="segment-group" key={group.id}>
                  <div className="segment-group-head">
                    {/* 期号即组标题，完全自由文本、可直接编辑：改一处，整期跟随（见 lib/segmentGroups.renamePeriod）。
                        程序只做 trim，不把「5」补成「第 5 期」，所以「先导片」「第五期」「SP1」等写法都按原样存下来。 */}
                    <span className="segment-group-name segment-period-edit">
                      <input
                        type="text"
                        className="segment-period-input"
                        title="点击可修改本期期号（整期一起改）"
                        aria-label={`期号「${group.title}」，可直接修改（整期一起改）`}
                        value={editingPeriod?.id === group.id ? editingPeriod.draft : group.title}
                        /* 宽度按真实字体测量后增长，自定义期号（先导片、特别篇、SP1…）不会被截断 */
                        style={{ width: getPeriodInputWidth(editingPeriod?.id === group.id ? editingPeriod.draft : group.title) }}
                        onFocus={() => setEditingPeriod({ id: group.id, draft: group.title })}
                        onChange={(e) => setEditingPeriod({ id: group.id, draft: e.target.value })}
                        onBlur={() => {
                          const draft = editingPeriod?.draft ?? '';
                          setEditingPeriod(null);
                          const next = renamePeriod(segs, group.title, draft);
                          // 标题没变（含只改了首尾空格、或清空后按未修改处理）就不写回，避免无意义请求
                          if (next.every((segment, i) => segment.period === segs[i].period)) return;
                          commitSegs(next);
                        }}
                        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setEditingPeriod(null); e.currentTarget.blur(); } }}
                      />
                    </span>
                    <span className="segment-group-line" />
                    <span className="segment-group-count">{countWatched(group)}/{group.items.length}</span>
                  </div>
                  <div className="segment-row">
                    {group.items.map(item => (
                      editingSegment === item.index ? (
                        <input
                          key={item.index}
                          type="text"
                          autoFocus
                          /* 只编辑分段名：期号由组标题（上一行）负责；若粘贴了带期号的完整名称，
                             blur 时会按文本里的期号归位到对应期。用 defaultValue 以免打字过程中
                             被解析结果改写（受控 value 会把「第5期上」立刻吃成「上」）。 */
                          defaultValue={segs[item.index].label}
                          onChange={(e) => {
                            const next = [...localSegsRef.current!];
                            next[item.index] = parseSegmentText(e.target.value, segs[item.index].period);
                            setLocalSegs(next);
                          }}
                          onBlur={() => {
                            setEditingSegment(null);
                            const next = localSegsRef.current!;
                            const edited = next[item.index];
                            // 清空即删除该分段；全部删光时保留一个空位，避免出现空的进度卡。
                            if (!edited?.label.trim()) {
                              const trimmed = [...next];
                              trimmed.splice(item.index, 1);
                              if (trimmed.length === 0) trimmed.push({ period: '', label: '' });
                              commitSegs(trimmed);
                              return;
                            }
                            const saved = movie.progress!.segments?.[item.index];
                            if (!saved || saved.period !== edited.period || saved.label !== edited.label) {
                              commitSegs(next);
                            }
                          }}
                          onKeyDown={(e) => { if (e.key === 'Escape') setEditingSegment(null); if (e.key === 'Enter') e.currentTarget.blur(); }}
                          className="segment-edit-input"
                          style={{ width: getSegmentInputWidth(segs[item.index].label) }}
                        />
                      ) : (
                        <span className="segment-cell" key={item.index}>
                          <button
                            type="button"
                            className={`segment-item ${item.watched ? 'is-watched' : ''}`}
                            aria-label={item.watched ? `改名「${item.raw}」` : `命名第 ${item.index + 1} 个分段`}
                            onClick={() => setEditingSegment(item.index)}
                          >
                            <span className="control-text">{item.watched ? item.label : `#${item.index + 1}`}</span>
                          </button>
                          <button
                            type="button"
                            className="segment-remove"
                            onClick={() => {
                              const next = [...segs];
                              next.splice(item.index, 1);
                              if (next.length === 0) next.push({ period: '', label: '' });
                              commitSegs(next);
                            }}
                            aria-label={`删除 ${item.raw || `第 ${item.index + 1} 个分段`}`}
                          ><AppIcon name="close" /></button>
                        </span>
                      )
                    ))}
                    <button
                      type="button"
                      onClick={() => insertAfter(group.items[group.items.length - 1].index)}
                      className="segment-add"
                      aria-label={`在 ${group.title} 末尾加一行`}
                    >
                      <AppIcon name="add" className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="segment-actions">
              <button type="button" onClick={appendNextPeriod} className="segment-add-text">
                <AppIcon name="add" className="w-3 h-3" />
                <span className="control-text">添加一期</span>
              </button>
            </div>
          </Panel>
        );
      })()}

      {/* Progress Card — 剧集：分段进度条 */}
      {movie.mediaType !== '综艺' && movie.progress?.totalEpisodes ? (
        <Panel className="stat-card-contained mt-9">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-baseline gap-2">
              <span className="text-sm font-semibold text-text-primary">追剧进度</span>
              <span className="text-xs text-text-muted">共 {movie.progress.totalEpisodes} 集</span>
            </div>
            <span className="watch-episode-chip">
              <span className="control-text">{movie.progress.episode > 0 ? `第${movie.progress.episode}集` : '未开始'}</span>
            </span>
          </div>
          <div className="flex items-center gap-2 mb-4">
            <div
              className="progress-segmented"
              style={{ '--episode-count': movie.progress.totalEpisodes } as React.CSSProperties}
              role="progressbar"
              aria-label="追剧进度"
              aria-valuemin={0}
              aria-valuemax={movie.progress.totalEpisodes}
              aria-valuenow={movie.progress.episode}
              aria-valuetext={`已看 ${movie.progress.episode} / ${movie.progress.totalEpisodes} 集`}
            >
              {Array.from({ length: movie.progress.totalEpisodes }, (_, i) => (
                <span
                  key={i}
                  className={i < movie.progress!.episode ? 'is-done' : ''}
                />
              ))}
            </div>
            <span className="text-xs text-text-secondary font-semibold tabular-nums min-w-[34px] text-right flex-shrink-0">{progressPercent}%</span>
          </div>
          <div className="flex items-center gap-2">
            <ActionButton type="button" onClick={() => setShowProgress(true)} className="btn btn-secondary btn-sm">
              更新进度
            </ActionButton>
            <ActionButton type="button" onClick={handleNextEpisode} className="btn btn-primary btn-sm" title="下一集" disabled={updatingProgress}>
              下一集
            </ActionButton>
          </div>
        </Panel>
      ) : null}

      {/* Watch records */}
      <div className="diary-section mt-9">
        <div className="diary-section-header">
          <span className="diary-section-title">追剧记录 ({entries.length})</span>
          <ActionButton onClick={() => { setEditingEntryId(null); setDiaryForm({ watchDate: getLocalDateStr(), watchTime: getLocalTimeStr(), rating: 0, review: '' }); setShowAddDiary(true); }} className="btn btn-secondary btn-sm">
            添加
          </ActionButton>
        </div>
        {entries.length === 0 ? (
          <p className="text-text-muted text-sm py-4">暂无追剧记录</p>
        ) : (
          <div>
            {(recordsExpanded || entries.length <= 5 ? entries : entries.slice(0, 5)).map((entry) => (
              <div key={entry.id} className="diary-entry">
                <div className="flex items-start gap-3">
                  {/* 海报缩略图 */}
                  <div className="w-10 h-[60px] min-w-[40px] rounded overflow-hidden border border-border flex-shrink-0">
                    {posterUrl ? (
                      <img src={posterUrl} alt="" className="w-full h-full object-cover" loading="lazy" decoding="async" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-text-muted bg-bg-elevated">
                        <AppIcon name="image" className="w-4 h-4" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="diary-entry-header">
                      <span className="diary-entry-date">{entry.watchDate}{entry.watchTime ? ` ${entry.watchTime}` : ''} 记录</span>
                      <div className="flex items-center gap-1.5">
                        {entry.rating > 0 && (
                          <div className="flex items-center gap-2">
                            <StarRating value={entry.rating} readOnly size={14} />
                            <span className="text-xs text-text-muted font-medium">{entry.rating}</span>
                          </div>
                        )}
                        <button
                          onClick={() => {
                            setEditingEntryId(entry.id);
                            setDiaryForm({
                              watchDate: entry.watchDate,
                              watchTime: entry.watchTime || '',
                              rating: entry.rating,
                              review: entry.review || '',
                            });
                            setShowAddDiary(true);
                          }}
                          className="icon-action"
                          title="编辑此追剧记录" aria-label="编辑此追剧记录"
                        >
                          <AppIcon name="edit" className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setDeletingEntryId(entry.id)}
                          className="icon-action"
                          title="删除此追剧记录" aria-label="删除此追剧记录"
                        >
                          <AppIcon name="close" className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    {entry.review && (
                      <p className="diary-entry-review">{entry.review}</p>
                    )}
                  </div>
                </div>
              </div>
            ))}
            {entries.length > 5 && (
              <ActionButton
                onClick={() => setRecordsExpanded(!recordsExpanded)}
                className="btn btn-secondary btn-sm mt-3"
              >
                {recordsExpanded ? '收起' : `展开全部 (${entries.length})`}
              </ActionButton>
            )}
          </div>
        )}
      </div>

      {/* Automatic diary */}
      <div className="diary-section mt-9">
        <div className="diary-section-header">
          <span className="diary-section-title">观影日记 ({diaryEntries.length})</span>
        </div>
        {diaryEntries.length === 0 ? (
          <p className="text-text-muted text-sm py-4">暂无自动观影日记</p>
        ) : (
          <div>
            {(diaryExpanded || diaryEntries.length <= 5 ? diaryEntries : diaryEntries.slice(0, 5)).map((entry) => (
              <div key={entry.id} className="diary-entry">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-[60px] min-w-[40px] rounded overflow-hidden border border-border flex-shrink-0">
                    {posterUrl ? (
                      <img src={posterUrl} alt="" className="w-full h-full object-cover" loading="lazy" decoding="async" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-text-muted bg-bg-elevated">
                        <AppIcon name="image" className="w-4 h-4" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="diary-entry-header">
                      <span className="diary-entry-date">
                        {entry.watchDate}{entry.watchTime ? ` ${entry.watchTime}` : ''}
                      </span>
                      <button
                        onClick={() => setDeletingDiaryEntryId(entry.id)}
                        className="icon-action"
                        title="删除此观影日记" aria-label="删除此观影日记"
                      >
                        <AppIcon name="close" className="w-4 h-4" />
                      </button>
                    </div>
                    {entry.review && (
                      <p className="diary-entry-review">{entry.review}</p>
                    )}
                  </div>
                </div>
              </div>
            ))}
            {diaryEntries.length > 5 && (
              <ActionButton
                onClick={() => setDiaryExpanded(!diaryExpanded)}
                className="btn btn-secondary btn-sm mt-3"
              >
                {diaryExpanded ? '收起' : `展开全部 (${diaryEntries.length})`}
              </ActionButton>
            )}
          </div>
        )}
      </div>

      {/* Add / Edit Watch Record Modal */}
      <Modal open={showAddDiary} onClose={() => { setShowAddDiary(false); }} title={editingEntryId ? '编辑追剧记录' : '添加追剧记录'}>
        <div className="flex flex-col gap-4">
          <div>
            <label className="form-label">观看日期</label>
            <p className="text-sm text-text-primary mt-0.5">{diaryForm.watchDate} {diaryForm.watchTime || ''}</p>
          </div>
          <div>
            <label className="form-label">个人评分（选填）</label>
            <StarRating value={diaryForm.rating} onChange={(v) => setDiaryForm({ ...diaryForm, rating: v })} size={28} />
          </div>
          <div>
            <label className="form-label" htmlFor="watch-record-review">短评</label>
            <Input.TextArea id="watch-record-review" value={diaryForm.review} onChange={value => setDiaryForm({ ...diaryForm, review: value })}
              rows={3} className="review-textarea resize-none" placeholder="写下你的感受..." />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <ActionButton onClick={() => { setShowAddDiary(false); }} className="btn btn-ghost">取消</ActionButton>
            <ActionButton onClick={editingEntryId ? handleUpdateDiary : handleAddDiary} className="btn btn-primary">
              {editingEntryId ? '更新' : '保存'}
            </ActionButton>
          </div>
        </div>
      </Modal>

      {/* Update Progress Modal */}
      <Modal open={showProgress} onClose={() => setShowProgress(false)} title="更新追剧进度" width="380px">
        <div className="flex flex-col gap-4">
          <div>
            <label className="form-label">当前集号</label>
            <Input type="number" min={0} max={movie.progress?.totalEpisodes || 1} value={String(progressForm.episode)}
              onChange={value => setProgressForm({ episode: Math.min(movie.progress?.totalEpisodes || 1, Math.max(0, Number(value) || 0)) })}
              className="form-input" />
          </div>
          {movie.progress?.totalEpisodes && (
            <div className="text-xs text-text-muted">
              共 {movie.progress.totalEpisodes} 集 · 当前第 {progressForm.episode} 集
            </div>
          )}
          <div className="flex items-center justify-between">
            <ActionButton
              onClick={() => {
                setProgressForm({ episode: movie.progress?.totalEpisodes || 1 });
              }}
              className="btn btn-ghost btn-sm"
              type="button"
            >
              全部看完
            </ActionButton>
            <div className="flex gap-2.5">
              <ActionButton onClick={() => setShowProgress(false)} className="btn btn-ghost">取消</ActionButton>
              <ActionButton onClick={handleUpdateProgress} className="btn btn-primary">更新</ActionButton>
            </div>
          </div>
        </div>
      </Modal>

      <FinishWatchingModal
        open={showFinishWatching}
        movieTitle={movie.title}
        onClose={() => setShowFinishWatching(false)}
        onComplete={handleFinishWatching}
      />

      {/* Delete Confirm */}
      <Modal open={showDeleteConfirm} onClose={() => setShowDeleteConfirm(false)} title="确认删除" width="400px">
        <p className="text-text-secondary text-sm mb-5">确定要删除「{movie.title}」吗？此操作不可撤销。</p>
        <div className="flex gap-3 justify-end">
          <ActionButton onClick={() => setShowDeleteConfirm(false)} className="btn btn-ghost">取消</ActionButton>
          <ActionButton onClick={handleDelete} className="btn btn-danger">删除</ActionButton>
        </div>
      </Modal>

      {/* Delete Screenshot Confirm — 照片墙删除不可撤销，必须二次确认 */}
      <Modal
        open={Boolean(deletingScreenshotFile)}
        onClose={() => setDeletingScreenshotFile(null)}
        title="删除截图"
        width="400px"
      >
        <p className="text-text-secondary text-sm mb-5">
          {pendingDeleteLabel
            ? `确定要删除「${pendingDeleteLabel}」这张截图吗？此操作不可撤销。`
            : '确定要删除这张截图吗？此操作不可撤销。'}
        </p>
        <div className="flex gap-3 justify-end">
          <ActionButton onClick={() => setDeletingScreenshotFile(null)} className="btn btn-ghost">取消</ActionButton>
          <ActionButton
            onClick={() => {
              const filename = deletingScreenshotFile;
              if (!filename) return;
              // 先关弹窗再执行：handleDeleteScreenshot 会按删除结果调整灯箱索引或关闭灯箱
              setDeletingScreenshotFile(null);
              handleDeleteScreenshot(filename);
            }}
            className="btn btn-danger"
          >
            删除
          </ActionButton>
        </div>
      </Modal>

      {/* Delete Watch Record Confirm */}
      <Modal open={Boolean(deletingEntryId)} onClose={() => setDeletingEntryId(null)} title="删除追剧记录" width="400px">
        <p className="text-text-secondary text-sm mb-5">确定要删除这条追剧记录吗？</p>
        <div className="flex gap-3 justify-end">
          <ActionButton onClick={() => setDeletingEntryId(null)} className="btn btn-ghost">取消</ActionButton>
          <ActionButton
            onClick={() => deletingEntryId && handleDeleteEntry(deletingEntryId)}
            className="btn btn-danger"
          >
            删除
          </ActionButton>
        </div>
      </Modal>

      <Modal open={Boolean(deletingDiaryEntryId)} onClose={() => setDeletingDiaryEntryId(null)} title="删除观影日记" width="400px">
        <p className="text-text-secondary text-sm mb-5">确定要删除这条观影日记吗？</p>
        <div className="flex gap-3 justify-end">
          <ActionButton onClick={() => setDeletingDiaryEntryId(null)} className="btn btn-ghost">取消</ActionButton>
          <ActionButton
            onClick={() => deletingDiaryEntryId && handleDeleteDiaryEntry(deletingDiaryEntryId)}
            className="btn btn-danger"
          >
            删除
          </ActionButton>
        </div>
      </Modal>

    </div>
  );
}
