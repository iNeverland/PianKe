import type { RecordModel } from 'pocketbase';
import type {
  DiaryEntry, DiaryTimelineMonth, MovieMetadata, MovieSummary, Progress,
  ScreenshotInfo, WatchRecord, WatchStatus,
} from '@shared/types/index';
import { getLocalDateStr, getLocalTimeStr } from '@shared/utils/date';
import {
  buildDiaryTimeline, dedupeDiaryByWindow, DIARY_MERGE_WINDOW_MS, formatDiaryReviews,
  FINISHED_REVIEW, parseDiaryTimestamp, progressReview, sortByMomentDesc,
} from './diary';
import { buildDashboard } from './dashboard';
import { exportExcel } from './exportExcel';
import { prepareScreenshot, resizeImageSourceToJpeg } from './imageUpload';
import { assertCloudSession, getCloudSession, getCloudUser, isInvalidCloudSessionAfterWriteFailure, pocketbase } from './pocketbase';
import { normalizeStoredSegments } from './segmentGroups';
import { getOfflineMedia, getOfflineSnapshot, requestPersistentOfflineStorage, saveOfflineMedia, saveOfflineSnapshot } from './offlineCache';

type CloudRecord = RecordModel & Record<string, unknown>;

interface Snapshot {
  movies: CloudRecord[];
  diaries: CloudRecord[];
  watchRecords: CloudRecord[];
  screenshots: CloudRecord[];
}

const SNAPSHOT_TTL_MS = 60_000;
const FILE_TOKEN_TTL_MS = 4 * 60_000;
const SCREENSHOT_CACHE_TTL_MS = 60_000;
// 云端缩略图尺寸：卡片优先使用 PocketBase 已预生成的尺寸，避免首次打开首页时
// 每张海报都让服务器现场缩图；详情/灯箱再按需使用更大的 600x900。
export const POSTER_CARD_THUMB_SIZE = '300x450';
const POSTER_THUMB_SIZE = '600x900';
// 截图缩略图同时用于灯箱原图失败后的兜底，保持较高分辨率；
// 它只在照片墙/灯箱按需请求，不参与首页首屏海报加载。
const SCREENSHOT_THUMB_SIZE = '960x540';
const MEDIA_WARM_CONCURRENCY = 2;

// 首页、统计与日记会在同一时间读取相同的基础数据。缓存「进行中的请求」可以
// 避免它们在缓存尚未写入时重复下载整套数据。
let snapshotCache: { value: Snapshot; expiresAt: number } | null = null;
let snapshotRequest: Promise<Snapshot> | null = null;
let snapshotGeneration = 0;
let offlineSnapshot: Snapshot | null = null;
let offlineSnapshotOwnerId: string | null = null;
let offlineSnapshotRequest: Promise<Snapshot | null> | null = null;
let offlineSnapshotRequestOwnerId: string | null = null;
let cloudSyncTimer: ReturnType<typeof setTimeout> | null = null;
let cloudSyncFirstQueuedAt = 0;
let fileToken: { value: string; expiresAt: number } | null = null;
let fileTokenRequest: Promise<string> | null = null;
let cacheOwnerId: string | null = getCloudUser()?.id || null;
let movieListCache: { value: CloudRecord[]; expiresAt: number } | null = null;
let movieListRequest: Promise<CloudRecord[]> | null = null;

// 列表记录本身已包含生成文件 URL 所需的 id、collectionName 与文件名。建立索引后，
// 首屏的每张海报都无需再发一次 getOne 请求。
const movieRecordCache = new Map<string, CloudRecord>();
const movieRecordRequests = new Map<string, Promise<CloudRecord>>();
const movieDetailCache = new Map<string, CloudRecord>();
const screenshotRecordCache = new Map<string, CloudRecord>();
const screenshotRecordRequests = new Map<string, Promise<CloudRecord>>();
const screenshotListCache = new Map<string, { value: CloudRecord[]; expiresAt: number }>();
const screenshotListRequests = new Map<string, Promise<CloudRecord[]>>();
const diaryEntriesRequests = new Map<string, Promise<CloudRecord[]>>();
const pendingSystemDiaries = new Map<string, Promise<void>>();
const watchRecordRequests = new Map<string, Promise<CloudRecord[]>>();
let allScreenshotsRequest: Promise<Map<string, ScreenshotInfo[]>> | null = null;
let allScreenshotsCache: { value: Map<string, ScreenshotInfo[]>; expiresAt: number } | null = null;
let mediaWarmRequest: Promise<void> | null = null;
let mediaWarmOwnerId: string | null = null;
const mediaObjectUrls = new Map<string, string>();
// 同一张缩略图可能同时被可见卡片和后台预热请求；合并成一次下载。
const mediaFetches = new Map<string, Promise<Blob | null>>();

/**
 * 展示用 Blob URL 的上限。
 *
 * blob: URL 会一直持有对应 Blob，不 revoke 就不会被 GC。原先这张表只增不减，
 * 唯一释放点是登出，因此浏览大库（数百海报 + 上千截图）后内存会持续上涨。
 * Map 保持插入顺序，因此直接按顺序淘汰最早的条目。
 * 上限取 300：远高于一屏到几屏的常用集合，正常浏览几乎不会触碰到；
 * 已加载完成的 <img> 不受 revoke 影响，重新挂载时会经 fileUrl 重新取一次 URL。
 */
const MEDIA_OBJECT_URL_LIMIT = 300;

function rememberMediaObjectUrl(key: string, url: string): string {
  const previous = mediaObjectUrls.get(key);
  if (previous && previous !== url) URL.revokeObjectURL(previous);
  mediaObjectUrls.delete(key);
  mediaObjectUrls.set(key, url);
  while (mediaObjectUrls.size > MEDIA_OBJECT_URL_LIMIT) {
    const oldestKey = mediaObjectUrls.keys().next().value;
    if (oldestKey === undefined) break;
    const oldestUrl = mediaObjectUrls.get(oldestKey);
    mediaObjectUrls.delete(oldestKey);
    if (oldestUrl) URL.revokeObjectURL(oldestUrl);
  }
  return url;
}

/**
 * 同一张图可能被首页“最近观看”和“全部影视”同时请求；如果两个请求各自
 * createObjectURL，后一个会 revoke 前一个，前一个还没解码的 <img> 就会断图。
 * 这里复用同一个 key 已存在的 URL。
 */
function mediaObjectUrlFor(key: string, blob: Blob): string {
  const existing = mediaObjectUrls.get(key);
  if (existing) return existing;
  return rememberMediaObjectUrl(key, URL.createObjectURL(blob));
}

// 首次同步保存完整文本资料，离线时才能浏览详情、日记和追剧记录。
const SNAPSHOT_MOVIE_FIELDS = 'id,title,titleOriginal,mediaType,director,cast,releaseDate,country,genre,tags,runtime,synopsis,rating,poster,status,progress,created,updated,rewatchCount,tmdbId,tmdbType,tmdbBackdrop,customBackdrop,tmdbProfiles,tmdbMedia';
const DIARY_FIELDS = 'id,movie,watchDate,watchTime,rating,review,kind,created';
const WATCH_RECORD_FIELDS = 'id,movie,watchDate,watchTime,rating,review,created';
const SCREENSHOT_FIELDS = 'id,movie,image,episode,hours,minutes,seconds,created';

function requireUserId(): string {
  const user = getCloudUser();
  if (!user) throw new Error('登录已失效，请重新登录');
  return user.id;
}

async function cloudWrite<T>(operation: () => Promise<T>, session = getCloudSession()): Promise<T> {
  assertCloudSession(session);
  try {
    const result = await operation();
    assertCloudSession(session);
    return result;
  } catch (error) {
    assertCloudSession(session);
    if (await isInvalidCloudSessionAfterWriteFailure(error)) {
      throw new Error('登录状态已失效，请重新登录后重试');
    }
    throw error;
  }
}

function invalidateSnapshot(): void {
  snapshotCache = null;
  snapshotRequest = null;
  movieListCache = null;
  movieListRequest = null;
  snapshotGeneration++;
}

/** 写入后整库对账的合并窗口与最长等待（避免被连续写入一直推迟）。 */
const CLOUD_SYNC_DEBOUNCE_MS = 2000;
const CLOUD_SYNC_MAX_WAIT_MS = 8000;

/**
 * 写入云端后排一次整库对账。
 *
 * 每个写操作都会先把服务端返回的记录**增量**写进内存与 IndexedDB（见 updateOfflineSnapshot），
 * 所以"读到刚写的数据"并不依赖这里；这里只负责把**其它设备**的变更对账回来。
 *
 * 因此不需要每写一次就立刻重拉四个全量列表。原先的实现会让连续编辑（例如逐个改综艺
 * 分段名，每次 blur 一次）触发同等次数的整库下载，库大时既卡又费流量。现在合并成一次，
 * 并设最长等待上限，保证持续写入时也不会被无限推迟。
 */
