# 🎬 PianKe（片刻）

片刻是一款面向 Windows 和 macOS 的个人影视收藏与观影日记应用。你可以把想看的电影收进片单，记录每集进度，也可以按片名或日期回看短评和截图。

**[下载 v2.1.9](https://github.com/iNeverland/PianKe/releases/tag/v2.1.9)** · [全部版本](https://github.com/iNeverland/PianKe/releases)

Windows 用户下载 `.exe` 安装包，macOS 用户下载 `.dmg`。已安装的用户可以在设置中检查更新。

## v2.1.9 更新

- **观影趋势**　进度增加或标记看完时计入，同一部影视每月只计一次。点击折线上的圆点，可以核对当月片单。补评分、写短评和修改综艺分段名称不会增加观看部数。
- **观影时长**　已看完影视的估算时长归入最后一次标记看完的月份。看完日期未知的影视只计入总时长，可单独查看片单。
- **统计图表**　影视总数卡片按入库日期绘制折线，类型和国家按数量从高到低排列。评分分布区分评分次数与影片部数，修复重复类型和跨月筛选问题。
- **输入框**　单行输入框统一使用底线，简介、短评等多行输入框保留矩形边框。

## 使用指南

| 想做什么 | 操作 |
| --- | --- |
| 添加影视 | 点击「添加」或按 `Ctrl + N`，手动填写信息或从 TMDB 导入 |
| 查找影片 | 点击首页右上角的搜索图标，输入片名，再按类型、状态或个人评分筛选 |
| 记录观影 | 在影片详情中更新进度、打分或写短评，在「观影日记」回顾记录 |
| 回看画面 | 在「照片墙」按首字母定位影片，查看海报和截图 |
| 查看与导出 | 在「统计」查看观影趋势和评分分布，在「设置」导出 Excel |
| 调整外观 | 在「设置 → 外观」切换主题，选择首页海报使用圆角或直角 |

macOS 上使用 `Command` 代替上述快捷键中的 `Ctrl`。

## 数据与技术栈

片刻使用 PocketBase 管理账户与云端数据，按用户隔离影视和观影记录。本机通过 IndexedDB 缓存数据。桌面端使用 Electron 45、React 19、TypeScript、Arco Design、Tailwind CSS 和 ECharts，使用 Vite 8 构建。

## 项目结构

```text
PianKe/
├── electron/   # 主进程：modules 业务、preload、windows
├── src/        # React 渲染进程：components、pages、platform、lib
├── shared/     # 共享类型、IPC 契约和日期工具
├── server/     # PocketBase 迁移/hook、TMDB 代理与部署脚本
├── docs/       # 架构与发布文档
└── .github/workflows/   # 构建与更新发布
```

## 本地开发

需要 Node.js 22.12 或更高版本。在仓库根目录运行以下命令启动开发环境。

```sh
npm ci
npm run dev
```

提交前可在仓库根目录运行以下检查。

```sh
npm run check
npm run audit:contrast
node --test scripts/check-client-data.mjs
```

## 片刻设计系统

在根目录执行 `npm ci` 后运行 `npm run storybook`，打开 [本地 Storybook](http://127.0.0.1:6006/)。应用和设计系统使用各自的 Vite 配置。单独构建 Android 无需 Node。

| 命令 | 作用 |
| --- | --- |
| `npm run tokens:build` | 读取 tokens 下分层 JSON，重新生成 CSS、Compose 和文档数据 |
| `npm run tokens:check` | 检查生成物漂移和现有两端主题基线 |
| `npm run typecheck:storybook` | 独立检查配置和案例类型 |
| `npm run build-storybook` | 静态站输出到 storybook-static/ |
| `npm run test:storybook` | 构建后检查动效、索引、浏览器交互与无障碍 |
| `npm run check:storybook` | 从变量检查到浏览器验收的完整流程 |

浏览器测试首次使用前运行 `npx playwright install chromium`。已有 Chrome 的 PowerShell 环境也可设置 `$env:CHROME_CHANNEL='chrome'`。测试在本机临时启动静态预览，禁止预览发出站外请求。详见 [组件维护与交付](storybook/README.md)。

## 构建与发布

推送版本标签后，[安装包工作流](.github/workflows/build-installers.yml) 会先扫描密钥，再使用 electron-builder 并行构建 Windows 和 macOS 安装包。两个平台都构建成功后，工作流会创建 GitHub Release，并将安装包、差分文件和更新清单上传到更新服务器。

参阅 [项目结构](structure.md)、[架构说明](docs/architecture.md)、[TMDB 代理配置](docs/tmdb-proxy-selfhost.md) 和 [自托管更新服务](docs/self-hosted-updates.md)。

## 许可证

[MIT](LICENSE)
