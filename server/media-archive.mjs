import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import { mediaPath } from './media.mjs';

export const digest = data => createHash('sha256').update(data).digest('hex');
export const archiveDir = state => path.join(state, 'film-media-v1');
export const objectPath = (root, hash) => {
  if (!/^[0-9a-f]{64}$/.test(hash)) throw new Error('Invalid media object');
  return path.join(root, 'objects', hash.slice(0, 2), hash);
};

export async function readIndex(root) {
  try {
    const index = JSON.parse(await fs.readFile(path.join(root, 'index.json'), 'utf8'));
    if (index.version !== 1 || !index.assets || !index.routes) throw new Error('Invalid archive');
    return index;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return { version: 1, routes: {}, assets: {} };
  }
}

export async function publishIndex(root, index) {
  await fs.mkdir(root, { recursive: true, mode: 0o700 });
  const temp = path.join(root, randomUUID() + '.tmp');
  try {
    await fs.writeFile(temp, JSON.stringify(index), { mode: 0o600, flush: true });
    await fs.rename(temp, path.join(root, 'index.json'));
  } finally { await fs.rm(temp, { force: true }); }
}

// The optional source is an immutable PocketBase TMDB file with identical bytes.
// Link it into the archive so deleting a movie never breaks another movie.
export async function saveObject(root, bytes, existing) {
  const hash = digest(bytes);
  const target = objectPath(root, hash);
  await fs.mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
  if ((await fs.stat(target).catch(() => null))?.size === bytes.length &&
      digest(await fs.readFile(target)) === hash) return hash;
  const tmp = target + '.' + randomUUID();
  try {
    if (existing) {
      try {
        await fs.link(existing, tmp);
        if (digest(await fs.readFile(tmp)) !== hash) await fs.unlink(tmp);
      } catch (e) { if (!['EXDEV', 'EPERM', 'ENOENT'].includes(e.code)) throw e; }
    }
    if (!(await fs.stat(tmp).catch(() => null))) await fs.writeFile(tmp, bytes, { flag: 'wx', mode: 0o600 });
    await fs.rename(tmp, target);
  } finally { await fs.rm(tmp, { force: true }); }
  return hash;
}

// Read-only in the HTTP process. Arbitrary client requests cannot fill the archive.
export function mediaArchive(state) {
  const root = archiveDir(state);
  let current, last, loading, next = 0;
  async function index() {
    if (loading) return loading;
    if (Date.now() < next) return current;
    loading = reload().finally(() => { loading = null; next = Date.now() + 2000; });
    return loading;
  }
  async function reload() {
    try {
      const stat = await fs.stat(path.join(root, 'index.json'));
      const key = [stat.ino, stat.mtimeMs, stat.size].join(':');
      if (key !== last) {
        current = await readIndex(root);
        last = key;
      }
    } catch (e) { if (e.code !== 'ENOENT') console.warn('Media index unavailable', e.code); }
    return current;
  }
  const pending = new Map();
  return {
    async gallery(route) {
      const record = (await index())?.routes[route];
      return record?.gallery;
    },
    async image(source, width) {
      if (!mediaPath(source)) return;
      const asset = (await index())?.assets[source];
      if (!asset || (asset.width !== width && asset.width !== 'original')) return;
      const key = asset.hash + ':' + width;
      if (pending.has(key)) return pending.get(key);
      const task = (async () => {
        const buffer = await fs.readFile(objectPath(root, asset.hash));
        if (buffer.length !== asset.size || digest(buffer) !== asset.hash) throw new Error('Damaged object');
        if (width === asset.width) return { buffer, type: asset.type };
        const { default: sharp } = await import('sharp');
        const preview = await sharp(buffer, { limitInputPixels: 64000000 })
          .resize({ width: Number(width.slice(1)), withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer();
        return { buffer: preview, type: 'image/jpeg' };
      })().catch(() => undefined).finally(() => pending.delete(key));
      pending.set(key, task);
      return task;
    }
  };
}
