import type { DiaryEntry, DiaryTimelineDay, DiaryTimelineMonth, MovieMetadata, ProgressSegment } from '@shared/types/index';
import { parseLocalDate } from '@shared/utils/date';
import { qualifyVarietySegments } from './segmentGroups';

export const DIARY_MERGE_WINDOW_MS = 4 * 60 * 60 * 1000;

export function parseDiaryTimestamp(watchDate: string, watchTime?: string): number | null {
  const date = parseLocalDate(watchDate);
  if (!date) return null;
  if (watchTime) {
    const matched = watchTime.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (!matched) return null;
    date.setHours(Number(matched[1]), Number(matched[2]), Number(matched[3] ?? 0), 0);
  }
  return date.getTime();
}

/**
 * 同一部影视剧在 4 小时内连续产生多条自动日记时，只保留最新的一条；
 * 两条记录时间间隔超过 4 小时才作为新记录保留。返回按时间倒序排列。
 */
export function dedupeDiaryByWindow(entries: DiaryEntry[]): DiaryEntry[] {
  const ordered = [...entries].sort((a, b) =>
    `${a.watchDate}${a.watchTime || ''}`.localeCompare(`${b.watchDate}${b.watchTime || ''}`),
  );
  const result: DiaryEntry[] = [];
  let lastTs: number | null = null;
  for (const entry of ordered) {
    const ts = parseDiaryTimestamp(entry.watchDate, entry.watchTime);
    if (result.length > 0 && lastTs !== null && ts !== null && ts - lastTs <= DIARY_MERGE_WINDOW_MS) {
      result[result.length - 1] = entry;
    } else {
      result.push(entry);
    }
    lastTs = ts;
  }
  return sortByMomentDesc(result);
}

export function sortByMomentDesc<T extends { watchDate: string; watchTime?: string }>(entries: T[]): T[] {
  return [...entries].sort((a, b) => `${b.watchDate}${b.watchTime || ''}`.localeCompare(`${a.watchDate}${a.watchTime || ''}`));
}

/**
 * 综艺进度日记的 review 里保存的是当次「已完成的分段列表」快照。期数很多时，列表会
 * 越来越长，导致日记页把历史全部期数都显示出来。这里按观看时间顺序做差分：
 * 每条只保留相对前一条「最新添加」的分段，实现“只显示最新添加的期数”的效果，
 * 并且对云端早已累积的旧记录同样生效。
 *
 * 展示前再补一道期号：用户常只给某期的第一个分段写期号（「第 3 期上」），同期的其余
 * 分段只写「下」「加更上」，日记直接展示原文就看不出是哪一期。这里用
 * `segmentGroups.qualifyVarietySegments` 把期号补齐（自带期号的先占位，只写分段名的
 * 按顺序认领剩下的同名分段）。
 */
