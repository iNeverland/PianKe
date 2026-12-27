import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import PocketBase from 'pocketbase';

const executable = process.argv[2];
if (!executable) throw new Error('Usage: node scripts/check-pocketbase.mjs <pocketbase executable>');

const tempRoot = await realpath(tmpdir());
const profile = await mkdtemp(path.join(tempRoot, 'pianke-pocketbase-check-'));
const project = fileURLToPath(new URL('../', import.meta.url));
const config = [
  `--dir=${path.join(profile, 'data')}`,
  `--migrationsDir=${path.join(project, 'server/pocketbase/pb_migrations')}`,
  `--hooksDir=${path.join(project, 'server/pocketbase/pb_hooks')}`,
];
const adminEmail = 'integration-admin@pianke.test';
const userEmail = 'integration-user@pianke.test';
const password = randomBytes(20).toString('base64url');
const changedPassword = randomBytes(20).toString('base64url');
const code = '381057';
let server;
let serverExit;
let serverOutput = '';

async function availablePort() {
  const listener = createServer();
  await new Promise((resolve, reject) => {
    listener.once('error', reject);
    listener.listen(0, '127.0.0.1', resolve);
  });
  const { port } = listener.address();
  await new Promise((resolve, reject) => listener.close((error) => error ? reject(error) : resolve()));
  return port;
}

