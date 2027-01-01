import type { ReactNode } from 'react'
import previewSource from '../../android/app/src/debug/java/com/pianke/app/DesignPreview.kt?raw'
import { Copy } from '../motion/Studio'

export type AndroidPreviewScene = 'controls' | 'library' | 'sort' | 'dialog' | 'empty'

const images = import.meta.glob<string>('../generated/android/*.png', {
  eager: true,
  query: '?url',
  import: 'default',
})

// Read the real debug invocation from the runnable Android entry, never maintain a
// second call signature in the Storybook source.
function nativeUsage(component: string) {
  const lines = previewSource.split(/\r?\n/)
  const start = lines.findIndex(
    (line) => line.trim().startsWith(component + '(') || line.includes(') ' + component + ' '),
  )
  if (start < 0) throw new Error('找不到原生调用 ' + component)
  const first = lines[start].trim()
  const call = first.startsWith(component + '(') ? first : first.slice(first.indexOf(component))
  const rest = lines
    .slice(start + 1, start + (component === 'UpdateDialogContent' ? 2 : 1))
    .map((line) => line.trim())
  return [call, ...rest].join('\n    ')
}

export function AndroidStoryFrame({
  title,
  scene,
  file,
  component,
  check,
  event,
  children,
}: {
  title: string
  scene: AndroidPreviewScene
  file: string
  component: string
  check: string
  event: string
  children: ReactNode
}) {
  const demo = (
    <section className="ak-demo" aria-label="交互演示">
      <div className="ak-phone">
        <div className="ak-phone-content">{children}</div>
      </div>
      <p className="ak-event" role="status">
        最近操作：{event}
      </p>
    </section>
  )
  // The handbook embeds this story and provides its own heading and guidance.
  if (new URLSearchParams(location.search).has('handbook')) {
    return <main className="ak-page ak-embedded">{demo}</main>
  }
  const usage = nativeUsage(component)
  const launch =
    'adb -e shell am start -W -f 0x18000000 -n com.pianke.app.debug/com.pianke.app.DesignPreviewActivity --es scene ' +
    scene
  return (
    <main className="ak-page">
      <header className="ak-head">
        <p className="ak-kicker">03 / 移动端　·　网页交互演示</p>
        <h1>{title}</h1>
        <p className="ak-lead">
          可用鼠标、键盘或触屏直接操作；在「控件」中调整参数，在「操作记录」或下方状态行查看事件。
        </p>
      </header>
      <div className="ak-layout">
        {demo}
        <aside className="ak-reference" aria-label="原生对照与说明">
          <h2>原生渲染对照</h2>
          <p className="ak-note">
            下方画面来自当前 Compose 实现，在 Android
            模拟器中生成；随工具栏主题显示浅色或深色。它用于核对真实渲染与设备行为。
          </p>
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
          <h2>原生调用</h2>
          <p className="ak-source">
            <code>{file}.kt</code> · <code>{component}</code>
          </p>
          <pre>{usage}</pre>
          <div className="ak-copy-row">
            <Copy text={usage} />
          </div>
          <h2>交互验收</h2>
          <p>{check}</p>
          <p className="ak-note">
            网页组件以 React 复演 Compose 的视觉、状态与事件，属于交互模拟；系统返回、触觉与 TalkBack 仍需在
            Android 设备上复核。
          </p>
          <details className="ak-details">
            <summary>设备启动命令</summary>
            <pre>{launch}</pre>
            <Copy text={launch} label="复制启动命令" />
          </details>
        </aside>
      </div>
    </main>
  )
}