function varietyProgressReviews(entries: DiaryEntry[], mediaType: string, segments?: ProgressSegment[]): Map<string, string> {
  const display = new Map<string, string>();
  if (mediaType !== '综艺') return display;

  const sorted = [...entries].sort((a, b) => `${a.watchDate}${a.watchTime || ''}`.localeCompare(`${b.watchDate}${b.watchTime || ''}`));

  // ① 先按时间顺序取出每条日记「相对之前新增」的分段——与下面展示的口径完全一致。
  const seen = new Set<string>();
  const byEntry: { entry: DiaryEntry; review: string; added: string[] }[] = [];
  for (const entry of sorted) {
    const review = entry.review;
    if (entry.kind !== 'progress' || !review || review === '未标注观看进度') continue;
    // 兼容历史数据里用「.」或「·」等分隔的分段列表。
    const segs = review.split(/[·.、，,]/).map((s) => s.trim()).filter(Boolean);
    const added: string[] = [];
    for (const seg of segs) {
      if (seen.has(seg)) continue;
      seen.add(seg);
      added.push(seg);
    }
    byEntry.push({ entry, review, added });
  }

  // ② 只对真正会显示出来的这些分段补期号：它们按时间顺序正好对应 segments 的推进，
  //    历史累积型旧记录里重复出现的分段不会参与对齐、也就不会把顺序带偏。
  const qualified = qualifyVarietySegments(byEntry.flatMap((item) => item.added), segments ?? []);

  let cursor = 0;
  for (const { entry, review, added } of byEntry) {
    const names = qualified.slice(cursor, cursor + added.length);
    cursor += added.length;
    const shown = added.map((seg, i) => names[i] ?? seg);
    display.set(entry.id, shown.length > 0 ? shown.join(' · ') : review);
  }
  return display;
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function formatDiaryReviews(entries: DiaryEntry[], mediaType: string, segments?: ProgressSegment[]): DiaryEntry[] {
  const reviews = varietyProgressReviews(entries, mediaType, segments);
  if (!reviews.size) return entries;
  return entries.map((entry) => reviews.has(entry.id) ? { ...entry, review: reviews.get(entry.id) } : entry);
}

export function buildDiaryTimeline(movies: MovieMetadata[], diaries: Map<string, DiaryEntry[]>): DiaryTimelineMonth[] {
  const byId = new Map(movies.map((movie) => [movie.id, movie]));
  const months = new Map<string, Map<string, DiaryTimelineDay>>();
  for (const [movieId, entries] of diaries) {
    const movie = byId.get(movieId);
    if (!movie || (movie.status !== '已看完' && !movie.progress)) continue;

    const formatted = formatDiaryReviews(entries, movie.mediaType, movie.progress?.segments);
    for (const entry of dedupeDiaryByWindow(formatted)) {
      const month = entry.watchDate.slice(0, 7);
      const days = months.get(month) ?? new Map<string, DiaryTimelineDay>();
      months.set(month, days);
      let day = days.get(entry.watchDate);
      if (!day) {
        const date = parseLocalDate(entry.watchDate);
        day = { date: entry.watchDate, weekday: date ? WEEKDAYS[date.getDay()] : '', items: [] };
        days.set(entry.watchDate, day);
      }
      day.items.push({
        ...entry, movieId, movieTitle: movie.title,
        movieYear: movie.releaseDate?.slice(0, 4), movieThumbPath: movie.posterThumbPath,
      });
    }
  }

  return [...months.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([month, days]) => ({
      month,
      days: [...days.values()]
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((day) => ({ ...day, items: sortByMomentDesc(day.items) })),
    }));
}

// 片名候选来自完整时间线，切换日期范围时仍可选回同名影片。
export function findDiaryMovies(timeline: DiaryTimelineMonth[], query: string) {
  const keyword = query.trim().toLowerCase();
  if (!keyword) return null;

  const matches = new Map<string, string>();
  for (const month of timeline) {
    for (const day of month.days) {
      for (const { movieId, movieTitle, movieYear } of day.items) {
        if (!matches.has(movieId) && movieTitle.toLowerCase().includes(keyword)) {
          matches.set(movieId, movieYear ? `${movieTitle}（${movieYear}）` : movieTitle);
        }
      }
    }
  }
  return matches;
}

export function filterDiaryTimeline(
  timeline: DiaryTimelineMonth[],
  matches: ReadonlyMap<string, string> | null,
  movieId: string,
  dateFrom: string,
  dateTo: string,
): DiaryTimelineMonth[] {
  if (!matches && !dateFrom && !dateTo) return timeline;
  let from = dateFrom || '0000-01-01';
  let to = dateTo || '9999-12-31';
  if (from > to) [from, to] = [to, from];

  const result: DiaryTimelineMonth[] = [];
  for (const month of timeline) {
    const days: DiaryTimelineDay[] = [];
    for (const day of month.days) {
      const date = day.date.slice(0, 10);
      if (date < from || date > to) continue;
      if (!matches) {
        days.push(day);
        continue;
      }
      const items = day.items.filter(item => movieId ? item.movieId === movieId : matches.has(item.movieId));
      if (items.length) days.push({ ...day, items });
    }
    if (days.length) result.push({ month: month.month, days });
  }
  return result;
}
