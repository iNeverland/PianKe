import { useContext, useEffect, useId, useRef, useState } from 'react'
import { DocsContext } from '@storybook/addon-docs/blocks'
import { GLOBALS_UPDATED, UPDATE_GLOBALS } from 'storybook/internal/core-events'
import { Copy } from '../motion/Studio'
import AppIcon from '@/components/common/AppIcon'
import { desktop, mobile, type ComponentEntry } from './componentEntries'
import { docHref, storyHref } from './links'
import './handbook.css'

const buttonStates = {
  default: '默认状态',
  disabled: '禁用',
  loading: '加载中',
  danger: '危险操作',
  focused: '聚焦',
}

function storyId(slug: string, android: boolean, variant: string) {
  const section = android
    ? '03-android｜移动端组件-components-原生规范'
    : slug === 'default'
      ? '02-desktop｜桌面端组件-button-按钮'
      : '02-desktop｜桌面端组件-controls-控件'
  return section + '--' + (slug === 'default' ? variant : slug)
}

type Selection = { entry: ComponentEntry; android: boolean }

function Preview({
  entry,
  android,
  variant,
  onVariant,
}: Selection & {
  variant: string
  onVariant: (value: string) => void
}) {
  const { channel } = useContext(DocsContext)
  const [theme, setTheme] = useState<string>(
    () => channel.last(GLOBALS_UPDATED)?.[0]?.globals.theme ?? 'light',
  )
  useEffect(() => {
    const sync = ({ globals }: { globals: { theme?: string } }) => {
      if (globals.theme) setTheme(globals.theme)
    }
    channel.on(UPDATE_GLOBALS, sync)
    return () => {
      channel.off(UPDATE_GLOBALS, sync)
    }
  }, [channel])
  const [revision, reset] = useState(0)
  const id = storyId(entry.slug, android, variant)
  const query = new URLSearchParams({
    id,
    viewMode: 'story',
    handbook: '1',
    globals: 'theme:' + theme,
  })
  const tall = android
    ? ['dialog', 'bottom-sheet', 'snackbar'].includes(entry.slug)
    : ['dropdown', 'context-menu', 'sidebar', 'tooltip'].includes(entry.slug)
  return (
    <div className="hb-preview">
      <div className="hb-bar">
        {entry.slug === 'default' ? (
          <select aria-label="按钮状态" value={variant} onChange={(event) => onVariant(event.target.value)}>
            {Object.entries(buttonStates).map(([slug, label]) => (
              <option key={slug} value={slug}>
                {label}
              </option>
            ))}
          </select>
        ) : (
          <span>{theme === 'system' ? '跟随系统' : '交互演示'}</span>
        )}
        <div role="group" aria-label="预览主题">
          <button aria-pressed={theme === 'light'} onClick={() => setTheme('light')}>
            <AppIcon name="sun" />
            浅色
          </button>
          <button aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}>
            <AppIcon name="moon" />
            深色
          </button>
        </div>
        <button
          onClick={() => {
            onVariant('default')
            reset(revision + 1)
          }}
          aria-label="重置示例"
          title="重置示例"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            aria-hidden="true"
          >
            <path d="M2 2v5h5M2 7a6 6 0 1 1 1 4" />
          </svg>
        </button>
      </div>
      <iframe
        key={query.toString() + revision}
        title={entry.title + '交互演示'}
        src={'./iframe.html?' + query}
        height={tall ? 480 : android || entry.slug === 'dialog' ? 320 : 216}
      />
    </div>
  )
}