function scheduleCloudSync(): void {
  const now = Date.now();
  if (cloudSyncFirstQueuedAt === 0) cloudSyncFirstQueuedAt = now;
  if (cloudSyncTimer) clearTimeout(cloudSyncTimer);
  const waited = now - cloudSyncFirstQueuedAt;
  const delay = Math.max(0, Math.min(CLOUD_SYNC_DEBOUNCE_MS, CLOUD_SYNC_MAX_WAIT_MS - waited));
  cloudSyncTimer = setTimeout(() => {
    cloudSyncTimer = null;
    cloudSyncFirstQueuedAt = 0;
    void runCloudSync();
  }, delay);
}

/** 等掉可能正在进行的旧读取，再按新的 generation 重拉，避免旧请求覆盖刚编辑的数据。 */
async function runCloudSync(): Promise<void> {
  const session = getCloudSession();
  const pending = snapshotRequest;
  if (pending) await pending.catch(() => {});
  if (getCloudSession() !== session) return;
  const ownerId = getCloudUser()?.id;
  if (ownerId) await fetchRemoteSnapshot(ownerId).catch(() => {});
}

/** 将刚完成的写操作立即反映到内存和 IndexedDB，关闭应用也不会丢掉这一次更新。 */
function updateOfflineSnapshot(update: (snapshot: Snapshot) => Snapshot): void {
  const current = currentCachedSnapshot();
  const ownerId = getCloudUser()?.id;
  if (!current || !ownerId) return;
  const next = update(current);
  offlineSnapshot = next;
  offlineSnapshotOwnerId = ownerId;
  indexSnapshot(next);
  snapshotCache = { value: next, expiresAt: Date.now() + SNAPSHOT_TTL_MS };
  void saveOfflineSnapshot(ownerId, next).catch(() => {});
}

function persistMovieUpdate(record: CloudRecord): void {
  const updated = withMovieUpdateTime(record);
  invalidateSnapshot();
  scheduleCloudSync();
  updateOfflineSnapshot((snapshot) => ({
    ...snapshot,
    movies: snapshot.movies.some((movie) => movie.id === updated.id)
      ? snapshot.movies.map((movie) => (movie.id === updated.id ? updated : movie))
      : [...snapshot.movies, updated],
  }));
  movieRecordCache.set(updated.id, updated);
  movieDetailCache.set(updated.id, updated);
}

function persistSystemDiary(diary: CloudRecord): void {
  invalidateSnapshot();
  scheduleCloudSync();
  updateOfflineSnapshot((snapshot) => ({
    ...snapshot,
    diaries: [...snapshot.diaries, diary],
  }));
}

function isSnapshot(value: unknown): value is Snapshot {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<Snapshot>;
  return Array.isArray(candidate.movies) && Array.isArray(candidate.diaries) && Array.isArray(candidate.watchRecords) && Array.isArray(candidate.screenshots);
}

function clearCloudCaches(): void {
  invalidateSnapshot();
  fileToken = null;
  fileTokenRequest = null;
  movieRecordCache.clear();
  movieRecordRequests.clear();
  movieDetailCache.clear();
  screenshotRecordCache.clear();
  screenshotRecordRequests.clear();
  screenshotListCache.clear();
  screenshotListRequests.clear();
  diaryEntriesRequests.clear();
  watchRecordRequests.clear();
  pendingSystemDiaries.clear();
  allScreenshotsRequest = null;
  allScreenshotsCache = null;
  offlineSnapshot = null;
  offlineSnapshotOwnerId = null;
  offlineSnapshotRequest = null;
  offlineSnapshotRequestOwnerId = null;
  // 取消待执行的整库对账：切换账号后它会把新账号的数据拉成旧账号的
  if (cloudSyncTimer) {
    clearTimeout(cloudSyncTimer);
    cloudSyncTimer = null;
  }
  cloudSyncFirstQueuedAt = 0;
  for (const url of mediaObjectUrls.values()) URL.revokeObjectURL(url);
  mediaObjectUrls.clear();
  mediaFetches.clear();
  mediaWarmRequest = null;
  mediaWarmOwnerId = null;
}

// 同一 Electron 窗口可以登出后切换账号。必须清掉内存记录与文件 token，避免
// 新账号先短暂看到旧账号缓存的标题、海报或截图。
pocketbase.authStore.onChange((_token, record) => {
  const nextOwnerId = record?.id || null;
  if (nextOwnerId !== cacheOwnerId) {
    cacheOwnerId = nextOwnerId;
    clearCloudCaches();
  }
});

function indexSnapshot(snapshot: Snapshot): void {
  // 收到一份完整快照时移除已在其他设备删除的记录，防止旧索引在断网读取时复活。
  movieRecordCache.clear();
  movieDetailCache.clear();
  screenshotRecordCache.clear();
  screenshotListCache.clear();
  snapshot.movies.forEach((record) => movieRecordCache.set(record.id, record));
  snapshot.screenshots.forEach((record) => screenshotRecordCache.set(record.id, record));
  const expiresAt = Date.now() + SNAPSHOT_TTL_MS;
  const screenshotsByMovie = groupByMovie(snapshot.screenshots, (record) => record);
  screenshotsByMovie.forEach((records, movieId) => screenshotListCache.set(movieId, { value: records, expiresAt }));
  movieListCache = { value: snapshot.movies, expiresAt: Date.now() + SNAPSHOT_TTL_MS };
}

function currentCachedSnapshot(): Snapshot | null {
  return snapshotCache?.value || offlineSnapshot;
}

async function restoreOfflineSnapshot(ownerId: string): Promise<Snapshot | null> {
  if (offlineSnapshotOwnerId === ownerId) return offlineSnapshot;
  if (offlineSnapshotRequest && offlineSnapshotRequestOwnerId === ownerId) return offlineSnapshotRequest;
  const session = getCloudSession();
  const request = getOfflineSnapshot<Snapshot>(ownerId)
    .then((value) => {
      // 登出或切换账号后，旧的 IndexedDB 读取即便较晚完成也绝不能写回内存。
      if (getCloudSession() !== session || cacheOwnerId !== ownerId) return null;
      offlineSnapshotOwnerId = ownerId;
      offlineSnapshot = isSnapshot(value) ? value : null;
      if (offlineSnapshot) indexSnapshot(offlineSnapshot);
      return offlineSnapshot;
    })
    .catch(() => null)
    .finally(() => {
      if (offlineSnapshotRequest === request) {
        offlineSnapshotRequest = null;
        offlineSnapshotRequestOwnerId = null;
      }
    });
  offlineSnapshotRequest = request;
  offlineSnapshotRequestOwnerId = ownerId;
  return request;
}

async function loadSnapshot(refresh = false): Promise<Snapshot> {
  if (!refresh && snapshotCache && snapshotCache.expiresAt > Date.now()) return snapshotCache.value;
  if (snapshotRequest) return snapshotRequest;

  const session = getCloudSession();
  const ownerId = getCloudUser()?.id;
  if (ownerId) {
    const stored = await restoreOfflineSnapshot(ownerId);
    assertCloudSession(session);
    if (stored && !refresh) {
      snapshotCache = { value: stored, expiresAt: Date.now() + SNAPSHOT_TTL_MS };
      // 先返回本地缓存；刷新请求不阻塞首屏，并会在成功后覆盖下一次读取的数据。
      void fetchRemoteSnapshot(ownerId).catch(() => {});
      return stored;
    }
  }

  return fetchRemoteSnapshot(ownerId);
}

async function fetchRemoteSnapshot(ownerId?: string): Promise<Snapshot> {
  if (snapshotRequest) return snapshotRequest;
  const session = getCloudSession();
  const generation = snapshotGeneration;
  const request = Promise.all([
    fetchRemoteMovieRecords(ownerId),
    pocketbase.collection('diary_entries').getFullList<CloudRecord>({ fields: DIARY_FIELDS }),
    pocketbase.collection('watch_records').getFullList<CloudRecord>({ fields: WATCH_RECORD_FIELDS }),
    pocketbase.collection('screenshots').getFullList<CloudRecord>({ fields: SCREENSHOT_FIELDS }),
  ]).then(([movies, diaries, watchRecords, screenshots]) => {
    assertCloudSession(session);
    if ((ownerId ?? null) !== cacheOwnerId) throw new Error('登录状态已变更');
    const value = { movies, diaries, watchRecords, screenshots };
    if (generation === snapshotGeneration) {
      indexSnapshot(value);
      snapshotCache = { value, expiresAt: Date.now() + SNAPSHOT_TTL_MS };
      offlineSnapshot = value;
      offlineSnapshotOwnerId = ownerId || null;
      if (ownerId) void saveOfflineSnapshot(ownerId, value).catch(() => {});
      if (ownerId) void warmMediaThumbnails(value, ownerId);
    }
    if (generation !== snapshotGeneration) {
      return currentCachedSnapshot() ?? fetchRemoteSnapshot(ownerId);
    }
    return value;
  }).catch((error) => {
    assertCloudSession(session);
    // 网络不可用时仍能使用已同步的完整本地库。
    if (offlineSnapshot && offlineSnapshotOwnerId === ownerId) return offlineSnapshot;
    throw error;
  }).finally(() => {
    if (snapshotRequest === request) snapshotRequest = null;
  });

  snapshotRequest = request;
  return request;
}

function stringField(record: CloudRecord, name: string): string {
  const value = record[name];
  return typeof value === 'string' ? value : '';
}

