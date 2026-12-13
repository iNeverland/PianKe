import { usePageState } from '@/hooks/usePageState';
import { cloudApi } from '@/lib/cloudApi';
import { filterDiaryTimeline, findDiaryMovies } from '@/lib/diary';
import ActionButton from '@/components/common/ActionButton';
import Panel from '@/components/common/Panel';
import { useState, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCloudSnapshot } from '@/hooks/useCloudSnapshot';
import EmptyState from '@/components/common/EmptyState';
import ErrorState from '@/components/common/ErrorState';
import LoadingSkeleton from '@/components/common/LoadingSkeleton';
import PosterThumb from '@/components/common/PosterThumb';
import CustomDatePicker from '@/components/common/CustomDatePicker';
import CustomSelect from '@/components/common/CustomSelect';
import Modal from '@/components/common/Modal';
import { showErrorToast, showToast } from '@/components/common/Toast';
import Header from '@/components/layout/Header';
import AppIcon from '@/components/common/AppIcon';
import BackToTop from '@/components/common/BackToTop';

const MONTH_NAMES = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'];
const WEEK_HEADERS = ['一', '二', '三', '四', '五', '六', '日'];

// 每日热力图颜色（分级：1-2 / 3-4 / 5+）
// 色值来自主题令牌（--heat-*），深浅模式各自保证填充与前景 ≥4.5:1。
function dailyHeatStyle(count: number): React.CSSProperties {
  if (count === 0) return {};
  if (count <= 2) return { background: 'var(--heat-l1)', color: 'var(--heat-l1-on)' };
  if (count <= 4) return { background: 'var(--heat-l3)', color: 'var(--heat-l3-on)' };
  return { background: 'var(--heat-l4)', color: 'var(--heat-l4-on)' };
}

