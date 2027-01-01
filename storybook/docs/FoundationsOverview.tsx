import tokens from '../generated/tokens.json'
import { docHref, storyHref } from './links'

const light = tokens.light as Record<string, string>
const dark = tokens.dark as Record<string, string>
const android = tokens.android as Record<string, string | number>

const colorTokens: { key: string; label: string; role: string }[] = [
  { key: 'bg-primary', label: '页面背景', role: '纸张与画布的底色' },
  { key: 'accent', label: '品牌强调', role: '实体填充与选中态' },
  { key: 'on-accent', label: '强调色上的文字', role: '橙色实体上的墨色' },
  { key: 'accent-text', label: '强调文字', role: '链接、标签与选中文字' },
  { key: 'text-primary', label: '正文文字', role: '主要内容与标题' },
  { key: 'border-control', label: '控件边界', role: '输入框与控件的轮廓' },
  { key: 'shadow-sm', label: '柔和阴影', role: '卡片与浮层的轻抬升' },
]

const androidColors = [
  ['brandLight', '浅色品牌色'],
  ['brandDark', '深色品牌色'],
  ['pageLight', '浅色页面背景'],
  ['surfaceDark', '深色表面'],
  ['onBrand', '品牌色上的文字'],
  ['textLight', '浅色强调文字'],
  ['textDark', '深色强调文字'],
] as const

const androidMetrics = [
  ['pageMargin', '页面边距', 'dp'],
  ['gridGap', '栅格间距', 'dp'],
  ['radius', '圆角', 'dp'],
  ['fieldHeight', '输入框高度', 'dp'],
  ['bodySize', '正文字号', 'sp'],
  ['bodyLine', '正文行高', 'sp'],
] as const

const typeFacts: [string, string][] = [
  ['正文字体', tokens.type.family],
  ['正文行高', String(tokens.type.lineHeight)],
  ['按钮文字', `${tokens.type.buttonSize} / ${tokens.type.buttonWeight}`],
  ['Android 正文', `${tokens.android.bodySize} sp / ${tokens.android.bodyLine} sp`],
]

const motionFacts = [
  { label: '进入', value: `${tokens.motion.enter} ms`, note: '浮层、提示与展开' },
  { label: '退出', value: `${tokens.motion.exit} ms`, note: '减少离开时的等待' },
  { label: '默认缓动', value: tokens.motion.easing, note: 'ease-out 方向' },
]

const springLabels: Record<string, string> = {
  fastSpatial: '快速位移',
  spatial: '位移',
  slowSpatial: '缓慢位移',
  fastEffects: '快速效果',
  effects: '效果',
  slowEffects: '缓慢效果',
}

const springs = Object.entries(tokens.spring).map(([key, spring]) => {
  const value = spring as { ratio: number; stiffness: number }
  return { key, label: springLabels[key] ?? key, ...value }
})

const rules: [string, string][] = [
  ['深浅分别核对', '浅色纸张与深色画布各自校验，不能只把背景色互换。'],
  ['橙色分工明确', '实体填充使用 brand 橙；小号正文改用更深的 accent-text，不直接复用填充色。'],
  ['平台单位不同', '桌面按 CSS px 与 ms，Android 距离按 dp、字阶按 sp；原生行为仍以设备实测为准。'],
]