function arrayField(record: CloudRecord, name: string): string[] {
  const value = record[name];
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function progressField(record: CloudRecord): Progress | null {
  const value = record.progress;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const raw = value as Partial<Progress>;
  if (typeof raw.episode !== 'number' || typeof raw.totalEpisodes !== 'number') return null;
  // 综艺分段在这里统一成结构化形态（旧自由文本标签就地升级，见 segmentGroups）。
  const segments = normalizeStoredSegments(raw.segments);
  return {
    episode: raw.episode,
    totalEpisodes: raw.totalEpisodes,
    ...(segments ? { segments } : {}),
  };
}

function toMetadata(record: CloudRecord): MovieMetadata {
  const poster = stringField(record, 'poster');
  return {
    id: record.id,
    title: stringField(record, 'title'),
    titleOriginal: stringField(record, 'titleOriginal') || undefined,
    mediaType: stringField(record, 'mediaType') as MovieMetadata['mediaType'],
    director: stringField(record, 'director'),
    cast: arrayField(record, 'cast'),
    releaseDate: stringField(record, 'releaseDate'),
    country: stringField(record, 'country'),
    genre: arrayField(record, 'genre'),
    tags: arrayField(record, 'tags'),
    runtime: Number(record.runtime || 0),
    synopsis: stringField(record, 'synopsis') || undefined,
    rating: Number(record.rating || 0),
    posterPath: poster || undefined,
    posterThumbPath: poster || undefined,
    status: stringField(record, 'status') as WatchStatus,
    progress: progressField(record),
    createdAt: record.created,
    updatedAt: stringField(record, 'updated') || undefined,
    rewatchCount: Number(record.rewatchCount || 0),
  };
}

function toDiary(record: CloudRecord): DiaryEntry {
  return {
    id: record.id,
    watchDate: stringField(record, 'watchDate'),
    watchTime: stringField(record, 'watchTime') || undefined,
    rating: Number(record.rating),
    review: stringField(record, 'review') || undefined,
    kind: stringField(record, 'kind') === 'status' ? 'status' : 'progress',
  };
}

function toWatchRecord(record: CloudRecord): WatchRecord {
  return {
    id: record.id,
    watchDate: stringField(record, 'watchDate'),
    watchTime: stringField(record, 'watchTime') || undefined,
    rating: Number(record.rating || 0),
    review: stringField(record, 'review') || undefined,
  };
}

function latestMoment(entries: CloudRecord[]): string | undefined {
  return entries.reduce<string | undefined>((latest, entry) => {
    const moment = `${stringField(entry, 'watchDate')}T${stringField(entry, 'watchTime')}`;
    return !latest || moment > latest ? moment : latest;
  }, undefined);
}

function toSummary(movie: MovieMetadata, diaryEntries: CloudRecord[], records: CloudRecord[]): MovieSummary {
  const rated = records.map(toWatchRecord).filter((entry) => entry.rating > 0);
  const personalRating = rated.length
    ? Math.round((rated.reduce((total, entry) => total + entry.rating, 0) / rated.length) * 10) / 10
    : null;
  return {
    id: movie.id,
    title: movie.title,
    titleOriginal: movie.titleOriginal,
    mediaType: movie.mediaType,
    rating: movie.rating,
    personalRating,
    posterThumbPath: movie.posterThumbPath,
    releaseDate: movie.releaseDate,
    genre: movie.genre,
    tags: movie.tags,
    status: movie.status,
    progress: movie.progress,
    latestWatchDate: latestMoment([...diaryEntries, ...records]),
    createdAt: movie.createdAt,
    updatedAt: movie.updatedAt,
    rewatchCount: movie.rewatchCount,
  };
}

function groupByMovie<T>(records: CloudRecord[], convert: (record: CloudRecord) => T): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const record of records) {
    const movieId = stringField(record, 'movie');
    const items = groups.get(movieId);
    if (items) items.push(convert(record));
    else groups.set(movieId, [convert(record)]);
  }
  return groups;
}

function summarizeSnapshot({ movies, diaries, watchRecords }: Snapshot): MovieSummary[] {
  const diaryByMovie = groupByMovie(diaries, (entry) => entry);
  const recordsByMovie = groupByMovie(watchRecords, (entry) => entry);
  return movies.map(toMetadata).map((movie) => toSummary(movie, diaryByMovie.get(movie.id) || [], recordsByMovie.get(movie.id) || []));
}

async function summaries(): Promise<MovieSummary[]> {
  return summarizeSnapshot(await loadSnapshot());
}

async function listMovieRecords(): Promise<CloudRecord[]> {
  if (movieListCache && movieListCache.expiresAt > Date.now()) return movieListCache.value;
  if (movieListRequest) return movieListRequest;
  const ownerId = getCloudUser()?.id;
  const session = getCloudSession();
  if (ownerId) {
    const stored = await restoreOfflineSnapshot(ownerId);
    assertCloudSession(session);
    if (stored) {
      movieListCache = { value: stored.movies, expiresAt: Date.now() + SNAPSHOT_TTL_MS };
      void fetchRemoteSnapshot(ownerId).catch(() => {});
      return stored.movies;
    }
  }
  return fetchRemoteMovieRecords(ownerId);
}

function fetchRemoteMovieRecords(ownerId?: string): Promise<CloudRecord[]> {
  if (movieListRequest) return movieListRequest;
  const session = getCloudSession();
  const generation = snapshotGeneration;
  const request = pocketbase.collection('movies').getFullList<CloudRecord>({ fields: SNAPSHOT_MOVIE_FIELDS })
    .then((records) => {
      assertCloudSession(session);
      if ((ownerId ?? null) !== cacheOwnerId) throw new Error('登录状态已变更');
      if (snapshotGeneration === generation) {
        const updated = records.map((record) => {
          const cached = movieRecordCache.get(record.id);
          const localTime = cached && stringField(cached, 'updated');
          return !stringField(record, 'updated') && localTime ? { ...record, updated: localTime } : record;
        });
        updated.forEach((record) => movieRecordCache.set(record.id, record));
        movieListCache = { value: updated, expiresAt: Date.now() + SNAPSHOT_TTL_MS };
        return updated;
      } else if (movieListCache) {
        return movieListCache.value;
      }
      return records;
    })
    .finally(() => {
      if (movieListRequest === request) movieListRequest = null;
    });
  movieListRequest = request;
  return request;
}

/** 首屏优先使用已有完整快照。首次同步只等影视列表，附属数据随后补齐。 */
async function getInitialHomeSummary(): Promise<MovieSummary[]> {
  const session = getCloudSession();
  const ownerId = getCloudUser()?.id;
  if (!ownerId) return summaries();
  const stored = currentCachedSnapshot() ?? await restoreOfflineSnapshot(ownerId);
  assertCloudSession(session);
  if (stored) return summarizeSnapshot(stored);
  return (await listMovieRecords()).map((record) => toSummary(toMetadata(record), [], []));
}

/** 轻量行列表不需要观看记录与日记的衍生字段，直接按状态查询影视集合。 */
async function listMoviesByStatus(status: WatchStatus): Promise<MovieSummary[]> {
  const session = getCloudSession();
  const ownerId = getCloudUser()?.id;
  const stored = ownerId ? await restoreOfflineSnapshot(ownerId) : null;
  assertCloudSession(session);
  if (stored) {
    void fetchRemoteSnapshot(ownerId).catch(() => {});
    return stored.movies.filter((record) => stringField(record, 'status') === status).map(toMetadata).map((movie) => toSummary(movie, [], []));
  }
  const records = await pocketbase.collection('movies').getFullList<CloudRecord>({
    filter: `status = "${status}"`,
    fields: SNAPSHOT_MOVIE_FIELDS,
  });
  assertCloudSession(session);
  records.forEach((record) => movieRecordCache.set(record.id, record));
  return records.map(toMetadata).map((movie) => toSummary(movie, [], []));
}

/** 照片墙只需要影视标题与海报标识，不需要日记或观看记录。 */
export async function listCloudMediaMovies(): Promise<MovieSummary[]> {
  return (await listMovieRecords()).map(toMetadata).map((movie) => toSummary(movie, [], []));
}

function publicFields(data: Record<string, unknown>): Record<string, unknown> {
  const allowed = ['title', 'titleOriginal', 'mediaType', 'director', 'cast', 'releaseDate', 'country', 'genre', 'tags', 'runtime', 'synopsis', 'rating', 'status', 'progress', 'rewatchCount'];
  return Object.fromEntries(allowed.filter((key) => data[key] !== undefined).map((key) => [key, data[key]]));
}

/** 旧版服务端还没有更新时间时，保留本机确认保存的时间。 */
function withMovieUpdateTime(record: CloudRecord): CloudRecord {
  return stringField(record, 'updated') ? record : { ...record, updated: new Date().toISOString() };
}

