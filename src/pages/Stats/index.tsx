import { useNavigate } from 'react-router-dom';
import { buildDashboard, filterLibrary, movieGenres, splitCountries, ratingBucket, type LibraryRange } from '@/lib/dashboard';
import { usePageState } from '@/hooks/usePageState';
import Modal from '@/components/common/Modal';
import CustomSelect from '@/components/common/CustomSelect';
import { cloudApi } from '@/lib/cloudApi';
import Panel from '@/components/common/Panel';
import { useState, useEffect, useMemo } from 'react';
import ReactECharts from 'echarts-for-react/esm/core';
import * as echarts from 'echarts/core';
import { BarChart, LineChart, PieChart } from 'echarts/charts';
import { AriaComponent, GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import { LabelLayout } from 'echarts/features';
import { CanvasRenderer } from 'echarts/renderers';
import { useCloudSnapshot } from '@/hooks/useCloudSnapshot';
import LoadingSkeleton from '@/components/common/LoadingSkeleton';
import ErrorState from '@/components/common/ErrorState';
import Header from '@/components/layout/Header';
import AppIcon from '@/components/common/AppIcon';
import {
  readChartPalette, onColor, withAlpha, seriesColorByIndex, categoryColor,
  type ChartPalette,
} from '@/lib/chartPalette';

echarts.use([
  CanvasRenderer, BarChart, LineChart, PieChart,
  AriaComponent, GridComponent, LegendComponent, TooltipComponent, LabelLayout,
]);

function EmptyHint() {
  return <p className="text-text-muted text-xs py-6 text-center">暂无数据</p>;
}

/**
 * 迷你折线（12 个月等距序列）。
 *
 * 用内联 SVG 而不是再挂一个 ECharts 实例：卡片里只要一条走势线，
 * 为此多起一个图表实例（含 canvas、tooltip、aria 生成）不划算，也会拖慢首屏。
 * x 轴按固定 12 格等距铺开——空月份是 0 而不是被跳过，否则"疏密"会被误读成趋势。
 */
function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const width = 120;
  const height = 26;
  const inset = 3;
  const max = Math.max(...values);
  const stepX = width / (values.length - 1);
  const points = values.map((value, index) => {
    const x = index * stepX;
    // 全为 0 时贴底画一条平线，而不是让 0/0 得到 NaN 把 path 弄没
    const y = max <= 0 ? height - inset : height - inset - (value / max) * (height - inset * 2);
    return { x, y };
  });
  const line = points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');
  const area = `${points[0].x},${height} ${line} ${points[points.length - 1].x},${height}`;
  const last = points[points.length - 1];
  return (
    <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
      {/* 面积用 currentColor + 低透明度：颜色跟随 .stat-spark 的文字色，随主题令牌走 */}
      <polygon points={area} fill="currentColor" opacity="0.12" />
      <polyline points={line} fill="none" stroke="currentColor" strokeWidth="1.6"
        strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <circle cx={last.x} cy={last.y} r="2" fill="currentColor" />
    </svg>
  );
}

/** 5 星评分条：把 1–10 的均分折成 0–5 星，实心部分用 currentColor（星色由 CSS 给）。 */
function RatingStars({ rating }: { rating: number }) {
  const filled = Math.round(rating / 2);
  return (
    <span className="stat-stars" role="img" aria-label={`平均 ${rating} 分，满分 10 分`}>
      {[1, 2, 3, 4, 5].map((index) => (
        <AppIcon key={index} name={index <= filled ? 'starFill' : 'star'} />
      ))}
    </span>
  );
}

/** 时长（小时）→ 可读文本：整数不带小数点，小数保留一位。 */
function formatHours(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) return '0h';
  return `${Math.round(hours * 10) / 10}h`;
}

/** 时长（小时）→ 天，供「约 23.2 天」这类上下文使用。 */
function formatDays(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) return '0';
  return `${Math.round((hours / 24) * 10) / 10}`;
}

/** 类型占比：返回 0–100 的整数百分比，分母为 0 时返回 0（避免出现 NaN%）。 */
function sharePercent(part: number, total: number): number {
  if (!total) return 0;
  return Math.round((part / total) * 100);
}

/** 类型占比文案，供卡片右上角徽标使用；分母是影片总数（该类型的影片占全部影片的比例）。 */
function formatShare(part: number, total: number): string {
  return total ? `占 ${sharePercent(part, total)}%` : '—';
}