export default function Diary() {
  const navigate = useNavigate();
  const { data: timeline = [], loading, loadError, reload } = useCloudSnapshot(cloudApi.diary.getTimeline);
  const now = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = usePageState('viewYear', now.getFullYear());
  const [viewMonth, setViewMonth] = usePageState('viewMonth', now.getMonth() + 1);
  const [movieQuery, setMovieQuery] = usePageState('movieQuery', '');
  const searchRef = useRef<HTMLInputElement>(null);
  const [movieId, setMovieId] = usePageState('movieId', '');
  const [dateFrom, setDateFrom] = usePageState('dateFrom', '');
  const [dateTo, setDateTo] = usePageState('dateTo', '');
  const [deletingDiary, setDeletingDiary] = useState<{
    entryId: string;
    movieTitle: string;
  } | null>(null);

  const matches = useMemo(() => findDiaryMovies(timeline, movieQuery), [timeline, movieQuery]);
  const selectedId = matches?.has(movieId) ? movieId : '';
  const filteredTimeline = useMemo(
    () => filterDiaryTimeline(timeline, matches, selectedId, dateFrom, dateTo),
    [timeline, matches, selectedId, dateFrom, dateTo],
  );
  const hasDateFilter = !!(dateFrom || dateTo);
  const isFiltered = !!matches || hasDateFilter;

  function searchMovies(query: string) {
    setMovieQuery(query);
    setMovieId('');
  }

  function selectRange(from: string, to: string) {
    if (from && to && from > to) [from, to] = [to, from];
    setDateFrom(from);
    setDateTo(to);
    const date = from || to;
    if (date) {
      setViewYear(Number(date.slice(0, 4)));
      setViewMonth(Number(date.slice(5, 7)));
    }
    document.querySelector('.main-content')?.scrollTo({ top: 0 });
  }

  function clearDateFilter() {
    setDateFrom('');
    setDateTo('');
  }

  async function deleteDiaryEntry() {
    if (!deletingDiary) return;
    const entry = deletingDiary;
    setDeletingDiary(null);
    try {
      await cloudApi.diary.delete(entry.entryId);
      await reload();
      showToast('观影日记已删除');
    } catch (err: any) {
      showErrorToast(err.message || '删除失败');
    }
  }

  // 导航限制
  const canGoNextMonth = viewYear < now.getFullYear() || (viewYear === now.getFullYear() && viewMonth < now.getMonth() + 1);
  const canGoNextYear = viewYear < now.getFullYear();

  function goPrevMonth() {
    if (viewMonth === 1) {
      setViewYear(viewYear - 1);
      setViewMonth(12);
    } else {
      setViewMonth(viewMonth - 1);
    }
  }

  function goNextMonth() {
    if (!canGoNextMonth) return;
    if (viewMonth === 12) {
      setViewYear(viewYear + 1);
      setViewMonth(1);
    } else {
      setViewMonth(viewMonth + 1);
    }
  }

  function goPrevYear() { setViewYear(viewYear - 1); }
  function goNextYear() { if (canGoNextYear) setViewYear(viewYear + 1); }

  function goToday() {
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth() + 1);
  }

  // 热力图保留所有匹配片名的日期，按天筛选后仍能切换到其他日期。
  const calendarTimeline = useMemo(() => filterDiaryTimeline(timeline, matches, selectedId, '', ''), [timeline, matches, selectedId]);
  const { stats, heatmapData } = useMemo(() => {
    let totalEntries = 0;
    const movieSet = new Set<string>();
    const viewMonthPrefix = `${viewYear}-${String(viewMonth).padStart(2, '0')}`;

    // 选中月每日: Map<YYYY-MM-DD, Set<movieId>>
    const daily = new Map<string, Set<string>>();
    // 选中年每月: Map<YYYY-MM, Set<movieId>>
    const monthly = new Map<string, Set<string>>();

    // 初始化选中年份全部12个月
    for (let m = 1; m <= 12; m++) {
      const key = `${viewYear}-${String(m).padStart(2, '0')}`;
      monthly.set(key, new Set());
    }

    for (const month of filteredTimeline) {
      for (const day of month.days) {
        totalEntries += day.items.length;
        for (const item of day.items) {
          movieSet.add(item.movieId);
        }
      }
    }
    for (const month of calendarTimeline) {
      const monthMovies = monthly.get(month.month);
      for (const day of month.days) {
        const dateKey = day.date.slice(0, 10);
        for (const item of day.items) {
          monthMovies?.add(item.movieId);
          if (month.month === viewMonthPrefix) {
            if (!daily.has(dateKey)) daily.set(dateKey, new Set());
            daily.get(dateKey)!.add(item.movieId);
          }
        }
      }
    }

    return {
      stats: { totalEntries, totalMovies: movieSet.size, viewMonthMovies: monthly.get(viewMonthPrefix)?.size ?? 0 },
      heatmapData: { daily, monthly, viewYear, viewMonth },
    };
  }, [filteredTimeline, calendarTimeline, viewYear, viewMonth]);

  // 构建选中月日历网格
  const calendarGrid = useMemo(() => {
    const { viewYear: cy, viewMonth: cm } = heatmapData;
    const firstDay = new Date(cy, cm - 1, 1);
    const lastDay = new Date(cy, cm, 0);
    const dayOfWeek = firstDay.getDay(); // 0=Sun
    const offset = dayOfWeek === 0 ? 6 : dayOfWeek - 1;

    const startDate = new Date(firstDay);
    startDate.setDate(startDate.getDate() - offset);

    const weeks: Array<Array<{ day: number; date: string; inMonth: boolean }>> = [];
    const cursor = new Date(startDate);

    while (true) {
      const week: Array<{ day: number; date: string; inMonth: boolean }> = [];
      for (let i = 0; i < 7; i++) {
        const y = cursor.getFullYear();
        const m = String(cursor.getMonth() + 1).padStart(2, '0');
        const d = String(cursor.getDate()).padStart(2, '0');
        week.push({
          day: cursor.getDate(),
          date: `${y}-${m}-${d}`,
          inMonth: cursor.getMonth() + 1 === cm && y === cy,
        });
        cursor.setDate(cursor.getDate() + 1);
      }
      weeks.push(week);
      if (cursor > lastDay) break;
    }

    return weeks;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewYear, viewMonth]);

  if (loading) return (
    <div>
      <Header title="观影日记" subtitle="加载中..." showAdd={false} />
      <LoadingSkeleton rows={5} />
    </div>
  );

  if (loadError) {
    return (
      <div>
        <Header title="观影日记" subtitle="加载失败" showAdd={false} />
        <ErrorState
          description="无法加载观影日记。请检查网络或登录状态后重试。"
          onRetry={reload}
        />
      </div>
    );
  }

  if (timeline.length === 0) {
    return (
      <div>
        <Header title="观影日记" subtitle="记录你的观影轨迹" showAdd={false} />
        <EmptyState title="暂无观影日记" description="更新追剧进度或影视状态后，记录会出现在这里" />
      </div>
    );
  }

  return (
    <div data-page-ready>
      <Header title="观影日记" subtitle={`${isFiltered ? '找到 ' : ''}${stats.totalEntries} 条观影记录`} showAdd={false} />

      {/* 统计摘要条 */}
      <div className="flex items-center flex-wrap gap-5 mb-4 text-xs text-text-muted" role="status">
        <span>{viewYear}年{viewMonth}月整月 <b className="text-text-primary font-semibold">{stats.viewMonthMovies}</b> 部</span>
        <span className="w-px h-3 bg-border" />
        <span>{isFiltered ? '筛选结果' : '累计'} <b className="text-text-primary font-semibold">{stats.totalMovies}</b> 部</span>
        <span className="w-px h-3 bg-border" />
        <span><b className="text-text-primary font-semibold">{stats.totalEntries}</b> 条状态与进度记录</span>
      </div>

      {/* 多部影片命中时可按影片 ID 精确筛选，日期范围独立清除。 */}
      <Panel className="flex flex-wrap items-center gap-3 mb-6">
        <div className="flex flex-wrap items-center gap-3 min-[800px]:w-[440px]">
          <CustomDatePicker className="min-[800px]:w-[130px]" label="开始日期" value={dateFrom} onChange={v => selectRange(v, dateTo)} />
          <span className="text-xs text-text-muted">至</span>
          <CustomDatePicker className="min-[800px]:w-[130px]" label="结束日期" value={dateTo} onChange={v => selectRange(dateFrom, v)} />
          {hasDateFilter && (
            <button
              onClick={clearDateFilter}
              className="text-action text-xs text-accent-text hover:text-accent-text/80 transition-colors bg-transparent border-none cursor-pointer whitespace-nowrap"
            >
              {matches ? '清除日期' : '清除筛选'}
            </button>
          )}
          {!hasDateFilter && (
            <span className="text-[11px] text-text-muted">可点击日历筛选</span>
          )}
        </div>
        <div className="search-bar open diary-search">
          <input
            ref={searchRef}
            type="search"
            aria-label="按影片名称搜索观影日记"
            placeholder="输入影片名称"
            value={movieQuery}
            onChange={(event) => searchMovies(event.target.value)}
          />
          <AppIcon name="search" className="search-bar-glyph" />
          {movieQuery && (
            <button
              type="button"
              className="icon-action absolute right-0"
              aria-label="清除片名搜索"
              onClick={() => {
                searchMovies('');
                searchRef.current?.focus();
              }}
            >
              <AppIcon name="close" className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        {matches && matches.size > 1 && (
          <CustomSelect
            className="diary-movie-select"
            ariaLabel="选择匹配的影片"
            value={selectedId}
            onChange={setMovieId}
            options={[
              { value: '', label: `全部匹配影片（${matches.size}）` },
              ...Array.from(matches, ([value, label]) => ({ value, label })),
            ]}
          />
        )}
      </Panel>

      {/* 左右两栏：时间线 + 热力图（窄视口由 .diary-layout 断点改为单栏，见 index.css） */}
      <div className="diary-layout">
        {/* 左侧：时间线 */}
        <div className="flex-1 min-w-0 diary-timeline stagger-children">
          {filteredTimeline.length === 0 && isFiltered ? (
            <p className="text-text-muted text-sm py-8 text-center">
              {matches?.size === 0 ? '未找到匹配的影片，请尝试其他片名' : '该日期范围内暂无观影记录'}
            </p>
          ) : (
            filteredTimeline.map((month) => (
            <div key={month.month} className="mb-8">
              {/* 月份标题 — 杂志章节风格 */}
              <div className="flex items-center gap-5 mb-5 pl-7">
                <span className="font-display text-base font-semibold text-text-primary tracking-tight">{month.month}</span>
                <div className="flex-1 h-px bg-border" />
              </div>

              {/* 日期分组 */}
              <div className="diary-date-list">
                {month.days.map((day) => (
                  <div key={day.date} className="mb-6">
                    {/* 日期头：圆点 + 日期 + 星期 */}
                    <div className="diary-date-header">
                      <div className="diary-date-dot" />
                      <span className="diary-date-text">
                        {day.date}
                        <span className="diary-date-weekday">{day.weekday}</span>
                      </span>
                    </div>

                    {/* 当日条目列表 */}
                    <div className="flex flex-col gap-1">
                      {day.items.map((item) => (
                        <div key={`${item.movieId}-${item.id}`} className="relative group">
                          <button
                            type="button"
                            onClick={() => navigate(`/movie/${item.movieId}`, { state: { from: '/diary' } })}
                            className="timeline-item"
                          >
                            <PosterThumb
                              movieId={item.movieId}
                              hasPoster={Boolean(item.movieThumbPath)}
                              alt=""
                              className="w-10 h-[60px] rounded object-cover flex-shrink-0"
                            />
                            <div className="flex-1 min-w-0 py-0.5 pr-14">
                              <p className="text-text-primary text-sm font-medium truncate leading-snug">
                                <span className="diary-kind">{item.kind === 'status' ? '状态' : '进度'}</span>{item.movieTitle}
                                {item.watchTime && <span className="text-text-muted font-normal ml-1.5 text-xs">{item.watchTime}</span>}
                              </p>
                              {item.review && (
                                <p className="text-text-muted text-xs italic mt-1.5 line-clamp-2 leading-relaxed">{item.review}</p>
                              )}
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeletingDiary({ entryId: item.id, movieTitle: item.movieTitle });
                            }}
                            aria-label={`删除《${item.movieTitle}》的这条观影日记`}
                            className="hover-reveal absolute top-1/2 -translate-y-1/2 right-4 !text-red text-xs border cursor-pointer px-1.5 py-0.5 rounded bg-card shadow-sm border-border"
                          >删除</button>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))
          )}
        </div>

        {/* 右侧：热力图 */}
        <div className="diary-heatmap">
          <div className="sticky top-8 space-y-8">
            {/* 每日热力图 */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <button
                  onClick={goPrevMonth}
                  className="icon-action"
                  title="上一月" aria-label="上一月"
                >
                  <AppIcon name="chevronLeft" className="w-3.5 h-3.5" />
                </button>
                <h3 className="text-xs font-display font-semibold text-text-primary tracking-tight">
                  {heatmapData.viewYear}年{heatmapData.viewMonth}月 · 每日
                </h3>
                <button
                  onClick={goNextMonth}
                  disabled={!canGoNextMonth}
                  className="icon-action"
                  title={canGoNextMonth ? '下一月' : '已是当前月'}
                  aria-label={canGoNextMonth ? '下一月' : '已是当前月'}
                >
                  <AppIcon name="chevronRight" className="w-3.5 h-3.5" />
                </button>
              </div>
              {/* 星期头 */}
              <div className="grid grid-cols-7 gap-[3px] mb-1.5">
                {WEEK_HEADERS.map(w => (
                  <div key={w} className="text-[0.68rem] text-text-muted text-center font-medium font-display">{w}</div>
                ))}
              </div>
              {/* 日历格子 */}
              <div className="flex flex-col gap-[3px]">
                {calendarGrid.map((week, wi) => (
                  <div key={wi} className="grid grid-cols-7 gap-[3px]">
                    {week.map((cell) => (
                      <button type="button"
                        disabled={!cell.inMonth}
                        onClick={() => dateFrom === cell.date && dateTo === cell.date ? clearDateFilter() : selectRange(cell.date, cell.date)}
                        aria-label={cell.date + ' · ' + (heatmapData.daily.get(cell.date)?.size || 0) + ' 部'}
                        aria-pressed={cell.inMonth && hasDateFilter && (!dateFrom || cell.date >= dateFrom) && (!dateTo || cell.date <= dateTo)}
                        key={cell.date}
                        title={`${cell.date}${cell.inMonth ? ` — ${heatmapData.daily.get(cell.date)?.size || 0} 部` : ''}`}
                        style={cell.inMonth ? dailyHeatStyle(heatmapData.daily.get(cell.date)?.size || 0) : { background: 'transparent', color: 'var(--text-muted)', opacity: 0.7 }}
                        className="aspect-square rounded-[4px] flex items-center justify-center text-xs leading-none font-medium font-display tabular-nums"
                      >
                        <span className="control-text">{cell.day}</span>
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            </div>

            {/* 年度月度热力图 */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <button
                  onClick={goPrevYear}
                  className="icon-action"
                  title="上一年" aria-label="上一年"
                >
                  <AppIcon name="chevronLeft" className="w-3.5 h-3.5" />
                </button>
                <h3 className="text-xs font-display font-semibold text-text-primary tracking-tight">
                  {heatmapData.viewYear}年 · 月度
                </h3>
                <button
                  onClick={goNextYear}
                  disabled={!canGoNextYear}
                  className="icon-action"
                  title={canGoNextYear ? '下一年' : '已是当前年'}
                  aria-label={canGoNextYear ? '下一年' : '已是当前年'}
                >
                  <AppIcon name="chevronRight" className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-4 gap-[3px]">
                {[...heatmapData.monthly.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([monthKey, movieSet]) => {
                  const m = parseInt(monthKey.substring(5, 7), 10);
                  const count = movieSet.size;
                  const style: React.CSSProperties = count === 0
                    ? { color: 'var(--text-muted)' }
                    : count <= 3
                      ? { background: 'var(--heat-l1)', color: 'var(--heat-l1-on)' }
                      : count <= 6
                        ? { background: 'var(--heat-l2)', color: 'var(--heat-l2-on)' }
                        : count <= 9
                          ? { background: 'var(--heat-l3)', color: 'var(--heat-l3-on)' }
                          : { background: 'var(--heat-l4)', color: 'var(--heat-l4-on)' };
                  return (
                    <button type="button"
                      onClick={() => selectRange(monthKey + '-01', monthKey + '-' + new Date(viewYear, m, 0).getDate())}
                      aria-label={monthKey + ' · ' + count + ' 部'}
                      aria-pressed={dateFrom === monthKey + '-01' && dateTo === monthKey + '-' + new Date(viewYear, m, 0).getDate()}
                      key={monthKey}
                      title={`${monthKey} — ${count} 部`}
                      className="aspect-square p-[3px]"
                    >
                      <div
                        style={style}
                        className="w-full h-full rounded-[4px] flex flex-col items-center justify-center"
                      >
                        <div className="control-text text-[0.62rem] font-medium leading-tight mb-0.5 opacity-80">{MONTH_NAMES[m - 1]}</div>
                        <div className="control-text text-sm font-display font-semibold leading-none">{count}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
              {/* 回到今天按钮 */}
              {(heatmapData.viewYear !== now.getFullYear() || heatmapData.viewMonth !== now.getMonth() + 1) && (
                <button
                  onClick={() => { goToday(); clearDateFilter(); }}
                  className="text-action mt-3 w-full text-[11px] text-accent-text hover:text-accent-text/80 transition-colors bg-transparent border-none cursor-pointer text-center"
                >
                  回到本月
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <BackToTop />

      <Modal
        open={Boolean(deletingDiary)}
        onClose={() => setDeletingDiary(null)}
        title="删除观影日记"
        width="400px"
      >
        <p className="text-text-secondary text-sm mb-5">
          确定要删除「{deletingDiary?.movieTitle}」的这条观影日记吗？
        </p>
        <div className="flex gap-3 justify-end">
          <ActionButton onClick={() => setDeletingDiary(null)} className="btn btn-ghost">取消</ActionButton>
          <ActionButton onClick={deleteDiaryEntry} className="btn btn-danger">删除</ActionButton>
        </div>
      </Modal>

    </div>
  );
}