function posterFile(data: Record<string, unknown>): File | null {
  const base64 = typeof data.posterBase64 === 'string' ? data.posterBase64 : '';
  if (!base64) return null;
  const [header, content = ''] = base64.split(',', 2);
  const mime = header.match(/^data:([^;]+);base64$/)?.[1] || 'image/jpeg';
  const bytes = Uint8Array.from(atob(content || base64), (char) => char.charCodeAt(0));
  const extension = typeof data.posterExt === 'string' ? data.posterExt.replace(/^\./, '') : mime.split('/')[1] || 'jpg';
  return new File([bytes], `poster.${extension}`, { type: mime });
}

/**
 * 组装带文件的表单。
 * `removeFile` 用于「显式移除」：PocketBase 以 `字段名-` 空值表示删除该文件，
 * 缺了这个分支就只能上传、永远删不掉（见「移除海报」按钮）。
 */
function formDataWithFile(payload: Record<string, unknown>, field: string, file: File | null, removeFile = false): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(payload)) {
    form.append(key, typeof value === 'object' ? JSON.stringify(value) : String(value));
  }
  if (file) form.append(field, file);
  else if (removeFile) form.append(`${field}-`, '');
  return form;
}

async function createSystemDiary(movieId: string, kind: 'progress' | 'status', review: string, watchDate = getLocalDateStr(), watchTime = getLocalTimeStr()): Promise<CloudRecord> {
  return cloudWrite(() => pocketbase.collection('diary_entries').create<CloudRecord>({
    owner: requireUserId(), movie: movieId, watchDate, watchTime, rating: -1, kind, review,
  }));
}

/** 同月同类日记才合并，避免跨月更新或切换状态覆盖已发生的观看。 */
async function upsertSystemDiary(movieId: string, kind: DiaryEntry['kind'], review: string, watchDate: string, watchTime: string): Promise<void> {
  const session = getCloudSession();
  const nowTs = parseDiaryTimestamp(watchDate, watchTime);
  const existing = await getMovieHistory(movieId, 'diary_entries').catch(() => []);
  assertCloudSession(session);
  const latest = [...existing].sort((a, b) =>
    `${stringField(b, 'watchDate')}${stringField(b, 'watchTime')}`.localeCompare(
      `${stringField(a, 'watchDate')}${stringField(a, 'watchTime')}`,
    ),
  )[0];

  if (latest && nowTs !== null && latest.kind === kind &&
      stringField(latest, 'watchDate').slice(0, 7) === watchDate.slice(0, 7) &&
      (kind === 'progress' || latest.review === review)) {
    const lastTs = parseDiaryTimestamp(stringField(latest, 'watchDate'), stringField(latest, 'watchTime'));
    if (lastTs !== null && nowTs - lastTs >= 0 && nowTs - lastTs <= DIARY_MERGE_WINDOW_MS) {
      const updated = await cloudWrite(() =>
        pocketbase.collection('diary_entries').update<CloudRecord>(latest.id, {
          watchDate,
          watchTime,
          kind,
          review,
        }),
      );
      invalidateSnapshot();
      scheduleCloudSync();
      updateOfflineSnapshot((snapshot) => ({
        ...snapshot,
        diaries: snapshot.diaries.map((entry) => (entry.id === updated.id ? updated : entry)),
      }));
      return;
    }
  }

  persistSystemDiary(await createSystemDiary(movieId, kind, review, watchDate, watchTime));
}

/**
 * 将系统自动日记的写入放到后台按影片串行排队：
 * - 不阻塞主操作（如更新集数、切换状态）的返回，把 2 次跨境串行请求降为 1 次；
 * - 同部影片连续快速更新时按顺序执行，避免并发写入产生重复日记；
 * - 详情页随后调用 `diary.getByMovie` 时会等待该队列完成，确保日记列表能及时刷新。
 */
function enqueueSystemDiary(movieId: string, kind: DiaryEntry['kind'], review: string): void {
  const session = getCloudSession();
  // 用操作时间，排队时即使跨过月末也不会错记到下个月。
  const date = getLocalDateStr();
  const time = getLocalTimeStr();
  const previous = pendingSystemDiaries.get(movieId) ?? Promise.resolve();
  const next = previous
    .then(() => getCloudSession() === session ? upsertSystemDiary(movieId, kind, review, date, time) : undefined)
    .catch((error) => {
      console.warn(`[cloud] Failed to write ${kind} diary after updating movie`, error);
    })
    .finally(() => {
      if (pendingSystemDiaries.get(movieId) === next) {
        pendingSystemDiaries.delete(movieId);
      }
    });
  pendingSystemDiaries.set(movieId, next);
}

/** 云端确认后更新已读取的列表。首次读取仍会获取该影片的完整截图列表。 */
function persistScreenshotChange(movieId: string, id: string, record?: CloudRecord): void {
  const known = screenshotListCache.get(movieId)?.value
    ?? currentCachedSnapshot()?.screenshots.filter((item) => stringField(item, 'movie') === movieId);
  const apply = (records: CloudRecord[]) => record
    ? records.some((item) => item.id === id)
      ? records.map((item) => item.id === id ? record : item)
      : [...records, record]
    : records.filter((item) => item.id !== id);
  invalidateSnapshot();
  scheduleCloudSync();
  updateOfflineSnapshot((snapshot) => ({ ...snapshot, screenshots: apply(snapshot.screenshots) }));
  if (record) screenshotRecordCache.set(id, record);
  else screenshotRecordCache.delete(id);
  if (known) screenshotListCache.set(movieId, { value: apply(known), expiresAt: Date.now() + SCREENSHOT_CACHE_TTL_MS });
  screenshotListRequests.delete(movieId);
  allScreenshotsRequest = null;
  allScreenshotsCache = null;
}

function cacheUploadedMedia(record: CloudRecord, field: 'poster' | 'image', blob: Blob): void {
  const session = getCloudSession();
  const ownerId = getCloudUser()?.id;
  const filename = stringField(record, field);
  if (!ownerId || !filename) return;
  const collectionName = record.collectionName || (field === 'poster' ? 'movies' : 'screenshots');
  const key = `${collectionName}:${record.id}:${filename}`;
  // 先给当前界面复用上传数据，压缩和写盘在后台完成。
  mediaObjectUrlFor(`${ownerId}:${key}:original`, blob);
  const sizes = field === 'poster' ? [POSTER_CARD_THUMB_SIZE, POSTER_THUMB_SIZE] : [SCREENSHOT_THUMB_SIZE];
  void (async () => {
    for (const size of sizes) {
      const maxEdge = Math.max(...size.split('x').map(Number));
      const thumbnail = (await resizeImageSourceToJpeg(blob, maxEdge, 0.86)) ?? blob;
      if (getCloudSession() !== session) return;
      const mediaKey = `${key}:${size}`;
      mediaObjectUrlFor(`${ownerId}:${mediaKey}`, thumbnail);
      await saveOfflineMedia(ownerId, mediaKey, thumbnail).catch(() => {});
    }
  })().catch(() => {});
}

async function getProtectedFileToken(): Promise<string> {
  if (fileToken && fileToken.expiresAt > Date.now()) return fileToken.value;
  if (!fileTokenRequest) {
    const session = getCloudSession();
    const request = pocketbase.files.getToken()
      .then((value) => {
        assertCloudSession(session);
        fileToken = { value, expiresAt: Date.now() + FILE_TOKEN_TTL_MS };
        return value;
      })
      .finally(() => {
        if (fileTokenRequest === request) fileTokenRequest = null;
      });
    fileTokenRequest = request;
  }
  return fileTokenRequest;
}

export function detailMedia(record: CloudRecord) {
  const raw = record.tmdbMedia;
  const media = raw && raw.id === record.tmdbId && raw.type === record.tmdbType ? raw : null;
  const profiles = new Set(arrayField(record, 'tmdbProfiles'));
  const credits: { name: string; role: string; file: string }[] = [];
  const videos: { key: string; name: string }[] = [];
  for (const p of Array.isArray(media?.credits) ? media.credits : []) {
    if (typeof p?.name === 'string' && profiles.has(p.file)) {
      credits.push({ name: p.name, role: typeof p.role === 'string' ? p.role : '', file: p.file });
    }
  }
  for (const v of Array.isArray(media?.videos) ? media.videos : []) {
    if (v?.site !== 'YouTube' || !['Trailer', 'Teaser'].includes(v.type) ||
        typeof v.key !== 'string' || !/^[\w-]{11}$/.test(v.key) || videos.some(item => item.key === v.key)) continue;
    videos.push({ key: v.key, name: typeof v.name === 'string' && v.name.trim() ? v.name : '预告片' });
  }
  return { id: record.id, backdrop: stringField(record, 'customBackdrop') || stringField(record, 'tmdbBackdrop'), credits, videos };
}

