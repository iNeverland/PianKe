import { cloudApi } from '@/lib/cloudApi';
import ActionButton from '@/components/common/ActionButton';
import AppIcon from '@/components/common/AppIcon';
import Panel from '@/components/common/Panel';
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import type { MovieSummary } from '@shared/types/index';
import FinishWatchingModal, { type FinishWatchingData } from '@/components/movie/FinishWatchingModal';
import EmptyState from '@/components/common/EmptyState';
import ErrorState from '@/components/common/ErrorState';
import PosterThumb from '@/components/common/PosterThumb';
import { showErrorToast, showToast } from '@/components/common/Toast';
import Header from '@/components/layout/Header';

export default function Watchlist() {
  const [movies, setMovies] = useState<MovieSummary[]>([]);
  const navigate = useNavigate();
  const [finishing, setFinishing] = useState<MovieSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    loadWatchlist();
  }, []);

  async function loadWatchlist() {
    setLoading(true);
    setLoadError(false);
    try {
      const data = await cloudApi.watchlist.list();
      setMovies([...data].sort((a, b) => Number(b.tags.includes('置顶')) - Number(a.tags.includes('置顶'))));
    } catch (err) {
      console.error(err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }

  async function handleMarkAsWatching(movie: MovieSummary) {
    try {
      await cloudApi.watchlist.markAsWatching(movie.id);
      showToast(`「${movie.title}」已标记为追剧中`);
      loadWatchlist();
    } catch (err: any) {
      showErrorToast(err.message || '操作失败');
    }
  }

  async function handleMarkAsWatched(data: FinishWatchingData) {
    const movie = finishing;
    if (!movie) return;
    await cloudApi.watchlist.markAsWatched(movie.id, data);
    setFinishing(null);
    showToast(`「${movie.title}」已标记为已看完`);
    loadWatchlist();
  }

  async function handleTogglePin(movie: MovieSummary) {
    try {
      const isPinned = movie.tags.includes('置顶');
      if (isPinned) {
        await cloudApi.movie.removeTag(movie.id, '置顶');
      } else {
        await cloudApi.movie.addTag(movie.id, '置顶');
      }
      loadWatchlist();
    } catch (err: any) {
      showErrorToast(err.message || '操作失败');
    }
  }

  if (loading) return (
    <div>
      <Header title="想看清单" subtitle="加载中..." showAdd={false} />
      <div className="text-text-muted text-sm py-10">加载中...</div>
    </div>
  );

  if (loadError) return (
    <div>
      <Header title="想看清单" subtitle="加载失败" showAdd={false} />
      <ErrorState
        description="无法加载想看清单。请检查网络或登录状态后重试。"
        onRetry={() => { void loadWatchlist(); }}
      />
    </div>
  );

  return (
    <div data-page-ready>
      <Header title="想看清单" subtitle={`${movies.length} 部想看的影视`} showAdd={false} />

      {movies.length === 0 ? (
        <EmptyState title="想看清单为空" description="添加影视时选择「想看」状态，影视会出现在这里" />
      ) : (
        <div className="stagger-children">
          {movies.map((movie) => {
            const isPinned = movie.tags.includes('置顶');
            return (
            <Panel key={movie.id} className={`row-item${isPinned ? ' pinned' : ''}`}>
              <button
                type="button"
                onClick={() => navigate(`/movie/${movie.id}`, { state: { from: '/watchlist' } })}
                className="row-item-main"
              >
                <div className="row-item-poster">
                  <PosterThumb
                    movieId={movie.id}
                    hasPoster={Boolean(movie.posterThumbPath)}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="row-item-info">
                  <div className="row-item-title" title={movie.title}>{movie.title}</div>
                  <div className="row-item-meta">
                    {movie.releaseDate?.substring(0, 4)} · {movie.mediaType}{movie.genre.length > 0 ? ` · ${movie.genre.slice(0, 2).join('/')}` : ''}
                  </div>
                  {movie.titleOriginal && (
                    <div className="row-item-meta italic">{movie.titleOriginal}</div>
                  )}
                </div>
              </button>

              <div className="row-item-rating" title="公众评分">
                <AppIcon name="starFill" /> {movie.rating ? movie.rating.toFixed(1) : '—'}
              </div>

              <div className="quick-actions">
                <ActionButton
                  onClick={() => handleTogglePin(movie)}
                  className="quick-action-btn pin-toggle" aria-pressed={isPinned}
                  title={isPinned ? '取消置顶' : '置顶'}
                >
                  {isPinned ? '已置顶' : '置顶'}
                </ActionButton>
                <ActionButton
                  onClick={() => handleMarkAsWatching(movie)}
                  className="quick-action-btn primary"
                >
                  开始观看
                </ActionButton>
                <ActionButton
                  onClick={() => setFinishing(movie)}
                  className="quick-action-btn"
                >
                  标记看完
                </ActionButton>
              </div>
            </Panel>
            );
          })}
        </div>
      )}
      <FinishWatchingModal open={!!finishing} movieTitle={finishing?.title || ''}
        onClose={() => setFinishing(null)} onComplete={handleMarkAsWatched} />
    </div>
  );
}
