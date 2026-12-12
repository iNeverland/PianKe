# 🎬 PianKe（片刻）

片刻是一款面向 Windows 和 macOS 的个人影视收藏与观影日记应用。你可以把想看的电影收进片单，记录每集进度，也可以按片名或日期回看短评和截图。

**[下载 v2.1.7](https://github.com/iNeverland/PianKe/releases/tag/v2.1.7)** · [全部版本](https://github.com/iNeverland/PianKe/releases)

Windows 用户下载 `.exe` 安装包，macOS 用户下载 `.dmg`。已安装的用户可以在设置中检查更新。

## v2.1.7 更新

- **首页**　搜索框向左展开，搜索、筛选和排序图标在点击时保持原位。按 Esc 可收起搜索框或菜单。
- **观影日记**　片名搜索移到日期筛选右侧。匹配多部影片时，可以继续选择具体影片。再次点击同一日期按钮即可收起日历。
- **追剧记录**　短评改为带四边描边的多行输入框，点击「短评」即可开始输入。
- **界面与交互**　侧边栏和下拉菜单采用磨砂玻璃背景，统一使用 Arco 图标。调整按钮和日历格子的文字对齐，缩短列表入场时间，优化弹窗开合和键盘焦点，并适配系统的减少动态效果设置。

## 使用指南

| 想做什么 | 操作 |
| --- | --- |
| 添加影视 | 点击「添加」或按 `Ctrl + N`，手动填写信息或从 TMDB 导入 |
| 查找影片 | 在首页按 `Ctrl + K` 或 `Ctrl + F`，输入片名，再按类型、状态或个人评分筛选 |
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

## 构建与发布

推送版本标签后，[安装包工作流](.github/workflows/build-installers.yml) 会先扫描密钥，再使用 electron-builder 并行构建 Windows 和 macOS 安装包。两个平台都构建成功后，工作流会创建 GitHub Release，并将安装包、差分文件和更新清单上传到更新服务器。

参阅 [项目结构](structure.md)、[架构说明](docs/architecture.md)、[TMDB 代理配置](docs/tmdb-proxy-selfhost.md) 和 [自托管更新服务](docs/self-hosted-updates.md)。

## 许可证

[MIT](LICENSE)