async function fileUrl(record: CloudRecord, field: 'poster' | 'image' | 'movieMedia', thumb?: string, filename = stringField(record, field)): Promise<string | null> {
  const session = getCloudSession();
  if (!filename) return null;
  const ownerId = getCloudUser()?.id;
  const collectionName = record.collectionName || (field === 'image' ? 'screenshots' : 'movies');
  const key = `${collectionName}:${record.id}:${filename}`;
  const mediaKey = `${key}:${thumb || 'original'}`;
  if (ownerId) {
    const existingUrl = mediaObjectUrls.get(`${ownerId}:${mediaKey}`);
    if (existingUrl) return existingUrl;
    const originalUrl = thumb ? mediaObjectUrls.get(`${ownerId}:${key}:original`) : undefined;
    if (originalUrl) return originalUrl;
    const localBlob = await getOfflineMedia(ownerId, mediaKey).catch(() => null);
    assertCloudSession(session);
    if (localBlob) {
      return mediaObjectUrlFor(`${ownerId}:${mediaKey}`, localBlob);
    }
    // 离线查看大图时，允许使用已同步的缩略图。
    if (!thumb && field !== 'movieMedia') {
      const size = field === 'image' ? SCREENSHOT_THUMB_SIZE : POSTER_THUMB_SIZE;
      const thumbnail = await getOfflineMedia(ownerId, `${key}:${size}`).catch(() => null);
      assertCloudSession(session);
      if (thumbnail) return mediaObjectUrlFor(`${ownerId}:${mediaKey}`, thumbnail);
    }
  }
  const token = await getProtectedFileToken();
  assertCloudSession(session);
  // `fields` 精简响应时部分 PocketBase 版本可能省略 collectionName；文件 URL
  // 仍可根据字段所属集合稳定生成，避免优化后缩略图退化为空白。
  const remoteUrl = pocketbase.files.getURL({ ...record, collectionName }, filename, { token, ...(thumb ? { thumb } : {}) });
  if (ownerId) {
    if (thumb || field === 'movieMedia') {
      // 缩略图直接下载成 Blob 再交给 <img>：只发一次请求，避免
      // 「cacheRemoteMedia 预取 + <img src=remoteUrl>」重复下载同一张图。
      const blob = await cacheRemoteMedia(ownerId, mediaKey, remoteUrl, field === 'movieMedia' ? 8000 : 20000);
      assertCloudSession(session);
      if (blob) return mediaObjectUrlFor(`${ownerId}:${mediaKey}`, blob);
      if (field === 'movieMedia') return null;
    } else {
      // 原图（截图灯箱/海报原图）保持后台缓存，不阻塞大图的渐进显示。
      void cacheRemoteMedia(ownerId, mediaKey, remoteUrl);
    }
  }
  return remoteUrl;
}

async function cacheRemoteMedia(ownerId: string, mediaKey: string, remoteUrl: string, timeout = 20_000): Promise<Blob | null> {
  const session = getCloudSession();
  if (session.ownerId !== ownerId) return null;
  const fetchKey = `${ownerId}:${mediaKey}`;
  const pending = mediaFetches.get(fetchKey);
  if (pending) return pending;

  const request = (async (): Promise<Blob | null> => {
    try {
      // 不让单张缩略图无限等待：失败后 fileUrl 会退回远程 URL，由 <img> 自己
      // 继续加载/报错，至少不会让整张卡片永久停在骨架屏。
      const response = await fetch(remoteUrl, { signal: AbortSignal.timeout(timeout) });
      if (!response.ok) return null;
      const blob = await response.blob();
      // 请求期间可能已登出/切换账号：不要把旧账号的图片写进新账号缓存。
      if (getCloudSession() !== session) return null;
      void saveOfflineMedia(ownerId, mediaKey, blob).catch(() => {});
      return blob;
    } catch {
      // 缓存预热失败不应影响当前图片的网络加载。
      return null;
    }
  })().finally(() => {
    if (mediaFetches.get(fetchKey) === request) mediaFetches.delete(fetchKey);
  });

  mediaFetches.set(fetchKey, request);
  return request;
}

/**
 * 首次完整同步后预热用于界面展示的缩略图。原始截图继续按需下载，避免大型截图库
 * 占满 IndexedDB；断网打开灯箱时会自动使用这里的缩略图兜底。
 *
 * 有上限、也尊重省流量设置：原先是无条件全量预热，云端有几千张截图时用户只是
 * 打开首页，后台就会跑掉几十上百 MB 下行流量与等量的 IndexedDB 写入。
 */
const MEDIA_WARM_POSTER_LIMIT = 24;
const MEDIA_WARM_SCREENSHOT_LIMIT = 8;

function warmMediaThumbnails(snapshot: Snapshot, ownerId: string): void {
  if (mediaWarmRequest && mediaWarmOwnerId === ownerId) return;
  const session = getCloudSession();

  // 数据节省模式，或链路只有 2G/3G 时不预热（navigator.connection 是非标准 API）
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (connection?.saveData) return;
  if (connection?.effectiveType && /^(slow-2g|2g|3g)$/.test(connection.effectiveType)) return;

  const posters = snapshot.movies
    .filter((record) => Boolean(stringField(record, 'poster')))
    .map((record) => ({ record, field: 'poster' as const, thumb: POSTER_CARD_THUMB_SIZE }));
  const screenshots = snapshot.screenshots
    .filter((record) => Boolean(stringField(record, 'image')))
    .map((record) => ({ record, field: 'image' as const, thumb: SCREENSHOT_THUMB_SIZE }));
  // 优先保证首页会用到的海报；截图只取少量，避免预热再次把首屏带宽吃满。
  const jobs = [
    ...posters.slice(-MEDIA_WARM_POSTER_LIMIT),
    ...screenshots.slice(-MEDIA_WARM_SCREENSHOT_LIMIT),
  ];
  const request = (async () => {
    const token = await getProtectedFileToken();
    assertCloudSession(session);
    for (let offset = 0; offset < jobs.length; offset += MEDIA_WARM_CONCURRENCY) {
      await Promise.all(jobs.slice(offset, offset + MEDIA_WARM_CONCURRENCY).map(async ({ record, field, thumb }) => {
        const filename = stringField(record, field);
        const collectionName = record.collectionName || (field === 'poster' ? 'movies' : 'screenshots');
        const mediaKey = `${collectionName}:${record.id}:${filename}:${thumb}`;
        const exists = await getOfflineMedia(ownerId, mediaKey).catch(() => null);
        assertCloudSession(session);
        if (exists) return;
        const remoteUrl = pocketbase.files.getURL({ ...record, collectionName }, filename, { token, thumb });
        await cacheRemoteMedia(ownerId, mediaKey, remoteUrl);
      }));
    }
  })().catch(() => {}).finally(() => {
    if (mediaWarmRequest === request) {
      mediaWarmRequest = null;
      mediaWarmOwnerId = null;
    }
  });
  mediaWarmRequest = request;
  mediaWarmOwnerId = ownerId;
}

// 在读取 IndexedDB 前登记请求，同时到达的组件共享一次读取和网络请求。
function shareRequest<T>(pending: Map<string, Promise<T>>, id: string, load: () => Promise<T>): Promise<T> {
  const existing = pending.get(id);
  if (existing) return existing;
  const request = load().finally(() => {
    if (pending.get(id) === request) pending.delete(id);
  });
  pending.set(id, request);
  return request;
}

// A detail page reads the film, screenshots and both history collections.
// Reuse the same fresh snapshot across pages, including empty galleries.
function refreshDetailSnapshot(ownerId: string) {
  if (!snapshotCache || snapshotCache.expiresAt <= Date.now()) {
    void fetchRemoteSnapshot(ownerId).catch(() => {});
  }
}

function getMediaRecord(kind: 'movies' | 'movieDetail' | 'screenshots', id: string): Promise<CloudRecord> {
  const collection = kind === 'movieDetail' ? 'movies' : kind;
  const cache = kind === 'screenshots' ? screenshotRecordCache : kind === 'movieDetail' ? movieDetailCache : movieRecordCache;
  const requests = collection === 'screenshots' ? screenshotRecordRequests : movieRecordRequests;
  const cached = cache.get(id);
  if (cached) return Promise.resolve(cached);

  return shareRequest(requests, id, async () => {
    const session = getCloudSession();
    const ownerId = getCloudUser()?.id;
    const find = (snapshot: Snapshot | null) => snapshot?.[collection].find((item) => item.id === id);
    if (ownerId) {
      const saved = find(await restoreOfflineSnapshot(ownerId));
      assertCloudSession(session);
      if (saved) {
        cache.set(id, saved);
        refreshDetailSnapshot(ownerId);
        return saved;
      }
    }

    try {
      const options = collection === 'screenshots' ? { fields: SCREENSHOT_FIELDS } : {};
      const record = await pocketbase.collection(collection).getOne<CloudRecord>(id, options);
      assertCloudSession(session);
      if (collection === 'movies') {
        movieRecordCache.set(id, record);
        movieDetailCache.set(id, record);
      } else {
        screenshotRecordCache.set(id, record);
      }
      return record;
    } catch (error) {
      assertCloudSession(session);
      const saved = find(currentCachedSnapshot());
      if (saved) return saved;
      throw error;
    }
  });
}

