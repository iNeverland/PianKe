import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { archiveDir, mediaArchive, objectPath, publishIndex, readIndex, saveObject } from '../server/media-archive.mjs';

const sharp = createRequire(new URL('../server/package.json', import.meta.url))('sharp');

test('persistent galleries share immutable objects, support cold offline previews and isolate seasons', async t => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'pianke-archive-'));
  t.after(() => fs.rm(temp, { force: true, recursive: true }));
  const root = archiveDir(temp);
  const bytes = await sharp({ create: { width: 1600, height: 900, channels: 3, background: '#537482' } }).jpeg().toBuffer();
  const existing = path.join(temp, 'profile.jpg');
  await fs.writeFile(existing, bytes);
  const hash = await saveObject(root, bytes, existing);
  assert.equal(hash, await saveObject(root, bytes));
  assert.equal((await fs.stat(existing)).ino, (await fs.stat(objectPath(root, hash))).ino);
  await fs.unlink(existing);
  const index = await readIndex(root);
  index.assets['/a.jpg'] = { hash, type: 'image/jpeg', width: 'original', size: bytes.length };
  index.assets['/b.jpg'] = index.assets['/a.jpg'];
  index.routes['/tv/42/season/1'] = { gallery: { credits: [], stills: ['/a.jpg'] } };
  await publishIndex(root, index);
  const reader = mediaArchive(temp);
  const [gallery, original, preview] = await Promise.all([
    reader.gallery('/tv/42/season/1'), reader.image('/a.jpg', 'original'), reader.image('/b.jpg', 'w780')
  ]);
  assert.deepEqual(gallery.stills, ['/a.jpg']);
  assert.deepEqual(original.buffer, bytes);
  assert.equal((await sharp(preview.buffer).metadata()).width, 780);
  assert.equal(await reader.gallery('/tv/42/season/2'), undefined);
  assert.equal(await reader.image('/../a.jpg', 'w780'), undefined);
  assert.throws(() => objectPath(root, '../'));
  await fs.writeFile(objectPath(root, hash), Buffer.alloc(bytes.length));
  assert.equal(await reader.image('/a.jpg', 'original'), undefined);
  await saveObject(root, bytes);
  assert.deepEqual((await reader.image('/a.jpg', 'original')).buffer, bytes);
});
