import previewSource from '../../android/app/src/debug/java/com/pianke/app/DesignPreview.kt?raw'
import { Copy } from '../motion/Studio'

export default {
  id: '03-android｜移动端组件-components-原生规范',
  title: '03 移动端组件/原生组件',
  parameters: { controls: { disable: true } },
}

const images = import.meta.glob<string>('../generated/android/*.png', {
  eager: true,
  query: '?url',
  import: 'default',
})
type Scene = 'controls' | 'library' | 'sort' | 'dialog' | 'empty'
const previews: Record<Scene, string> = {
  controls: 'LightPreview / DarkPreview',
  library: 'LibraryPreview',
  sort: 'SortPreview',
  dialog: 'DialogPreview',
  empty: 'EmptyPreview',
}

// Read the invocation from the runnable debug source, never maintain a second implementation in JSX.
function nativePreview(title: string, scene: Scene, file: string, component: string, check: string) {
  const lines = previewSource.split(/\r?\n/)
  const start = lines.findIndex(
    (line) => line.trim().startsWith(component + '(') || line.includes(') ' + component + ' '),
  )
  if (start < 0) throw new Error('找不到原生调用 ' + component)
  const usage = lines
    .slice(start, start + (component === 'UpdateDialogContent' ? 2 : 1))
    .map((l) => l.trim())
    .join('\n    ')
  // NEW_TASK | MULTIPLE_TASK opens the selected scene even when another preview is in front.
  const launch =
    'adb -e shell am start -W -f 0x18000000 -n com.pianke.app.debug/com.pianke.app.DesignPreviewActivity --es scene ' + scene
  return function NativePreview() {
    return (
      <main className="pk">
        <small>03 / 移动端　·　原生渲染</small>
        <h1>{title}</h1>
        <div className="pk-grid">
          <figure className="native-preview">
            {(['light', 'dark'] as const).map((theme) => (
              <img
                key={theme}
                data-mode={theme}
                src={images['../generated/android/' + scene + '-' + theme + '.png']}
                alt={title + '在应用原生界面中的' + (theme === 'light' ? '浅色' : '深色') + '预览'}
              />
            ))}
          </figure>
          <section>
            <h2>应用源码</h2>
            <p>
              <code>{file}.kt</code> · <code>{component}</code>
            </p>
            <p>图像来自 Android 模拟器。使用顶部主题切换查看浅色和深色。网页只展示渲染结果。</p>
            <h2>原生预览调用</h2>
            <pre>{usage}</pre>
            <Copy text={usage} />
            <h2>交互验收</h2>
            <p>
              在 Android Studio 的调试版本中打开 <code>DesignPreview.kt</code>，运行{' '}
              <code>{previews[scene]}</code> 的交互预览。
            </p>
            <p>{check}</p>
            <p>已安装调试包并连接单台模拟器时，可直接启动此原生场景。</p>
            <pre>{launch}</pre>
            <Copy text={launch} label="复制启动命令" />
          </section>
        </div>
      </main>
    )
  }
}

// Preserve the original export keys so existing links continue to resolve.
export const Button = {
  name: '添加影片按钮',
  render: nativePreview(
    '添加影片按钮',
    'controls',
    'MainActivity',
    'Action',
    '触摸后滑出取消，再轻触一次，检查按压回弹。',
  ),
}
export const TextField = {
  name: '影片标题输入框',
  render: nativePreview(
    '影片标题输入框',
    'controls',
    'Forms',
    'Field',
    '输入长片名和中文组合文字，核对软键盘遮挡。',
  ),
}
export const Checkbox = {
  name: '分段选择',
  render: nativePreview(
    '分段选择',
    'controls',
    'MainActivity',
    'Segments',
    '选择想看、在看、已看完，核对单选状态。',
  ),
}
export const Switch = {
  name: '自动下载开关',
  render: nativePreview(
    '自动下载开关',
    'controls',
    'Account',
    'WifiDownloadSetting',
    '点击文字和开关，确认每次仅切换一次。',
  ),
}
export const TopAppBar = {
  name: '顶部返回栏',
  render: nativePreview(
    '顶部返回栏',
    'controls',
    'MainActivity',
    'Bar',
    '检查返回按钮的触摸范围和标题居中。',
  ),
}
export const BottomNavigation = {
  name: '底部导航',
  render: nativePreview(
    '底部导航',
    'library',
    'MainActivity',
    'HomeTabDock',
    '切换影院、追剧、日记和我的，核对选中图标和触觉。',
  ),
}
export const BottomSheet = {
  name: '排序弹层',
  render: nativePreview('排序弹层', 'sort', 'Cinema', 'SortSheet', '选择排序条件，下滑或返回关闭。'),
}
export const Dialog = {
  name: '更新弹窗',
  render: nativePreview(
    '更新弹窗',
    'dialog',
    'UpdateDialog',
    'UpdateDialogContent',
    '检查稍后提醒、跳过此版和关闭行为。预览不下载安装包。',
  ),
}
export const Snackbar = {
  name: '空片库',
  render: nativePreview(
    '空片库',
    'empty',
    'HomeDesign',
    'HomeEmptyLibrary',
    '检查空片库文案、字号缩放和添加入口。',
  ),
}
export const List = {
  name: '个人中心列表项',
  render: nativePreview(
    '个人中心列表项',
    'controls',
    'Account',
    'Option',
    '核对列表项间距、图标和整行点击范围。',
  ),
}
export const Card = {
  name: '最近观看卡片',
  render: nativePreview(
    '最近观看卡片',
    'library',
    'HomeDesign',
    'HomeRecentCard',
    '检查无海报时的占位和观看进度。',
  ),
}
export const FloatingActionButton = {
  name: '底部添加按钮',
  render: nativePreview(
    '底部添加按钮',
    'library',
    'MainActivity',
    'HomeTabDock',
    '检查底部添加按钮位置、按压回弹和系统手势区。',
  ),
}