async function getScreenshotsForMovie(movieId: string): Promise<CloudRecord[]> {
  const session = getCloudSession();
  const cached = screenshotListCache.get(movieId);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const pending = screenshotListRequests.get(movieId);
  if (pending) return pending;
  const ownerId = getCloudUser()?.id;
  if (ownerId) {
    const stored = await restoreOfflineSnapshot(ownerId);
    assertCloudSession(session);
    const latest = screenshotListCache.get(movieId);
    if (latest && latest.expiresAt > Date.now()) return latest.value;
    const inFlight = screenshotListRequests.get(movieId);
    if (inFlight) return inFlight;
    if (stored) {
      const offline = stored.screenshots.filter((record) => stringField(record, 'movie') === movieId);
      screenshotListCache.set(movieId, { value: offline, expiresAt: Date.now() + SCREENSHOT_CACHE_TTL_MS });
      refreshDetailSnapshot(ownerId);
      return offline;
    }
  }
  const request = pocketbase.collection('screenshots').getFullList<CloudRecord>({
    filter: pocketbase.filter('movie = {:movieId}', { movieId }),
    fields: SCREENSHOT_FIELDS,
  }).then((records) => {
    assertCloudSession(session);
    if (screenshotListRequests.get(movieId) !== request) return getScreenshotsForMovie(movieId);
    records.forEach((record) => screenshotRecordCache.set(record.id, record));
    screenshotListCache.set(movieId, { value: records, expiresAt: Date.now() + SCREENSHOT_CACHE_TTL_MS });
    return records;
  }).catch((error) => {
    assertCloudSession(session);
    const offline = currentCachedSnapshot();
    if (offline) return offline.screenshots.filter((record) => stringField(record, 'movie') === movieId);
    throw error;
  }).finally(() => {
    if (screenshotListRequests.get(movieId) === request) screenshotListRequests.delete(movieId);
  });
  screenshotListRequests.set(movieId, request);
  return request;
}

function getMovieHistory(movieId: string, collection: 'diary_entries' | 'watch_records'): Promise<CloudRecord[]> {
  const diary = collection === 'diary_entries';
  const requests = diary ? diaryEntriesRequests : watchRecordRequests;
  const forMovie = (snapshot: Snapshot) => (diary ? snapshot.diaries : snapshot.watchRecords)
    .filter((record) => stringField(record, 'movie') === movieId);

  return shareRequest(requests, movieId, async () => {
    const session = getCloudSession();
    const ownerId = getCloudUser()?.id;
    if (ownerId) {
      const stored = await restoreOfflineSnapshot(ownerId);
      assertCloudSession(session);
      if (stored) {
        refreshDetailSnapshot(ownerId);
        return forMovie(stored);
      }
    }
    try {
      const records = await pocketbase.collection(collection).getFullList<CloudRecord>({
        filter: pocketbase.filter('movie = {:movieId}', { movieId }),
        fields: diary ? DIARY_FIELDS : WATCH_RECORD_FIELDS,
      });
      assertCloudSession(session);
      return records;
    } catch (error) {
      assertCloudSession(session);
      const offline = currentCachedSnapshot();
      if (offline) return forMovie(offline);
      throw error;
    }
  });
}

/** 照片墙一次性读取当前账号的截图元数据，避免每部影片各发一次查询。 */
export async function getCloudScreenshotsByMovie(): Promise<Map<string, ScreenshotInfo[]>> {
  const session = getCloudSession();
  if (allScreenshotsCache && allScreenshotsCache.expiresAt > Date.now()) return allScreenshotsCache.value;
  if (allScreenshotsRequest) return allScreenshotsRequest;
  const ownerId = getCloudUser()?.id;
  const stored = ownerId ? await restoreOfflineSnapshot(ownerId) : null;
  assertCloudSession(session);
  if (allScreenshotsRequest) return allScreenshotsRequest;
  if (allScreenshotsCache && allScreenshotsCache.expiresAt > Date.now()) return allScreenshotsCache.value;
  if (stored) {
    const grouped = screenshotsToMap(stored.screenshots);
    allScreenshotsCache = { value: grouped, expiresAt: Date.now() + SCREENSHOT_CACHE_TTL_MS };
    void fetchRemoteSnapshot(ownerId).catch(() => {});
    return grouped;
  }
  const request = pocketbase.collection('screenshots').getFullList<CloudRecord>({ fields: SCREENSHOT_FIELDS })
    .then((records) => {
      assertCloudSession(session);
      if (allScreenshotsRequest !== request) return getCloudScreenshotsByMovie();
      const grouped = screenshotsToMap(records);
      const expiresAt = Date.now() + SCREENSHOT_CACHE_TTL_MS;
      grouped.forEach((items, movieId) => {
        screenshotListCache.set(movieId, {
          value: items.map((item) => screenshotRecordCache.get(item.filename)).filter((record): record is CloudRecord => Boolean(record)),
          expiresAt,
        });
      });
      allScreenshotsCache = { value: grouped, expiresAt: Date.now() + SCREENSHOT_CACHE_TTL_MS };
      return grouped;
    })
    .finally(() => {
      if (allScreenshotsRequest === request) allScreenshotsRequest = null;
    });
  allScreenshotsRequest = request;
  return request;
}

function toScreenshotInfo(record: CloudRecord): ScreenshotInfo {
  return {
    filename: record.id,
    createdAt: stringField(record, 'created') || undefined,
    episode: typeof record.episode === 'number' ? record.episode : undefined,
    hours: typeof record.hours === 'number' ? record.hours : undefined,
    minutes: typeof record.minutes === 'number' ? record.minutes : undefined,
    seconds: typeof record.seconds === 'number' ? record.seconds : undefined,
  };
}

function screenshotsToMap(records: CloudRecord[]): Map<string, ScreenshotInfo[]> {
  for (const record of records) screenshotRecordCache.set(record.id, record);
  return groupByMovie(records, toScreenshotInfo);
}

/**
 * 一次性迁移：把历史「累积全量分段」的综艺进度日记改写为只保留相对上一条新增的分段，
 * 使云端已存在的日记也满足“只显示最新添加的期数”。幂等：只有计算出的新增分段与当前
 * review 不同才写回；写完后由 localStorage 按账号标记跳过，避免每次登录重复扫描。
 */
async function migrateVarietyDiaryReviews(): Promise<void> {
  const session = getCloudSession();
  const ownerId = getCloudUser()?.id;
  if (!ownerId) return;
  const flagKey = `pianke.diaryReviewMigrated.v1.${ownerId}`;
  try {
    if (localStorage.getItem(flagKey) === '1') return;
  } catch {
    /* localStorage 不可用时每次都跑，操作幂等 */
  }

  let snapshot: Snapshot;
  try {
    snapshot = await loadSnapshot();
  } catch {
    return;
  }

  const reviewMap = new Map<string, string>();
  for (const movie of snapshot.movies) {
    if (stringField(movie, 'mediaType') !== '综艺') continue;
    const movieId = stringField(movie, 'id');
    const ordered = snapshot.diaries
      .filter((entry) => stringField(entry, 'movie') === movieId)
      .sort((a, b) => `${stringField(a, 'watchDate')}${stringField(a, 'watchTime')}`.localeCompare(`${stringField(b, 'watchDate')}${stringField(b, 'watchTime')}`));
    const seen = new Set<string>();
    for (const entry of ordered) {
      if (stringField(entry, 'kind') !== 'progress') continue;
      const storedReview = stringField(entry, 'review');
      if (!storedReview || storedReview === '未标注观看进度') continue;
      const segs = storedReview.split(/[·.、，,]/).map((s) => s.trim()).filter(Boolean);
      const added = segs.filter((s) => !seen.has(s));
      segs.forEach((s) => seen.add(s));
      const delta = added.length > 0 ? added.join(' · ') : storedReview;
      if (delta !== storedReview) reviewMap.set(entry.id, delta);
    }
  }

  let updatedCount = 0;
  if (reviewMap.size > 0) {
    for (const [id, review] of reviewMap) {
      try {
        await cloudWrite(() => pocketbase.collection('diary_entries').update<CloudRecord>(id, { review }), session);
        updatedCount++;
      } catch (error) {
        if (getCloudSession() !== session) return;
        console.warn('[cloud] Failed to migrate variety diary review', id, error);
      }
    }
    if (updatedCount > 0) {
      invalidateSnapshot();
      scheduleCloudSync();
      updateOfflineSnapshot((snapshot) => ({
        ...snapshot,
        diaries: snapshot.diaries.map((entry) => (reviewMap.has(entry.id) ? { ...entry, review: reviewMap.get(entry.id) } : entry)),
      }));
    }
  }
  if (getCloudSession() !== session) return;

  // 全部写入成功（或本就没有需要改写的历史）后才标记完成；部分失败下次登录会重试。
  if (reviewMap.size === 0 || updatedCount === reviewMap.size) {
    try {
      localStorage.setItem(flagKey, '1');
    } catch {
      /* ignore */
    }
  }
}

/**
 * 一次性迁移：把综艺分段从「自由文本标签」升级为结构化 `{ period, label }`。
 *
 * 期号从此是数据、而不是每次展示时从文本里猜的约定，详情页分组、日记页显示与 Excel
 * 导出的口径因此完全一致。转换规则见 `legacyTextToSegments`（解析期号 + 裸标签就近归属，
 * 与升级前详情页的分组结果相同）。幂等：只有确实存在旧文本标签才写回；全部成功或本来就
 * 无事可做时按账号打标记，避免每次登录重复扫描。
 */
