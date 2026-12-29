import AppIcon from '@/components/common/AppIcon'
import tokens from '../generated/tokens.json'

export default { title: '01 Foundations｜基础规范/Design Tokens 设计变量' }
function Values({ data }: { data: Record<string, string | number> }) {
  return (
    <dl>
      {Object.entries(data).map(([key, val]) => (
        <div key={key} style={{ borderBottom: '1px solid var(--border)', paddingBlock: 12 }}>
          <dt>{key}</dt>
          <dd style={{ fontFamily: 'monospace', overflowWrap: 'anywhere' }}>{val}</dd>
        </div>
      ))}
    </dl>
  )
}
export function Color() {
  return (
    <main className="pk">
      <small>01 / COLOR & THEME</small>
      <h1>界面用色</h1>
      <p>左侧为浅色，右侧为深色。文字前景和实体强调色承担不同任务。</p>
      {Object.entries(tokens.light)
        .filter(([, v]) => v.startsWith('#'))
        .map(([k, v]) => (
          <div key={k} style={{ marginBlock: 24 }}>
            <code>--{k}</code>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {[v, tokens.dark[k as keyof typeof tokens.dark]].map((c, i) => (
                <figure key={i}>
                  <div
                    style={{ background: c, height: 56, borderRadius: 6, border: '1px solid var(--border)' }}
                  />
                  <figcaption>{c}</figcaption>
                </figure>
              ))}
            </div>
          </div>
        ))}
      <h2>Android · Material 3</h2>
      <div className="pk-grid">
        {Object.entries(tokens.android)
          .filter(([, v]) => String(v).startsWith('#'))
          .map(([k, v]) => (
            <div key={k}>
              <div style={{ height: 48, background: String(v), borderRadius: 6 }} />
              {k} · {v}
            </div>
          ))}
      </div>
    </main>
  )
}
export function Typography() {
  return (
    <main className="pk">
      <small>01 / TYPOGRAPHY</small>
      <h1>观影日记 2026</h1>
      <p>中文使用系统字体，数字可使用 Geist。移动端的字号与行高随系统字体缩放。</p>
      <Values data={tokens.type} />
      <h2>Compose · Body Medium</h2>
      <p>
        {tokens.android.bodySize} sp / {tokens.android.bodyLine} sp
      </p>
    </main>
  )
}
export function Layout() {
  const a = tokens.android
  return (
    <main className="pk">
      <small>01 / LAYOUT</small>
      <h1>间距、圆角与层级</h1>
      <h2>Android · 布局间距</h2>
      {Object.entries({
        pageMargin: a.pageMargin,
        gridGap: a.gridGap,
        fieldHeight: a.fieldHeight,
        radius: a.radius,
      }).map(([k, v]) => (
        <div key={k} className="pk-row" style={{ marginBlock: 12 }}>
          <div style={{ height: 12, width: v * 3, background: 'var(--accent)' }} />
          {k} · {v} dp
        </div>
      ))}
      <div className="pk-grid">
        <div>
          <h2>桌面 · 按钮</h2>
          <Values data={tokens.button} />
          <p>圆角、内边距、描边使用 px</p>
        </div>
        <div>
          <h2>浮层</h2>
          <Values data={tokens.modal} />
          <div className="pk-demo" style={{ boxShadow: 'var(--shadow-sm)' }}>
            --shadow-sm
          </div>
        </div>
      </div>
    </main>
  )
}
export function Icons() {
  return (
    <main className="pk">
      <small>01 / PULSOICON 7</small>
      <h1>图标与反馈</h1>
      <p>点击或用键盘激活 AppIcon。Android 使用同版本的 Compose 子集。</p>
      <div className="pk-grid">
        {(
          [
            'home',
            'search',
            'filter',
            'add',
            'edit',
            'star',
            'calendar',
            'close',
            'check',
            'eye',
            'trash',
            'clock',
          ] as const
        ).map((name) => (
          <button className="pk-control pk-row" style={{ padding: 20 }} key={name}>
            <AppIcon name={name} width={26} height={26} />
            {name}
          </button>
        ))}
      </div>
    </main>
  )
}
