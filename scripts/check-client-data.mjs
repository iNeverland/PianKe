import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const moduleUrl = (code) => `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;

async function sourceModule(filename, imports = {}) {
  const source = await readFile(new URL(`../${filename}`, import.meta.url), 'utf8');
  let { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  for (const [specifier, target] of Object.entries(imports)) {
    outputText = outputText.replaceAll(`from '${specifier}'`, `from '${target}'`);
    outputText = outputText.replaceAll(`from "${specifier}"`, `from "${target}"`);
  }
  return moduleUrl(outputText);
}

const cache = moduleUrl(`
  export const getOfflineSnapshot = async () => globalThis.piankeFixtureSnapshot ?? null;
  export const getOfflineMedia = async () => null;
  export const saveOfflineSnapshot = async () => {};
  export const saveOfflineMedia = async () => {};
  export const requestPersistentOfflineStorage = async () => {};
`);
const pbUrl = await sourceModule('src/lib/pocketbase.ts', { pocketbase: import.meta.resolve('pocketbase'), './offlineCache': cache });
const { pocketbase, getCloudSession, assertCloudSession } = await import(pbUrl);
const helpers = {
  './segmentGroups': await sourceModule('src/lib/segmentGroups.ts'),
  '@shared/utils/date': await sourceModule('shared/utils/date.ts'),
};
const imageUrl = await sourceModule('src/lib/imageUpload.ts');
const diaryUrl = await sourceModule('src/lib/diary.ts', helpers);
const excelUrl = await sourceModule('src/lib/exportExcel.ts', { ...helpers, './diary': diaryUrl });
const apiUrl = await sourceModule('src/lib/cloudApi.ts', {
  ...helpers,
  './pocketbase': pbUrl,
  './offlineCache': cache,
  './diary': diaryUrl,
  './dashboard': await sourceModule('src/lib/dashboard.ts'),
  './exportExcel': excelUrl,
  './imageUpload': imageUrl,
});
const authToken = `a.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 600 })).toString('base64url')}.a`;
const loginFixture = (id) => pocketbase.authStore.save(authToken, { id, collectionName: 'users' });

test('session changes discard queued responses and preserve the new session', async () => {
  loginFixture('previous');
  const oldSession = getCloudSession();
  let acknowledge;
  let begin;
  const started = new Promise((resolve) => { begin = resolve; });
  const pending = pocketbase.send('/fixture', {
    fetch: () => new Promise((resolve) => { acknowledge = resolve; begin(); }),
  });
  await started;
  pocketbase.authStore.clear();
  loginFixture('next');
  acknowledge(Response.json({ fixture: 'previous response' }));
  await assert.rejects(pending);
  assert.throws(() => assertCloudSession(oldSession), /登录状态已变更/);
  assert.equal(getCloudSession().ownerId, 'next');
});

test('ratings count repeat views separately from distinct films and exclude unrated entries', async () => {
  const { buildDashboard } = await import(await sourceModule('src/lib/dashboard.ts'));
  const movie = id => ({ id, mediaType: '电影', status: '已看完', genre: [], country: '', runtime: 90 });
  const record = rating => ({ watchDate: '2026-12-03', rating });
  const data = buildDashboard([movie('a'), movie('b')], new Map(), new Map([
    ['a', [record(8), record(10)]],
    ['b', [record(0)]],
  ]));
  assert.equal(data.overview.ratedMovies, 1);
  assert.equal(data.overview.ratedCount, 2);
  assert.equal(data.overview.avgPersonalRating, 9);
  assert.equal(data.overview.totalHours, 3);
  assert.equal(data.diaryRatingDist.reduce((sum, entry) => sum + entry.count, 0), 2);
});

test('an online refresh updates cached statistics and counts a manual watch', async () => {
  loginFixture('stats');
  const now = new Date();
  const watchDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
  const snapshot = {
    movies: [{ id: 'film', title: '测试影片', mediaType: '电影', status: '在看' }],
    diary_entries: [],
    watch_records: [{ id: 'watch', movie: 'film', watchDate, watchTime: '20:00:00', review: '手动记录', rating: 8 }],
    screenshots: [],
  };
  globalThis.piankeFixtureSnapshot = { movies: [], diaries: [], watchRecords: [], screenshots: [] };
  const fetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const collection = new URL(input).pathname.split('/')[3];
    const items = snapshot[collection];
    assert.ok(items, `Unexpected collection ${collection}`);
    return Response.json({ items, page: 1, perPage: 500, totalItems: items.length, totalPages: 1 });
  };
  try {
    const { cloudApi } = await import(apiUrl);
    const cached = await cloudApi.stats.dashboard();
    assert.equal(cached.overview.totalMovies, 0);
    const fresh = await cloudApi.stats.dashboard(true);
    assert.equal(fresh.overview.totalMovies, 1);
    assert.equal(fresh.monthlyTrend.at(-1).count, 1);
    const [movie] = await cloudApi.library.getSummary();
    assert.equal(movie.latestWatchDate, `${watchDate}T20:00:00`);
  } finally {
    globalThis.fetch = fetch;
    delete globalThis.piankeFixtureSnapshot;
    pocketbase.authStore.clear();
  }
});

test('concurrent reads share requests without mixing movies, diaries and watch records', async () => {
  loginFixture('concurrent');
  const { cloudApi } = await import(apiUrl);
  const calls = [];
  const fetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const collection = new URL(input).pathname.split('/')[3];
    calls.push(collection);
    if (collection === 'movies') return Response.json({ id: 'film', title: '样片' });
    const items = [{ id: collection, movie: 'film', watchDate: '2026-12-12', rating: 8 }];
    return Response.json({ items, page: 1, perPage: 500, totalItems: 1, totalPages: 1 });
  };
  try {
    const read = () => Promise.all([
      cloudApi.movie.getById('film'), cloudApi.movie.getPosterUrl('film'),
      cloudApi.diary.getByMovie('film'), cloudApi.watchRecord.getByMovie('film'),
    ]);
    const [first, second] = await Promise.all([read(), read()]);
    assert.deepEqual(first, second);
    assert.equal(first[0].title, '样片');
    assert.equal(first[1], null);
    assert.equal(first[2][0].id, 'diary_entries');
    assert.equal(first[3][0].id, 'watch_records');
    assert.deepEqual(calls.sort(), ['diary_entries', 'movies', 'watch_records']);
  } finally {
    globalThis.fetch = fetch;
    pocketbase.authStore.clear();
  }
});

test('timeline merges within four hours per movie and keeps the latest entry first', async () => {
  const { buildDiaryTimeline } = await import(diaryUrl);
  const movie = (id, status = '已看完') => ({ id, title: id, status, mediaType: '电影' });
  const entry = (id, watchTime) => ({ id, watchDate: '2026-12-12', watchTime, kind: 'status' });
  const timeline = buildDiaryTimeline([movie('A'), movie('B'), movie('C', '想看')], new Map([
    ['A', [entry('last', '17:00:01'), entry('first', '09:00:00'), entry('middle', '13:00:00')]],
    ['B', [entry('other', '14:00:00')]],
    ['C', [entry('hidden', '16:00:00')]],
  ]));
  const [day] = timeline[0].days;
  assert.equal(day.weekday, '周六');
  assert.deepEqual(day.items.map(item => item.id), ['last', 'other', 'middle']);
});

test('diary title search keeps all matching days, isolates a film and combines with dates', async () => {
  const { buildDiaryTimeline, findDiaryMovies, filterDiaryTimeline } = await import(diaryUrl);
  const movie = (id, title, releaseDate) => ({ id, title, releaseDate, status: '已看完', mediaType: '电影' });
  const entry = (id, watchDate) => ({ id, watchDate, watchTime: '18:00', kind: 'status' });
  const timeline = buildDiaryTimeline([
    movie('original', '沙丘 Dune', '1984-12-14'),
    movie('remake', '沙丘 Dune', '2021-10-22'),
    movie('other', '降临', '2016-11-11'),
  ], new Map([
    ['original', [entry('first', '2025-11-01'), entry('again', '2026-01-20')]],
    ['remake', [entry('new', '2026-01-20')]],
    ['other', [entry('unrelated', '2026-01-20'), entry('otherDay', '2025-12-10')]],
  ]));
  const search = (query, id = '', from = '', to = '') =>
    filterDiaryTimeline(timeline, findDiaryMovies(timeline, query), id, from, to);
  const ids = months => months.flatMap(m => m.days.flatMap(d => d.items.map(i => i.id)));
  assert.equal(findDiaryMovies(timeline, '沙丘').get('original'), '沙丘 Dune（1984）');
  assert.deepEqual(ids(search('  dUn  ')), ['again', 'new', 'first']);
  const single = search('丘', 'original');
  assert.deepEqual(single.map(m => m.month), ['2026-01', '2025-11']);
  assert.deepEqual(ids(single), ['again', 'first']);
  assert.deepEqual(ids(search('沙丘', 'original', '2026-01-20', '2026-01-01')), ['again']);
  assert.deepEqual(ids(search('沙丘', '', '', '2025-11-01')), ['first']);
  assert.deepEqual(ids(search('', '', '2026-01-20')), ['again', 'new', 'unrelated']);
  assert.deepEqual(search('不存在'), []);
  assert.equal(search('   '), timeline);
  assert.equal(ids(timeline).length, 5);
});

test('Excel export preserves the three sheets, diary rows and screenshot counts', async (t) => {
  const { exportExcel } = await import(excelUrl);
  const xlsx = await import('xlsx');
  let blob;
  t.mock.method(URL, 'createObjectURL', (value) => { blob = value; return 'blob:test'; });
  t.mock.method(globalThis, 'setTimeout', () => {});
  globalThis.document = {
    createElement: () => ({ style: {}, click() {}, remove() {} }),
    body: { appendChild() {} },
  };
  try {
    const movie = { id: 'A', title: '样片', mediaType: '电影', cast: [], genre: [], tags: [] };
    const row = { watchDate: '2026-12-12', rating: 8, review: '短评' };
    const result = exportExcel([movie], new Map([['A', [row, row]]]), new Map([['A', [row]]]), new Map([['A', [{}]]]), xlsx);
    assert.deepEqual([result.movieCount, result.diaryCount, result.watchRecordCount], [1, 2, 1]);
    const workbook = xlsx.read(await blob.arrayBuffer(), { type: 'array' });
    assert.deepEqual(workbook.SheetNames, ['影视清单', '观影日记', '追剧记录']);
    assert.equal(workbook.Sheets['观影日记'].H3.v, 1);
    assert.equal(workbook.Sheets['追剧记录'].F2.v, '短评');
  } finally {
    delete globalThis.document;
  }
});

test('desktop platform exposes preload functions and falls back in browser preview', async () => {
  const web = await sourceModule('src/platform/web.ts');
  const platformUrl = await sourceModule('src/platform/index.ts', { './web': web });
  const calls = [];
  const electron = {
    contextBridge: { exposeInMainWorld: (name, value) => { globalThis.window[name] = value; } },
    ipcRenderer: { invoke: (...args) => calls.push(args) },
  };
  globalThis.window = {};
  globalThis.__APP_VERSION__ = 'test';
  try {
    const { platform: preview } = await import(platformUrl + '#preview');
    assert.equal(preview.name, 'web');
    assert.equal((await preview.updater.check()).status, 'disabled');
    runInNewContext(await readFile(new URL('../electron/preload/main.cjs', import.meta.url), 'utf8'), {
      require: () => electron, process: { platform: 'win32' },
    });
    const { platform } = await import(platformUrl + '#desktop');
    assert.equal(platform.name, 'electron');
    assert.equal(platform.platform, 'win32');
    await platform.window.minimize();
    await platform.tmdb.search('样片');
    await platform.updater.check('manual');
    assert.deepEqual(calls, [['window:minimize'], ['tmdb:search', '样片'], ['update:check', 'manual']]);
  } finally {
    delete globalThis.window;
    delete globalThis.__APP_VERSION__;
  }
});

test('screenshot preparation preserves small files and uploads resized JPEGs without a base64 round trip', async () => {
  const { prepareScreenshot } = await import(imageUrl);
  const file = new File(['original'], 'frame.png', { type: 'image/png' });
  const original = await prepareScreenshot('data:image/png;base64,AQ==');
  assert.equal(original.type, 'image/png');
  assert.deepEqual(new Uint8Array(await original.arrayBuffer()), Uint8Array.of(1));
  assert.equal(await prepareScreenshot(file), file);

  globalThis.Image = class {
    naturalWidth = 3840;
    naturalHeight = 2160;
    set src(_) { this.onload(); }
  };
  const canvas = {
    getContext: () => ({ drawImage() {} }),
    toBlob: (done, type) => done(new Blob(['jpg'], { type })),
  };
  globalThis.document = { createElement: () => canvas };
  try {
    for (const source of [file, 'data:image/png;base64,AQ==']) {
      const resized = await prepareScreenshot(source);
      assert.deepEqual([canvas.width, canvas.height], [1920, 1080]);
      assert.equal(resized.type, 'image/jpeg');
      assert.equal(await resized.text(), 'jpg');
    }
    const smaller = new File(['x'], 'small.png', { type: 'image/png' });
    assert.equal(await prepareScreenshot(smaller), smaller);
  } finally {
    delete globalThis.Image;
    delete globalThis.document;
  }
});

test('screenshot retry keeps the crop until the renderer confirms the upload', async (t) => {
  t.mock.method(console, 'error', () => {});
  const stub = { handlers: new Map(), closed: 0, copied: 0, notifications: [], sent: [] };
  globalThis.piankeScreenshotFixture = stub;
  const handler = await sourceModule('electron/modules/screenshot/handler.ts', {
    electron: moduleUrl(`
      const state = globalThis.piankeScreenshotFixture;
      export const ipcMain = { handle: (name, handler) => state.handlers.set(name, handler) };
      export const clipboard = { write: async () => { state.copied++; } };
      export class ClipboardItem {}
      export const nativeImage = { createFromDataURL: () => ({ isEmpty: () => false, toPNG: () => new Uint8Array([1]) }) };
      export const desktopCapturer = {}, globalShortcut = {}, screen = {};
    `),
    'node:crypto': 'node:crypto',
    './cropWindow.js': moduleUrl(`
      const state = globalThis.piankeScreenshotFixture;
      export const closeCropWindow = () => { state.closed++; };
      export const getCropMovieId = () => 'movie';
      export const getCropData = () => null, getCropMovies = () => [], getCropWindowWebContents = () => null, startCropWindow = () => {};
    `),
    './moviePickerWindow.js': moduleUrl('export const closeMoviePickerWindow = () => {}, getMoviePickerWebContents = () => null, showMoviePickerWindow = () => {};'),
    './toast.js': moduleUrl('export const showScreenToast = (message) => globalThis.piankeScreenshotFixture.notifications.push(message);'),
    '../../utils/senderGuard.js': moduleUrl('export const assertTrustedSender = () => {};'),
  });
  try {
    const { registerScreenshotHandlers } = await import(handler);
    registerScreenshotHandlers('', () => ({
      isDestroyed: () => false,
      webContents: { isDestroyed: () => false, send: (...args) => stub.sent.push(args) },
    }));
    const invoke = (name, ...args) => stub.handlers.get(name)({}, ...args);
    const input = 'data:image/png;base64,AQ==';
    const failed = invoke('crop:save', input);
    assert.equal(stub.notifications.length, 0);
    assert.equal(stub.closed, 0);
    invoke('screenshot:upload-result', stub.sent[0][1], '测试上传失败');
    assert.equal(await failed, false);
    assert.equal(stub.closed, 0);
    assert.equal(stub.copied, 0);

    const retried = invoke('crop:save', input);
    assert.equal(stub.sent[0][4], stub.sent[1][4]);
    invoke('screenshot:upload-result', stub.sent[1][1]);
    assert.equal(await retried, true);
    assert.equal(stub.closed, 1);
    assert.equal(stub.copied, 1);
    assert.match(stub.notifications.at(-1), /截图已保存/);
  } finally {
    delete globalThis.piankeScreenshotFixture;
  }
});
