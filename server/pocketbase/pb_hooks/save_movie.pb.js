/// <reference path="../pb_data/types.d.ts" />

// A mobile edit may include files and one automatic diary entry. Keep the
// optimistic check and both writes inside the same owner-scoped transaction.
routerAdd('POST', '/api/pianke/movies/{id}/save', (e) => {
  const owner = e.auth.id;
  const id = e.request.pathValue('id');
  const body = e.requestInfo().body;
  let payload;
  try { payload = JSON.parse(body.payload); }
  catch { throw new BadRequestError('影视保存参数无效'); }
  if (!payload || (payload.uploads !== undefined && (!Array.isArray(payload.uploads) || payload.uploads.length > 3))) {
    throw new BadRequestError('图片参数无效');
  }
  const { fields, create, expected, diary } = payload;
  const validId = (key) => typeof key === 'string' && /^[a-z0-9]{15}$/.test(key);
  if (Array.isArray(fields) || !validId(id) || typeof create !== 'boolean' || !fields || typeof fields !== 'object' ||
      (!create && typeof expected !== 'string')) throw new BadRequestError('影视保存参数无效');
  if (diary && (!validId(diary.id) || !['status', 'progress'].includes(diary.kind) ||
      typeof diary.create !== 'boolean')) throw new BadRequestError('日记参数无效');

  const images = ['poster', 'tmdbBackdrop', 'customBackdrop'];
  const files = {};
  for (const name of payload.uploads || []) {
    if (!images.includes(name)) throw new BadRequestError('图片字段无效');
    const uploaded = e.findUploadedFiles(name);
    if (uploaded.length !== 1) throw new BadRequestError('请重新选择图片');
    files[name] = uploaded[0];
  }
  let result;
  $app.runInTransaction((app) => {
    const [current] = app.findRecordsByFilter('movies', 'id = {:id} && owner = {:owner}', '', 1, 0, { id, owner });
    const [entry] = diary ? app.findRecordsByFilter('diary_entries',
      'id = {:key} && owner = {:owner} && movie = {:id}', '', 1, 0, { key: diary.id, owner, id }) : [];
    const conflict = create ? Boolean(current) : !current || current.getString('updated') !== expected;
    if (conflict) {
      // A lost response can be retried with the same diary id. Never overwrite
      // a newer edit during replay. Have the client fetch the canonical state.
      if (current && entry && ['kind', 'review', 'watchDate', 'watchTime'].every(k => entry.getString(k) === diary[k])) {
        result = { replayed: true };
        return;
      }
      throw new ApiError(409, '其他设备已修改这部影视，请先刷新云端片库');
    }
    const movie = current || new Record(app.findCollectionByNameOrId('movies'));
    if (!current) {
      movie.set('id', id);
      movie.set('owner', owner);
    }
    for (const name of ['title', 'titleOriginal', 'director', 'cast', 'genre', 'tags', 'country',
      'mediaType', 'releaseDate', 'status', 'rating', 'runtime', 'synopsis', 'pinned', 'tmdbId',
      'tmdbType', 'progress', 'fallbackShot']) {
      if (Object.prototype.hasOwnProperty.call(fields, name)) movie.set(name, fields[name]);
    }
    for (const name of images) {
      if (files[name]) movie.set(name, files[name]);
      else if (fields[name] === '') movie.set(name, '');
    }
    app.save(movie);
    if (diary) {
      if (diary.create === Boolean(entry)) throw new ApiError(409, '日记已变动，请先刷新云端片库');
      const log = entry || new Record(app.findCollectionByNameOrId('diary_entries'));
      if (!entry) {
        log.set('id', diary.id);
        log.set('movie', id);
        log.set('owner', owner);
      }
      log.set('rating', -1);
      for (const name of ['kind', 'watchDate', 'watchTime', 'review']) log.set(name, diary[name]);
      app.save(log);
    }
    result = { updated: movie.getString('updated') };
  });
  return e.json(200, result);
}, $apis.requireAuth('users'), $apis.bodyLimit(64 * 1024 * 1024));
