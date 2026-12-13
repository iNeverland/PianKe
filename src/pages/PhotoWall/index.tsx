import ActionButton from '@/components/common/ActionButton';
import Panel from '@/components/common/Panel';
import { useEffect, useMemo, useRef, useState } from 'react';
import LibrarySearch from '@/components/common/LibrarySearch';
import { usePageState } from '@/hooks/usePageState';
import { Link, useLocation } from 'react-router-dom';
import { cloudApi, getCloudScreenshotsByMovie, listCloudMediaMovies } from '@/lib/cloudApi';
import Header from '@/components/layout/Header';
import ErrorState from '@/components/common/ErrorState';
import PosterThumb from '@/components/common/PosterThumb';
import LoadingSkeleton from '@/components/common/LoadingSkeleton';
import ScreenshotThumbnail from '@/components/common/ScreenshotThumbnail';
import ZoomableImage from '@/components/common/ZoomableImage';
import type { MovieSummary, ScreenshotInfo } from '@shared/types/index';
import AppIcon from '@/components/common/AppIcon';

const PHOTO_TILE_HEIGHT = 124;
const PHOTO_TILE_GAP = 12;
const ALPHABET = Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
const PINYIN_INITIALS: Array<[string, string]> = [
  ['A', '阿'], ['B', '八'], ['C', '擦'], ['D', '搭'], ['E', '蛾'], ['F', '发'], ['G', '噶'], ['H', '哈'],
  ['J', '击'], ['K', '咖'], ['L', '垃'], ['M', '妈'], ['N', '拿'], ['O', '哦'], ['P', '啪'], ['Q', '期'],
  ['R', '然'], ['S', '撒'], ['T', '塌'], ['W', '挖'], ['X', '昔'], ['Y', '压'], ['Z', '匝'],
];
const PINYIN_COLLATOR = new Intl.Collator('zh-Hans-CN-u-co-pinyin');

type WallMedia = {
  key: string;
  kind: 'poster' | 'screenshot';
  src?: string;
  hasPoster?: boolean;
  filename?: string;
  episode?: number;
  hours?: number;
  minutes?: number;
  seconds?: number;
};

interface WallMovie {
  id: string;
  title: string;
  media: WallMedia[];
  screenshotCount: number;
}

function sortScreenshotsNewestFirst(screenshots: ScreenshotInfo[]): ScreenshotInfo[] {
  return [...screenshots].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '') || b.filename.localeCompare(a.filename));
}

function compareMoviesByPinyin(a: WallMovie, b: WallMovie): number {
  return a.title.localeCompare(b.title, 'zh-Hans-CN-u-co-pinyin');
}

function getTitleInitial(title: string): string {
  const first = title.trim().replace(/^[^a-zA-Z0-9\u4e00-\u9fff]+/, '').charAt(0);
  if (!first) return '#';
  if (/[a-z]/i.test(first)) return first.toUpperCase();
  if (!/[\u4e00-\u9fff]/.test(first)) return '#';

  for (let index = PINYIN_INITIALS.length - 1; index >= 0; index--) {
    const [initial, boundary] = PINYIN_INITIALS[index];
    if (PINYIN_COLLATOR.compare(first, boundary) >= 0) return initial;
  }
  return '#';
}

function getScreenshotCaption(media: WallMedia): string {
  const hasTimestamp = media.hours !== undefined || media.minutes !== undefined || media.seconds !== undefined;
  const timestamp = hasTimestamp
    ? [media.hours || 0, media.minutes || 0, media.seconds || 0].map((value) => String(value).padStart(2, '0')).join(':')
    : '未标注时间';
  return `第 ${media.episode ?? 1} 集 · ${timestamp}`;
}

