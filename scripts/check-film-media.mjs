import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

test('authenticated galleries use one TMDB call, isolate seasons and cap media', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pianke-media-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  Object.assign(process.env, {
    STATE_DIRECTORY: dir, PIANKE_TICKET_FILE: path.join(dir, 'unused'),
    APP_TOKEN: 'fixture-only', APP_TOKEN_PREVIOUS: '', LEGACY_TOKEN_DATA_ACCESS: 'true',
    TMDB_TOKEN: 'fixture-only', PORT: '0',
  });
  let handle;
  t.mock.method(http, 'createServer', fn => { handle = fn; return { listen() {} }; });
  const calls = [];
  const video = { site: 'YouTube', type: 'Trailer', official: true, key: 'abcdefghijk', iso_639_1: 'en' };
  t.mock.method(globalThis, 'fetch', async url => {
    calls.push(new URL(url));
    return Response.json({
      id: 42, title: 'Film',
      credits: { cast: [{ name: 'A', profile_path: '/p.jpg' }, { name: 'B', profile_path: '/../bad.jpg' }] },
      images: { backdrops: ['/bad', '/1.jpg', ...Array.from({length: 15}, (_, i) => '/' + i + '.jpg')]
        .map(file_path => ({ file_path, width: 1920, height: 1080 })) },
      episodes: [{ still_path: '/episode.jpg' }, { still_path: null }],
      videos: { results: [video, { ...video, iso_639_1: 'zh', key: '12345678901' },
        { ...video, type: 'Teaser' }, { ...video, official: false }] }
    });
  });
  await import('../server/index.mjs');
  const get = async (url, token = 'fixture-only', expected = 200) => {
    let result;
    await handle({ url, method: 'GET', headers: { 'x-app-token': token }, socket: {} }, {
      writeHead(status) { assert.equal(status, expected); },
      end(text) { result = JSON.parse(text); }
    });
    return result;
  };
  await get('/api/media/movie/42', '', 401);
  await get('/api/media/movie/42?season=2', undefined, 400);
  await get('/api/media/tv/42?season=-1', undefined, 400);
  const gallery = await get('/api/media/movie/42');
  assert.deepEqual(gallery.videos.map(v => v.key), ['12345678901']);
  assert.deepEqual(gallery.credits.map(p => p.profile), ['/p.jpg', '']);
  assert.equal(gallery.stills.length, 10);
  assert.equal(new Set(gallery.stills).size, 10);
  assert.ok(gallery.stills.every(p => p.endsWith('.jpg')));
  await get('/api/media/movie/42');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].searchParams.get('append_to_response'), 'credits,images,videos');
  assert.deepEqual((await get('/api/media/tv/42?season=2')).stills, ['/episode.jpg']);
  assert.equal(calls[1].pathname, '/3/tv/42/season/2');
  assert.equal((await get('/api/media/tv/42')).stills.length, 10);
  assert.deepEqual((await get('/api/details/movie/42')).result.credits, gallery.credits);
  const stillsOnly = await get('/api/media/movie/42?videos=0');
  assert.deepEqual(stillsOnly, { credits: gallery.credits, stills: gallery.stills });
  assert.equal(calls.at(-1).searchParams.get('append_to_response'), 'credits,images');
  assert.equal(calls.at(-1).searchParams.has('include_video_language'), false);
  const season = await get('/api/media/tv/42?videos=0&season=2');
  assert.deepEqual(season.stills, ['/episode.jpg']);
  assert.ok(!('videos' in season));
  assert.equal(calls.at(-1).searchParams.get('append_to_response'), 'credits');
  assert.deepEqual(await get('/api/media/movie/42'), gallery);
});