function SectionHead({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return (
    <div className="ds-section-head">
      <p className="ds-section-eyebrow">{eyebrow}</p>
      <h2 className="ds-h2">{title}</h2>
      <p>{description}</p>
    </div>
  )
}

export function FoundationsOverview() {
  return (
    <article className="ds-page ds-foundations">
      <header className="ds-doc-head">
        <div>
          <p className="ds-eyebrow">01 / 基础规范</p>
          <h1 className="ds-title">颜色与排版</h1>
          <p className="ds-lead">
            中文使用更纱黑体 UI SC，英文和数字使用 Geist。浅色主题中，桌面端使用暖白纸张背景，移动端使用浅灰背景。品牌橙用于强调，小号文字使用更深的强调色。
          </p>
        </div>
        <nav className="ds-doc-links" aria-label="相关实时示例">
          <a href={storyHref('01-foundations｜基础规范-design-tokens-设计变量--color')} target="_top">
            色彩与主题 <span aria-hidden="true">↗</span>
          </a>
          <a href={storyHref('01-foundations｜基础规范-design-tokens-设计变量--typography')} target="_top">
            字体排版 <span aria-hidden="true">↗</span>
          </a>
          <a href={storyHref('01-foundations｜基础规范-design-tokens-设计变量--layout')} target="_top">
            布局与间距 <span aria-hidden="true">↗</span>
          </a>
          <a href={storyHref('04-motion｜动效-studio-调试台--spring')} target="_top">
            动效调试台 <span aria-hidden="true">↗</span>
          </a>
        </nav>
      </header>

      <nav className="ds-jump" aria-label="本页目录">
        <span>本页目录</span>
        <a href="#ds-colors">主题色</a>
        <a href="#ds-android">Android 变量</a>
        <a href="#ds-typography">字体与字阶</a>
        <a href="#ds-motion">动效节奏</a>
        <a href="#ds-rules">使用规则</a>
      </nav>

      <section id="ds-colors" className="ds-section">
        <SectionHead
          eyebrow="01 / 色彩系统"
          title="浅色与深色，一套语义"
          description="两套主题共享同一组语义变量。浅色像纸张，深色像放映厅；橙色在两边都保持同样的识别度。"
        />
        <div className="ds-table-wrap">
          <table className="ds-table">
          <thead>
            <tr>
              <th scope="col">语义</th>
              <th scope="col">浅色</th>
              <th scope="col">深色</th>
              <th scope="col">用途</th>
            </tr>
          </thead>
          <tbody>
            {colorTokens.map((token) => (
              <tr key={token.key}>
                <td>
                  <code>--{token.key}</code>
                  <span className="ds-token-label">{token.label}</span>
                </td>
                {[light[token.key], dark[token.key]].map((value, index) => (
                  <td key={index}>
                    <span className="ds-value">
                      {token.key === 'shadow-sm' ? (
                        <span className="ds-shadow-preview" style={{ boxShadow: value }}>
                          Aa
                        </span>
                      ) : (
                        <span className="ds-swatch" style={{ background: value }} />
                      )}
                      <code>{value}</code>
                    </span>
                  </td>
                ))}
                <td>{token.role}</td>
              </tr>
            ))}
          </tbody>
          </table>
        </div>
        <p className="ds-caption">以上数值来自 storybook/generated/tokens.json；运行 npm run tokens:build 重新生成。</p>
      </section>

      <section id="ds-android" className="ds-section">
        <SectionHead
          eyebrow="02 / Android"
          title="Material 3 上的片刻语言"
          description="Android 侧保留相同的品牌语义，同时采用 Material 3 的表面层级、系统字体缩放与 dp / sp 单位。"
        />
        <div className="ds-swatch-grid">
          {androidColors.map(([key, label]) => (
            <div key={key} className="ds-swatch-card">
              <span className="ds-android-swatch" style={{ background: String(android[key]) }} />
              <strong>{label}</strong>
              <code>{String(android[key])}</code>
            </div>
          ))}
        </div>
        <div className="ds-metrics">
          {androidMetrics.map(([key, label, unit]) => (
            <div key={key} className="ds-metric">
              <span className="ds-metric-value">
                {String(android[key])} {unit}
              </span>
              <span className="ds-metric-label">{label}</span>
            </div>
          ))}
        </div>
      </section>

      <section id="ds-typography" className="ds-section">
        <SectionHead
          eyebrow="03 / 字体与字阶"
          title="更纱黑体 UI SC 与 Geist"
          description="片名与正文使用更纱黑体，英文片名、年份、集数和评分使用 Geist。代码示例保留等宽字体。"
        />
        <div className="ds-type-panel">
          <div className="ds-type-sample">
            <span className="ds-type-sample-kicker">片刻 · 观影日记</span>
            <p className="ds-type-sample-title">
              记录每一次
              <br />
              心动的片刻
            </p>
            <p className="ds-type-sample-body">
              今年看过的最动人的一幕，发生在雨后的旧影院。走出门时，天已经黑了。
            </p>
            <div className="ds-type-sample-meta">
              <span>标题 20 / 28</span>
              <span>正文 14 / 22</span>
              <span>说明 12 / 18</span>
            </div>
          </div>
          <dl className="ds-facts">
            {typeFacts.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  <code>{value}</code>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section id="ds-motion" className="ds-section">
        <SectionHead
          eyebrow="04 / 动效节奏"
          title="进入慢一点，退出快一点"
          description="位移允许适当回弹，透明度不应超出有效范围。实验参数只用于比较，不会修改应用默认值。"
        />
        <div className="ds-motion-grid">
          {motionFacts.map((item) => (
            <div key={item.label} className="ds-motion-card">
              <span className="ds-motion-label">{item.label}</span>
              <code className="ds-motion-value">{item.value}</code>
              <span className="ds-motion-note">{item.note}</span>
            </div>
          ))}
        </div>
        <div className="ds-springs">
          {springs.map((spring) => (
            <span key={spring.key} className="ds-spring">
              <strong>{spring.label}</strong>
              <span>
                阻尼比 {spring.ratio} · 刚度 {spring.stiffness}
              </span>
            </span>
          ))}
        </div>
        <p className="ds-caption">
          在 <a href={storyHref('04-motion｜动效-studio-调试台--spring')} target="_top">弹簧响应调试台</a> 中调整阻尼比与刚度。
        </p>
      </section>

      <section id="ds-rules" className="ds-section">
        <SectionHead eyebrow="05 / 使用规则" title="先选语义，再选颜色" description="让变量承担主题切换，让组件只关心自己要表达的角色。" />
        <div className="ds-principles">
          {rules.map(([title, text], index) => (
            <div key={title} className="ds-principle">
              <span className="ds-principle-kicker">{String(index + 1).padStart(2, '0')}</span>
              <h3>{title}</h3>
              <p>{text}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="ds-footer">
        <span>更深入的值与代码约定请参阅仓库内的设计系统维护指南。</span>
        <a href={docHref('00-概览-00-片刻设计系统--使用文档')} target="_top">
          返回概览 <span aria-hidden="true">↗</span>
        </a>
      </footer>
    </article>
  )
}
