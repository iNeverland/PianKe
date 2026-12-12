import type { DiaryEntry, MovieMetadata, ScreenshotInfo, WatchRecord } from '@shared/types/index';
import { getLocalDateStr } from '@shared/utils/date';
import { formatDiaryReviews } from './diary';

/**
 * 把云端数据组装成导出工作簿：影视清单 / 观影日记 / 追剧记录三张表，表名、列顺序、
 * 列宽与自动筛选保持稳定，便于与历史导出的文件互相替换。
 */
function buildExcelWorkbook(
  movies: MovieMetadata[],
  diaryByMovie: Map<string, DiaryEntry[]>,
  watchRecordsByMovie: Map<string, WatchRecord[]>,
  screenshotsByMovie: Map<string, ScreenshotInfo[]>,
  XLSX: typeof import('xlsx'),
) {
  const workbook = XLSX.utils.book_new();

  const movieRows = movies.map((movie) => [
    movie.id,
    movie.title,
    movie.titleOriginal || '',
    movie.mediaType,
    movie.status,
    movie.director,
    movie.cast.join(' / '),
    movie.releaseDate,
    movie.country,
    movie.genre.join(' / '),
    movie.tags.join(' / '),
    movie.runtime,
    movie.rating,
    movie.progress?.episode ?? '',
    movie.progress?.totalEpisodes ?? '',
    movie.rewatchCount ?? 0,
    movie.createdAt || '',
    movie.synopsis || '',
  ]);
  const movieSheet = XLSX.utils.aoa_to_sheet([
    ['ID', '标题', '原始标题', '类型', '状态', '导演', '主演', '上映日期', '国家', '类型标签', '自定义标签', '片长（分钟）', '公众评分', '当前集数', '总集数', '重看次数', '添加时间', '简介'],
    ...movieRows,
  ]);
  movieSheet['!cols'] = [
    { wch: 38 }, { wch: 20 }, { wch: 24 }, { wch: 10 }, { wch: 10 }, { wch: 16 }, { wch: 28 }, { wch: 12 }, { wch: 14 },
    { wch: 24 }, { wch: 24 }, { wch: 13 }, { wch: 11 }, { wch: 11 }, { wch: 10 }, { wch: 11 }, { wch: 22 }, { wch: 48 },
  ];
  movieSheet['!autofilter'] = { ref: `A1:R${Math.max(movieRows.length + 1, 1)}` };
  XLSX.utils.book_append_sheet(workbook, movieSheet, '影视清单');

  const diaryRows = movies.flatMap((movie) => (diaryByMovie.get(movie.id) || []).map((entry) => [
    movie.id,
    movie.title,
    entry.watchDate,
    entry.watchTime || '',
    entry.rating,
    entry.kind,
    entry.review || '',
    (screenshotsByMovie.get(movie.id) || []).length,
  ]));
  const diarySheet = XLSX.utils.aoa_to_sheet([
    ['影视 ID', '影视标题', '记录日期', '记录时间', '评分', '记录类型', '详情', '关联图片数'],
    ...diaryRows,
  ]);
  diarySheet['!cols'] = [{ wch: 38 }, { wch: 20 }, { wch: 12 }, { wch: 10 }, { wch: 11 }, { wch: 12 }, { wch: 60 }, { wch: 12 }];
  diarySheet['!autofilter'] = { ref: `A1:H${Math.max(diaryRows.length + 1, 1)}` };
  XLSX.utils.book_append_sheet(workbook, diarySheet, '观影日记');

  const watchRecordRows = movies.flatMap((movie) => (watchRecordsByMovie.get(movie.id) || []).map((entry) => [
    movie.id,
    movie.title,
    entry.watchDate,
    entry.watchTime || '',
    entry.rating,
    entry.review || '',
  ]));
  const watchRecordSheet = XLSX.utils.aoa_to_sheet([
    ['影视 ID', '影视标题', '观看日期', '观看时间', '个人评分', '短评'],
    ...watchRecordRows,
  ]);
  watchRecordSheet['!cols'] = [{ wch: 38 }, { wch: 20 }, { wch: 12 }, { wch: 10 }, { wch: 11 }, { wch: 60 }];
  watchRecordSheet['!autofilter'] = { ref: `A1:F${Math.max(watchRecordRows.length + 1, 1)}` };
  XLSX.utils.book_append_sheet(workbook, watchRecordSheet, '追剧记录');

  return { workbook, movieCount: movies.length, diaryCount: diaryRows.length, watchRecordCount: watchRecordRows.length };
}

/** 浏览器侧落盘：xlsx 在渲染进程只能生成字节流，下载交给浏览器/WebView 处理。 */
function downloadSpreadsheet(data: ArrayBuffer | Uint8Array, fileName: string): void {
  // xlsx 的 write(type:'array') 返回 ArrayBuffer，旧版 Node 构建可能返回 Buffer 或普通数组，
  // 统一成 Uint8Array 后再交给 Blob，避免把数字数组当成文本写进文件。
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (bytes.byteLength === 0) throw new Error('生成 Excel 内容为空，请稍后重试');

  const blob = new Blob([bytes.slice().buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
    // 立即回收会让部分 WebView 取消尚未开始的下载，稍后再释放。
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}

export function exportExcel(
  metadata: MovieMetadata[],
  diaryByMovie: Map<string, DiaryEntry[]>,
  watchRecordsByMovie: Map<string, WatchRecord[]>,
  screenshotsByMovie: Map<string, ScreenshotInfo[]>,
  XLSX: typeof import('xlsx'),
) {
  // 导出保留全部日记，只对综艺分段做与日记页一致的格式化。
  for (const movie of metadata) {
    const entries = diaryByMovie.get(movie.id);
    if (entries) diaryByMovie.set(movie.id, formatDiaryReviews(entries, movie.mediaType, movie.progress?.segments));
  }

  const { workbook, movieCount, diaryCount, watchRecordCount } = buildExcelWorkbook(
    metadata,
    diaryByMovie,
    watchRecordsByMovie,
    screenshotsByMovie,
    XLSX,
  );

  const data = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer | Uint8Array;
  const fileName = `PianKe-影视数据-${getLocalDateStr()}.xlsx`;
  downloadSpreadsheet(data, fileName);
  return { fileName, movieCount, diaryCount, watchRecordCount };
}
