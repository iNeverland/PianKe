/// <reference path="../pb_data/types.d.ts" />

routerAdd('POST', '/api/pianke/auth/send-register-code', (e) => {
  return require(`${__hooks}/lib/email_verification.js`).send(e, 'register');
}, $apis.requireGuestOnly());

routerAdd('POST', '/api/pianke/auth/send-password-reset-code', (e) => {
  return require(`${__hooks}/lib/email_verification.js`).send(e, 'reset_password');
}, $apis.requireGuestOnly());

routerAdd('POST', '/api/pianke/auth/send-password-code', (e) => {
  return require(`${__hooks}/lib/email_verification.js`).send(e, 'change_password');
}, $apis.requireAuth('users'));

routerAdd('POST', '/api/pianke/auth/register', (e) => {
  return require(`${__hooks}/lib/email_verification.js`).verify(e, 'register');
}, $apis.requireGuestOnly());

routerAdd('POST', '/api/pianke/auth/reset-password', (e) => {
  return require(`${__hooks}/lib/email_verification.js`).verify(e, 'reset_password');
}, $apis.requireGuestOnly());

routerAdd('POST', '/api/pianke/auth/change-password', (e) => {
  return require(`${__hooks}/lib/email_verification.js`).verify(e, 'change_password');
}, $apis.requireAuth('users'));

onRecordUpdateRequest((e) => {
  const body = e.requestInfo().body;
  if (body.password !== undefined || body.passwordConfirm !== undefined || body.oldPassword !== undefined) {
    throw new ForbiddenError('修改密码前请完成邮箱验证码验证');
  }
  if (body.verified !== undefined || body.email !== undefined) {
    throw new ForbiddenError('邮箱与验证状态不可通过此接口修改');
  }
  e.next();
}, 'users');
