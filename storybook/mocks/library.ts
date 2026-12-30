import type { MovieSummary } from '@shared/types/index'

// Only data access is substituted. Filtering, sorting, overlays and keyboard handling belong to Home.
const library: MovieSummary[] = [
  {
    id: 'sample-film',
    title: '远方来信',
    mediaType: '电影',
    rating: 8.2,
    releaseDate: '2025-01-01',
    genre: [],
    tags: [],
    status: '想看',
  },
  {
    id: 'sample-series',
    title: '山间日记',
    mediaType: '剧集',
    rating: 8.7,
    releaseDate: '2026-01-01',
    genre: [],
    tags: [],
    status: '在看',
    progress: { episode: 3, totalEpisodes: 12 },
  },
]
const summary = async () => library
async function readOnly() {
  throw new Error('预览片库仅供查看')
}
export const cloudApi = {
  library: { getInitialHomeSummary: summary, refreshHomeSummary: summary, getSummary: summary },
  movie: {
    search: async (query: string, filter?: { year?: string; minRating?: number; maxRating?: number }) =>
      library.filter(
        (item) =>
          item.title.includes(query) &&
          (!filter?.year || item.releaseDate.startsWith(filter.year)) &&
          item.rating >= (filter?.minRating ?? 0) &&
          item.rating <= (filter?.maxRating ?? 10),
      ),
    create: readOnly,
    update: readOnly,
    delete: readOnly,
  },
  watchlist: { markAsWatched: readOnly },
}
