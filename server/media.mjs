const TMDB_API = 'https://api.themoviedb.org/3';

export async function proxyToTmdb(pathname, query) {
  const TMDB_TOKEN = process.env.TMDB_TOKEN || '';
  const url = new URL(`${TMDB_API}${pathname}`);
  for (const [key, value] of Object.entries(query || {})) {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, value);
    }
  }
  url.searchParams.set('language', 'zh-CN');

  const isV3ApiKey = /^[a-f0-9]{32}$/i.test(TMDB_TOKEN);
  if (isV3ApiKey) url.searchParams.set('api_key', TMDB_TOKEN);

  const res = await fetch(url, {
    headers: {
      ...(isV3ApiKey ? {} : { Authorization: `Bearer ${TMDB_TOKEN}` }),
      accept: 'application/json',
    },
    signal: AbortSignal.timeout(8000),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`TMDB ${res.status}: ${data.status_message || '请求失败'}`);
  }
  return data;
}

export const mediaPath = (value) => typeof value === 'string' && /^\/[A-Za-z0-9_-]+\.(jpg|png|webp)$/i.test(value) ? value : '';

export function normalizeCredits(item) {
  const crew = item.credits?.crew || [];
  const people = [
    ...(item.created_by || []).map(p => [p, '主创']),
    ...crew.filter(p => p.job === 'Director').map(p => [p, '导演']),
    ...(item.credits?.cast || []).map(p => [p, p.character || '主演']),
  ];
  const seen = new Set();
  const credits = [];
  for (const [person, role] of people) {
    const id = person.id || person.name;
    if (!person.name || seen.has(id)) continue;
    seen.add(id);
    credits.push({ name: person.name, role, profile: mediaPath(person.profile_path) });
    if (credits.length === 24) break;
  }
  return credits;
}

export function normalizeMedia(item, season, withVideos) {
  // A season's episode stills belong to that season. Never mix in another season's art.
  const images = season === null
    ? (item.images?.backdrops || []).filter(p => p.width > p.height)
        .sort((a, b) => Number(!!a.iso_639_1) - Number(!!b.iso_639_1))
        .map(p => p.file_path)
    : (item.episodes || []).map(e => e.still_path);
  const stills = [...new Set(images.map(mediaPath).filter(Boolean))].slice(0, 10);
  if (!withVideos) return { credits: normalizeCredits(item), stills };
  const languageRank = v => v.iso_639_1 === 'zh' ? 0 : v.iso_639_1 === 'en' ? 1 : 2;
  const videos = (item.videos?.results || [])
    .filter(v => v.type === 'Trailer' && v.official === true && v.site === 'YouTube' &&
      typeof v.key === 'string' && /^[a-zA-Z0-9_-]{11}$/.test(v.key))
    .sort((a, b) => languageRank(a) - languageRank(b) ||
      (b.published_at || '').localeCompare(a.published_at || ''))
    .slice(0, 1)
    .map(v => ({ key: v.key, site: v.site, type: v.type, name: v.name, official: true,
      language: v.iso_639_1, size: v.size, publishedAt: v.published_at }));
  return { credits: normalizeCredits(item), videos, stills };
}
