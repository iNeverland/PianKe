import FinishWatchingModal from './FinishWatchingModal';
import { cloudApi } from '@/lib/cloudApi';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import type { MovieSummary } from '@shared/types/index';
import ContextMenu from '@/components/common/ContextMenu';
import type { ContextMenuItem } from '@/components/common/ContextMenu';
import Modal from '@/components/common/Modal';
import { showErrorToast, showToast } from '@/components/common/Toast';
import AppIcon from '@/components/common/AppIcon';
import { useInView } from '@/hooks/useInView';

interface MovieCardProps {
  recent?: boolean;
  movie: MovieSummary;
  onStatusChange?: () => void;
  onDelete?: (id: string) => void;
}

const statusConfig: Record<string, { label: string; cls: string }> = {
  '在看': { label: '追剧中', cls: 'watching' },
  '已看完': { label: '已看完', cls: 'watched' },
  '想看': { label: '想看', cls: 'want' },
};

export default function MovieCard({ movie, recent, onStatusChange, onDelete }: MovieCardProps) {
  const navigate = useNavigate();
  const [finishing, setFinishing] = useState(false);
  const status = statusConfig[movie.status];
  const [posterUrl, setPosterUrl] = useState<string | null>(null);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [posterLoading, setPosterLoading] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  // 卡片接近视口后才解析/下载海报，避免首页一次性为几十张卡片发请求。
  const { ref: cardRef, inView } = useInView<HTMLButtonElement>();
  const posterImgRef = useRef<HTMLImageElement | null>(null);
  const retryPoster = useRef<((failedUrl?: string) => void) | null>(null);

  useEffect(() => {
    let active = true;
    retryPoster.current = null;
    setPosterUrl(null);
    setImgLoaded(false);
    if (!inView || !movie.posterThumbPath) {
      setPosterLoading(false);
      return () => { active = false; };
    }
    const loadOriginal = (failedUrl?: string) => {
      retryPoster.current = null;
      void load(false, failedUrl);
    };
    async function load(thumbnail: boolean, failedUrl?: string) {
      setPosterLoading(true);
      let url: string | null = null;
      try {
        url = await (thumbnail ? cloudApi.movie.getPosterCardUrl(movie.id) : cloudApi.movie.getPosterUrl(movie.id));
      } catch {
        // 缩略图请求失败后仍可尝试原图。
      }
      if (!active) return;
      if (!url && thumbnail) {
        loadOriginal();
        return;
      }
      setImgLoaded(false);
      setPosterUrl(url === failedUrl ? null : url);
      setPosterLoading(false);
    }
    retryPoster.current = loadOriginal;
    void load(true);
    return () => {
      active = false;
      retryPoster.current = null;
    };
  }, [inView, movie.id, movie.posterThumbPath]);

  // blob URL 可能已经解码完成，早于 onLoad 监听；用 img.complete 兜底，
  // 避免缓存命中时图片一直停在 opacity:0 的骨架屏状态。
  useEffect(() => {
    if (posterUrl && posterImgRef.current?.complete && posterImgRef.current.naturalWidth > 0) setImgLoaded(true);
  }, [posterUrl]);

  const handleImgLoad = useCallback(() => setImgLoaded(true), []);
  const handleImgError = useCallback(() => {
    const failedUrl = posterImgRef.current?.src;
    setPosterUrl(null);
    if (retryPoster.current) {
      retryPoster.current(failedUrl);
      return;
    }
    // 海报 URL 失效/离线时回退到占位图标，避免骨架屏与评分/状态徽标永久隐藏。
    setImgLoaded(true);
    setPosterLoading(false);
  }, []);

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ x: e.clientX, y: e.clientY });
  };

  /** 键盘打开菜单：Shift+F10 / 菜单键（Windows 约定，满足 WCAG 2.1.1 键盘可达） */
  const handleCardKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
      e.preventDefault();
      const rect = e.currentTarget.getBoundingClientRect();
      setContextMenu({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
    }
  };

  // 触摸长按等同于右键打开菜单（部分 WebView 不派发 contextmenu 事件）
  const longPressTimer = useRef<number | null>(null);
  const cancelLongPress = useCallback(() => {
    if (longPressTimer.current !== null) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  }, []);
  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType !== 'touch') return;
    const { clientX, clientY } = e;
    cancelLongPress();
    longPressTimer.current = window.setTimeout(() => setContextMenu({ x: clientX, y: clientY }), 550);
  };
  useEffect(() => cancelLongPress, [cancelLongPress]);

  async function handleStatusChange(status: '在看' | '已看完' | '想看') {
    try {
      // 只提交 status：进度补全和状态日记由 cloudApi.movie.update 统一处理。
      // 不再先 getById 再 spread 整份快照，既省一次往返，也避免覆盖并发修改。
      await cloudApi.movie.update(movie.id, { status });
      showToast(`状态已更新为「${statusConfig[status]?.label || status}」`);
      onStatusChange?.();
    } catch (err: any) {
      showErrorToast(err.message || '操作失败');
    }
  }

  function handleDelete() {
    setContextMenu(null);
    setShowDeleteConfirm(true);
  }

  async function executeDelete() {
    setShowDeleteConfirm(false);
    try {
      await cloudApi.movie.delete(movie.id);
      showToast('已删除');
      onDelete?.(movie.id);
    } catch (err: any) {
      showErrorToast(err.message || '删除失败');
    }
  }

  const contextMenuItems: ContextMenuItem[] = [
    ...(movie.status !== '已看完' ? [{ label: '标记看完', onClick: () => setFinishing(true) }] : []),
    ...(movie.status !== '在看' ? [{ label: '开始观看', onClick: () => handleStatusChange('在看') }] : []),
    ...(movie.status !== '想看' ? [{ label: '加入想看', onClick: () => handleStatusChange('想看') }] : []),
    { label: '编辑', onClick: () => navigate(`/movie/${movie.id}/edit`) },
    { label: '删除', onClick: handleDelete, danger: true },
  ];

  const posterPending = Boolean(movie.posterThumbPath && !inView) || posterLoading || Boolean(posterUrl && !imgLoaded);

  return (
    <div className="movie-entry">
      <button
        ref={cardRef}
        onClick={() => { if (!contextMenu) navigate(`/movie/${movie.id}`); }}
        onContextMenu={handleContextMenu}
        onKeyDown={handleCardKeyDown}
        onPointerDown={handlePointerDown}
        onPointerUp={cancelLongPress}
        onPointerLeave={cancelLongPress}
        onPointerCancel={cancelLongPress}
        title={[movie.title, movie.titleOriginal, movie.releaseDate?.slice(0, 4)].filter(Boolean).join(' · ')}
        className="movie-card"
      >
        <div className="movie-poster">
          {/* Skeleton placeholder — shown while URL is resolving or image is loading */}
          {posterPending && inView && (
            <div className="absolute inset-0 skeleton-shimmer z-10" />
          )}
          {posterUrl ? (
            <img
              ref={posterImgRef}
              src={posterUrl}
              alt=""
              loading="lazy"
              decoding="async"
              onLoad={handleImgLoad}
              onError={handleImgError}
              className={imgLoaded ? 'loaded' : 'loading'}
              style={imgLoaded ? undefined : { opacity: 0 }}
            />
          ) : !posterPending && (
            <div className="poster-fallback" aria-hidden="true">
              <small>PianKe</small><strong>{movie.title}</strong><span>{movie.releaseDate?.slice(0, 4)} · {movie.mediaType}</span>
            </div>
          )}

          {/* Top-right rating badge */}
          <div className="poster-rating" title="公众评分" style={posterPending ? { opacity: 0 } : undefined}>
            <AppIcon name="starFill" />
            <span className="control-text">{movie.rating ? movie.rating.toFixed(1) : '暂无'}</span>
          </div>

          {/* Top-left status badge */}
          {status && (
            <span className={`poster-status ${status.cls}`} style={posterPending ? { opacity: 0 } : undefined}>
              <span className="control-text">{status.label}</span>
            </span>
          )}

          {/* Hover gradient overlay */}
          <div className="poster-overlay" />
        </div>

        {/* Movie info */}
        <div className="movie-info">
          <h3 className="movie-title">
            {movie.title}
            {movie.progress?.totalEpisodes ? (
              <span className="text-text-muted font-normal ml-1 text-[0.68rem]">
                共{movie.progress.totalEpisodes}集
              </span>
            ) : null}
          </h3>
          {recent ? (
            <div className="movie-meta">
              {movie.progress?.totalEpisodes && movie.status === '在看'
                ? <span>看到第 {movie.progress.episode} 集</span>
                : <span>{movie.mediaType}</span>}
              <span className="movie-separator">·</span>
              <span>{movie.latestWatchDate?.slice(0, 10)}</span>
            </div>
          ) : <div className="movie-meta">
            <span className="movie-year">{movie.releaseDate?.substring(0, 4) || '—'}</span>
            <span className="movie-separator">·</span>
            <span className="movie-type">{movie.mediaType}</span>
            {movie.genre.length > 0 && (
              <span className="movie-genres">
                {movie.genre.slice(0, 2).join('/')}
              </span>
            )}
          </div>}
        </div>
        <span className="sr-only">查看详情</span>
      </button>
      {finishing && <FinishWatchingModal open movieTitle={movie.title} onClose={() => setFinishing(false)}
        onComplete={async data => {
          await cloudApi.watchlist.markAsWatched(movie.id, data);
          setFinishing(false);
          showToast('已标记看完');
          onStatusChange?.();
        }} />}

      {contextMenu && (
        <ContextMenu
          items={contextMenuItems}
          position={contextMenu}
          onClose={() => setContextMenu(null)}
        />
      )}

      <Modal open={showDeleteConfirm} onClose={() => setShowDeleteConfirm(false)} title="确认删除" width="400px">
        <p className="text-text-secondary text-sm mb-5">确定要删除「{movie.title}」吗？此操作不可撤销。</p>
        <div className="flex gap-3 justify-end">
          <button onClick={() => setShowDeleteConfirm(false)} className="btn btn-ghost"><span className="control-text">取消</span></button>
          <button onClick={executeDelete} className="btn btn-danger"><span className="control-text">删除</span></button>
        </div>
      </Modal>
    </div>
  );
}