async function migrateVarietySegments(): Promise<void> {
  const session = getCloudSession();
  const ownerId = getCloudUser()?.id;
  if (!ownerId) return;
  const flagKey = `pianke.segmentsMigrated.v1.${ownerId}`;
  try {
    if (localStorage.getItem(flagKey) === '1') return;
  } catch {
    /* localStorage 不可用时每次都跑，操作幂等 */
  }

  let snapshot: Snapshot;
  try {
    snapshot = await loadSnapshot();
  } catch {
    return;
  }

  const migrated = new Map<string, Progress>();
  let failed = 0;
  for (const record of snapshot.movies) {
    if (stringField(record, 'mediaType') !== '综艺') continue;
    const progress = progressField(record);
    if (!progress?.segments) continue;
    // 已经是结构化形态就跳过（旧数据里至少有一项是字符串）
    const stored = (record.progress as { segments?: unknown } | undefined)?.segments;
    if (Array.isArray(stored) && stored.every((item) => item != null && typeof item === 'object')) continue;
    try {
      await cloudWrite(() => pocketbase.collection('movies').update<CloudRecord>(record.id, { progress }), session);
      migrated.set(record.id, progress);
    } catch (error) {
      if (getCloudSession() !== session) return;
      failed++;
      console.warn('[cloud] Failed to migrate variety segments', record.id, error);
    }
  }
  if (getCloudSession() !== session) return;

  if (migrated.size > 0) {
    invalidateSnapshot();
    scheduleCloudSync();
    updateOfflineSnapshot((current) => ({
      ...current,
      movies: current.movies.map((item) => (migrated.has(item.id) ? { ...item, progress: migrated.get(item.id) } : item)),
    }));
  }

  // 全部写入成功（或本就没有需要升级的数据）后才标记完成；部分失败下次登录会重试。
  if (failed === 0) {
    try {
      localStorage.setItem(flagKey, '1');
    } catch {
      /* ignore */
    }
  }
}

/** 应用登录后调用：预先恢复本地快照，并让云端同步在后台运行。 */
export async function hydrateOfflineCloudCache(): Promise<void> {
  const session = getCloudSession();
  const ownerId = getCloudUser()?.id;
  if (!ownerId) return;
  void requestPersistentOfflineStorage();
  await restoreOfflineSnapshot(ownerId);
  if (getCloudSession() !== session) return;
  void fetchRemoteSnapshot(ownerId).catch(() => {});
  // 后台一次性改写历史综艺日记的 review，让它「对比上一条只显示新增的分段」。
  void migrateVarietyDiaryReviews();
  // 后台一次性把综艺分段升级成结构化 `{ period, label }`。
  void migrateVarietySegments();
}

// 按需加载 SheetJS。离线时 loadSnapshot 会回退到最近一次同步的数据。
async function exportCloudMoviesToExcel() {
  const session = getCloudSession();
  const [{ movies, diaries, watchRecords, screenshots }, xlsx] = await Promise.all([loadSnapshot(), import('xlsx')]);
  assertCloudSession(session);
  return exportExcel(
    movies.map(toMetadata),
    groupByMovie(diaries, toDiary),
    groupByMovie(watchRecords, toWatchRecord),
    screenshotsToMap(screenshots),
    xlsx,
  );
}

async function getStatsSource(refresh = false) {
  // 本地快照先显示，后台刷新时等刚刚提交的进度日记写完。
  if (refresh && pendingSystemDiaries.size) {
    const session = getCloudSession();
    await Promise.all(pendingSystemDiaries.values());
    assertCloudSession(session);
  }
  const { movies, diaries, watchRecords } = await loadSnapshot(refresh);
  return { movies: movies.map(toMetadata), diaries: groupByMovie(diaries, toDiary), records: groupByMovie(watchRecords, toWatchRecord) };
}

