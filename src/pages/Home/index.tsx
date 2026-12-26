import { usePageState } from '@/hooks/usePageState';
import { cloudApi } from '@/lib/cloudApi';
import { getHomePosterCorners } from '@/lib/homePosterCorners';
import { useState, useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore, type ComponentRef, type CSSProperties } from 'react';
import { usePresence } from '@/hooks/usePresence';
import { Input } from '@arco-design/web-react';
import ActionButton from '@/components/common/ActionButton';
import { useNavigate } from 'react-router-dom';
import type { MovieSummary, WatchStatus, MediaType } from '@shared/types/index';
import MovieGrid from '@/components/movie/MovieGrid';
import Header from '@/components/layout/Header';
import AppIcon from '@/components/common/AppIcon';
import { GridSkeleton } from '@/components/common/LoadingSkeleton';
import ErrorState from '@/components/common/ErrorState';
import { showErrorToast } from '@/components/common/Toast';

const TYPE_OPTIONS: { label: string; value: MediaType | '' }[] = [
  { label: '全部', value: '' },
  { label: '电影', value: '电影' },
  { label: '剧集', value: '剧集' },
  { label: '纪录片', value: '纪录片' },
  { label: '综艺', value: '综艺' },
  { label: '动画', value: '动画' },
];

const STATUS_OPTIONS: { label: string; value: WatchStatus | '' }[] = [
  { label: '全部状态', value: '' },
  { label: '已看完', value: '已看完' },
  { label: '追剧中', value: '在看' },
  { label: '想看', value: '想看' },
];

const SORT_OPTIONS = [
  { label: '最近修改', value: 'updated' },
  { label: '最近观看', value: 'recent' },
  { label: '公众评分最高', value: 'rating' },
  { label: '最新上映', value: 'year' },
  { label: '添加时间', value: 'added' },
  { label: '标题', value: 'title' },
] as const;

type MovieSort = (typeof SORT_OPTIONS)[number]['value'];

function modificationTime(movie: MovieSummary): number {
  const updated = Date.parse(movie.updatedAt ?? '');
  return Number.isNaN(updated) ? (Date.parse(movie.createdAt ?? '') || 0) : updated;
}

/** 首屏只渲染一页卡片；配合 MovieCard 的视口懒加载，避免一次请求几十张海报。 */
const PAGE_SIZE = 24;

// 骨架屏、最近观看和全部影视共用列数。只有跨过断点时才重新渲染。
function getMovieColumns() {
  const width = window.innerWidth;
  if (width < 520) return 2;
  if (width < 814) return 3;
  if (width < 1000) return 4;
  if (width < 1210) return 5;
  if (width < 1440) return 6;
  if (width < 1650) return 7;
  return 8;
}

function subscribeToResize(onResize: () => void) {
  window.addEventListener('resize', onResize);
  return () => window.removeEventListener('resize', onResize);
}

/** 从 localStorage 读取最近观看天数，默认 7 */
function getRecentDays(): number {
  try {
    const stored = localStorage.getItem('pianke-recent-days');
    if (stored) {
      const n = parseInt(stored, 10);
      if (n >= 1 && n <= 90) return n;
    }
  } catch { /* 隐私模式等极端情况 */ }
  return 7;
}

