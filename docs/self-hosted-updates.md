# 自建更新服务器发布

## Android

安卓使用独立的 `/android/latest.json` 和带版本号的 APK。v0.1.3 是首个支持应用内更新的版本，之前的版本需手动覆盖安装一次。

1. 在 `android/app/build.gradle` 同时递增 `versionCode` 和 `versionName`，在 `android/changes.json` 填写本版更新说明。
2. 在已有签名密钥的 Windows 构建机上配置 JDK、Android SDK 和 PowerShell 7。部署时将 `PIANKE_UPDATE_SERVER` 设为已核验的 SSH 目标（用户@主机），确保主机密钥已受信任、部署账号可写更新站点目录。
3. 从仓库根目录运行 `./android/publish-update.ps1 -Build` 以测试、构建、签名并生成 `output/android-release/latest.json`。确认后运行 `./android/publish-update.ps1 -Publish`。也可合并为 `./android/publish-update.ps1 -Build -Publish`。仅在确需强制升级时增加 `-ForceUpdate`，它不会跳过系统安装确认。
4. 检查 https://updates.astara.space/android/latest.json ，下载清单中的 APK，比对文件大小和 SHA-256。线上保留已发布的版本化 APK，便于断点续传。发布脚本在服务器核对文件后先替换 APK，最后原子更新清单，拒绝降级或用同一个版本号发布不同的包。

## 桌面端

片刻的桌面端通过 HTTPS 从自建服务器获取自动更新；GitHub Actions 只负责在推送版本标签后构建并通过 SSH 上传更新文件。

## 服务器准备

以下示例使用 `updates.example.com` 和部署目录 `/var/www/pianke/updates`。请将它们替换为自己的域名和路径。

```bash
sudo adduser --disabled-password deploy
sudo mkdir -p /var/www/pianke/updates
sudo chown -R deploy:deploy /var/www/pianke/updates
```

Nginx 应将这个目录公开为 HTTPS 静态目录，且不可要求登录。例如：

```nginx
server {
    listen 443 ssl;
    server_name updates.example.com;

    ssl_certificate     /etc/letsencrypt/live/updates.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/updates.example.com/privkey.pem;

    root /var/www/pianke/updates;

    location / {
        try_files $uri =404;
        add_header Cache-Control "no-cache";
    }
}
```

## 部署密钥

在本机生成仅用于 GitHub Actions 的独立密钥：

```bash
ssh-keygen -t ed25519 -f ~/.ssh/pianke_updates -C "github-actions-pianke"
```

将 `~/.ssh/pianke_updates.pub` 的内容追加到服务器 `/home/deploy/.ssh/authorized_keys`，并正确设置权限：

```bash
sudo install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
sudo chmod 600 /home/deploy/.ssh/authorized_keys
sudo chown deploy:deploy /home/deploy/.ssh/authorized_keys
```

生成服务器 SSH 主机指纹并保存其完整输出：

```bash
ssh-keyscan -H updates.example.com
```

请在可信网络中执行此命令，并核对服务器控制台显示的指纹。不要在 Actions 中临时执行 `ssh-keyscan`，否则无法防范中间人攻击。

## GitHub Secrets

在仓库的 **Settings → Secrets and variables → Actions** 创建下列 Repository secrets：

| Secret | 示例值 | 用途 |
| --- | --- | --- |
| `UPDATE_BASE_URL` | `https://updates.example.com` | 客户端请求 `latest.yml` 的公开 HTTPS 地址；不要以 `/` 结尾。 |
| `UPDATE_HOST` | `updates.example.com` | SSH 服务器域名或 IP。 |
| `UPDATE_USER` | `deploy` | SSH 部署用户。 |
| `UPDATE_PORT` | `22` | SSH 端口；本服务器使用 `22022`。 |
| `UPDATE_SSH_KEY` | `~/.ssh/pianke_updates` 私钥全文 | 仅 CI 使用的私钥，包含 `BEGIN/END` 行。 |
| `UPDATE_PATH` | `/var/www/pianke/updates` | 服务器上的更新文件目录。 |
| `UPDATE_KNOWN_HOSTS` | `ssh-keyscan -H` 的完整输出 | SSH 服务器主机公钥，用于验证连接。 |

## 发布

本次升级请先备份 PocketBase 数据，同步 `server/pocketbase/pb_migrations` 和完整的 `server/pocketbase/pb_hooks`（含 `lib` 子目录），重启服务并确认迁移成功。新版客户端通过 `POST /api/pianke/movies/{id}/finish` 一次保存观看状态和记录。安装包工作流不会部署这些服务端文件。

安卓 v0.1.9 之后的片库保存改用 `POST /api/pianke/movies/{id}/save`。发布新版 APK 前，先同步 `pb_hooks/save_movie.pb.js` 和 `pb_hooks/finish_watching.pb.js`，并用 `node scripts/check-pocketbase.mjs <PocketBase 可执行文件路径>` 在临时空库验证。新接口把版本检查、影片和自动日记放入同一事务，兼容 JSON 与带图片的表单。旧版客户端继续使用原接口。缺失新接口会导致新版无法保存影片，客户端不会回退到分步写入。

将 `package.json` 的版本号升级后，提交并推送新的版本标签：

```bash
git tag v1.3.0
git push origin v1.3.0
```

工作流会上传 Windows 的 `latest.yml`、安装包和 `.blockmap`，以及 macOS 的 `latest-mac.yml`、`.zip` 与 `.dmg`。安装包和差分文件先上传，最后才发布 `latest*.yml`，因此客户端不会提前发现一个尚未完整上传的版本。

发布会保留旧版本的安装包和差分文件，以便已经取得旧清单的客户端完成下载。更新服务器的历史文件可按保留期另行清理。每个版本的完整安装包也会上传到 GitHub Release。

发布完成后确认以下地址可匿名访问：

```text
https://updates.example.com/latest.yml
https://updates.example.com/latest-mac.yml
```
