import ActionButton from '@/components/common/ActionButton'
import Panel from '@/components/common/Panel'
import AppIcon from '@/components/common/AppIcon'
import tokens from '../generated/tokens.json'

export default { id: '01-foundations｜基础规范-design-tokens-设计变量', title: '01 基础规范/设计变量' }
const labels: Record<string, string> = {
  family: '字体',
  lineHeight: '行高',
  buttonSize: '按钮字号',
  buttonWeight: '按钮字重',
  level: '层级',
  shade: '遮罩不透明度',
  enter: '进入',
  exit: '退出',
  radius: '圆角',
  padding: '内边距',
  border: '描边',
  fontSize: '字号',
  weight: '字重',
  brandLight: '浅色品牌色',
  brandDark: '深色品牌色',
  pageLight: '浅色页面背景',
  surfaceDark: '深色表面',
  onBrand: '品牌色上的文字',
  textLight: '浅色模式文字',
  textDark: '深色模式文字',
  pageMargin: '页面边距',
  gridGap: '网格间距',
  fieldHeight: '输入框高度',
  home: '首页',
  search: '搜索',
  filter: '筛选',
  add: '添加',
  edit: '编辑',
  star: '收藏',
  calendar: '日历',
  close: '关闭',
  check: '确认',
  eye: '查看',
  trash: '删除',
  clock: '时间',
}
function Values({ data }: { data: Record<string, string | number> }) {
  return (
    <dl>
      {Object.entries(data).map(([key, val]) => (
        <div key={key} style={{ borderBottom: '1px solid var(--border)', paddingBlock: 12 }}>
          <dt>{labels[key] ?? key}</dt>
          <dd style={{ fontFamily: 'monospace', overflowWrap: 'anywhere' }}>{val}</dd>
        </div>
      ))}
    </dl>
  )
}
export const Color = { name: '色彩与主题', render: ColorDemo }
function ColorDemo() {
  return (
    <main className="pk">
      <small>01 / 色彩与主题</small>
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
              {labels[k] ?? k} · {v}
            </div>
          ))}
      </div>
    </main>
  )
}
export const Typography = { name: '字体排版', render: TypographyDemo }
function TypographyDemo() {
  return (
    <main className="pk">
      <small>01 / 字体排版</small>
      <h1>观影日记 2026</h1>
      <p>中文使用更纱黑体 UI SC，英文和数字使用 Geist。移动端的字号与行高随系统字体缩放。</p>
      <Values data={tokens.type} />
      <h2>移动端 · 中号正文</h2>
      <p>
        {tokens.android.bodySize} sp / {tokens.android.bodyLine} sp
      </p>
    </main>
  )
}
export const Layout = { name: '布局与间距', render: LayoutDemo }
function LayoutDemo() {
  const a = tokens.android
  return (
    <main className="pk">
      <small>01 / 布局与间距</small>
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
          {labels[k] ?? k} · {v} dp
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
          <Panel className="form-section-card" style={{ boxShadow: 'var(--shadow-sm)' }}>
            --shadow-sm
          </Panel>
        </div>
      </div>
    </main>
  )
}
export const Icons = { name: '图标', render: IconsDemo }
function IconsDemo() {
  return (
    <main className="pk">
      <small>01 / 图标</small>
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
          <ActionButton className="btn btn-secondary" key={name}>
            <AppIcon name={name} width={26} height={26} />
            {labels[name]}
          </ActionButton>
        ))}
      </div>
    </main>
  )
}