/**
 * 月份变化量徽标（影视总数卡）：只回答"本月新增了几部"。
 * 不做增长率——上月为 0 时 0 → N 的增幅是无限大，写出来只会误导。
 */
function formatMonthCount(current: number): string {
  return current > 0 ? `本月 +${current} 部` : '本月 0 部';
}

/** 观影时长卡的徽标：同样只给本月数值，不摆环比百分比。 */
function formatMonthHours(hours: number): string {
  return `本月 ${formatHours(hours)}`;
}

interface ChartTheme {
  animation: boolean;
  fontFamily: string;
  text: string;
  muted: string;
  border: string;
  elevated: string;
  isDark: boolean;
  palette: ChartPalette;
}

function useChartTheme(): ChartTheme {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const observer = new MutationObserver(() => setVersion((value) => value + 1));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMediaChange = () => setVersion((value) => value + 1);
    media.addEventListener('change', onMediaChange);
    motion.addEventListener('change', onMediaChange);
    return () => {
      observer.disconnect();
      media.removeEventListener('change', onMediaChange);
      motion.removeEventListener('change', onMediaChange);
    };
  }, []);

  return useMemo(() => {
    const style = getComputedStyle(document.documentElement);
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark'
      || (!document.documentElement.hasAttribute('data-theme') && window.matchMedia('(prefers-color-scheme: dark)').matches);
    return {
      animation: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      fontFamily: style.getPropertyValue('--font-body').trim() || 'sans-serif',
      text: style.getPropertyValue('--text-secondary').trim() || '#6b6b6b',
      muted: style.getPropertyValue('--text-muted').trim() || '#9e9d99',
      border: style.getPropertyValue('--border').trim() || '#e8e7e3',
      // tooltip 底色走 --bg-elevated 令牌，不再硬编码（原先深色写死 #2a2a24，
      // 而该值不等于任何主题令牌，深色 --bg-elevated 实为 #242420）。
      elevated: style.getPropertyValue('--bg-elevated').trim() || (isDark ? '#242420' : '#ffffff'),
      isDark,
      palette: readChartPalette(style, isDark),
    };
  }, [version]);
}

/**
 * 排名横条图（类型分布 / 影视国家）。
 *
 * 颜色按设计方规范「按名次依次取 cat-1..cat-10」：第 1 名拿主系列色 cat-1，
 * 依次向下；超过 10 项时循环（与规范的「依次」一致）。
 *
 * 取色用「真实名次」而非数组下标：颜色跟着条目走，因此不依赖 yAxis 的
 * reverse/inverse 视觉方向。items 由 API 按数量降序给出，故名次 = 原始下标。
 */
function buildRankedBarOption(items: { label: string; value: number }[], theme: ChartTheme) {
  return {
    animation: theme.animation,
    animationDuration: 360,
    animationDurationUpdate: 200,
    textStyle: { fontFamily: theme.fontFamily },
    aria: { enabled: true, decal: { show: false } },
    tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
    xAxis: { type: 'value' as const, show: false },
    grid: { left: 0, right: 40, top: 4, bottom: 0, containLabel: true },
    yAxis: {
      type: 'category' as const,
      data: items.map((item) => item.label),
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: theme.text, fontSize: 12, fontWeight: 500 },
      inverse: true,
    },
    series: [{
      type: 'bar',
      data: items.map((item, i) => ({
        value: item.value,
        itemStyle: {
          color: seriesColorByIndex(theme.palette.cat, i),
          borderRadius: [0, 3, 3, 0],
        },
      })),
      label: {
        show: true,
        position: 'right' as const,
        color: theme.muted,
        fontSize: 11,
        fontWeight: 500,
        formatter: '{c}',
      },
      barMaxWidth: 18,
      barMinWidth: 12,
      barCategoryGap: '25%',
    }],
  };
}

function pieSlice(name: string, value: number, color: string) {
  return { name, value, itemStyle: { color }, label: { color: onColor(color) } };
}

