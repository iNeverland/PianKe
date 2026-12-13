import { cloudApi } from '@/lib/cloudApi';
import ActionButton from '@/components/common/ActionButton';
import AppIcon from '@/components/common/AppIcon';
import Panel from '@/components/common/Panel';
import { Input } from '@arco-design/web-react';
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import type { MovieSummary } from '@shared/types/index';
import EmptyState from '@/components/common/EmptyState';
import ErrorState from '@/components/common/ErrorState';
import PosterThumb from '@/components/common/PosterThumb';
import { showErrorToast, showToast } from '@/components/common/Toast';
import LoadingSkeleton from '@/components/common/LoadingSkeleton';
import ProgressBar from '@/components/common/ProgressBar';
import Header from '@/components/layout/Header';
import Modal from '@/components/common/Modal';
import FinishWatchingModal, { type FinishWatchingData } from '@/components/movie/FinishWatchingModal';

export default function Watching() {
  const [movies, setMovies] = useState<MovieSummary[]>([]);
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [jumpMovie, setJumpMovie] = useState<MovieSummary | null>(null);
  const [jumpEpisode, setJumpEpisode] = useState(1);
  const [finishingMovie, setFinishingMovie] = useState<MovieSummary | null>(null);
  // 用集合而不是单个 id：同时更新两部影片时，先完成的那部不应该把另一部的按钮解禁
  const [updatingMovieIds, setUpdatingMovieIds] = useState<ReadonlySet<string>>(() => new Set());

  useEffect(() => {
    loadMovies();
  }, []);

  async function loadMovies() {
    setLoading(true);
    setLoadError(false);
    try {
      const data = await cloudApi.movie.list({ status: '在看' });
      setMovies([...data].sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '')));
    } catch (err) {
      console.error(err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }

  async function saveProgress(movie: MovieSummary, episode: number) {
    const previousProgress = movie.progress;
    if (!previousProgress) return;
    setMovies((prev) => prev.map((item) => (
      item.id === movie.id
        ? { ...item, progress: { ...previousProgress, episode } }
        : item
    )));
    try {
      setUpdatingMovieIds((prev) => new Set(prev).add(movie.id));
      const updated = await cloudApi.movie.updateProgress(movie.id, episode);
      setMovies((prev) => prev.map((m) => (m.id === movie.id ? { ...m, progress: updated.progress } : m)));
      showToast(`「${movie.title}」进度 第${episode}集`);
    } catch (err: any) {
      setMovies((prev) => prev.map((item) => (
        item.id === movie.id ? { ...item, progress: previousProgress } : item
      )));
      showErrorToast(err.message || '操作失败');
    } finally {
      setUpdatingMovieIds((prev) => {
        const next = new Set(prev);
        next.delete(movie.id);
        return next;
      });
    }
  }

  async function handleQuickProgress(movie: MovieSummary) {
    if (!movie.progress?.totalEpisodes) return;
    const p = movie.progress;
    const newEp = Math.min(p.episode + 1, p.totalEpisodes);
    if (newEp >= p.totalEpisodes) {
      setFinishingMovie(movie);
      return;
    }
    await saveProgress(movie, newEp);
  }

  function openJumpModal(movie: MovieSummary) {
    const p = movie.progress;
    if (!p?.totalEpisodes) return;
    setJumpMovie(movie);
    setJumpEpisode(Math.min(p.episode + 1, p.totalEpisodes));
  }

  async function handleJumpSave() {
    if (!jumpMovie?.progress?.totalEpisodes) return;
    const target = Math.min(jumpMovie.progress.totalEpisodes, Math.max(1, jumpEpisode));
    if (target >= jumpMovie.progress.totalEpisodes) {
      setJumpMovie(null);
      setFinishingMovie(jumpMovie);
      return;
    }
    setJumpMovie(null);
    await saveProgress(jumpMovie, target);
  }

  async function handleFinishWatching(data: FinishWatchingData) {
    if (!finishingMovie) return;
    await cloudApi.watchlist.markAsWatched(finishingMovie.id, data);
    showToast(data.saveRecord ? `「${finishingMovie.title}」追剧记录已保存` : `「${finishingMovie.title}」已标记为已看完`);
    setFinishingMovie(null);
    await loadMovies();
  }

  if (loading) return (
    <div>
      <Header title="追剧中" subtitle="加载中..." showAdd={false} />
      <LoadingSkeleton rows={4} />
    </div>
  );

  if (loadError) return (
    <div>
      <Header title="追剧中" subtitle="加载失败" showAdd={false} />
      <ErrorState
        description="无法加载追剧列表。请检查网络或登录状态后重试。"
        onRetry={() => { void loadMovies(); }}
      />
    </div>
  );

  return (
    <div data-page-ready>
      <Header title="追剧中" subtitle={`${movies.length} 部正在追`} showAdd={false} />

      {movies.length === 0 ? (
        <EmptyState title="暂无追剧中的影视" description="在影视详情页将状态切换为「追剧中」，影视会出现在这里" />
      ) : (
        <div className="stagger-children">
          {movies.map((movie) => {
            const p = movie.progress;
            const totalEps = p?.totalEpisodes || 0;
            const watchedEps = p?.episode || 0;
            const totalPercent = totalEps > 0 ? Math.min(100, Math.round(watchedEps / totalEps * 100)) : 0;

            return (
              <Panel key={movie.id} className="row-item">
                <button
                  type="button"
                  onClick={() => navigate(`/movie/${movie.id}`, { state: { from: '/watching' } })}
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
                    {p && p.totalEpisodes > 0 && (
                      <div className="mt-1.5">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="text-xs text-text-muted">
                            {p.episode ? '第' + p.episode + '集' : '尚未开始'} / 共{totalEps}集
                          </span>
                        </div>
                        <ProgressBar label="总进度" percent={totalPercent} />
                      </div>
                    )}
                  </div>
                </button>

                <div className="row-item-rating" title="公众评分">
                  <AppIcon name="starFill" /> {movie.rating ? movie.rating.toFixed(1) : '—'}
                </div>

                <div className="quick-actions">
                  {totalEps > 0 ? <>
                    <ActionButton
                      onClick={() => handleQuickProgress(movie)}
                      className="quick-action-btn primary"
                      title="下一集"
                      disabled={updatingMovieIds.has(movie.id)}
                    >
                      +1集
                    </ActionButton>
                    <ActionButton
                      onClick={() => openJumpModal(movie)}
                      className="quick-action-btn"
                      title="跳转到指定集数"
                      disabled={updatingMovieIds.has(movie.id)}
                    >
                      跳集
                    </ActionButton>
                  </> : movie.mediaType !== '电影' && (
                    <ActionButton className="quick-action-btn"
                      onClick={() => navigate('/movie/' + movie.id + '/edit', { state: { from: '/watching', setupProgress: true } })}>
                      设置集数
                    </ActionButton>
                  )}
                  <ActionButton
                    onClick={() => setFinishingMovie(movie)}
                    className="quick-action-btn"
                    title="标记已看完"
                    disabled={updatingMovieIds.has(movie.id)}
                  >
                    标记看完
                  </ActionButton>
                </div>
              </Panel>
            );
          })}
        </div>
      )}

      <Modal open={Boolean(jumpMovie)} onClose={() => setJumpMovie(null)} title="跳至指定集数" width="360px">
        <div className="flex flex-col gap-4">
          <div>
            <label className="form-label">目标集数</label>
            <Input
              type="number"
              min={1}
              max={jumpMovie?.progress?.totalEpisodes || 1}
              value={String(jumpEpisode)}
              onChange={value => setJumpEpisode(Math.min(jumpMovie?.progress?.totalEpisodes || 1, Math.max(1, Math.floor(Number(value)) || 1)))}
              className="form-input"
              autoFocus
            />
          </div>
          <p className="text-xs text-text-muted">共 {jumpMovie?.progress?.totalEpisodes || 0} 集；跳至最后一集将进入完成记录。</p>
          <div className="flex justify-end gap-2.5">
            <ActionButton onClick={() => setJumpMovie(null)} className="btn btn-ghost">取消</ActionButton>
            <ActionButton onClick={handleJumpSave} className="btn btn-primary">更新进度</ActionButton>
          </div>
        </div>
      </Modal>

      <FinishWatchingModal
        open={Boolean(finishingMovie)}
        movieTitle={finishingMovie?.title || ''}
        onClose={() => setFinishingMovie(null)}
        onComplete={handleFinishWatching}
      />
    </div>
  );
}