const tabs = ['使用指南', '实现与样式', '交互验收']
function Guidance({ entry, android }: Selection) {
  const [active, select] = useState(0)
  const id = useId()
  const tablist = useRef<HTMLDivElement>(null)
  const { title, use, avoid, check, source, tryIt } = entry
  const groups = [
    [
      ['功能定义', entry.definition],
      ['使用场景', use],
      ['不适用场景', avoid],
      ['操作步骤', tryIt],
      [
        '状态',
        android
          ? '在完整示例的「控件」中修改初始参数，核对最近操作。'
          : '切换浅色和深色，核对默认、悬停与键盘聚焦状态。',
      ],
    ],
    [
      [
        '实现代码',
        <div className="hb-file">
          <code>{source}</code>
          <code>{entry.file}</code>
          <Copy key={entry.file} text={entry.file} label="复制路径" />
        </div>,
      ],
      [
        '视觉规范',
        android
          ? 'PianKeTheme 使用 dp 表示尺寸、sp 表示字号。网页演示读取 Android 设计变量。'
          : '直接继承 App 的组件样式与主题变量。打开完整示例，在「代码」面板查看调用。',
      ],
      [
        '动效',
        android
          ? '在设备上核对 CinemaMotion 与 PressFeedback，未定义参数待确认。'
          : '浮层参考进入 180 ms、退出 120 ms。以组件实际样式为准。',
      ],
      [
        '平台差异',
        android
          ? '完整示例提供 Kotlin 调用及原生截图。修改 Compose 后需重新生成截图并核对网页演示。'
          : '浏览器只记录窗口事件。系统窗口行为需要在 Electron 中核对。',
      ],
      ['Figma 设计稿', '待确认'],
    ],
    [
      [
        '触发',
        android ? '轻触或使用无障碍操作，网页可用指针和键盘试用。' : '用指针和键盘分别操作，检查焦点路径。',
      ],
      ['行为与反馈', tryIt],
      ['验收标准', check],
      ['异常和边界', '检查快速重复操作、中途中断、长文案与窄视口。'],
      ['触觉', android ? '在真机检查系统返回、触觉与 TalkBack 播报。' : '无'],
    ],
  ]
  return (
    <>
      <div className="hb-tabs" role="tablist" ref={tablist} aria-label={title + '文档'}>
        {tabs.map((label, index) => (
          <button
            key={label}
            role="tab"
            id={id + index}
            aria-selected={index === active}
            tabIndex={index === active ? 0 : -1}
            aria-controls={id + 'panel'}
            onClick={() => select(index)}
            onKeyDown={(event) => {
              const next = new Map([
                ['ArrowLeft', (index + tabs.length - 1) % tabs.length],
                ['ArrowRight', (index + 1) % tabs.length],
                ['Home', 0],
                ['End', tabs.length - 1],
              ]).get(event.key)
              if (next === undefined) return
              event.preventDefault()
              select(next)
              tablist.current?.querySelectorAll('button')[next].focus()
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={id + 'panel'} aria-labelledby={id + active} tabIndex={0}>
        <dl className="hb-fields">
          {groups[active].map(([label, value]) => (
            <div key={String(label)}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {!android && entry.slug === 'default' && active === 2 && (
          <p className="hb-warning">
            浅色主题已知限制　主按钮在 --bg-deep 上悬停时，文字 #A85400 与背景 #F4E7D5 的对比度约为
            4.38∶1，低于 4.5∶1 目标，待设计确认。
          </p>
        )}
      </div>
    </>
  )
}

export function Handbook({ android = false }: { android?: boolean }) {
  const rows = android ? mobile : desktop
  const [selected, choose] = useState(rows[0].slug)
  const [search, setSearch] = useState('')
  const [variant, setVariant] = useState('default')
  const input = useRef<HTMLInputElement>(null)
  const term = search.trim().toLowerCase()
  const matches = rows.filter((row) =>
    [row.title, row.slug, row.group, row.use, row.source, row.file].some((value) =>
      value.toLowerCase().includes(term),
    ),
  )
  const current = matches.find((row) => row.slug === selected) ?? matches[0]
  const groups = Array.from(new Set(matches.map((row) => row.group)))
  return (
    <article className="ds-page ds-handbook sb-unstyled">
      <header className="ds-doc-head">
        <div>
          <p className="ds-eyebrow">{android ? '03 / 原生验收' : '02 / 组件来源'}</p>
          <h1 className="ds-title">{android ? '移动端组件' : '桌面端组件'}</h1>
          <p className="ds-lead">
            {android
              ? '用 React 演示 Android 交互。完整示例提供 Compose 原生截图和 Kotlin 调用。'
              : '试用片刻 App 的 React 组件。打开完整示例可调节参数、查看代码和操作记录。'}
          </p>
        </div>
        <nav className="ds-doc-links" aria-label="切换平台">
          <a
            target="_top"
            href={docHref(
              android ? '02-桌面端组件-00-组件来源--使用文档' : '03-移动端组件-00-原生验收--使用文档',
            )}
          >
            {android ? '桌面端组件' : '移动端组件'} →
          </a>
        </nav>
      </header>
      <div className="hb-layout">
        <div className="hb-directory">
          <label className="hb-search">
            <AppIcon name="search" />
            <input
              type="search"
              ref={input}
              aria-label="搜索组件"
              placeholder="搜索名称或源码"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <span className="hb-count" role="status">
            {term ? '匹配 ' + matches.length + ' / ' + rows.length : '全部 ' + rows.length + ' 项'}
          </span>
          {current && (
            <>
              <select
                aria-label="选择组件"
                value={current.slug}
                onChange={(event) => choose(event.target.value)}
              >
                {matches.map((row) => (
                  <option key={row.slug} value={row.slug}>
                    {row.title}
                  </option>
                ))}
              </select>
              <nav aria-label="组件目录">
                {groups.map((group) => (
                  <div key={group}>
                    <strong>{group}</strong>
                    {matches
                      .filter((row) => row.group === group)
                      .map((row) => (
                        <button
                          key={row.slug}
                          aria-current={row === current ? 'true' : undefined}
                          onClick={() => choose(row.slug)}
                          onKeyDown={(event) => {
                            if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
                            event.preventDefault()
                            const buttons = event.currentTarget.closest('nav')!.querySelectorAll('button')
                            const index = Array.from(buttons).indexOf(event.currentTarget)
                            buttons[
                              (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
                            ].focus()
                          }}
                        >
                          {row.title}
                          {row === current && <AppIcon name="chevronRight" />}
                        </button>
                      ))}
                  </div>
                ))}
              </nav>
            </>
          )}
        </div>
        {current ? (
          <section className="hb-detail">
            <div className="hb-heading">
              <div>
                <h2>{current.title}</h2>
                <code>{current.source}</code>
              </div>
              <a
                href={storyHref(storyId(current.slug, android, variant))}
                aria-label={'打开完整示例 · ' + current.title}
                target="_top"
              >
                打开完整示例 <span aria-hidden="true">↗</span>
              </a>
            </div>
            <Preview entry={current} android={android} variant={variant} onVariant={setVariant} />
            <Guidance entry={current} android={android} />
          </section>
        ) : (
          <div className="hb-empty">
            <h2>没有找到匹配的组件</h2>
            <button
              onClick={() => {
                setSearch('')
                input.current?.focus()
              }}
            >
              清空搜索
            </button>
          </div>
        )}
      </div>
      <aside className="hb-note">
        <strong>{android ? '原生验收' : '演示环境'}</strong>
        {android
          ? '在 Android Studio 中选择调试版，打开 DesignPreview.kt 检查原生交互。网页主按钮使用 onBrand 墨色，原生截图保留 Compose 配色。系统返回、触觉及 TalkBack 需在设备上核对。'
          : '片库使用只读测试数据，账号服务已隔离。窗口按钮只记录本地事件，不会关闭浏览器。'}
      </aside>
    </article>
  )
}