try {
  const setup = spawnSync(executable, ['superuser', 'create', adminEmail, password, ...config], { encoding: 'utf8' });
  if (setup.error) throw setup.error;
  if (setup.status !== 0 || /(^|\n)Error:/i.test(setup.stdout + setup.stderr)) throw new Error(setup.stdout + setup.stderr);

  const port = await availablePort();
  const origin = `http://127.0.0.1:${port}`;
  server = spawn(executable, ['serve', `--http=127.0.0.1:${port}`, ...config], { stdio: ['ignore', 'pipe', 'pipe'] });
  serverExit = new Promise((resolve) => {
    server.once('close', resolve);
    server.once('error', (error) => { serverOutput += String(error); resolve(); });
  });
  const collect = (chunk) => { serverOutput = (serverOutput + String(chunk)).slice(-24_000); };
  server.stdout.on('data', collect);
  server.stderr.on('data', collect);

  let ready = false;
  for (let attempt = 0; attempt < 100 && server.exitCode === null; attempt++) {
    const status = await fetch(`${origin}/api/health`, { signal: AbortSignal.timeout(250) }).catch(() => null);
    if (status?.ok) { ready = true; break; }
    await delay(100);
  }
  assert.ok(ready, 'PocketBase health check after fresh migrations');

  const admin = new PocketBase(origin);
  await admin.collection('_superusers').authWithPassword(adminEmail, password);
  const movies = await admin.collections.getOne('movies');
  assert.ok(movies.fields.some((field) => field.name === 'created' && field.onCreate));
  assert.ok(movies.indexes.some((index) => index.includes('idx_movies_owner_created')));

  // 提供合成验证码来覆盖正常注册路径，避免测试依赖 SMTP 或发送邮件。
  const codes = admin.collection('email_verification_codes');
  const seedCode = (purpose) => codes.create({
    email: userEmail, purpose, attempts: 1,
    codeHash: createHash('sha256').update(code).digest('hex'),
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
  });
  const verification = await seedCode('register');
  const app = new PocketBase(origin);
  await app.send('/api/pianke/auth/register', { method: 'POST', body: { email: userEmail, password, code } });
  assert.equal((await codes.getOne(verification.id)).consumed, true);
  const { record: user } = await app.collection('users').authWithPassword(userEmail, password);
  const changeCode = await seedCode('change_password');
  await app.send('/api/pianke/auth/change-password', { method: 'POST', body: { currentPassword: password, password: changedPassword, code } });
  assert.equal((await codes.getOne(changeCode.id)).consumed, true);
  app.authStore.clear();
  await app.collection('users').authWithPassword(userEmail, changedPassword);
  app.authStore.clear();
  const reset = (email) => app.send('/api/pianke/auth/reset-password', { method: 'POST', body: { email, password, code } });
  const invalidCode = (error) => error.status === 400 && error.response.message === '验证码错误或已失效';
  await assert.rejects(reset('unused@pianke.test'), invalidCode);
  await assert.rejects(reset(userEmail), invalidCode);
  const resetCode = await seedCode('reset_password');
  await reset(userEmail);
  assert.equal((await codes.getOne(resetCode.id)).consumed, true);
  await assert.rejects(reset(userEmail), invalidCode);
  await app.collection('users').authWithPassword(userEmail, password);
  const film = await app.collection('movies').create({ owner: user.id, title: '测试影片', mediaType: '剧集', status: '在看', progress: { episode: 1, totalEpisodes: 4 } });
  assert.ok(film.created);
  const date = '2026-12-12';
  const finish = (rating) => app.send(`/api/pianke/movies/${film.id}/finish`, {
    method: 'POST', body: { saveRecord: true, recordId: 'watchrecord0001', watchDate: date, activityDate: date, activityTime: '20:10:20', rating, review: '只写短评' },
  });
  await assert.rejects(app.send(`/api/pianke/movies/${film.id}/finish`, {
    method: 'POST', body: { expected: 'outdated', activityDate: date, activityTime: '19:00:00' },
  }), error => error.status === 409);
  await assert.rejects(finish(11));
  assert.equal((await app.collection('movies').getOne(film.id)).status, '在看');
  assert.equal((await app.collection('diary_entries').getList(1, 1)).totalItems, 0);
  const completed = await finish(0);
  assert.equal(completed.movie.status, '已看完');
  assert.equal(completed.movie.progress.episode, 4);
  assert.equal(completed.diary.kind, 'status');
  assert.equal(completed.watch.rating, 0);
  assert.equal((await app.collection('watch_records').getOne(completed.watch.id)).review, '只写短评');
  assert.equal((await finish(0)).watch.id, completed.watch.id);
  assert.equal((await app.collection('watch_records').getList(1, 1)).totalItems, 1);
  // 即使两次操作只相隔几分钟，也不能把上月的看完记录挪到下月。
  const finishOn = async (activityDate, activityTime) => {
    await app.collection('movies').update(film.id, { status: '在看' });
    return app.send(`/api/pianke/movies/${film.id}/finish`, {
      method: 'POST', body: { saveRecord: false, activityDate, activityTime },
    });
  };
  const december = await finishOn('2026-12-31', '23:55:00');
  const january = await finishOn('2027-01-01', '00:05:00');
  assert.notEqual(december.diary.id, january.diary.id);
  assert.equal((await app.collection('diary_entries').getOne(december.diary.id)).watchDate, '2026-12-31');
  assert.equal((await finishOn('2027-01-01', '00:10:00')).diary.id, january.diary.id);
  const mobileId = 'androidmovie001';
  const save = (payload, file) => {
    const data = new FormData();
    data.set('payload', JSON.stringify(payload));
    if (file) data.set('poster', file, 'poster.png');
    return app.send(`/api/pianke/movies/${mobileId}/save`, {
      method: 'POST', body: file ? data : { payload: JSON.stringify(payload) },
    });
  };
  const poster = new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64')], { type: 'image/png' });
  const first = await save({ create: true, uploads: ['poster'], fields: {
    title: '移动端事务', mediaType: '剧集', status: '想看', owner: 'ignored', genre: ['剧情'],
  } }, poster);
  const savedMovie = () => app.collection('movies').getOne(mobileId);
  const initial = await savedMovie();
  const other = new PocketBase(origin);
  const otherEmail = 'integration-other@pianke.test';
  await admin.collection('users').create({ email: otherEmail, password, passwordConfirm: password, verified: true });
  await other.collection('users').authWithPassword(otherEmail, password);
  await assert.rejects(other.send(`/api/pianke/movies/${mobileId}/save`, {
    method: 'POST', body: { payload: JSON.stringify({ create: false, expected: first.updated, fields: { title: 'unrelated' } }) },
  }), error => error.status === 409);
  assert.equal((await savedMovie()).title, '移动端事务');
  assert.equal(initial.owner, user.id);
  assert.ok(initial.poster);
  assert.deepEqual(initial.genre, ['剧情']);
  assert.equal(initial.updated, first.updated);
  const update = {
    expected: first.updated, create: false,
    fields: { progress: { episode: 1, totalEpisodes: 3 }, status: '在看' },
    diary: { id: 'androiddiary001', create: true, kind: 'progress', review: '第 1 集', watchDate: date, watchTime: '19:00:00' },
  };
  await assert.rejects(save({ ...update, diary: { ...update.diary, watchDate: '' } }));
  assert.equal((await savedMovie()).status, '想看');
  const committed = await save(update);
  assert.equal((await savedMovie()).progress.episode, 1);
  assert.equal((await save(update)).replayed, true);
  await assert.rejects(save({ ...update, diary: { ...update.diary, review: '过期' } }), error => error.status === 409);
  const merged = await save({ ...update, expected: committed.updated,
    fields: { progress: { episode: 2, totalEpisodes: 3 } },
    diary: { ...update.diary, create: false, review: '第 2 集' },
  });
  const log = await app.collection('diary_entries').getOne(update.diary.id);
  assert.equal(log.movie, mobileId);
  assert.equal(log.review, '第 2 集');
  await save({ create: false, expected: merged.updated, fields: { poster: '', progress: null } });
  assert.equal((await savedMovie()).poster, '');
  assert.equal((await savedMovie()).progress, null);
  // Screenshot episode zero is the no-episode sentinel used by Android for movies.
  const image = new FormData();
  image.set('owner', user.id);
  image.set('movie', mobileId);
  image.set('episode', '0');
  image.set('image', poster, 'shot.png');
  const shot = await app.collection('screenshots').create(image);
  assert.equal(shot.episode, 0);
  await app.collection('screenshots').update(shot.id, { episode: 999, hours: 23 });
  await assert.rejects(app.collection('screenshots').update(shot.id, { episode: 1000 }));
  await assert.rejects(app.collection('screenshots').update(shot.id, { hours: 24 }));
  console.log('PocketBase smoke check passed: migrations, registration, password changes, password reset and transactional viewing records, mobile movie saves, ownership and screenshot limits.');
} catch (error) {
  if (serverOutput) console.error(serverOutput);
  throw error;
} finally {
  if (server && server.exitCode === null && !server.killed) server.kill();
  await serverExit;
  const resolved = await realpath(profile);
  if (path.dirname(resolved) === tempRoot && path.basename(resolved).startsWith('pianke-pocketbase-check-')) {
    await rm(resolved, { recursive: true, force: true });
  }
}
