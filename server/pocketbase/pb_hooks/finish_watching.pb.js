/// <reference path="../pb_data/types.d.ts" />

routerAdd('POST', '/api/pianke/movies/{id}/finish', (e) => {
  const movieId = e.request.pathValue('id');
  const owner = e.auth.id;
  const body = e.requestInfo().body;
  const watchDate = String(body.watchDate || '');
  const activityDate = String(body.activityDate || '');
  const activityTime = String(body.activityTime || '');
  const moment = (date, time) => Date.parse(`${date}T${time}Z`);
  const activityMoment = moment(activityDate, activityTime);
  if (!Number.isFinite(activityMoment) || (body.saveRecord === true && !Number.isFinite(moment(watchDate, activityTime)))) {
    throw new BadRequestError('观看日期或时间无效');
  }
  const rating = Number(body.rating || 0);
  const review = String(body.review || '');
  const recordId = String(body.recordId || '');
  if (recordId && !/^[a-z0-9]{15}$/.test(recordId)) throw new BadRequestError('观看记录编号无效');
  let response;
  $app.runInTransaction((app) => {
    const [movie] = app.findRecordsByFilter('movies', 'id = {:movieId} && owner = {:owner}', '', 1, 0, { movieId, owner });
    if (!movie) throw new NotFoundError('找不到影视');

    if (typeof body.expected === 'string' && movie.getString('updated') !== body.expected) {
      throw new ApiError(409, '其他设备已修改这部影视，请先刷新云端片库');
    }
    let diary = null;
    if (movie.getString('status') !== '已看完') {
      movie.set('status', '已看完');
      const progress = JSON.parse(movie.getString('progress') || 'null');
      if (progress && progress.totalEpisodes) movie.set('progress', { ...progress, episode: progress.totalEpisodes });
      app.save(movie);

      const [latest] = app.findRecordsByFilter('diary_entries', 'owner = {:owner} && movie = {:movieId} && kind = "status"', '-watchDate,-watchTime', 1, 0, { owner, movieId });
      const elapsed = latest ? activityMoment - moment(latest.getString('watchDate'), latest.getString('watchTime')) : NaN;
      const sameMonth = latest && latest.getString('watchDate').slice(0, 7) === activityDate.slice(0, 7);
      diary = sameMonth && elapsed >= 0 && elapsed <= 4 * 60 * 60 * 1000 ? latest : new Record(app.findCollectionByNameOrId('diary_entries'));
      diary.set('owner', owner);
      diary.set('movie', movieId);
      diary.set('kind', 'status');
      diary.set('rating', -1);
      diary.set('review', '状态变更为「已看完」');
      diary.set('watchDate', activityDate);
      diary.set('watchTime', activityTime);
      app.save(diary);
    }

    let watch = null;
    if (body.saveRecord === true) {
      const [saved] = recordId ? app.findRecordsByFilter('watch_records', 'id = {:recordId} && owner = {:owner} && movie = {:movieId}', '', 1, 0, { recordId, owner, movieId }) : [];
      watch = saved || new Record(app.findCollectionByNameOrId('watch_records'));
      if (!saved) {
        if (recordId) watch.set('id', recordId);
        watch.set('owner', owner);
        watch.set('movie', movieId);
        watch.set('watchDate', watchDate);
        watch.set('watchTime', activityTime);
        watch.set('rating', rating);
        watch.set('review', review);
        app.save(watch);
      }
    }

    response = { movie: movie.publicExport(), diary: diary ? diary.publicExport() : null, watch: watch ? watch.publicExport() : null };
  });
  return e.json(200, response);
}, $apis.requireAuth('users'));
