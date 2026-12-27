// Run as a single systemd oneshot. This worker only reads the catalog database.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import sharp from 'sharp';
import { normalizeMedia, proxyToTmdb } from './media.mjs';
import { archiveDir, digest, objectPath, publishIndex, readIndex, saveObject } from './media-archive.mjs';

const pb = process.env.PIANKE_PB_DATA || '/var/lib/pocketbase/pb_data';
const root = archiveDir(process.env.STATE_DIRECTORY || '/var/lib/pianke-tmdb');
if (!process.env.TMDB_TOKEN) throw new Error('Missing TMDB_TOKEN');
const db = new DatabaseSync(path.join(pb, 'data.db'), { readOnly: true });
const collection = db.prepare("SELECT id FROM _collections WHERE name='movies'").get().id;
const films = db.prepare('SELECT id, tmdbType, tmdbId, tmdbMedia, tmdbProfiles, tmdbBackdrop FROM movies').all();
db.close();

const routes = new Map();
const aliases = new Map();
let unlinked = 0;
for (const film of films) {
  const { tmdbType: type, tmdbId: id } = film;
  if (!['tv', 'movie'].includes(type) || !Number.isSafeInteger(id) || id < 1) { unlinked++; continue; }
  const media = JSON.parse(film.tmdbMedia || 'null');
  const season = type === 'tv' && media?.id === id && media.type === type ? media.season : null;
  const base = '/' + type + '/' + id;
  const numbered = Number.isInteger(season) && season > 0 && season <= 9999;
  const route = numbered ? base + '/season/' + season : base;
  routes.set(route, numbered ? season : null);
  // The legacy PocketBase importer encoded an unspecified season as zero.
  if (season === 0) aliases.set(base + '/season/0', base);
}

const index = await readIndex(root);
const before = JSON.stringify(index);
const now = Date.now();
const failed = [];
let downloaded = 0;
async function pool(items, concurrency, action) {
  const it = items[Symbol.iterator]();
  await Promise.all(Array.from({ length: concurrency }, async () => {
    for (const item of it) {
      for (let attempt = 0; attempt < 3; attempt++) {
        try { await action(item); break; } catch (err) {
          if (attempt === 2) failed.push([item, err.code || err.name]);
          else await wait(1500 * (attempt + 1));
        }
      }
      await wait(130);
    }
  }));
}

await pool([...routes.keys()].filter(route => {
  const last = index.routes[route];
  const ttl = last?.gallery.stills.length && last?.gallery.credits.length ? 7 * 86400000 : 6 * 3600000;
  return !last || now - last.fetched >= ttl;
}), 3, async route => {
  const season = routes.get(route);
  const item = await proxyToTmdb(route, {
    append_to_response: season === null ? 'credits,images' : 'credits',
    include_image_language: 'null,zh,en',
  });
  if (!item.id || !item.credits || !(season === null ? item.images : item.episodes)) throw new Error('Incomplete media');
  const gallery = normalizeMedia(item, season, false);
  if (season === null && !gallery.stills.length) {
    const images = await proxyToTmdb(route + '/images', { include_image_language: 'null,zh,en,ko,ja,fr,es,de' });
    gallery.stills = normalizeMedia({ images }, null, false).stills;
  }
  const old = index.routes[route]?.gallery;
  if (!gallery.stills.length && old?.stills.length) gallery.stills = old.stills;
  if (!gallery.credits.length && old?.credits.length) gallery.credits = old.credits;
  index.routes[route] = { fetched: now, gallery };
});
for (const [legacy, route] of aliases) {
  if (index.routes[route]) index.routes[legacy] = index.routes[route];
}
const sources = new Map();
let credits = 0, portraits = 0, stills = 0;
const noStills = [];
for (const route of routes.keys()) {
  const gallery = index.routes[route]?.gallery;
  if (!gallery) continue;
  if (!gallery.stills.length) noStills.push(route);
  for (const person of gallery.credits) {
    credits++;
    if (!person.profile) continue;
    portraits++;
    if (!sources.has(person.profile)) sources.set(person.profile, 'w185');
  }
  for (const source of gallery.stills) {
    stills++;
    sources.set(source, 'original');
  }
}

const pending = [];
for (const [source, width] of sources) {
  const asset = index.assets[source];
  if (asset && (asset.width === width || asset.width === 'original')) {
    const file = objectPath(root, asset.hash);
    if ((await fs.stat(file).catch(() => null))?.size === asset.size &&
        (!process.argv.includes('--verify') || digest(await fs.readFile(file)) === asset.hash)) continue;
  }
  pending.push(source);
}
const existing = new Map();
if (pending.length) {
  for (const film of films) {
    const names = [...(JSON.parse(film.tmdbProfiles || '[]') || []), film.tmdbBackdrop];
    for (const name of names) {
      if (!name || !/^[a-z0-9_.-]+$/i.test(name) || name.startsWith('.')) continue;
      const file = path.join(pb, 'storage', collection, film.id, name);
      const bytes = await fs.readFile(file).catch(() => null);
      if (bytes) existing.set(digest(bytes), file);
    }
  }
}
await pool(pending, 4, async source => {
  const width = sources.get(source);
  if (!/^\/[a-z0-9_-]+\.(jpg|png|webp)$/i.test(source)) throw new Error('Bad media path');
  const res = await fetch('https://image.tmdb.org/t/p/' + width + source,
    { redirect: 'error', signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw Object.assign(new Error('Image request failed'), { code: res.status });
  const chunks = [];
  let size = 0;
  for await (const chunk of res.body) {
    size += chunk.length;
    if (size > 10 * 1024 * 1024) throw new Error('Oversized image');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  const image = sharp(bytes, { limitInputPixels: 64000000 });
  const meta = await image.metadata();
  if (!['jpeg', 'webp', 'png'].includes(meta.format)) throw new Error('Invalid format');
  await image.resize(16).toBuffer();
  const hash = await saveObject(root, bytes, existing.get(digest(bytes)));
  index.assets[source] = { width, hash, size, type: 'image/' + meta.format };
  downloaded++;
  if (downloaded % 100 === 0) console.log('Saved', downloaded, '/', pending.length);
});
if (JSON.stringify(index) !== before) await publishIndex(root, index);
const unique = new Map(Object.values(index.assets).map(x => [x.hash, x.size]));
console.log(JSON.stringify({ films: films.length, unlinked, routes: routes.size, aliases: aliases.size,
  credits, portraits, stills, noStills, sources: sources.size, downloaded,
  objects: unique.size, bytes: [...unique.values()].reduce((a,b) => a+b, 0),
  missing: [...sources.keys()].filter(k => !index.assets[k]).length, failed: failed.length,
  errors: failed.slice(0, 6) }));
if (failed.length) process.exitCode = 1;
