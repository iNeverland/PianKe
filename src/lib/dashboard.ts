import type { DiaryEntry, MovieMetadata, StatsDashboard, WatchRecord, WatchStatus } from '@shared/types/index';
import { viewingMonths } from './diary';

function localMonthOf(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : monthLabel(date);
}

function monthLabel(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export type LibraryRange = 'all' | 'year' | 'month';

export function filterLibrary(movies: MovieMetadata[], range: LibraryRange, now: Date) {
  if (range === 'all') return movies;
  const prefix = monthLabel(now).slice(0, range === 'year' ? 4 : 7);
  return movies.filter(movie => localMonthOf(movie.createdAt).startsWith(prefix));
}

export function movieGenres(movie: MovieMetadata) {
  return new Set(movie.genre.map(name => name.trim()).filter(Boolean));
}

export function splitCountries(country: string): string[] {
  return [...new Set(country.split(/[、，,／/]/).map((item) => item.trim()).filter(Boolean))];
}

export function ratingBucket(rating: number): number | null {
  if (!Number.isFinite(rating) || rating <= 0 || rating > 10) return null;
  return Math.max(2, Math.min(10, Math.round(rating / 2) * 2));
}

/**
 * 最近 n 个月的 `YYYY-MM` 标签（含当前月，按时间正序）。
 *
 * 月度趋势原先只返回「有记录的月份」，前端再自己补零；统计页顶部概览卡的迷你折线
 * 需要一份**定长 12 格**的序列，缺的月份必须是 0 而不是被跳过，所以这里统一补齐。
 */
function recentMonthLabels(n: number, now: Date): string[] {
  const months: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push(monthLabel(d));
  }
  return months;
}

export function buildDashboard(
  movies: MovieMetadata[],
  diariesByMovie: Map<string, DiaryEntry[]>,
  recordsByMovie: Map<string, WatchRecord[]>,
  now = new Date(),
): StatsDashboard {
  const typeCount: Record<string, number> = {};
  const genreCount: Record<string, number> = Object.create(null);
  const countryCount: Record<string, number> = Object.create(null);
  const ratingCount: Record<number, number> = { 2: 0, 4: 0, 6: 0, 8: 0, 10: 0 };
  const recentMonths = recentMonthLabels(12, now);
  const watchedByMonth = new Map(recentMonths.map(month => [month, new Set<string>()]));
  const addedCountByMonth: Record<string, number> = {};
  const ratingValueCount: Record<number, number> = {};
  const statusCounts: Record<WatchStatus, number> = { 想看: 0, 在看: 0, 已看完: 0 };
  const minutesByMonth: Record<string, number> = {};
  const undatedMovieIds: string[] = [];
  let undatedMinutes = 0;
  let totalMinutes = 0;
  let personalTotal = 0;
  let personalCount = 0;
  let ratedMovies = 0;
  for (const movie of movies) {
    typeCount[movie.mediaType] = (typeCount[movie.mediaType] || 0) + 1;
    statusCounts[movie.status] = (statusCounts[movie.status] || 0) + 1;
    movieGenres(movie).forEach((genre) => { genreCount[genre] = (genreCount[genre] || 0) + 1; });
    splitCountries(movie.country).forEach((country) => { countryCount[country] = (countryCount[country] || 0) + 1; });
    const records = recordsByMovie.get(movie.id) || [];
    let rated = false;
    for (const record of records) {
      const bucket = ratingBucket(record.rating);
      if (!bucket) continue;
      rated = true;
      personalTotal += record.rating;
      personalCount++;
      ratingValueCount[record.rating] = (ratingValueCount[record.rating] || 0) + 1;
      ratingCount[bucket]++;
    }
    if (rated) ratedMovies++;

    const createdMonth = localMonthOf(movie.createdAt);
    if (createdMonth) addedCountByMonth[createdMonth] = (addedCountByMonth[createdMonth] || 0) + 1;

    // 手动记录可能只是补评，既不能证明当月观看，也不能移动看完日期。
    const { months, finishedMonth } = viewingMonths(movie, diariesByMovie.get(movie.id) ?? []);
    for (const month of months) watchedByMonth.get(month)?.add(movie.id);
    if (movie.status === '已看完') {
      const minutes = movie.runtime * Math.max(1, movie.progress?.totalEpisodes || 1);
      totalMinutes += minutes;
      if (finishedMonth) {
        minutesByMonth[finishedMonth] = (minutesByMonth[finishedMonth] || 0) + minutes;
      } else {
        undatedMovieIds.push(movie.id);
        undatedMinutes += minutes;
      }
    }
  }
  const round = (value: number) => Math.round(value * 10) / 10;
  const monthHours = (month: string) => round((minutesByMonth[month] || 0) / 60);
  const currentMonth = recentMonths[recentMonths.length - 1];
  const previousMonth = recentMonths[recentMonths.length - 2];
  const rankedGenres = Object.entries(genreCount).sort((a, b) => b[1] - a[1]);
  // 出现最多的分值：并列时取较高的那个（对用户更"值得说"）
  const topRatingEntry = Object.entries(ratingValueCount)
    .sort((a, b) => b[1] - a[1] || Number(b[0]) - Number(a[0]))[0];
  return {
    overview: {
      totalMovies: movies.length,
      totalHours: round(totalMinutes / 60),
      undatedHours: round(undatedMinutes / 60),
      undatedMovieIds,
      avgPersonalRating: personalCount ? round(personalTotal / personalCount) : null,
      mostWatchedGenre: rankedGenres.slice(0, 2).map(([genre]) => genre),
      statusCounts,
      addedThisMonth: addedCountByMonth[currentMonth] || 0,
      addedLastMonth: addedCountByMonth[previousMonth] || 0,
      hoursThisMonth: monthHours(currentMonth),
      hoursLastMonth: monthHours(previousMonth),
      ratedCount: personalCount,
      ratedMovies,
      topRating: topRatingEntry ? Number(topRatingEntry[0]) : null,
      topGenre: rankedGenres[0]?.[0] ?? null,
      topGenreCount: rankedGenres[0]?.[1] ?? 0,
      // 注意：这里不再提供"类型标签总数"。占比的分母应是**影片总数**（该类型的影片
      // 占全部影片的比例），用标签总数会把占比摊薄（一部片 5 个类型就成 1/5），
      // 与"最爱类型占我片库多少"不是一回事。
    },
    byType: (['电影', '剧集', '综艺', '纪录片', '动画'] as const).map((type) => ({ type, count: typeCount[type] || 0 })),
    byGenre: rankedGenres.map(([genre, count]) => ({ genre, count })),
    byCountry: Object.entries(countryCount).map(([country, count]) => ({ country, count })).sort((a, b) => b.count - a.count),
    diaryRatingDist: [[2, '★ 2分'], [4, '★★ 4分'], [6, '★★★ 6分'], [8, '★★★★ 8分'], [10, '★★★★★ 10分']].map(([stars, label]) => ({ stars: Number(stars), label: String(label), count: ratingCount[Number(stars)] })),
    // 趋势固定给出最近 12 个月的定长序列（缺的月份补 0）：顶部迷你折线要用它保证横轴等距，
    // 下面的折线图直接画这 12 格也比"跳过空月"更符合直觉。
    // 入库、观看和看完各有独立的时间依据。
    monthlyTrend: recentMonths.map((month) => ({
      month,
      added: addedCountByMonth[month] || 0,
      movieIds: Array.from(watchedByMonth.get(month)!),
      count: watchedByMonth.get(month)!.size,
      hours: monthHours(month),
    })),
  };
}