function previewImage(seed: number, poster = false): string {
  const palettes = [
    ['#172235', '#597a88', '#f3c57d'],
    ['#301d27', '#946563', '#e5b68a'],
    ['#17261e', '#678774', '#e0b657'],
    ['#263449', '#7e9db5', '#e9e2cf'],
  ];
  const [deep, mid, light] = palettes[seed % palettes.length];
  const width = poster ? 600 : 960;
  const height = poster ? 900 : 540;
  const shape = poster
    ? `<circle cx="300" cy="325" r="134" fill="${light}" fill-opacity=".22"/><path d="M0 700 C120 570 230 755 370 640 C460 565 520 590 600 505 V900 H0Z" fill="${deep}" fill-opacity=".58"/>`
    : `<circle cx="735" cy="190" r="110" fill="${light}" fill-opacity=".26"/><path d="M0 430 C180 310 300 480 470 385 C620 302 735 415 960 270 V540 H0Z" fill="${deep}" fill-opacity=".56"/>`;

  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${deep}"/><stop offset="1" stop-color="${mid}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/>${shape}<path d="M0 0H${width}V${height}H0Z" fill="none" stroke="${light}" stroke-opacity=".2" stroke-width="18"/></svg>`)}`;
}

const createPreviewWall = (): WallMovie[] => [
  { id: 'preview-interstellar', title: '星际穿越', screenshotCount: 17, media: [
    { key: 'poster', kind: 'poster', src: previewImage(0, true), hasPoster: true },
    ...Array.from({ length: 17 }, (_, index) => ({ key: `shot-${index}`, kind: 'screenshot' as const, src: previewImage(index + 1), episode: Math.floor(index / 5) + 1, hours: 0, minutes: (12 + index * 3) % 60, seconds: index * 7 % 60 })),
  ] },
  { id: 'preview-in-the-mood', title: '花样年华', screenshotCount: 7, media: [
    { key: 'poster', kind: 'poster', src: previewImage(1, true), hasPoster: true },
    ...Array.from({ length: 7 }, (_, index) => ({ key: `shot-${index}`, kind: 'screenshot' as const, src: previewImage(index + 8), episode: 1, hours: 0, minutes: 8 + index * 5, seconds: index * 9 % 60 })),
  ] },
  { id: 'preview-perfect-days', title: '完美的日子', screenshotCount: 3, media: [
    { key: 'poster', kind: 'poster', src: previewImage(2, true), hasPoster: true },
    ...Array.from({ length: 3 }, (_, index) => ({ key: `shot-${index}`, kind: 'screenshot' as const, src: previewImage(index + 15), episode: 1, hours: 0, minutes: 22 + index * 6, seconds: index * 11 % 60 })),
  ] },
];

function PhotoTile({ movieId, movieTitle, media, onPreview }: { movieId: string; movieTitle: string; media: WallMedia; onPreview: () => void }) {
  const isPoster = media.kind === 'poster';

  return (
    <button className={`photo-wall-tile${isPoster ? ' photo-wall-poster' : ''}`} onClick={onPreview} title={`放大查看「${movieTitle}」`}>
      {media.src ? (
        <img src={media.src} alt={isPoster ? `${movieTitle}海报` : `${movieTitle}截图`} loading="lazy" decoding="async" />
      ) : isPoster ? (
        <PosterThumb movieId={movieId} hasPoster={Boolean(media.hasPoster)} alt={`${movieTitle}海报`} className="w-full h-full object-contain" />
      ) : media.filename ? (
        <ScreenshotThumbnail filename={media.filename} alt={`${movieTitle}截图`} className="w-full h-full object-cover" />
      ) : null}
      {isPoster && <span className="photo-wall-media-label">海报</span>}
      {!isPoster && <span className="photo-wall-screenshot-caption">{getScreenshotCaption(media)}</span>}
    </button>
  );
}