function buildPieOption(data: ReturnType<typeof pieSlice>[], theme: ChartTheme, unit: '次' | '部') {
  return {
    animation: theme.animation,
    animationDuration: 360,
    animationDurationUpdate: 200,
    textStyle: { fontFamily: theme.fontFamily },
    aria: { enabled: true, decal: { show: false } },
    tooltip: {
      trigger: 'item' as const,
      backgroundColor: theme.elevated,
      borderColor: theme.border,
      textStyle: { color: theme.text, fontSize: 12 },
      formatter: `{b} · {c} ${unit} ({d}%)`,
    },
    legend: {
      bottom: 0,
      textStyle: { color: theme.text, fontSize: 11 },
      itemWidth: 8,
      itemHeight: 8,
      itemGap: 14,
    },
    series: [{
      type: 'pie',
      radius: ['52%', '78%'],
      center: ['50%', '40%'],
      data,
      label: {
        show: true,
        position: 'inside',
        fontSize: 10,
        fontWeight: 600,
        formatter: '{c}',
      },
      labelLine: { show: false },
      emphasis: { scale: false },
      itemStyle: { borderColor: 'transparent', borderWidth: 0 },
    }],
  };
}

// 恢复窗口或跨过月末时，筛选与图表一起切到新的本地月份。
function useCurrentMonth() {
  const [month, setMonth] = useState(() => new Date());
  useEffect(() => {
    let timer: number;
    const check = () => {
      const now = new Date();
      setMonth(prev => prev.getFullYear() === now.getFullYear() && prev.getMonth() === now.getMonth() ? prev : now);
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      window.clearTimeout(timer);
      timer = window.setTimeout(check, midnight.getTime() - now.getTime());
    };
    check();
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  return month;
}

type Group = '类型' | '国家' | '影视' | '评分' | '月份' | '日期未知';

export default function Stats() {
  const { data, loading, loadError, reload } = useCloudSnapshot(cloudApi.stats.source);
  const navigate = useNavigate();
  const [range, setRange] = usePageState<LibraryRange>('range', 'all');
  const [selection, setSelection] = usePageState<{ group: Group; name: string } | null>('selection', null);
  const month = useCurrentMonth();
  const library = useMemo(() => filterLibrary(data?.movies ?? [], range, month), [data, range, month]);
  const dashboard = useMemo(() => data && buildDashboard(library, data.diaries, data.records, month), [library, data, month]);
  const { overview, byGenre = [], byCountry = [], byType = [], monthlyTrend = [], diaryRatingDist = [] } = dashboard ?? {};
  const theme = useChartTheme();
  const openGroup = (group: Group) => ({
    click: ({ name }: { name: string }) => setSelection({ group, name }),
  });
  const selectedMovies = useMemo(() => {
    if (!selection) return [];
    const { group, name } = selection;
    if (group === '月份' || group === '日期未知') {
      const ids = new Set(group === '月份'
        ? monthlyTrend.find(item => item.month === name)?.movieIds
        : overview?.undatedMovieIds);
      return library.filter(movie => ids.has(movie.id));
    }
    if (group === '类型') return library.filter(movie => movieGenres(movie).has(name));
    if (group === '国家') return library.filter(movie => splitCountries(movie.country).includes(name));
    if (group === '影视') return library.filter(movie => movie.mediaType === name);
    const stars = diaryRatingDist.find(item => item.label === name)?.stars;
    return library.filter(movie => data?.records.get(movie.id)?.some(record => ratingBucket(record.rating) === stars));
  }, [selection, library, data, monthlyTrend, overview, diaryRatingDist]);

  const genreOption = useMemo(
    () => buildRankedBarOption(byGenre.map((g) => ({ label: g.genre, value: g.count })), theme),
    [byGenre, theme],
  );

  const countryOption = useMemo(
    () => buildRankedBarOption(byCountry.map((c) => ({ label: c.country, value: c.count })), theme),
    [byCountry, theme],
  );

  // 主图和两张概览卡共享同一组按月补零的数据。
  const trend = useMemo(() => ({
    months: monthlyTrend.map((item) => item.month),
    added: monthlyTrend.map((item) => item.added),
    counts: monthlyTrend.map((item) => item.count),
    hours: monthlyTrend.map((item) => item.hours),
  }), [monthlyTrend]);

  /** 最爱类型卡脚注右侧：类型分布第二名（from byGenre，已按数量降序）。 */
  const genreRunnerUp = useMemo(() => {
    const second = byGenre[1];
    return second ? `Top2 ${second.genre} ${second.count} 部` : '';
  }, [byGenre]);

  const trendOption = useMemo(() => ({
    animation: theme.animation,
    animationDuration: 360,
    animationDurationUpdate: 200,
    textStyle: { fontFamily: theme.fontFamily },
    aria: { enabled: true, decal: { show: false } },
    tooltip: {
      trigger: 'axis' as const,
      backgroundColor: theme.elevated,
      borderColor: theme.border,
      textStyle: { color: theme.text, fontSize: 12 },
      formatter: (params: { name: string; value: number; dataIndex: number }[]) => {
        const p = params[0];
        const hours = trend.hours[p.dataIndex] || 0;
        // 时长只在当月真有时长时才补一行，避免每格都挂一个「0h」
        return hours > 0
          ? `${p.name}<br/>观看 <b>${p.value}</b> 部 · ${hours}h`
          : `${p.name}<br/>观看 <b>${p.value}</b> 部`;
      },
    },
    grid: { left: 36, right: 20, top: 20, bottom: 28 },
    xAxis: {
      type: 'category' as const,
      data: trend.months,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        color: theme.muted,
        fontSize: 11,
        fontWeight: 500,
        formatter: (v: string) => v.endsWith('-01') ? v.replace('-', '/') : v.slice(5),
      },
    },
    yAxis: {
      type: 'value' as const,
      minInterval: 1,
      axisLine: { show: false },
      axisTick: { show: false },
      splitLine: { lineStyle: { color: theme.border, type: 'dashed' as const } },
      axisLabel: { color: theme.muted, fontSize: 11 },
    },
    series: [{
      type: 'line',
      data: trend.counts,
      smooth: false,
      symbol: 'circle',
      symbolSize: 9,
      lineStyle: { color: theme.palette.line, width: 2.5 },
      itemStyle: {
        color: theme.palette.line,
        // 描边取图表容器底色（--bg-secondary），让端点呈"镂空"halo 与卡片分离。
        // 原先用 onColor(line) —— 那是"文字压在色块上"的取法，对图形端点语义不对，
        // 而且深墨色的环压在浅色卡片上会变成一圈深色描边。
        borderColor: theme.palette.surface,
        borderWidth: 2,
      },
      areaStyle: {
        color: {
          type: 'linear' as const,
          x: 0, y: 0, x2: 0, y2: 1,
          colorStops: [
            // 面积渐变由主色派生，换主题时不会残留写死的橙色（原为 rgba(239,120,0,…)）
            { offset: 0, color: withAlpha(theme.palette.line, 0.18) },
            { offset: 1, color: withAlpha(theme.palette.line, 0.01) },
          ],
        },
      },
    }],
  }), [trend, theme]);

  // 按分值固定颜色，过滤空档后仍保持 2分→cat-1 … 10分→cat-5。
  const ratingPieData = useMemo(() => diaryRatingDist
    .filter((item) => item.count > 0)
    .map((item) => pieSlice(item.label, item.count, seriesColorByIndex(theme.palette.cat, item.stars / 2 - 1))),
  [diaryRatingDist, theme]);

  const ratingPieOption = useMemo(() => buildPieOption(ratingPieData, theme, '次'), [ratingPieData, theme]);

  // 影视类型：媒体类型是并列类别（名义量），用分类色板；
  // 颜色按类型语义固定绑定，不随条数或排序漂移。
  const typePieData = useMemo(() => byType
    .filter((item) => item.count > 0)
    .map((item) => pieSlice(item.type, item.count, categoryColor(theme.palette.cat, item.type, theme.muted))),
  [byType, theme]);

  const typePieOption = useMemo(() => buildPieOption(typePieData, theme, '部'), [typePieData, theme]);

  if (loading) {
    return (
      <div>
        <Header title="数据统计" subtitle="加载中..." showAdd={false} />
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  if (loadError) {
    return (
      <div>
        <Header title="数据统计" subtitle="加载失败" showAdd={false} />
        <ErrorState
          description="无法加载统计数据。请检查网络或登录状态后重试。"
          onRetry={reload}
        />
      </div>
    );
  }

  return (
    <div data-page-ready>
      <Header title="数据统计" subtitle="按入库时间筛选影视，点击分类图表可查看片单" showAdd={false}>
        <CustomSelect className="list-order" ariaLabel="入库时间" value={range} onChange={value => setRange(value as LibraryRange)}
          options={[{label: '全部时间', value: 'all'}, {label: '今年入库', value: 'year'}, {label: '本月入库', value: 'month'}]} />
      </Header>

      {/* 概览卡片（方案 D：数值 + 变化量 + 上下文）。
          卡片内的图标尺寸由 .stat-card-icon 的 font-size 统一控制，
          AppIcon 渲染的 PulsoIcon 图标尺寸随字号缩放，
          因此这里不再逐个指定 w/h，避免混用导致四个图标大小不一。 */}
      <div className="stats-row mb-5">
        <Panel className="stat-card">
          <div className="stat-card-top">
            <span className="stat-card-icon"><AppIcon name="stats" /></span>
            <span className="stat-card-label">影视总数</span>
            <span className="stat-card-badge">{formatMonthCount(overview?.addedThisMonth ?? 0)}</span>
          </div>
          <div className="stat-value">{overview?.totalMovies ?? 0}</div>
          <div className="stat-spark" title="近 12 个月每月入库部数"><Sparkline values={trend.added} /></div>
          {/* 脚注只留一行状态分布：原来左侧的「近 12 个月新增 N 部」在窄卡片里会折行，
              而趋势已经由上面的迷你折线表达，重复信息删掉更清晰。 */}
          <div className="stat-foot stat-foot-single">
            <span>已看完 {overview?.statusCounts?.已看完 ?? 0} · 在看 {overview?.statusCounts?.在看 ?? 0} · 想看 {overview?.statusCounts?.想看 ?? 0}</span>
          </div>
        </Panel>

        <Panel className="stat-card">
          <div className="stat-card-top">
            <span className="stat-card-icon"><AppIcon name="clock" /></span>
            <span className="stat-card-label">估算时长</span>
            <span className="stat-card-badge">{formatMonthHours(overview?.hoursThisMonth ?? 0)}</span>
          </div>
          <div className="stat-value">{overview?.totalHours ?? 0}<span className="stat-unit">h</span></div>
          <div className="stat-spark"><Sparkline values={trend.hours} /></div>
          {/* 本月时长已经在右上角徽标里，脚注只留总量换算，避免同一数字出现两次 */}
          <div className="stat-foot stat-foot-single">
            <span>仅计已看完 · 约 {formatDays(overview?.totalHours ?? 0)} 天</span>
          </div>
        </Panel>

        <Panel className="stat-card">
          <div className="stat-card-top">
            <span className="stat-card-icon"><AppIcon name="star" /></span>
            <span className="stat-card-label">平均评分</span>
            <span className="stat-card-badge">{overview?.ratedMovies ?? 0} 部 · {overview?.ratedCount ?? 0} 次</span>
          </div>
          <div className="stat-value">
            {overview?.avgPersonalRating != null
              ? <>{overview.avgPersonalRating}<span className="stat-unit">/10</span></>
              : '—'}
          </div>
          <div className="stat-bar">
            <div className="stat-bar-track">
              <i style={{ width: `${((overview?.avgPersonalRating ?? 0) / 10) * 100}%` }} />
            </div>
          </div>
          <div className="stat-foot">
            {overview?.avgPersonalRating != null
              ? <RatingStars rating={overview.avgPersonalRating} />
              : <span>评分后显示</span>}
            <span>{overview?.topRating ? `最常评 ${overview.topRating} 分` : '满分 10'}</span>
          </div>
        </Panel>

        <Panel className="stat-card">
          <div className="stat-card-top">
            <span className="stat-card-icon"><AppIcon name="diary" /></span>
            <span className="stat-card-label">片库偏好</span>
            <span className="stat-card-badge">{formatShare(overview?.topGenreCount ?? 0, overview?.totalMovies ?? 0)}</span>
          </div>
          <div className="stat-value stat-value-text">{overview?.mostWatchedGenre?.slice(0, 2).join(' / ') || '—'}</div>
          <div className="stat-bar">
            <div className="stat-bar-track">
              {/* 占比 = 该类型的影片数 / 全部影片数（例如「剧情」出现在 3 部里、共 4 部 → 75%）。
                  不要用"类型标签总数"当分母：那是标签占比，一部片带 5 个类型就会把占比摊薄，
                  与"最爱类型"想表达的"这个类型占我片库多少"不是一回事。 */}
              <i style={{ width: `${sharePercent(overview?.topGenreCount ?? 0, overview?.totalMovies ?? 0)}%` }} />
            </div>
          </div>
          <div className="stat-foot">
            <span>{overview?.topGenre ? `Top1 ${overview.topGenre} ${overview.topGenreCount} 部` : '暂无类型数据'}</span>
            <span>{genreRunnerUp ?? ''}</span>
          </div>
        </Panel>
      </div>

      {/* 类型分布 + 国家分布（双栏横条） */}
      <div className="grid grid-cols-2 gap-4 mb-4">
        <Panel className="stat-card-contained">
          <h3 className="section-title">类型分布</h3>
          {byGenre.length === 0 ? <EmptyHint /> : (
            <ReactECharts echarts={echarts} option={genreOption} onEvents={openGroup('类型')} notMerge={true} style={{ height: Math.max(byGenre.length * 42, 128) }} />
          )}
        </Panel>
        <Panel className="stat-card-contained">
          <h3 className="section-title">国家与地区</h3>
          {byCountry.length === 0 ? <EmptyHint /> : (
            <ReactECharts echarts={echarts} option={countryOption} onEvents={openGroup('国家')} notMerge={true} style={{ height: Math.max(byCountry.length * 42, 128) }} />
          )}
        </Panel>
      </div>

      {/* 观影趋势（全宽折线） */}
      <Panel className="stat-card-contained mb-4">
        <h3 className="section-title">观影趋势 · 近 12 个月</h3>
        {/* monthlyTrend 现在是定长 12 格（缺月补 0），不能再用 length 判断"有没有数据"，
            否则新用户会看到一张全 0 的折线，而不是这句引导文案。 */}
        {trend.counts.every((value) => value === 0) ? (
          <p className="text-text-muted text-xs py-10 text-center">近 12 个月没有更新观看进度或标记看完的影视</p>
        ) : (
          <>
            <p className="text-xs text-text-muted">进度增加或标记看完时计入，同一部影视每月只计一次。点击折线上的圆点查看当月片单。</p>
            <ReactECharts echarts={echarts} option={trendOption} onEvents={openGroup('月份')} notMerge={true} style={{ height: 280 }} />
          </>
        )}
      </Panel>

      {/* 评分分布 + 影视类型（双饼图） */}
      <div className="grid grid-cols-2 gap-4 mb-4">
        <Panel className="stat-card-contained">
          <h3 className="section-title">评分分布 · 按记录次数</h3>
          {ratingPieData.length === 0 ? (
            <p className="text-text-muted text-xs py-10 text-center">添加评分后显示</p>
          ) : (
            <ReactECharts echarts={echarts} option={ratingPieOption} onEvents={openGroup('评分')} notMerge={true} style={{ height: 250 }} />
          )}
        </Panel>
        <Panel className="stat-card-contained">
          <h3 className="section-title">影视类型</h3>
          {typePieData.length === 0 ? <EmptyHint /> : (
            <ReactECharts echarts={echarts} option={typePieOption} onEvents={openGroup('影视')} notMerge={true} style={{ height: 250 }} />
          )}
        </Panel>
      </div>

      <p className="text-xs text-text-muted">时长仅计已看完的影视，多集影视按单集片长乘总集数估算，归入最后一次标记看完的月份。补评分或短评不影响观影趋势和时长。</p>
      {overview && overview.undatedMovieIds.length > 0 && (
        <button type="button" className="inline-action" onClick={() => setSelection({ group: '日期未知', name: '看完日期未知' })}>
          {overview.undatedMovieIds.length} 部看完日期未知，约 {formatHours(overview.undatedHours)} 仅计入总时长 · 查看片单
        </button>
      )}
      <Modal open={!!selection} title={selection ? `${selection.name} · ${selectedMovies.length} 部` : undefined} onClose={() => setSelection(null)}>
        {selection?.group === '评分' && (
          <p className="text-xs text-text-muted mb-2">共 {diaryRatingDist.find(item => item.label === selection.name)?.count ?? 0} 次评分，片单按影视去重。</p>
        )}
        {!selectedMovies.length && <EmptyHint />}
        <div className="stats-film-list">
          {selectedMovies.map(movie => <button key={movie.id} onClick={() => navigate('/movie/' + movie.id, {state: {from: '/stats'}})}>
            <strong>{movie.title}</strong><span>{movie.releaseDate.slice(0, 4)} · {movie.mediaType}</span>
          </button>)}
        </div>
        <button className="inline-action" onClick={() => setSelection(null)}>关闭</button>
      </Modal>
    </div>
  );
}