function getRecentMovies(movies: MovieSummary[]): MovieSummary[] {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - getRecentDays());
  const cutoffText = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, '0')}-${String(cutoff.getDate()).padStart(2, '0')}`;
  return movies.filter((movie) => (movie.latestWatchDate || '') >= cutoffText)
    .sort((a, b) => (b.latestWatchDate || '').localeCompare(a.latestWatchDate || ''));
}

/**
 * 解析搜索框中的过滤器语法
 * - "2020"        → 文本"2020" + year=2020
 * - ">8"          → minRating=8（无文本匹配）
 * - "2020 >8"     → 文本"2020" + year=2020 + minRating=8
 * - "2020 <6"     → 文本"2020" + year=2020 + maxRating=6
 * - ">=7 <=9"     → minRating=7 + maxRating=9
 */
function parseSearchFilters(input: string): {
  query: string;
  year?: string;
  minRating?: number;
  maxRating?: number;
} {
  let text = input.trim();
  if (!text) return { query: '' };

  let minRating: number | undefined;
  let maxRating: number | undefined;

  // 提取评分过滤模式：[><]=? 后跟数字
  const ratingRe = /([><]=?)\s*(\d+)/g;
  let match: RegExpExecArray | null;
  const removed: Array<{ start: number; end: number }> = [];

  while ((match = ratingRe.exec(text)) !== null) {
    const op = match[1];
    const val = Number(match[2]);
    if (op === '>' || op === '>=') minRating = val;
    if (op === '<' || op === '<=') maxRating = val;
    removed.push({ start: match.index, end: match.index + match[0].length });
  }

  // 从后往前移除评分模式（避免索引偏移）
  let cleaned = text;
  for (let i = removed.length - 1; i >= 0; i--) {
    cleaned = cleaned.slice(0, removed[i].start) + cleaned.slice(removed[i].end);
  }

  // 提取年份（1900-2099）
  const yearMatch = cleaned.match(/\b(19|20)\d{2}\b/);
  const year = yearMatch ? yearMatch[0] : undefined;

  // 文本查询 = 去除评分语法后、但保留年份
  const query = cleaned.replace(/\s+/g, ' ').trim();

  // 纯评分语法（如 ">8"、"<=6"）不产生文本查询，避免把语法当标题关键词导致空结果。
  return { query: query || (minRating !== undefined || maxRating !== undefined ? '' : input.trim()), year, minRating, maxRating };
}

const RATING_OPTIONS: { label: string; value: string }[] = [
  { label: '全部评分', value: '' },
  { label: '10', value: '10' },
  { label: '8', value: '8' },
  { label: '6', value: '6' },
  { label: '4', value: '4' },
  { label: '2', value: '2' },
  { label: '未评分', value: 'none' },
];

export default function Home() {
  const navigate = useNavigate();
  const columns = useSyncExternalStore(subscribeToResize, getMovieColumns);
  const [posterCorners] = useState(getHomePosterCorners);
  const gridStyle = {
    '--movie-columns': columns,
    '--home-poster-radius': posterCorners === 'square' ? '0px' : undefined,
  } as CSSProperties;
  const [recentMovies, setRecentMovies] = useState<MovieSummary[]>([]);
  const [allMovies, setAllMovies] = useState<MovieSummary[]>([]);
  const [search, setSearch] = usePageState('search', '');
  const [searchOpen, setSearchOpen] = useState(Boolean(search));
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [filterType, setFilterType] = usePageState<MediaType | ''>('filterType', '');
  const [filterStatus, setFilterStatus] = usePageState<WatchStatus | ''>('filterStatus', '');
  const [filterRating, setFilterRating] = usePageState('filterRating', '');
  const [menu, setMenu] = useState<'filter' | 'sort' | null>(null);
  const filterOpen = menu === 'filter';
  const sortOpen = menu === 'sort';
  const [sortBy, setSortBy] = usePageState<MovieSort>('sortBy', 'updated');
  const sortMenuRef = useRef<HTMLDivElement>(null);
  const filterMenuRef = useRef<HTMLDivElement>(null);
  const showSort = usePresence(sortOpen, sortMenuRef);
  const showFilter = usePresence(filterOpen, filterMenuRef);
  const searchRef = useRef<HTMLDivElement>(null);
  const sortRef = useRef<HTMLDivElement>(null);
  const filterRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<ComponentRef<typeof Input>>(null);
  const [visibleCount, setVisibleCount] = usePageState('visibleCount', PAGE_SIZE);

  function openSearch() {
    setMenu(null);
    setSearchOpen(true);
    searchInputRef.current?.focus();
  }

  function closeSearch() {
    setSearch('');
    setSearchOpen(false);
    searchRef.current?.querySelector<HTMLElement>('.tool-icon')?.focus({ preventScroll: true });
  }

  useLayoutEffect(() => {
    if (searchOpen && !loading) searchRef.current?.querySelector('input')?.focus({ preventScroll: true });
  }, [searchOpen, loading]);

  useLayoutEffect(() => {
    if (!menu) return;
    const dropdown = (menu === 'sort' ? sortRef : filterRef).current;
    dropdown?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
    const dismissOutside = (event: Event) => {
      if (!dropdown?.contains(event.target as Node)) setMenu(null);
    };
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing) return;
      event.preventDefault();
      setMenu(null);
      dropdown?.querySelector<HTMLElement>('.tool-icon')?.focus({ preventScroll: true });
    };
    document.addEventListener('pointerdown', dismissOutside);
    document.addEventListener('focusin', dismissOutside);
    document.addEventListener('keydown', dismissOnEscape);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside);
      document.removeEventListener('focusin', dismissOutside);
      document.removeEventListener('keydown', dismissOnEscape);
    };
  }, [menu]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(false);
    const applySummary = (summary: MovieSummary[]) => {
      if (!active) return;
      setAllMovies(summary);
      setRecentMovies(getRecentMovies(summary));
    };
    const refresh = cloudApi.library.refreshHomeSummary().catch(() => null);
    (async () => {
      try {
        applySummary(await cloudApi.library.getInitialHomeSummary());
      } catch (err) {
        console.error(err);
        if (active) setLoadError(true);
      } finally {
        if (active) setLoading(false);
      }
      const refreshed = await refresh;
      if (refreshed) {
        applySummary(refreshed);
        if (active) setLoadError(false);
      }
    })();
    return () => { active = false; };
  }, [reloadKey]);

  const [searchResults, setSearchResults] = useState<MovieSummary[] | null>(null);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchRequestSeq = useRef(0);

  useEffect(() => {
    if (search.trim()) {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
      searchTimerRef.current = setTimeout(() => {
        const { query, year, minRating, maxRating } = parseSearchFilters(search);
        const hasFilters = year || minRating != null || maxRating != null;
        const requestSeq = ++searchRequestSeq.current;
        cloudApi.movie.search(query, hasFilters ? { year, minRating, maxRating } : undefined)
          .then((results) => {
            // 只接受最新一次搜索的响应：清空搜索框或输入新关键词后，
            // 旧请求晚到不能把旧结果重新塞回列表。
            if (requestSeq === searchRequestSeq.current) setSearchResults(results);
          })
          .catch((err) => {
            if (requestSeq === searchRequestSeq.current) {
              console.error(err);
              showErrorToast('搜索失败，请稍后重试');
            }
          });
      }, 300);
    } else {
      searchRequestSeq.current++;
      setSearchResults(null);
    }
    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
      searchRequestSeq.current++;
    };
  }, [search]);

  const filteredMovies = useMemo(() => {
    const base = searchResults ?? allMovies;
    const filtered = base.filter(m => {
      if (filterType && m.mediaType !== filterType) return false;
      if (filterStatus && m.status !== filterStatus) return false;
      if (filterRating) {
        if (filterRating === 'none') {
          if (m.personalRating != null) return false;
        } else {
          // personalRating 是保留一位小数的平均值（如 7.5），不能和 8 做精确比较。
          // 这里按星档（2/4/6/8/10）取整，与统计页 ratingBucket 的口径一致。
          if (m.personalRating == null) return false;
          const bucket = Math.max(2, Math.min(10, Math.round(m.personalRating / 2) * 2));
          if (bucket !== Number(filterRating)) return false;
        }
      }
      return true;
    });
    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'updated': return modificationTime(b) - modificationTime(a)
          || (b.createdAt || '').localeCompare(a.createdAt || '');
        case 'rating': return b.rating - a.rating;
        case 'year': return b.releaseDate.localeCompare(a.releaseDate);
        case 'added': return (b.createdAt || '').localeCompare(a.createdAt || '');
        case 'title': return a.title.localeCompare(b.title, 'zh');
        case 'recent': {
          const d = (b.latestWatchDate || '').localeCompare(a.latestWatchDate || '');
          return d !== 0 ? d : (b.createdAt || '').localeCompare(a.createdAt || '');
        }
      }
    });
  }, [allMovies, searchResults, filterType, filterStatus, filterRating, sortBy]);

  const displayedMovies = useMemo(() => filteredMovies.slice(0, visibleCount), [filteredMovies, visibleCount]);

  async function handleStatusChange() {
    try {
      // 卡片上改状态后，「全部影视」与搜索结果里那份旧对象也要一起更新，
      // 否则角标与筛选项会停在改之前的状态，直到离开页面重进。
      const summary = await cloudApi.library.getSummary();
      setAllMovies(summary);
      setRecentMovies(getRecentMovies(summary));
      setSearchResults((prev) => (prev
        ? prev.map((movie) => summary.find((item) => item.id === movie.id) ?? movie)
        : prev));
    } catch (err) {
      console.error(err);
      showErrorToast('状态已更新，但刷新列表失败，请稍后重试');
    }
  }

  function handleMovieDelete(id: string) {
    setAllMovies((prev) => prev.filter((movie) => movie.id !== id));
    setRecentMovies((prev) => prev.filter((movie) => movie.id !== id));
    setSearchResults((prev) => prev ? prev.filter((movie) => movie.id !== id) : prev);
  }

  if (loading) {
    return (
      <div style={gridStyle}>
        <Header title="我的影院" subtitle="加载中..." />
        <div className="section-header" aria-hidden="true">
          <div className="h-[26px] w-20 rounded bg-bg-elevated" />
        </div>
        <GridSkeleton count={columns * 2} />
      </div>
    );
  }

  if (loadError) {
    return (
      <div>
        <Header title="我的影院" subtitle="加载失败" showAdd={false} />
        <ErrorState
          description="无法加载你的影视库。请检查网络或登录状态后重试。"
          onRetry={() => setReloadKey((key) => key + 1)}
        />
      </div>
    );
  }

  return (
    <div style={gridStyle} data-page-ready={!search.trim() || searchResults ? true : undefined}>
      <Header title="我的影院" subtitle={`${allMovies.length} 部影视 · 记录每一次观影`}>
        {/* 搜索 */}
        <div
          ref={searchRef}
          className={`search-bar home-search ${searchOpen ? 'open' : ''}`}
          onBlur={event => {
            if (!search && !event.currentTarget.contains(event.relatedTarget)) setSearchOpen(false);
          }}
        >
          <ActionButton
            className="tool-icon"
            onClick={searchOpen ? closeSearch : openSearch}
            aria-expanded={searchOpen}
            aria-label="搜索"
          >
            <AppIcon name="search" />
          </ActionButton>
          <Input
            ref={searchInputRef}
            type="text"
            value={search}
            onChange={setSearch}
            tabIndex={searchOpen ? 0 : -1}
            onKeyDown={event => {
              if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
              event.preventDefault();
              closeSearch();
            }}
            placeholder="片名、年份、标签"
            aria-label="搜索影视"
          />
        </div>

        {/* 筛选下拉 */}
        <div className="sort-dropdown" ref={filterRef}>
          <ActionButton
            onClick={() => setMenu(filterOpen ? null : 'filter')}
            className={`tool-icon ${filterOpen || filterType || filterStatus || filterRating ? 'active' : ''}`}
            title="筛选"
            aria-label="筛选"
            aria-expanded={filterOpen}
          >
            <AppIcon name="filter" />
          </ActionButton>
          {showFilter && (
            <div ref={filterMenuRef} inert={!filterOpen} className="sort-menu !w-[320px] !p-3.5">
              <div className="mb-3">
                <div className="text-xs text-text-muted mb-2 font-medium">类型</div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  {TYPE_OPTIONS.map(opt => (
                    <ActionButton
                      key={opt.value}
                      type="button"
                      aria-pressed={filterType === opt.value}
                      className={`filter-chip text-xs ${filterType === opt.value ? 'active' : ''}`}
                      onClick={() => setFilterType(opt.value)}
                    >
                      {opt.label}
                    </ActionButton>
                  ))}
                </div>
              </div>
              <div className="border-t border-border pt-3 mb-3">
                <div className="text-xs text-text-muted mb-2 font-medium">状态</div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  {STATUS_OPTIONS.map(opt => (
                    <ActionButton
                      key={opt.value}
                      type="button"
                      aria-pressed={filterStatus === opt.value}
                      className={`filter-chip text-xs ${filterStatus === opt.value ? 'active' : ''}`}
                      onClick={() => setFilterStatus(opt.value)}
                    >
                      {opt.label}
                    </ActionButton>
                  ))}
                </div>
              </div>
              <div className="border-t border-border pt-3">
                <div className="text-xs text-text-muted mb-2 font-medium">个人评分</div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  {RATING_OPTIONS.map(opt => (
                    <ActionButton
                      key={opt.value}
                      type="button"
                      aria-pressed={filterRating === opt.value}
                      className={`filter-chip text-xs ${filterRating === opt.value ? 'active' : ''}`}
                      onClick={() => setFilterRating(opt.value)}
                    >
                      {opt.label}
                    </ActionButton>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 排序 */}
        <div className="sort-dropdown" ref={sortRef}>
          <ActionButton className="tool-icon" onClick={() => setMenu(sortOpen ? null : 'sort')} title="排序" aria-label="排序" aria-expanded={sortOpen}>
            <AppIcon name="sort" />
          </ActionButton>
          {showSort && (
            <div ref={sortMenuRef} inert={!sortOpen} className="sort-menu">
              {SORT_OPTIONS.map(opt => (
                <ActionButton
                  key={opt.value}
                  type="button"
                  aria-pressed={sortBy === opt.value}
                  className={`sort-item ${sortBy === opt.value ? 'active' : ''}`}
                  onClick={() => {
                    setSortBy(opt.value);
                    setMenu(null);
                    sortRef.current?.querySelector<HTMLElement>('.tool-icon')?.focus({ preventScroll: true });
                  }}
                >
                  {opt.label}
                </ActionButton>
              ))}
            </div>
          )}
        </div>
      </Header>

      {/* 最近观看 */}
      {recentMovies.length > 0 && !search && !filterType && !filterStatus && !filterRating && (
        <section className="recent-movies">
          <div className="section-header">
            <h2 className="section-title">最近观看</h2>
            <ActionButton className="section-link" onClick={() => navigate('/diary')}>
              查看日记
              <AppIcon name="chevronRight" className="w-3 h-3" />
            </ActionButton>
          </div>
          <MovieGrid recent movies={recentMovies.slice(0, columns)} onStatusChange={handleStatusChange} onDelete={handleMovieDelete} />
        </section>
      )}

      {(filterType || filterStatus || filterRating || sortBy !== 'updated') && (
        <div className="filter-summary">
          {filterType && <button onClick={() => setFilterType('')}>{filterType} <AppIcon name="close" className="inline-block align-middle" /></button>}
          {filterStatus && <button onClick={() => setFilterStatus('')}>{filterStatus} <AppIcon name="close" className="inline-block align-middle" /></button>}
          {filterRating && <button onClick={() => setFilterRating('')}>我的评分 · {filterRating === 'none' ? '未评分' : filterRating + ' 分'} <AppIcon name="close" className="inline-block align-middle" /></button>}
          {sortBy !== 'updated' && <button onClick={() => setSortBy('updated')}>{SORT_OPTIONS.find(item => item.value === sortBy)?.label} <AppIcon name="close" className="inline-block align-middle" /></button>}
          <button className="inline-action" onClick={() => {
            setFilterType(''); setFilterStatus(''); setFilterRating(''); setSortBy('updated'); setVisibleCount(PAGE_SIZE);
          }}>重置筛选和排序</button>
        </div>
      )}
      {/* 全部影视 */}
      <div className="section-header">
        <h2 className="section-title">{search.trim() || filterType || filterStatus || filterRating ? '匹配影视' : '全部影视'}</h2>
        <span className="section-count">{filteredMovies.length}</span>
      </div>

      <MovieGrid
        movies={displayedMovies}
        emptyTitle={search || filterType || filterStatus || filterRating ? '没有找到匹配的影视' : '还没有添加影视'}
        emptyDescription={search || filterType || filterStatus || filterRating ? '试试其他关键词或筛选条件' : '点击右上角「添加」开始记录'}
        onStatusChange={handleStatusChange}
        onDelete={handleMovieDelete}
      />

      {visibleCount < filteredMovies.length && (
        <div className="flex justify-center py-8">
          <ActionButton
            onClick={() => setVisibleCount(prev => prev + PAGE_SIZE)}
            className="btn btn-secondary"
          >
            加载更多（剩余 {filteredMovies.length - visibleCount} 部）
          </ActionButton>
        </div>
      )}
    </div>
  );
}
