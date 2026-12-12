# PianKe（片刻）项目结构

## 1. 项目概述

PianKe 是一款用于收藏影视、记录观看过程和沉淀观后感的**个人影院日记桌面应用**。

- 桌面容器：Electron 45
- 界面：React 19 + React Router 7（HashRouter）+ Vite 8 + Tailwind CSS 3
- 云端数据：PocketBase（认证、数据、私有文件）
- 离线缓存：IndexedDB（数据快照、海报、截图、头像）
- 影视元数据：TMDB + 自建 Node.js 代理（Caddy/Nginx 反代）
- 图表：ECharts；Excel 导出：SheetJS（渲染进程按需加载）
- 打包发布：electron-builder + GitHub Actions + 自建更新服务器

**核心架构理念**：云端账户是唯一权威数据源。登录后数据同步到个人 PocketBase 空间；最近一次同步的数据与媒体缓存到本机 IndexedDB，弱网/离线时仍可浏览。

## 2. 目录总览

```text
PianKe/
├── electron/                  # Electron 主进程（Node 环境）
├── src/                       # React 渲染进程（含 platform/ 平台抽象层）
├── shared/                    # 主/渲染进程共享的类型与工具
├── server/                    # 服务端：PocketBase 迁移/hook + TMDB 代理
├── scripts/                   # 构建配置、静态检查与回归测试
├── public/                    # 首屏主题初始化脚本
├── docs/                      # 架构与发布文档
├── build/                     # 安装器与签名配置
├── resources/                 # 图标与打包资源
├── .github/                   # CI 工作流
├── dist/                      # 前端构建产物（构建时生成）
├── dist-electron/             # 主进程构建产物（构建时生成）
├── node_modules/              # 依赖（不提交）
│
├── package.json               # 依赖与脚本（dev/build/package/electron:build 等）
├── electron-builder.yml       # 打包配置
├── vite.config.ts             # Vite + vite-plugin-electron 配置
├── tsconfig.json              # TypeScript 配置
├── tailwind.config.js         # Tailwind 主题配置
├── postcss.config.js
├── index.html                 # 渲染进程入口 HTML
├── splash.html                # 启动闪屏 HTML
├── README.md                  # 项目说明
└── LICENSE                    # MIT
```

## 3. 各目录详解

### 3.1 electron/ —— 主进程

```text
electron/
├── main.ts                    # 入口：单实例锁、CSP、主题、注册所有 handler、启动窗口
├── ipc.ts                     # registerAllHandlers()：聚合注册原生能力 handler（TMDB、更新）
├── errors/
│   ├── AppError.ts            # 统一错误类型
│   └── errorCodes.ts          # 错误码定义
├── modules/                   # 原生能力模块，每个 = handler.ts（IPC 边界）+ service.ts（业务规则）
│   ├── screenshot/            # 全局截图快捷键、裁剪窗口、影片选择器、屏幕 Toast
│   │   ├── cropWindow.ts          # 裁剪窗口
│   │   ├── moviePickerWindow.ts   # 截图后影片选择器窗口
│   │   └── toast.ts               # 全屏 Toast
│   ├── tmdb/                  # TMDB 代理客户端（主进程转发到自建服务）
│   │   └── credentials.ts    # TMDB 代理设备凭据
│   ├── updater/               # 自动更新（electron-updater）
│   └── window/                # 窗口控制（最小化/最大化/关闭/主题）
├── preload/
│   ├── main.cjs               # ⚠️ contextBridge 暴露 electronAPI；IPC 通道块由构建插件从 shared/types/index.ts 自动同步，勿手改
│   ├── crop.cjs               # 裁剪窗口 preload
│   └── movie-picker.cjs       # 影片选择器窗口 preload
├── windows/
│   ├── mainWindow.ts          # 主窗口
│   └── splashWindow.ts        # 启动闪屏窗口
└── utils/
    └── senderGuard.ts         # IPC 调用来源校验
```

### 3.2 src/ —— 渲染进程（React）