function PhotoWallGroup({ movie, initial, wallWidth, onPreview }: { movie: WallMovie; initial: string; wallWidth: number; onPreview: (index: number) => void }) {
  const [expanded, setExpanded] = usePageState('expanded:' + movie.id, false);
  const visibleLimit = useMemo(() => {
    if (!wallWidth) return 8;

    let line = 1;
    let usedWidth = 0;
    for (let index = 0; index < movie.media.length; index++) {
      const media = movie.media[index];
      const tileWidth = media.kind === 'poster'
        ? PHOTO_TILE_HEIGHT * 2 / 3
        : PHOTO_TILE_HEIGHT * 16 / 10;
      const nextWidth = usedWidth === 0 ? tileWidth : usedWidth + PHOTO_TILE_GAP + tileWidth;
      if (usedWidth > 0 && nextWidth > wallWidth) {
        line++;
        if (line > 2) return index;
        usedWidth = tileWidth;
      } else {
        usedWidth = nextWidth;
      }
    }
    return movie.media.length;
  }, [movie.media, wallWidth]);
  const canCollapse = movie.media.length > visibleLimit;
  const visibleMedia = expanded || !canCollapse ? movie.media : movie.media.slice(0, visibleLimit);
  const hiddenCount = movie.media.length - visibleLimit;

  return (
    <Panel role="region" aria-label={movie.title} className="photo-wall-group" data-photo-wall-initial={initial}>
      <div className="photo-wall-group-heading">
        <h3 className="photo-wall-movie-title" title={movie.title}>
          {movie.id.startsWith('preview-') ? movie.title : (
            <Link to={'/movie/' + movie.id} state={{ from: '/photos' }}>{movie.title}</Link>
          )}
        </h3>
        <div className="photo-wall-divider" />
        {movie.screenshotCount > 0 && <span>{movie.screenshotCount} 张截图</span>}
      </div>
      <div className="photo-wall-grid">
        {visibleMedia.map((media, index) => <PhotoTile key={media.key} movieId={movie.id} movieTitle={movie.title} media={media} onPreview={() => onPreview(index)} />)}
      </div>
      {canCollapse && (
        <ActionButton className="photo-wall-expand" onClick={() => setExpanded((value) => !value)}>
          {expanded ? '收起图片' : `展开其余 ${hiddenCount} 张图片`}
          <AppIcon name={expanded ? 'chevronUp' : 'chevronDown'} />
        </ActionButton>
      )}
    </Panel>
  );
}

function PhotoLightbox({ movieId, movieTitle, media, onClose, onPrevious, onNext, hasPrevious, hasNext }: {
  movieId: string;
  movieTitle: string;
  media: WallMedia;
  onClose: () => void;
  onPrevious: () => void;
  onNext: () => void;
  hasPrevious: boolean;
  hasNext: boolean;
}) {
  const [retry, setRetry] = useState(0);
  const [imageUrl, setImageUrl] = useState<string | null | undefined>(media.src);
  const containerRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(document.activeElement instanceof HTMLElement ? document.activeElement : null);

  // 打开时把焦点移入灯箱，关闭后归还给触发元素；同时锁住背景滚动
  useEffect(() => {
    const returnFocus = returnFocusRef.current;
    const scroller = document.querySelector<HTMLElement>('.main-content');
    if (scroller) scroller.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      if (scroller) scroller.style.overflow = '';
      if (returnFocus && document.contains(returnFocus)) returnFocus.focus();
    };
  }, []);

  // Tab 焦点循环，避免焦点跑到被遮住的背景内容（WCAG 2.4.3）
  useEffect(() => {
    const trap = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || !containerRef.current) return;
      const nodes = Array.from(containerRef.current.querySelectorAll<HTMLElement>('button:not([disabled])'));
      if (!nodes.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', trap);
    return () => window.removeEventListener('keydown', trap);
  }, []);

  useEffect(() => {
    let active = true;
    setImageUrl(media.src);
    if (media.src) return;
    async function load() {
      if (media.kind === 'poster') {
        let fullReady = false;
        const thumb = cloudApi.movie.getPosterUrl(movieId, true).catch(() => null);
        void thumb.then(url => { if (active && url && !fullReady) setImageUrl(url); });
        const full = await cloudApi.movie.getPosterUrl(movieId).catch(() => null);
        fullReady = !!full;
        const url = full || await thumb;
        if (active) setImageUrl(url || null);
      } else {
        const url = await cloudApi.movie.getScreenshot(media.filename!).catch(() => null);
        if (active) setImageUrl(url || null);
      }
    }
    void load();
    return () => { active = false; };
  }, [media, movieId, retry]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowLeft' && hasPrevious) onPrevious();
      if (event.key === 'ArrowRight' && hasNext) onNext();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hasNext, hasPrevious, onClose, onNext, onPrevious]);

  return (
    <div ref={containerRef} className="photo-wall-lightbox" role="dialog" aria-modal="true" aria-label={`${movieTitle}${media.kind === 'poster' ? '海报' : '截图'}预览`} onClick={onClose}>
      <button ref={closeRef} className="photo-wall-lightbox-close" onClick={onClose} aria-label="关闭预览">
        <AppIcon name="close" />
      </button>
      <button className="photo-wall-lightbox-nav previous" onClick={(event) => { event.stopPropagation(); onPrevious(); }} disabled={!hasPrevious} aria-label="上一张">
        <AppIcon name="chevronLeft" />
      </button>
      <div className="photo-wall-lightbox-content" onClick={(event) => event.stopPropagation()}>
        {imageUrl ? (
          <div className="photo-wall-lightbox-canvas">
            <ZoomableImage src={imageUrl} alt={`${movieTitle}${media.kind === 'poster' ? '海报' : '截图'}`} />
          </div>
        ) : <div className="preview-feedback" role="status">{imageUrl === undefined ? '正在加载图片…' : <>
          图片加载失败 <button onClick={() => setRetry(n => n + 1)}>重试</button>
        </>}</div>}
        {media.kind === 'screenshot' && <p>{getScreenshotCaption(media)}</p>}
      </div>
      <button className="photo-wall-lightbox-nav next" onClick={(event) => { event.stopPropagation(); onNext(); }} disabled={!hasNext} aria-label="下一张">
        <AppIcon name="chevronRight" />
      </button>
    </div>
  );
}

