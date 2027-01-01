# 片刻设计系统维护指南

## 全局字体

中文使用更纱黑体 UI SC，英文和数字使用 Geist。Android、桌面端和文档共用本地字体，未覆盖的字符由系统回退。代码块沿用等宽字体。

- `PianKe UI` 是打包用的字体族名。常规、半粗、粗体分别对应 400、600、700。Android 使用 `android/app/src/main/res/font` 下的 TTF，桌面端和 Storybook 使用 `public/fonts` 下的 WOFF2，主要网页界面还优先使用 Geist 可变字体。
- 常规构建直接使用仓库中的字体文件。更新时，将 [SarasaUiSC-TTF-Unhinted-1.0.44.7z](https://github.com/be5invis/Sarasa-Gothic/releases/tag/v1.0.44) 的三个正体文件和该版本的 `LICENSE` 放在同一目录，按 `scripts/build-ui-fonts.py` 中的说明重新生成。保留两份 OFL 许可，更新 Android 原生对照图后运行 `npm run check:storybook`。

## 组件目录

「组件来源」和「原生验收」共用 `docs/Handbook.tsx`。在目录中按名称、用途或文件路径查找，方向键移动焦点，Enter 选中。可切换预览主题或重置交互，桌面按钮还可选择五种状态。切换主题会重新加载当前示例。「实现与样式」可复制源码路径，「打开完整示例」进入同一示例的独立页面。

目录每次只嵌入一条 Story。新增组件时，在 `docs/componentEntries.ts` 登记现有 Story 的标识、源码路径和使用说明。保留既有链接，避免在文档中另写一套组件。移动端的紧凑预览和完整示例共用 `android/StoryFrame.tsx` 中的演示区域。

## 预览和验收

在仓库根目录执行 `npm ci`、`npm run storybook`。桌面应用用 `npm run dev` 单独启动。设计系统的七组导航对应概览、基础、桌面、Android、动效、交互和模式。使用工具栏切换主题、设备尺寸和全屏，组件的「使用文档」和「代码」面板查看用法。选择「控件」修改参数，「操作记录」查看事件。

- 桌面示例直接引用应用页面与组件。请在 `src` 修改界面，在示例中仅提供状态、参数和事件。预览的账号、只读片库和窗口边界由 `.storybook/vite.config.ts` 隔离，不能替换界面组件。
- 移动端共用 Compose 函数。Android Studio 选择调试版，打开 `DesignPreview.kt` 运行原生交互预览。Storybook 的 12 项由 `storybook/android/` 中的 React 组件复演视觉、状态与事件，同时保留原生截图和 Kotlin 调用对照；网页演示不是 Compose 运行时，主操作按钮在网页中使用共享的 `onBrand` 墨色以保证对比度，原生截图保留当前 Compose 配色。外部系统交互、系统返回、触觉与 TalkBack 在设备上复核。修改 Compose 组件时，同步更新网页复刻并重新生成原生截图。
- 概览欢迎页与「颜色与排版」分别由 `storybook/docs/Welcome.tsx`、`FoundationsOverview.tsx` 从 `package.json` 与 `storybook/generated/tokens.json` 生成；章节导航卡片复用 `ChapterLinks.tsx`。新增或调整说明页后运行 `npm run check:storybook` 复核文档入口与链接。

- 动效页提供时间轴、暂停、重播、循环、参数复制与代码复制。按下和取消走不同的原生弹簧。调节阻尼比会反算阻尼系数，质量或刚度变动时保留系数并更新比值。Compose 以单位质量表示，位置和速度需按目标密度一起换算。响应图示意连续物理过程，停止时间以各平台真实渲染为准。
- 交互文档以 docs/Spec.mdx 为模板。正式规则缺失时写明待确认。关联 Figma 时在表格第 15 项填入有访问权限的节点链接，禁止写入个人令牌。

### 更新原生画面

使用 SDK 36、JDK 21 和一台仅用于预览的空白 Android 模拟器。设置 `ANDROID_HOME`，在仓库根目录执行以下命令。将设备号替换为自己的模拟器编号，确认没有打开个人内容。

```powershell
android\gradlew.bat -p android :app:assembleDebug
adb -s emulator-5584 install -r android/app/build/outputs/apk/debug/app-debug.apk
node scripts/capture-android-previews.mjs emulator-5584
```

脚本只启动调试版的预览入口，检查前台窗口并截取五个场景的两套主题。核对 `storybook/generated/android` 中的画面后与源文件一起提交。静态网站不携带设备控制接口。

## 设计变量

修改 tokens/primitive.json 原值、semantic.json 平台语义或 component.json 组件引用。保留两端不同的主题值。色值按六位 RGB 记录，Compose 补不透明 alpha，透明度单列。桌面距离为 CSS px，Android 距离为 dp、字体为 sp，时间为 ms。已提取品牌、表面、文字、描边、阴影、按钮、布局及浮层动效等基础值。特殊图表色与复杂色彩混合仍由原样式维护。

1. 执行 `npm run tokens:build`，复核 src/generated/tokens.css、storybook/generated/tokens.json 和 Android 的 DesignTokens.kt。生成物随源文件提交，客户端可直接独立构建。
2. 运行 `npm run check:storybook`、`npm run audit:contrast`、`npm run check`，对照浅色、手动深色、系统深色及按键焦点。实验参数未经设计确认不得替换产品值。
3. 在 android 目录执行 `./gradlew :app:testDebugUnitTest :app:testReleaseUnitTest :app:assembleDebug :app:assembleRelease :app:lintDebug :app:lintRelease`。Windows 使用 gradlew.bat。需要 SDK 36 和兼容 JDK。不要用发布脚本执行验收。

## 独立静态交付

执行 `npm run build-storybook`，以 HTTP 服务托管 storybook-static/ 根目录。不能直接双击 HTML。CI 仅在手动触发时生成保留七天的构建附件，附件权限继承仓库，公开仓库不得用来分发内部资料。

Vercel 使用单独项目，根目录选仓库根目录，框架选 Other，安装命令 npm ci，构建命令 npm run tokens:check && npm run build-storybook，输出 storybook-static。仓库中的 storybook/vercel.json 记录独立项目配置。若从本地交付，仅在生成的 storybook-static 目录中执行 `vercel`，不要上传仓库根目录或 output。须先确认目标项目、启用访问控制并取得发布许可。该命令会上传静态产物，不属于本地验证。生产域名与预览地址都应要求身份验证。仓库未配置自动公开发布。
