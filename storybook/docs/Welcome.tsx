import brandIcon from '../../resources/icon.png'
import pkg from '../../package.json'
import tokens from '../generated/tokens.json'
import { docHref } from './links'

const stats = [
  { value: '15', label: '桌面端组件示例' },
  { value: '12', label: 'Android 交互示例' },
  { value: '4', label: '动效调试台' },
  { value: '3', label: '主题模式' },
]

const chapters = [
  {
    index: '01',
    title: '基础规范',
    description: '颜色、字体与跨平台共享的设计变量，先建立共同的度量。',
    meta: '色彩 · 字体 · 变量',
    href: docHref('01-基础规范-00-颜色与排版--使用文档'),
  },
  {
    index: '02',
    title: '桌面端组件',
    description: '直接导入应用的 15 个真实 React 组件，调节控件、观察事件与焦点。',
    meta: '15 个示例',
    href: docHref('02-桌面端组件-00-组件来源--使用文档'),
  },
  {
    index: '03',
    title: '移动端组件',
    description: '用网页复演 12 个 Android 组件，对照 Compose 调用与原生画面。',
    meta: '12 个交互示例',
    href: docHref('03-移动端组件-00-原生验收--使用文档'),
  },
  {
    index: '04',
    title: '动效',
    description: '在同一时间轴上比较时长、贝塞尔曲线、弹簧与转场节奏。',
    meta: '4 个动效调试台',
    href: docHref('04-动效-00-动效原则--使用文档'),
  },
  {
    index: '05',
    title: '交互规范',
    description: '从进入、触发、反馈到焦点恢复，沉淀可核对的交互准则。',
    meta: '验收 · 模板',
    href: docHref('05-交互规范-00-交互验收--使用文档'),
  },
  {
    index: '06',
    title: '设计模式',
    description: '片库、加载、空状态与失败提示，组合成完整的页面体验。',
    meta: '页面状态',
    href: docHref('06-设计模式-00-页面状态--使用文档'),
  },
]

const principles = [
  ['阅读优先', '让海报、片名和日记成为阅读焦点，界面元素退到内容之后。'],
  ['克制的强调', '品牌橙只承担实体强调；小号文字使用更深的强调文字色保证对比。'],
  ['可感知的反馈', '按压、弹层、焦点和读屏提示共同组成完整的操作回应。'],
  ['跨端共享', '一份设计变量生成 CSS、JSON 与 Compose 值，减少平台之间的漂移。'],
]

const swatches = [
  tokens.light['bg-primary'],
  tokens.light['accent'],
  tokens.dark['accent-text'],
  tokens.light['on-accent'],
  tokens.dark['bg-primary'],
  tokens.light['text-primary'],
  tokens.dark['text-primary'],
]