export default function PhotoWall() {
  const location = useLocation();
  const [query, setQuery] = usePageState('query', '');
  const previewMode = import.meta.env.DEV && new URLSearchParams(location.search).get('preview') === '1';
  const [movies, setMovies] = useState<WallMovie[]>(() => previewMode ? createPreviewWall() : []);
  const [loading, setLoading] = useState(!previewMode);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [wallWidth, setWallWidth] = useState(0);
  const [selectedMedia, setSelectedMedia] = useState<{ movie: WallMovie; index: number } | null>(null);
  const [activeInitial, setActiveInitial] = useState<string | null>(null);
  const wallListRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (previewMode) return;

    let active = true;
    const loadPhotoWall = async (showLoading = false) => {
      if (showLoading && active) setLoading(true);
      if (active) setLoadError(false);
      try {
        const [summaries, screenshotsByMovie] = await Promise.all([
          listCloudMediaMovies(),
          getCloudScreenshotsByMovie(),
        ]);
        const groups = summaries.map((movie: MovieSummary) => {
          const screenshots = sortScreenshotsNewestFirst(screenshotsByMovie.get(movie.id) || []);
          return {
            id: movie.id,
            title: movie.title,
            screenshotCount: screenshots.length,
            media: [
              ...(movie.posterThumbPath ? [{ key: 'poster', kind: 'poster' as const, hasPoster: true }] : []),
              ...screenshots.map((shot) => ({
                key: shot.filename,
                kind: 'screenshot' as const,
                filename: shot.filename,
                episode: shot.episode,
                hours: shot.hours,
                minutes: shot.minutes,
                seconds: shot.seconds,
              })),
            ],
          };
        });
        if (active) setMovies(groups.filter((movie) => movie.media.length > 0));
      } catch (error) {
        console.error('加载照片墙失败', error);
        if (active) setLoadError(true);
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadPhotoWall(true);
    const refreshWhenFocused = () => { void loadPhotoWall(); };
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') refreshWhenFocused();
    };
    // 截图保存完成（可能发生在照片墙页面之外）后立即刷新，不依赖窗口焦点时序。
    const handleScreenshotSaved = () => { void loadPhotoWall(); };
    window.addEventListener('focus', refreshWhenFocused);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    window.addEventListener('screenshot:saved', handleScreenshotSaved);

    return () => {
      active = false;
      window.removeEventListener('focus', refreshWhenFocused);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
      window.removeEventListener('screenshot:saved', handleScreenshotSaved);
    };
  }, [previewMode, reloadKey]);

  useEffect(() => {
    if (loading) return;
    const updateWidth = () => setWallWidth(wallListRef.current?.clientWidth || 0);
    updateWidth();
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, [loading, movies.length, query]);

  const sortedMovies = useMemo(() => {
    const term = query.trim().toLowerCase();
    return movies.filter(movie => movie.title.toLowerCase().includes(term)).sort(compareMoviesByPinyin);
  }, [movies, query]);
  const screenshotCount = sortedMovies.reduce((total, movie) => total + movie.screenshotCount, 0);
  const availableInitials = useMemo(() => new Set(sortedMovies.map((movie) => getTitleInitial(movie.title))), [sortedMovies]);

  function scrollToInitial(initial: string) {
    const list = wallListRef.current;
    const scroller = list?.closest<HTMLElement>('.main-content');
    const heading = list?.querySelector<HTMLElement>(`[data-photo-wall-initial="${initial}"] .photo-wall-group-heading`);
    if (!list || !scroller || !heading) return;

    const headingTop = heading.getBoundingClientRect().top;
    const scrollMargin = Number.parseFloat(getComputedStyle(heading).scrollMarginTop);
    const viewportTop = scroller.getBoundingClientRect().top + scroller.clientTop;
    const targetTop = scroller.scrollTop + headingTop - viewportTop - scrollMargin;

    // 列表末尾也要能对齐标题。保留已添加的空间，避免向上跳转前滚动位置突然变化。
    const currentTail = Number.parseFloat(list.style.paddingBottom) || 0;
    const listBottom = list.getBoundingClientRect().bottom - currentTail;
    const requiredTail = Math.ceil(scroller.clientHeight - scrollMargin - (listBottom - headingTop));
    if (requiredTail > currentTail) list.style.paddingBottom = `${requiredTail}px`;

    const maxScrollTop = scroller.scrollHeight - scroller.clientHeight;
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
    scroller.scrollTo({ top: Math.min(targetTop, maxScrollTop), behavior });
    setActiveInitial(initial);
  }

  if (loading) return <><Header title="照片墙" subtitle="加载中..." showAdd={false} /><LoadingSkeleton rows={6} /></>;

  if (loadError) {
    return (
      <div className="photo-wall-page">
        <Header title="照片墙" subtitle="加载失败" showAdd={false} />
        <ErrorState
          description="无法加载照片墙。请检查网络或登录状态后重试。"
          onRetry={() => setReloadKey((key) => key + 1)}
        />
      </div>
    );
  }

  return (
    <div className="photo-wall-page" data-page-ready>
      <Header title="照片墙" subtitle={previewMode ? '本地预览数据' : `${sortedMovies.length} 部影视 · ${screenshotCount} 张截图`} showAdd={false}>
        <LibrarySearch value={query} onChange={value => { setQuery(value); setActiveInitial(null); }} label="搜索照片墙片名" />
      </Header>
      {sortedMovies.length === 0 ? (
        <Panel className="photo-wall-empty">{query.trim() ? '没有匹配的图片，请调整片名或清空搜索' : '添加影视海报或截图后，它们会在这里按影片汇集展示。'}</Panel>
      ) : (
        <div className="photo-wall-layout">
          <div ref={wallListRef} className="photo-wall-list">
            {sortedMovies.map((movie) => (
              <PhotoWallGroup
                key={movie.id}
                movie={movie}
                initial={getTitleInitial(movie.title)}
                wallWidth={wallWidth}
                onPreview={(index) => setSelectedMedia({ movie, index })}
              />
            ))}
          </div>
          <nav className="photo-wall-index" aria-label="影视名称字母索引">
            {ALPHABET.filter((initial) => availableInitials.has(initial)).map((initial) => (
              <button key={initial} onClick={() => scrollToInitial(initial)} className={activeInitial === initial ? 'active' : ''}>
                <span className="control-text">{initial}</span>
              </button>
            ))}
          </nav>
        </div>
      )}
      {selectedMedia && <PhotoLightbox
        movieId={selectedMedia.movie.id}
        movieTitle={selectedMedia.movie.title}
        media={selectedMedia.movie.media[selectedMedia.index]}
        hasPrevious={selectedMedia.index > 0}
        hasNext={selectedMedia.index < selectedMedia.movie.media.length - 1}
        onPrevious={() => setSelectedMedia((current) => current && { ...current, index: current.index - 1 })}
        onNext={() => setSelectedMedia((current) => current && { ...current, index: current.index + 1 })}
        onClose={() => setSelectedMedia(null)}
      />}
    </div>
  );
}
