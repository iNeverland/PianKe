/// <reference path="../pb_data/types.d.ts" />

const AUTH_TOKEN_DURATION_31_DAYS = 31 * 24 * 60 * 60; // 2678400 秒（31 天）
const DEFAULT_AUTH_TOKEN_DURATION = 7 * 24 * 60 * 60; // PocketBase 默认 7 天

migrate((app) => {
  const users = app.findCollectionByNameOrId('users');
  users.authToken.duration = AUTH_TOKEN_DURATION_31_DAYS;
  app.save(users);
}, (app) => {
  const users = app.findCollectionByNameOrId('users');
  users.authToken.duration = DEFAULT_AUTH_TOKEN_DURATION;
  app.save(users);
});