```text
src/
├── main.tsx                   # React 入口
├── App.tsx                    # ⭐ 根组件：路由、云认证门控、主题、全局快捷键、截图触发
├── index.css                  # 全局样式（含暗色/亮色主题变量）
├── vite-env.d.ts
├── assets/
│   └── brand/                 # Logo 与品牌资源（default-avatar、PianKe.svg）
├── components/
│   ├── layout/                # AppShell、Header、Sidebar、TitleBar
│   ├── common/                # 通用组件：Modal、Toast、StarRating、ContextMenu、CustomSelect、
│   │                          # CustomDatePicker、PosterThumb、ScreenshotThumbnail、UpdateDialog、
│   │                          # EmptyState、ErrorBoundary、LoadingSkeleton、ProgressBar、AppIcon 等
│   └── movie/                 # MovieCard、MovieGrid、FinishWatchingModal
├── hooks/
│   ├── useCloudSnapshot.ts    # 日记与统计共用的缓存展示、后台刷新和重试
│   ├── useInView.ts           # 首次进入视口时加载媒体
│   └── useScreenshotShortcut.ts  # 截图快捷键配置读取与转换
├── platform/                  # 平台抽象层：统一原生能力接口
│   ├── index.ts               # 按运行环境选择实现，导出 platform 实例
│   ├── types.ts               # Platform 接口（窗口/更新/截图/TMDB/主题）
│   └── web.ts                 # 纯浏览器预览的占位实现
├── lib/
│   ├── cloudApi.ts            # PocketBase 读写、会话隔离、离线快照与并发请求合并
│   ├── diary.ts               # 日记去重、分段格式化和时间线
│   ├── dashboard.ts           # 统计聚合与趋势
│   ├── exportExcel.ts         # 表格生成与下载
│   ├── imageUpload.ts         # 截图与缩略图压缩
│   ├── chartPalette.ts        # 图表主题取色
│   ├── segmentGroups.ts       # 综艺期号与分段规则
│   ├── pocketbase.ts          # ⭐ 认证、当前用户、头像 token/缓存、会话失效处理
│   ├── offlineCache.ts        # IndexedDB：数据快照与媒体（海报/截图/头像）缓存
│   └── segmentInput.ts        # 综艺分段标签输入
├── pages/                     # 页面与个人资料组件
│   ├── Home/                  # 首页（影视库列表 + 搜索筛选）
│   ├── Watching/              # 在看
│   ├── MovieDetail/           # 影视详情（日记、追剧记录、截图、进度）
│   ├── MovieForm/             # 新建/编辑影视（含 TMDB 补全）
│   ├── Diary/                 # 观影日记时间线
│   ├── Watchlist/             # 想看清单
│   ├── Stats/                 # 数据统计（ECharts 仪表盘）
│   ├── PhotoWall/             # 截图照片墙
│   ├── Settings/              # 设置（主题、快捷键、更新、Excel 导出）
│   ├── Profile/               # 个人资料
│   └── CloudAuth/             # 云账户登录/注册（邮箱验证码）
└── types/
    └── electron.d.ts          # window.electronAPI 类型声明
```

### 3.3 shared/ —— 主/渲染进程共享

```text
shared/
├── types/
│   └── index.ts               # ⭐ 全部业务类型 + IPC_CHANNELS 通道常量（唯一来源，preload 自动同步）
└── utils/
    └── date.ts                # 日期工具（本地日期/时间字符串）
```

### 3.4 server/ —— 服务端

```text
server/
├── index.mjs                  # TMDB 代理入口
├── cache.mjs                  # 请求缓存
├── devices.mjs                # 设备凭据管理
├── device-admin.mjs           # 设备管理命令行
├── package.json
├── .env.example               # TMDB_TOKEN / APP_TOKEN / PORT / HOST
├── deploy/                    # 生产部署脚本与配置（见 docs/tmdb-proxy-selfhost.md）
│   ├── caddy-pianke-tmdb.caddyfile   # Caddy 站点片段（优先方案，与既有 Caddy 共存）
│   ├── deploy-caddy.sh               # 把站点幂等插入现有 Caddyfile 并热加载
│   ├── deploy.sh                     # 无 Caddy 时的一键部署（Nginx + certbot 方案）
│   ├── nginx-pianke-tmdb.conf        # Nginx 反向代理模板（分 HTTP/TLS 两段）
│   └── pianke-tmdb.service           # systemd unit（含安全加固）
├── pocketbase/
│   ├── pb_hooks/              # PocketBase 服务端 hook
│   │   ├── email_verification.pb.js   # 验证码路由及账户字段保护
│   │   ├── lib/email_verification.js  # 发码、限流与验证码核验
│   │   ├── finish_watching.pb.js      # 完成观看时一次提交状态、日记和观看记录
│   │   └── ownership.pb.js            # 数据所有权隔离
│   └── pb_migrations/         # 按顺序执行的数据库迁移，保留历史脚本
```

### 3.5 其他目录

```text
docs/
├── architecture.md            # 分层边界与资源库数据说明
├── self-hosted-updates.md     # 自建更新服务器发布说明
├── a11y-darkmode-audit.md     # 深色模式与无障碍（A11y）走查报告
└── windows-11-design-adaptation.md  # Windows 11 设计适配

build/
├── installer.nsh              # NSIS 安装器脚本
├── generate-sidebar.cjs       # 安装器侧栏图生成
├── win-signed.yml             # Windows 代码签名构建配置
└── win-signing.env.example    # 签名环境变量示例

resources/
├── icon.png                   # 应用图标
├── installer-sidebar.bmp      # 安装器侧栏图
└── tmdb-proxy.json            # TMDB 代理地址配置（打包进客户端）

.github/workflows/
├── check.yml                  # 合并前检查与回归测试
└── build-installers.yml       # 标签触发的构建与更新发布工作流
```

## 4. 分层边界与数据流

```text
React 页面与组件 (src/)
  ├── cloudApi → PocketBase / IndexedDB
  │   ├── diary.ts       日记合并、综艺分段和时间线
  │   ├── dashboard.ts   统计和月度趋势
  │   └── exportExcel.ts 工作簿生成与下载
  └── platform → Electron preload → IPC → 主进程模块
               ↳ 浏览器预览使用 web.ts
```