export const cloudApi = {
  library: {
    getSummary: summaries,
    getInitialHomeSummary,
    refreshHomeSummary: async (): Promise<MovieSummary[]> => {
      const session = getCloudSession();
      const ownerId = getCloudUser()?.id;
      if (ownerId) await restoreOfflineSnapshot(ownerId);
      assertCloudSession(session);
      return summarizeSnapshot(await fetchRemoteSnapshot(ownerId));
    },
  },
  movie: {
    list: (filters?: { status: WatchStatus }) => filters ? listMoviesByStatus(filters.status) : summaries(),
    getById: async (id: string): Promise<MovieMetadata> => toMetadata(await getMediaRecord('movieDetail', id)),
    getDetailMedia: async (id: string) => {
      const record = await getMediaRecord('movieDetail', id);
      // An offline snapshot from an older client omitted even the backdrop fields.
      if (!('tmdbBackdrop' in record) && snapshotRequest) {
        const fresh = await snapshotRequest.catch(() => null);
        return detailMedia(fresh?.movies.find(movie => movie.id === id) ?? record);
      }
      return detailMedia(record);
    },
    getDetailImage: async (id: string, filename: string) => {
      const record = await getMediaRecord('movieDetail', id);
      if (!/^[\w.-]+\.(?:jpg|jpeg|webp|png)$/i.test(filename) ||
          ![record.tmdbBackdrop, record.customBackdrop, ...arrayField(record, 'tmdbProfiles')].includes(filename)) return null;
      return fileUrl(record, 'movieMedia', undefined, filename);
    },
    create: async (data: Record<string, unknown>): Promise<MovieMetadata> => {
      const session = getCloudSession();
      const userId = requireUserId();
      const current = (await listMovieRecords()).map(toMetadata);
      const year = String(data.releaseDate || '').slice(0, 4);
      if (current.some((movie) => movie.title === data.title && movie.releaseDate.slice(0, 4) === year)) throw new Error(`影视「${data.title}」已存在`);
      const payload = { owner: userId, ...publicFields(data) };
      const poster = posterFile(data);
      const created = withMovieUpdateTime(await cloudWrite(() => pocketbase.collection('movies').create<CloudRecord>(poster
        ? formDataWithFile(payload, 'poster', poster)
        : payload), session));
      invalidateSnapshot();
      scheduleCloudSync();
      updateOfflineSnapshot((snapshot) => ({ ...snapshot, movies: [...snapshot.movies, created] }));
      movieRecordCache.set(created.id, created);
      movieDetailCache.set(created.id, created);
      if (poster) cacheUploadedMedia(created, 'poster', poster);
      return toMetadata(created);
    },
    update: async (id: string, data: Record<string, unknown>): Promise<MovieMetadata> => {
      const session = getCloudSession();
      const before = await getMediaRecord('movieDetail', id);
      assertCloudSession(session);
      const previous = toMetadata(before);
      const payload = publicFields(data);
      // 状态切到「已看完」时补全进度：卡片、详情页、想看清单的同一操作
      // 必须得到相同数据，否则详情页进度条与统计口径会互相矛盾。
      if (payload.status === '已看完' && previous.status !== '已看完') {
        const explicitProgress = payload.progress as Progress | null | undefined;
        const progress = explicitProgress === null ? null : (explicitProgress ?? previous.progress);
        if (progress?.totalEpisodes) {
          payload.progress = { ...progress, episode: progress.totalEpisodes };
        }
      }
      const poster = posterFile(data);
      // posterBase64 === null 是「显式移除海报」的信号（MovieForm 的移除按钮），
      // 与 undefined（不改动）区分开，否则移除后保存会静默保留原海报。
      const removePoster = data.posterBase64 === null;
      let updated: CloudRecord;
      if (poster || removePoster) {
        updated = await cloudWrite(() => pocketbase.collection('movies').update<CloudRecord>(id, formDataWithFile(payload, 'poster', poster, removePoster)));
      } else {
        updated = await cloudWrite(() => pocketbase.collection('movies').update<CloudRecord>(id, payload));
      }
      const next = toMetadata(updated);
      // 影片记录已经成功写入后，不应因可选的自动日记失败而向界面返回失败。
      persistMovieUpdate(updated);
      if (poster) cacheUploadedMedia(updated, 'poster', poster);
      if (previous.status !== next.status && next.status === '已看完') {
        enqueueSystemDiary(id, 'status', FINISHED_REVIEW);
      } else {
        if (previous.status !== next.status && next.status === '在看') {
          enqueueSystemDiary(id, 'status', '状态变更为「在看」');
        }
        const review = payload.progress ? progressReview(previous, next) : null;
        if (review) enqueueSystemDiary(id, 'progress', review);
      }
      return next;
    },
    delete: async (id: string): Promise<void> => {
      await cloudWrite(() => pocketbase.collection('movies').delete(id));
      movieRecordCache.delete(id);
      movieDetailCache.delete(id);
      invalidateSnapshot();
      scheduleCloudSync();
      updateOfflineSnapshot((snapshot) => ({
        ...snapshot,
        movies: snapshot.movies.filter((movie) => movie.id !== id),
        diaries: snapshot.diaries.filter((entry) => stringField(entry, 'movie') !== id),
        watchRecords: snapshot.watchRecords.filter((entry) => stringField(entry, 'movie') !== id),
        screenshots: snapshot.screenshots.filter((entry) => stringField(entry, 'movie') !== id),
      }));
    },
    search: async (query: string, filters?: { year?: string; minRating?: number; maxRating?: number }): Promise<MovieSummary[]> => {
      const lower = query.toLowerCase();
      return (await summaries()).filter((movie) => {
        if (filters?.year && !movie.releaseDate.startsWith(filters.year)) return false;
        if (filters?.minRating != null && (movie.personalRating == null || movie.personalRating < filters.minRating)) return false;
        if (filters?.maxRating != null && (movie.personalRating == null || movie.personalRating > filters.maxRating)) return false;
        if (!lower) return true;
        return [movie.title, movie.titleOriginal || '', movie.releaseDate, movie.genre.join(' '), movie.tags.join(' ')]
          .some((field) => field.toLowerCase().includes(lower));
      });
    },
    updateProgress: async (id: string, episode: number): Promise<MovieMetadata> => {
      const session = getCloudSession();
      const previous = await cloudApi.movie.getById(id);
      if (!previous.progress?.totalEpisodes) throw new Error('该影视不支持进度追踪');
      const value = Math.max(0, Math.min(episode, previous.progress.totalEpisodes));
      const updated = await cloudWrite(() => pocketbase.collection('movies').update<CloudRecord>(id, { progress: { ...previous.progress, episode: value } }), session);
      // 进度是主记录，自动日记是附属记录：主记录写入后立即返回，日记在后台按影片串行排队写入。
      persistMovieUpdate(updated);
      const next = toMetadata(updated);
      const review = progressReview(previous, next);
      if (review) enqueueSystemDiary(id, 'progress', review);
      return next;
    },
    addTag: async (id: string, tag: string): Promise<MovieMetadata> => { const movie = await cloudApi.movie.getById(id); return cloudApi.movie.update(id, { tags: [...new Set([...movie.tags, tag])] }); },
    removeTag: async (id: string, tag: string): Promise<MovieMetadata> => { const movie = await cloudApi.movie.getById(id); return cloudApi.movie.update(id, { tags: movie.tags.filter((item) => item !== tag) }); },
    getPosterUrl: async (id: string, thumb?: boolean): Promise<string | null> => fileUrl(await getMediaRecord('movies', id), 'poster', thumb ? POSTER_THUMB_SIZE : undefined),
    /** 列表/卡片使用 PB 已预生成的 300x450，避免首屏大量现场缩图。 */
    getPosterCardUrl: async (id: string): Promise<string | null> => fileUrl(await getMediaRecord('movies', id), 'poster', POSTER_CARD_THUMB_SIZE),
    exportExcel: exportCloudMoviesToExcel,
    listScreenshots: async (movieId: string): Promise<ScreenshotInfo[]> => (await getScreenshotsForMovie(movieId)).map(toScreenshotInfo),
    addScreenshot: async (movieId: string, source: string | File, recordId?: string): Promise<ScreenshotInfo> => {
      const session = getCloudSession();
      const file = await prepareScreenshot(source);
      assertCloudSession(session);
      const form = new FormData();
      form.append('owner', requireUserId());
      form.append('movie', movieId);
      form.append('image', file);
      if (recordId) form.append('id', recordId);
      const collection = pocketbase.collection('screenshots');
      const created = await cloudWrite(async () => {
        try {
          return await collection.create<CloudRecord>(form);
        } catch (error) {
          assertCloudSession(session);
          // 同一次截图重试时复用记录 ID，覆盖响应丢失但上次实际已保存的情况。
          const saved = recordId ? await collection.getOne<CloudRecord>(recordId).catch(() => null) : null;
          if (!saved || stringField(saved, 'movie') !== movieId) throw error;
          return saved;
        }
      }, session);
      cacheUploadedMedia(created, 'image', file);
      persistScreenshotChange(movieId, created.id, created);
      return toScreenshotInfo(created);
    },
    deleteScreenshot: async (movieId: string, screenshotId: string): Promise<void> => {
      await cloudWrite(() => pocketbase.collection('screenshots').delete(screenshotId));
      persistScreenshotChange(movieId, screenshotId);
    },
    getScreenshot: async (screenshotId: string): Promise<string | null> => fileUrl(await getMediaRecord('screenshots', screenshotId), 'image'),
    getScreenshotThumbnail: async (screenshotId: string): Promise<string | null> => fileUrl(await getMediaRecord('screenshots', screenshotId), 'image', SCREENSHOT_THUMB_SIZE),
    updateScreenshotInfo: async (movieId: string, screenshotId: string, info: { episode?: number; hours?: number; minutes?: number; seconds?: number }): Promise<ScreenshotInfo> => {
      const updated = await cloudWrite(() => pocketbase.collection('screenshots').update<CloudRecord>(screenshotId, info));
      persistScreenshotChange(movieId, screenshotId, updated);
      return toScreenshotInfo(updated);
    },
  },
  diary: {
    getByMovie: async (movieId: string): Promise<DiaryEntry[]> => {
      await pendingSystemDiaries.get(movieId);
      const entries = sortByMomentDesc((await getMovieHistory(movieId, 'diary_entries')).map(toDiary));
      const record = await getMediaRecord('movies', movieId).catch(() => null);
      const mediaType = record ? stringField(record, 'mediaType') : '';
      const formatted = formatDiaryReviews(entries, mediaType, record ? progressField(record)?.segments : undefined);
      return dedupeDiaryByWindow(formatted);
    },
    delete: async (entryId: string): Promise<void> => {
      await cloudWrite(() => pocketbase.collection('diary_entries').delete(entryId));
      invalidateSnapshot();
      scheduleCloudSync();
      updateOfflineSnapshot((snapshot) => ({ ...snapshot, diaries: snapshot.diaries.filter((entry) => entry.id !== entryId) }));
    },
    getTimeline: async (refresh = false): Promise<DiaryTimelineMonth[]> => {
      // 首次同步后的日记页直接使用完整本地快照；断网不会卡在远程请求超时。
      const { movies, diaries } = await loadSnapshot(refresh);
      return buildDiaryTimeline(movies.map(toMetadata), groupByMovie(diaries, toDiary));
    },
  },
  watchRecord: {
    getByMovie: async (movieId: string): Promise<WatchRecord[]> => sortByMomentDesc((await getMovieHistory(movieId, 'watch_records')).map(toWatchRecord)),
    add: async (movieId: string, data: Record<string, unknown>): Promise<WatchRecord> => {
      const record = await cloudWrite(() => pocketbase.collection('watch_records').create<CloudRecord>({ owner: requireUserId(), movie: movieId, watchDate: data.watchDate, watchTime: data.watchTime || getLocalTimeStr(), rating: data.rating || 0, review: data.review || '' }));
      invalidateSnapshot();
      scheduleCloudSync();
      updateOfflineSnapshot((snapshot) => ({ ...snapshot, watchRecords: [...snapshot.watchRecords, record] }));
      return toWatchRecord(record);
    },
    update: async (entryId: string, data: Record<string, unknown>): Promise<WatchRecord> => {
      const record = await cloudWrite(() => pocketbase.collection('watch_records').update<CloudRecord>(entryId, data));
      invalidateSnapshot();
      scheduleCloudSync();
      updateOfflineSnapshot((snapshot) => ({ ...snapshot, watchRecords: snapshot.watchRecords.map((entry) => (entry.id === entryId ? record : entry)) }));
      return toWatchRecord(record);
    },
    delete: async (entryId: string): Promise<void> => {
      await cloudWrite(() => pocketbase.collection('watch_records').delete(entryId));
      invalidateSnapshot();
      scheduleCloudSync();
      updateOfflineSnapshot((snapshot) => ({ ...snapshot, watchRecords: snapshot.watchRecords.filter((entry) => entry.id !== entryId) }));
    },
  },
  watchlist: {
    list: async (): Promise<MovieSummary[]> => listMoviesByStatus('想看'),
    markAsWatching: async (movieId: string): Promise<void> => { await cloudApi.movie.update(movieId, { status: '在看' }); },
    markAsWatched: async (movieId: string, entryData: { watchDate: string; rating: number; review: string; saveRecord?: boolean; recordId?: string }): Promise<void> => {
      const session = getCloudSession();
      await pendingSystemDiaries.get(movieId);
      const { movie, diary, watch } = await cloudWrite(() => pocketbase.send<{
        movie: CloudRecord; diary: CloudRecord | null; watch: CloudRecord | null;
      }>(`/api/pianke/movies/${encodeURIComponent(movieId)}/finish`, {
        method: 'POST',
        body: {
          ...entryData,
          saveRecord: entryData.saveRecord ?? (entryData.rating > 0 || Boolean(entryData.review.trim())),
          activityDate: getLocalDateStr(),
          activityTime: getLocalTimeStr(),
        },
      }), session);
      persistMovieUpdate(movie);
      updateOfflineSnapshot((snapshot) => ({
        ...snapshot,
        diaries: diary ? [...snapshot.diaries.filter((record) => record.id !== diary.id), diary] : snapshot.diaries,
        watchRecords: watch ? [...snapshot.watchRecords.filter((record) => record.id !== watch.id), watch] : snapshot.watchRecords,
      }));
    },
  },
  stats: {
    source: getStatsSource,
    dashboard: async (refresh = false) => {
      const { movies, diaries, records } = await getStatsSource(refresh);
      return buildDashboard(movies, diaries, records);
    },
  },
};
