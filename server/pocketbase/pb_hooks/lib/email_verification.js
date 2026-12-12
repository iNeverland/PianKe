/// <reference path="../../pb_data/types.d.ts" />

const CODE_STORE = 'email_verification_codes';
const CODE_TTL = 10 * 60 * 1000;
const RESEND_DELAY = 30 * 1000;
const IP_WINDOW = 60 * 60 * 1000;
const RESET_SENT = '如该邮箱已注册，验证码将发送至邮箱';
const INVALID_CODE = '验证码错误或已失效';
const SUBJECTS = { register: '注册', reset_password: '重置密码', change_password: '修改密码' };

function result(status, message) { return { status, message }; }
function reply(e, outcome) { return e.json(outcome.status, { message: outcome.message }); }
function toDatabaseDate(milliseconds) { return new Date(milliseconds).toISOString().replace('T', ' '); }

function emailFrom(e, purpose) {
  const email = purpose === 'change_password' ? e.auth.getString('email') : e.requestInfo().body.email;
  return String(email || '').trim().toLowerCase();
}

function findUser(app, email) {
  return app.findRecordsByFilter('users', 'email = {:email}', '', 1, 0, { email })[0];
}

function latestCode(app, email, purpose) {
  return app.findRecordsByFilter(CODE_STORE, 'email = {:email} && purpose = {:purpose}', '-expiresAt,-created', 1, 0, { email, purpose })[0];
}

function clientIp(e) {
  const headers = e.requestInfo().headers || {};
  const address = String(headers['x-forwarded-for'] || headers['X-Forwarded-For'] || '')
    .split(',').map((part) => part.trim()).filter(Boolean).pop();
  return address || String(e.realIP() || 'unknown');
}

exports.send = (e, purpose) => {
  const email = emailFrom(e, purpose);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply(e, result(400, '请输入有效的邮箱地址'));
  const reset = purpose === 'reset_password';
  const sent = result(200, reset ? RESET_SENT : '验证码已发送，请查收邮箱');
  const ipHash = $security.sha256(clientIp(e));
  let outcome = sent;
  let issued;

  $app.runInTransaction((app) => {
    const now = Date.now();
    const recent = app.findRecordsByFilter(CODE_STORE, 'requestIpHash = {:ipHash} && created >= {:cutoff}', '', 10, 0, {
      ipHash, cutoff: toDatabaseDate(now - IP_WINDOW),
    });
    if (recent.length >= 10) {
      outcome = reset ? sent : result(429, '请求过于频繁，请稍后再试');
      return;
    }

    const user = findUser(app, email);
    if (purpose === 'register' && user) {
      outcome = result(409, '该邮箱已注册，请直接登录');
      return;
    }
    if (reset && !user) return;

    const latest = latestCode(app, email, purpose);
    if (latest && new Date(latest.getString('expiresAt')).getTime() - now > CODE_TTL - RESEND_DELAY) {
      outcome = reset ? sent : result(429, '验证码发送过于频繁，请稍后再试');
      return;
    }

    const expired = app.findRecordsByFilter(CODE_STORE, 'expiresAt < {:cutoff}', 'expiresAt', 50, 0, {
      cutoff: toDatabaseDate(now - 24 * IP_WINDOW),
    });
    for (const record of expired) app.delete(record);

    const code = $security.randomStringWithAlphabet(6, '0123456789');
    const record = new Record(app.findCollectionByNameOrId(CODE_STORE));
    record.set('email', email);
    record.set('purpose', purpose);
    record.set('codeHash', $security.sha256(code));
    record.set('expiresAt', toDatabaseDate(now + CODE_TTL));
    record.set('requestIpHash', ipHash);
    // 兼容已存记录的从 1 开始计数规则。
    record.set('attempts', 1);
    app.save(record);
    issued = { id: record.id, code };
  });

  if (!issued) return reply(e, outcome);
  try {
    const settings = $app.settings();
    $app.newMailClient().send(new MailerMessage({
      from: { address: settings.meta.senderAddress, name: settings.meta.senderName },
      to: [{ address: email }],
      subject: `PianKe ${SUBJECTS[purpose]}验证码`,
      html: `<p>你的 PianKe 验证码为：</p><p style="font-size:24px;font-weight:700;letter-spacing:4px">${issued.code}</p><p>验证码 10 分钟内有效。若非本人操作，请忽略此邮件。</p>`,
    }));
  } catch (error) {
    $app.runInTransaction((app) => {
      const failed = app.findRecordById(CODE_STORE, issued.id);
      failed.set('consumed', true);
      app.save(failed);
    });
    console.error(`[email-verification] unable to send ${purpose} code: ${error}`);
    return reply(e, reset ? sent : result(502, '验证码邮件发送失败，请稍后重试'));
  }
  return reply(e, sent);
};

exports.verify = (e, purpose) => {
  const email = emailFrom(e, purpose);
  const body = e.requestInfo().body;
  const password = String(body.password || '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply(e, result(400, '请输入有效的邮箱地址'));
  if (password.length < 8) return reply(e, result(400, '密码至少需要 8 位'));

  let outcome;
  $app.runInTransaction((app) => {
    const registering = purpose === 'register';
    const user = findUser(app, email);
    if (registering && user) { outcome = result(409, '该邮箱已注册，请直接登录'); return; }
    if (!registering && !user) { outcome = result(400, INVALID_CODE); return; }
    if (purpose === 'change_password' && (user.id !== e.auth.id || !user.validatePassword(String(body.currentPassword || '')))) {
      outcome = result(400, '当前密码不正确');
      return;
    }

    const record = latestCode(app, email, purpose);
    const codeError = (message) => result(400, purpose === 'reset_password' ? INVALID_CODE : message);
    if (!record) { outcome = codeError('请先获取验证码'); return; }
    if (record.getBool('consumed')) { outcome = result(400, INVALID_CODE); return; }
    if (new Date(record.getString('expiresAt')).getTime() <= Date.now()) {
      outcome = codeError('验证码已过期，请重新获取');
      return;
    }
    const attempts = record.getInt('attempts');
    if (attempts >= 6) { outcome = codeError('验证码错误次数过多，请重新获取'); return; }
    if (record.getString('codeHash') !== $security.sha256(String(body.code || '').trim())) {
      record.set('attempts', attempts + 1);
      app.save(record);
      outcome = result(400, INVALID_CODE);
      return;
    }

    const account = registering ? new Record(app.findCollectionByNameOrId('users')) : user;
    if (registering) {
      account.set('email', email);
      account.set('displayName', String(body.displayName || '').trim());
      account.set('verified', true);
    }
    account.set('password', password);
    account.set('passwordConfirm', password);
    app.save(account);

    // 保留已用记录用于发码限流，也保证更早的验证码不会重新成为最新一条。
    record.set('consumed', true);
    app.save(record);
    outcome = result(registering ? 201 : 200, registering ? '账号创建成功' : `密码${SUBJECTS[purpose].replace('密码', '')}成功`);
  });
  return reply(e, outcome);
};
