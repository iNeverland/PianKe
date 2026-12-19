/// <reference path="../pb_data/types.d.ts" />

// The phone keeps its PocketBase token on the PocketBase origin. Only this
// five-minute, read-only ticket is presented to the separate image proxy.
routerAdd('POST', '/api/pianke/tmdb/session', (e) => {
  if (!e.auth.getBool('verified')) throw new ForbiddenError('请先验证邮箱');
  const path = $os.getenv('PIANKE_TICKET_FILE') || '/etc/pianke/tmdb-session.key';
  const key = toString($os.readFile(path)).trim();
  if (!/^[a-f0-9]{64}$/.test(key)) throw new InternalServerError('片源服务未配置');
  const user = $security.hs256('user:' + e.auth.id, key).slice(0, 32);
  const expires = Math.floor(Date.now() / 1000) + 300;
  const value = 'tmdb-v1.' + user + '.' + expires;
  e.response.header().set('Cache-Control', 'no-store');
  return e.json(200, { token: value + '.' + $security.hs256(value, key), expiresIn: 300 });
}, $apis.requireAuth('users'));