export function Welcome() {
  return (
    <article className="ds-page ds-welcome">
      <section className="ds-hero" aria-labelledby="ds-welcome-title">
        <div className="ds-hero-copy">
          <p className="ds-hero-eyebrow">
            <img src={brandIcon} alt="" width={32} height={32} />
            <span>PIANKE DESIGN SYSTEM</span>
            <span className="ds-hero-sep" aria-hidden="true">
              /
            </span>
            <span>v{pkg.version}</span>
          </p>
          <h1 id="ds-welcome-title" className="ds-hero-title">
            片刻设计系统
          </h1>
          <p className="ds-hero-lead">
            为桌面端与 Android 建立同一套视觉与交互语言。暖白纸张、克制的品牌橙与清晰的层级，让海报和日记始终是界面主角。
          </p>
          <div className="ds-hero-actions">
            <a
              className="ds-hero-cta"
              href={docHref('02-桌面端组件-00-组件来源--使用文档')}
              target="_top"
            >
              开始浏览组件
              <span aria-hidden="true">→</span>
            </a>
            <a className="ds-hero-link" href={docHref('03-移动端组件-00-原生验收--使用文档')} target="_top">
              Android 交互示例 <span aria-hidden="true">↗</span>
            </a>
            <a className="ds-hero-link" href={docHref('01-基础规范-00-颜色与排版--使用文档')} target="_top">
              设计变量 <span aria-hidden="true">↗</span>
            </a>
          </div>
        </div>
        <div className="ds-hero-art" aria-hidden="true">
          <div className="ds-art-halo" />
          <div className="ds-art-poster">
            <div className="ds-art-poster-head">
              <span className="ds-art-poster-badge">剧集</span>
              <span>2026</span>
            </div>
            <div className="ds-art-poster-play">
              <span />
            </div>
            <div>
              <p className="ds-art-poster-title">远方来信</p>
              <p className="ds-art-poster-meta">一段跨越时间的银幕旅程</p>
              <div className="ds-art-poster-progress">
                <span />
              </div>
            </div>
          </div>
          <div className="ds-art-motion">
            <div className="ds-art-motion-head">
              <span>弹簧响应</span>
              <span className="ds-art-dot" />
            </div>
            <svg viewBox="0 0 220 78" role="presentation" focusable="false">
              <line x1="2" y1="68" x2="218" y2="68" />
              <line x1="2" y1="68" x2="2" y2="8" />
              <path d="M2 64 C 26 64 30 24 52 24 C 78 24 82 68 108 50 C 130 34 140 12 162 30 C 180 44 194 52 218 36" />
              <circle cx="218" cy="36" r="3.5" />
            </svg>
            <div className="ds-art-motion-meta">
              <span>damping 0.8</span>
              <span>stiffness 380</span>
            </div>
          </div>
          <div className="ds-art-tokens">
            <div className="ds-art-tokens-head">
              <span>设计变量</span>
              <span>Light / Dark</span>
            </div>
            <div className="ds-art-swatches">
              {swatches.map((color, index) => (
                <span key={color + index} className="ds-art-swatch" style={{ background: color }} />
              ))}
            </div>
            <div className="ds-art-tokens-meta">CSS / JSON / Compose</div>
          </div>
        </div>
      </section>

      <div className="ds-stats" aria-label="设计系统概况">
        {stats.map((stat) => (
          <div key={stat.label} className="ds-stat">
            <span className="ds-stat-value">{stat.value}</span>
            <span className="ds-stat-label">{stat.label}</span>
          </div>
        ))}
      </div>

      <section className="ds-section" aria-labelledby="ds-chapters-title">
        <div className="ds-section-head">
          <p className="ds-section-eyebrow">EXPLORE THE SYSTEM</p>
          <h2 id="ds-chapters-title" className="ds-h2">
            从一个设计问题出发
          </h2>
          <p>七个章节按工作方式组织：查规范、挑组件、调节奏、验交互、看完整页面。</p>
        </div>
        <div className="ds-chapter-grid">
          {chapters.map((chapter) => (
            <a key={chapter.index} className="ds-chapter" href={chapter.href} target="_top">
              <span className="ds-chapter-top">
                <span>{chapter.index}</span>
                <span className="ds-chapter-arrow" aria-hidden="true">
                  ↗
                </span>
              </span>
              <h3>{chapter.title}</h3>
              <p>{chapter.description}</p>
              <span className="ds-chapter-meta">{chapter.meta}</span>
            </a>
          ))}
        </div>
      </section>

      <section className="ds-section" aria-labelledby="ds-principles-title">
        <div className="ds-section-head">
          <p className="ds-section-eyebrow">DESIGN PRINCIPLES</p>
          <h2 id="ds-principles-title" className="ds-h2">
            四条不变的原则
          </h2>
          <p>它们约束每一个组件、每一段动效，也决定什么时候应该保持安静。</p>
        </div>
        <div className="ds-principles">
          {principles.map(([title, text], index) => (
            <div key={title} className="ds-principle">
              <span className="ds-principle-kicker">{String(index + 1).padStart(2, '0')}</span>
              <h3>{title}</h3>
              <p>{text}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="ds-footer">
        <span>当前基线：桌面端 {pkg.version} · Android 0.1.9 · React + Compose</span>
        <a href="https://github.com/iNeverland/PianKe" target="_blank" rel="noreferrer">
          GitHub 仓库 <span aria-hidden="true">↗</span>
        </a>
      </footer>
    </article>
  )
}