设计约束（见 docs/architecture.md）：

- `shared/` 仅保存主进程和渲染进程共用的类型、日期工具和 IPC 契约。
- `src/assets/brand/` 是应用 Logo 与品牌资源的唯一来源；构建时交给 Vite 打包。
- `electron/modules/<feature>/handler.ts` 只负责 IPC 边界；业务规则只放在对应 `service.ts`。业务数据不设 IPC 通道，统一由渲染进程直连 PocketBase。
- `src/components/` 只放可复用 UI；`src/pages/` 只组织路由页面和页面级状态。

## 5. 核心机制

### 5.1 数据与桌面能力

页面直接调用 `cloudApi` 读写业务数据，通过 `platform` 使用窗口、主题、截图、更新和 TMDB。预加载桥和浏览器预览共用 `src/platform/types.ts` 定义的接口。日记和统计页通过 `useCloudSnapshot` 先展示缓存，再应用最新请求的结果。

### 5.2 IPC 通道单一来源（shared/types/index.ts）

- `IPC_CHANNELS` 常量只在 `shared/types/index.ts` 定义，目前仅含 TMDB 与应用更新通道（业务数据不走 IPC）。
- `vite.config.ts` 的 `copyPreloadPlugin` 在构建时自动把该块同步进 `electron/preload/main.cjs`（`dist-electron/preload.cjs`），避免两端不一致。

### 5.3 云端数据与离线缓存（src/lib/cloudApi.ts）

- 快照缓存：60s TTL；请求单飞去重，避免首页/统计/日记重复下载整套数据。
- 文件访问 token：4 分钟 TTL，头像/海报/截图 URL 附带短期 token。
- IndexedDB：保存数据快照与已下载媒体（海报缩略图 `300x450`、截图缩略图 `960x540`），离线时优先展示本地缓存。
- 媒体预热：并发 2 下载海报/截图，写入 IndexedDB。

### 5.4 数据模型（PocketBase 集合）

| 集合 | 内容 |
|---|---|
| `users` | 账户、昵称、头像（私有集合，文件 URL 需临时 token） |
| `movies` | 影视资料、海报、状态（想看/在看/已看完）、进度（剧集 episode/totalEpisodes；综艺 segments 为 `{ period, label }[]`，期号与分段名分开存） |
| `diary_entries` | 系统自动写入的进度/状态变更日记 |
| `watch_records` | 用户手动撰写的观看记录（评分、感想） |
| `screenshots` | 照片墙图片、集数与时间点信息 |

所有业务集合按 `owner` 与当前登录账户隔离；`ownership.pb.js` hook 强制数据所有权。

### 5.4.1 综艺分段模型（`Progress.segments`）

综艺进度不再用自由文本标签表达期号，而是结构化的 `{ period, label }[]`：

- **期号是数据**：`{ period: '第 3 期', label: '加更上' }`。详情页按期分组、日记页显示、
  Excel 导出都直接读 `period`，不再靠解析文本推断期号。
- **旧数据自动升级**：读取口（`segmentGroups.normalizeStoredSegments`）对历史 `string[]` 标签就地升级——
  解析文本里的期号，解析不出的按索引距离就近归入相邻期（与升级前详情页的分组结果一致）；
  登录后由 `migrateVarietySegments` 一次性写回云端（按账号打标记、幂等）。
- **日记自带期号**：新写入的综艺进度日记存「第 3 期加更上」这样的完整文本；
  更早写入的、只带分段名的旧日记由 `segmentGroups.qualifyVarietySegments` 在展示与导出时补齐。
- 规则与纯函数都在 `src/lib/segmentGroups.ts`（不碰云端、不依赖 React）。

### 5.5 截图流程

全局快捷键 → 主进程捕获屏幕（`getPrimaryScreenSnapshot`）→ 打开裁剪窗口（`crop:start`）→ 裁剪完成后图片以 data URL 回传渲染进程 → 上传到当前云端账号。收到上传成功确认后才关闭裁剪窗口，失败可用原记录编号重试。

### 5.6 自动更新

启动时（或设置中手动）检查 → `electron-updater` 从自建 HTTPS 更新服务器读取 `latest.yml` / `latest-mac.yml` → 下载/安装。状态通过 IPC 推送（`update:stateChanged`）到 `UpdateDialog` 组件展示。

## 6. 常用命令

| 命令 | 用途 |
|---|---|
| `npm run dev` | 启动 Electron + Vite 开发环境 |
| `npm run typecheck` | 执行 TypeScript 类型检查 |
| `npm run check` | 类型检查并构建前端/主进程代码 |
| `npm run build` | 构建应用代码，不生成安装包 |
| `npm run package` | 别名，等价于 `npm run electron:build` |
| `npm run electron:build` | 构建当前系统的安装包 |
| `npm run electron:build:win` | 构建 Windows NSIS 安装包 |
| `npm run electron:build:win:signed` | 使用 Windows 代码签名配置构建安装包 |
| `node --test scripts/check-client-data.mjs` | 客户端回归测试 |
| `node scripts/check-pocketbase.mjs <PocketBase 可执行文件路径>` | 临时空库迁移和事务检查 |
