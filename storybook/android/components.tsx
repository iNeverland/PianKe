import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from 'react'
import { AndroidIcon } from './icons'
import './android.css'

// Web replicas of the Android Compose components used by DesignPreview.kt.
// They follow the Compose state machines, semantics and tokens, but they are not
// a Compose runtime: every story keeps the native emulator screenshots beside them.

const WATCH_STATES = ['想看', '在看', '已看完']
const SORT_OPTIONS = ['最近添加', '最近观看', '公众评分', '上映年份', '片名排序']
const TAB_ITEMS = [
  { label: '影院', icon: 'clapperboard' },
  { label: '追剧', icon: 'tvMinimalPlay' },
  { label: '日记', icon: 'bookOpen' },
  { label: '我的', icon: 'userRound' },
] as const
const OPTION_ITEMS = [
  { title: '想看清单', icon: 'bookmark' },
  { title: '观影日记', icon: 'bookOpen' },
  { title: '设置', icon: 'settings' },
] as const

function boundedIndex(value: number, length: number) {
  if (length <= 0 || !Number.isFinite(value)) return 0
  return Math.min(length - 1, Math.max(0, Math.round(value)))
}

// Keep keyboard focus inside an open dialog and return it to the reopening control.
function useDialogFocus(
  open: boolean,
  dialogRef: RefObject<HTMLElement | null>,
  triggerRef: RefObject<HTMLButtonElement | null>,
  initialSelector = '',
) {
  const wasOpen = useRef(false)
  useEffect(() => {
    if (!open) {
      if (wasOpen.current) {
        wasOpen.current = false
        triggerRef.current?.focus()
      }
      return
    }
    wasOpen.current = true
    const frame = requestAnimationFrame(() => {
      const root = dialogRef.current
      if (!root) return
      const preferred = initialSelector ? root.querySelector<HTMLElement>(initialSelector) : null
      ;(preferred ?? root).focus()
    })
    return () => cancelAnimationFrame(frame)
  }, [open, dialogRef, triggerRef, initialSelector])
}

function trapTabKey(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== 'Tab') return
  const root = event.currentTarget
  const focusable = [
    ...root.querySelectorAll<HTMLElement>(
      'button:not([disabled]):not([tabindex="-1"]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ].filter((element) => element.getClientRects().length > 0)
  if (focusable.length === 0) return
  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  if (event.shiftKey && (document.activeElement === first || document.activeElement === root)) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}

export interface AndroidButtonProps {
  label?: string
  icon?: boolean
  primary?: boolean
  disabled?: boolean
  onPress?: () => void
}

/** MainActivity.kt · Action */
export function AndroidButton({
  label = '添加影片',
  icon = true,
  primary = true,
  disabled = false,
  onPress,
}: AndroidButtonProps) {
  return (
    <button
      type="button"
      className={'ak-button ' + (primary ? 'ak-button-primary' : 'ak-button-secondary')}
      disabled={disabled}
      onClick={onPress}
    >
      {icon && <AndroidIcon name="plus" size="20px" />}
      <span>{label}</span>
    </button>
  )
}

export interface AndroidTextFieldProps {
  label?: string
  placeholder?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
}

/** Forms.kt · Field */
export function AndroidTextField({
  label = '标题 *',
  placeholder = '输入影片名称',
  defaultValue = '',
  onValueChange,
}: AndroidTextFieldProps) {
  const [value, setValue] = useState(defaultValue)
  const id = useId()
  useEffect(() => setValue(defaultValue), [defaultValue])
  return (
    <div className="ak-field">
      <label className="ak-field-label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className="ak-field-input"
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => {
          const next = event.target.value
          setValue(next)
          onValueChange?.(next)
        }}
      />
    </div>
  )
}

export interface AndroidSegmentsProps {
  labels?: string[]
  defaultIndex?: number
  onChange?: (index: number, label: string) => void
}

/** MainActivity.kt · Segments */
export function AndroidSegments({
  labels = WATCH_STATES,
  defaultIndex = 0,
  onChange,
}: AndroidSegmentsProps) {
  const options = labels.length > 0 ? labels : WATCH_STATES
  const [value, setValue] = useState(() => boundedIndex(defaultIndex, options.length))
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  useEffect(() => {
    setValue(boundedIndex(defaultIndex, options.length))
  }, [defaultIndex, options.length])

  function choose(index: number) {
    if (index === value) return
    setValue(index)
    onChange?.(index, options[index])
  }
  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = options.length - 1
    let next = -1
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = index === last ? 0 : index + 1
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = index === 0 ? last : index - 1
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = last
    if (next < 0) return
    event.preventDefault()
    choose(next)
    refs.current[next]?.focus()
  }

  return (
    <div className="ak-segments" role="radiogroup" aria-label="分段选择">
      <div className="ak-segments-track">
        <span
          className="ak-segments-thumb"
          aria-hidden="true"
          style={{
            width: 100 / options.length + '%',
            transform: 'translateX(' + value * 100 + '%)',
          }}
        />
        {options.map((label, index) => (
          <button
            key={label + '-' + index}
            ref={(node) => {
              refs.current[index] = node
            }}
            type="button"
            role="radio"
            aria-checked={value === index}
            tabIndex={value === index ? 0 : -1}
            className="ak-segment"
            onClick={() => choose(index)}
            onKeyDown={(event) => handleKeyDown(event, index)}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}

export interface AndroidWifiDownloadSettingProps {
  label?: string
  defaultChecked?: boolean
  onChange?: (checked: boolean) => void
}

/** Account.kt · WifiDownloadSetting */
export function AndroidWifiDownloadSetting({
  label = 'Wi-Fi 下自动下载',
  defaultChecked = true,
  onChange,
}: AndroidWifiDownloadSettingProps) {
  const [checked, setChecked] = useState(defaultChecked)
  useEffect(() => setChecked(defaultChecked), [defaultChecked])
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className="ak-toggle-row"
      onClick={() => {
        const next = !checked
        setChecked(next)
        onChange?.(next)
      }}
    >
      <span className="ak-toggle-label">{label}</span>
      <span className="ak-switch-track" aria-hidden="true">
        <span className="ak-switch-thumb" />
      </span>
    </button>
  )
}

export interface AndroidTopAppBarProps {
  title?: string
  showBack?: boolean
  onBack?: () => void
}

/** MainActivity.kt · Bar */
export function AndroidTopAppBar({ title = '影片详情', showBack = true, onBack }: AndroidTopAppBarProps) {
  return (
    <header className="ak-topbar">
      <div className="ak-topbar-start">
        {showBack && (
          <button type="button" className="ak-icon-button" aria-label="返回" onClick={onBack}>
            <AndroidIcon name="chevronLeft" size="24px" />
          </button>
        )}
      </div>
      <h2 className="ak-topbar-title">{title}</h2>
    </header>
  )
}

/** HomeDesign.kt · HomeRecentCard */
export interface AndroidRecentCardProps {
  title?: string
  ep?: number
  total?: number
  status?: string
  type?: string
  onOpen?: () => void
}

export function AndroidRecentCard({
  title = '远方来信',
  ep = 3,
  total = 12,
  status = '在看',
  type = '剧集',
  onOpen,
}: AndroidRecentCardProps) {
  const safeTotal = Math.max(0, Math.round(total))
  const safeEp = Math.max(0, Math.round(ep))
  const unit = type === '综艺' ? '段' : '集'
  const progressText =
    safeTotal > 0 ? `已看 ${safeEp} / ${safeTotal} ${unit}` : status === '已看完' ? '已看完' : status
  const fraction = safeTotal > 0 ? Math.min(1, Math.max(0, safeEp / safeTotal)) : status === '已看完' ? 1 : 0
  return (
    <button
      type="button"
      className="ak-recent-card"
      onClick={onOpen}
    >
      <span className="ak-recent-art">
        <AndroidIcon name="film" size="34px" />
        <span className="ak-recent-shade" aria-hidden="true" />
        <span className="ak-recent-overlay">
          <span className="ak-recent-progress">{progressText}</span>
          <span className="ak-recent-bar" aria-hidden="true">
            <span style={{ width: fraction * 100 + '%' }} />
          </span>
        </span>
      </span>
      <span className="ak-recent-title">{title}</span>
    </button>
  )
}

export interface AndroidOptionListProps {
  hint?: string
  onSelect?: (title: string) => void
}

/** Account.kt · Option */
export function AndroidOptionList({ hint = '', onSelect }: AndroidOptionListProps) {
  return (
    <div className="ak-option-list">
      {OPTION_ITEMS.map((item, index) => (
        <button
          key={item.title}
          type="button"
          className="ak-option"
          onClick={() => onSelect?.(item.title)}
        >
          <AndroidIcon name={item.icon} size="24px" />
          <span className="ak-option-label">{item.title}</span>
          {index === 0 && hint.trim() !== '' && <span className="ak-option-hint">{hint.trim()}</span>}
          <AndroidIcon name="chevronRight" size="16px" />
        </button>
      ))}
    </div>
  )
}

export interface AndroidEmptyLibraryProps {
  title?: string
  subtitle?: string
  actionLabel?: string
  onAdd?: () => void
}

/** HomeDesign.kt · HomeEmptyLibrary */
export function AndroidEmptyLibrary({
  title = '影院里还没有影视',
  subtitle = '把想看和看过的作品收藏在这里',
  actionLabel = '添加第一部影视',
  onAdd,
}: AndroidEmptyLibraryProps) {
  return (
    <div className="ak-empty">
      <span className="ak-empty-icon">
        <AndroidIcon name="clapperboard" size="38px" />
      </span>
      <span className="ak-spacer-4" aria-hidden="true" />
      <p className="ak-empty-title">{title}</p>
      <p className="ak-empty-sub">{subtitle}</p>
      <span className="ak-spacer-4" aria-hidden="true" />
      <button type="button" className="ak-empty-action" onClick={onAdd}>
        <AndroidIcon name="plus" size="22px" />
        <span>{actionLabel}</span>
      </button>
    </div>
  )
}

/** Decorative library context for the dock stories. No interactive descendants. */
export function AndroidLibraryBackdrop() {
  return (
    <div className="ak-library-backdrop" aria-hidden="true">
      <p className="ak-library-title">我的影院</p>
      <div className="ak-library-search">
        <AndroidIcon name="search" size="20px" />
        <span>搜索影片</span>
      </div>
      <p className="ak-library-heading">最近观看</p>
      <div className="ak-library-card">
        <AndroidIcon name="film" size="34px" />
        <div className="ak-library-card-overlay">
          <span>已看 3 / 12 集</span>
          <span className="ak-library-card-bar">
            <span />
          </span>
        </div>
      </div>
    </div>
  )
}

export interface AndroidHomeTabDockProps {
  defaultTab?: number
  onTab?: (index: number, label: string) => void
  onAdd?: () => void
}

/** MainActivity.kt · HomeTabDock */
export function AndroidHomeTabDock({
  defaultTab = 0,
  onTab,
  onAdd,
}: AndroidHomeTabDockProps) {
  const [tab, setTab] = useState(() => boundedIndex(defaultTab, TAB_ITEMS.length))
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  useEffect(() => {
    setTab(boundedIndex(defaultTab, TAB_ITEMS.length))
  }, [defaultTab])

  function select(index: number) {
    if (index === tab) return
    setTab(index)
    onTab?.(index, TAB_ITEMS[index].label)
  }
  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = TAB_ITEMS.length - 1
    let next = -1
    if (event.key === 'ArrowRight') next = index === last ? 0 : index + 1
    else if (event.key === 'ArrowLeft') next = index === 0 ? last : index - 1
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = last
    if (next < 0) return
    event.preventDefault()
    select(next)
    refs.current[next]?.focus()
  }

  return (
    <div className="ak-dock-wrap">
      <div className="ak-dock-shade" aria-hidden="true" />
      <div className="ak-dock">
        <div className="ak-dock-capsule">
          <div className="ak-dock-tabs" role="tablist" aria-label="主导航">
            {TAB_ITEMS.map((item, index) => {
              const selected = index === tab
              return (
                <button
                  key={item.label}
                  ref={(node) => {
                    refs.current[index] = node
                  }}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  className={'ak-dock-tab' + (selected ? ' is-selected' : '')}
                  onClick={() => select(index)}
                  onKeyDown={(event) => handleKeyDown(event, index)}
                >
                  <AndroidIcon name={item.icon} size="24px" solid={selected} />
                  <span>{item.label}</span>
                </button>
              )
            })}
          </div>
        </div>
        <button type="button" className="ak-dock-add" aria-label="添加影视" onClick={onAdd}>
          <AndroidIcon name="plus" size="30px" />
        </button>
      </div>
    </div>
  )
}

export interface AndroidSortSheetProps {
  defaultSort?: number
  onSelect?: (index: number, label: string) => void
  onDismiss?: () => void
}

/** Cinema.kt · SortSheet (PianKeSheet floating bottom card) */
export function AndroidSortSheet({ defaultSort = 0, onSelect, onDismiss }: AndroidSortSheetProps) {
  const [sort, setSort] = useState(() => boundedIndex(defaultSort, SORT_OPTIONS.length))
  const [open, setOpen] = useState(true)
  const titleId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([])
  useEffect(() => {
    setSort(boundedIndex(defaultSort, SORT_OPTIONS.length))
  }, [defaultSort])
  useDialogFocus(open, dialogRef, triggerRef)

  function close() {
    setOpen(false)
    onDismiss?.()
  }
  function choose(index: number) {
    setSort(index)
    setOpen(false)
    onDismiss?.()
    onSelect?.(index, SORT_OPTIONS[index])
  }
  function handleOptionKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const last = SORT_OPTIONS.length - 1
    const next =
      event.key === 'ArrowDown'
        ? index === last
          ? 0
          : index + 1
        : event.key === 'ArrowUp'
          ? index === 0
            ? last
            : index - 1
          : event.key === 'Home'
            ? 0
            : last
    optionRefs.current[next]?.focus()
  }

  return (
    <div className="ak-modal-demo">
      <div className={'ak-modal-page' + (open ? ' is-under' : '')} aria-hidden={open || undefined}>
        <div className="ak-modal-page-head">
          <h2 className="ak-demo-page-title">我的影院</h2>
          {!open && (
            <button
              ref={triggerRef}
              type="button"
              className="ak-icon-button"
              aria-label="排序"
              onClick={() => setOpen(true)}
            >
              <AndroidIcon name="arrowUpDown" size="22px" />
            </button>
          )}
        </div>
        <p className="ak-demo-page-note">当前排序：{SORT_OPTIONS[sort]}</p>
        <div className="ak-fake-card" aria-hidden="true">
          <AndroidIcon name="film" size="34px" />
        </div>
      </div>
      {open && (
        <div
          className="ak-scrim"
          onClick={(event) => {
            if (event.target === event.currentTarget) close()
          }}
        >
          <div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="ak-sheet"
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.stopPropagation()
                close()
              } else {
                trapTabKey(event)
              }
            }}
          >
            <div className="ak-sheet-handle" aria-hidden="true" />
            <div className="ak-sheet-head">
              <h2 id={titleId} className="ak-sheet-title">
                排序方式
              </h2>
              <button type="button" className="ak-icon-button" aria-label="关闭" onClick={close}>
                <AndroidIcon name="x" size="24px" />
              </button>
            </div>
            <div className="ak-sheet-options" role="radiogroup" aria-labelledby={titleId}>
              {SORT_OPTIONS.map((label, index) => {
                const active = index === sort
                return (
                  <button
                    key={label}
                    ref={(node) => {
                      optionRefs.current[index] = node
                    }}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    tabIndex={active ? 0 : -1}
                    className={'ak-sheet-option' + (active ? ' is-active' : '')}
                    onClick={() => choose(index)}
                    onKeyDown={(event) => handleOptionKeyDown(event, index)}
                  >
                    <span>{label}</span>
                    {active && <AndroidIcon name="check" size="24px" />}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export interface AndroidUpdateDialogProps {
  required?: boolean
  currentVersion?: string
  version?: string
  size?: string
  note?: string
  startOpen?: boolean
  onDismiss?: (skipped: boolean) => void
  onDownload?: () => void
  onPause?: () => void
  onInstall?: () => void
  onExit?: () => void
}

type UpdatePhase = 'idle' | 'downloading' | 'paused' | 'ready'

/** UpdateDialog.kt · UpdateDialogContent with the local download state machine. */
export function AndroidUpdateDialog({
  required = false,
  currentVersion = 'v0.1.9',
  version = '预览版本',
  size = '16.0 MB',
  note = '优化片库加载和观影记录体验',
  startOpen = true,
  onDismiss,
  onDownload,
  onPause,
  onInstall,
  onExit,
}: AndroidUpdateDialogProps) {
  const [open, setOpen] = useState(startOpen)
  const [phase, setPhase] = useState<UpdatePhase>('idle')
  const [progress, setProgress] = useState(0)
  const titleId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  useDialogFocus(open, dialogRef, triggerRef)

  useEffect(() => {
    setOpen(startOpen)
  }, [startOpen])

  useEffect(() => {
    if (phase !== 'downloading') return
    if (progress >= 100) {
      const timer = window.setTimeout(() => setPhase('ready'), 500)
      return () => window.clearTimeout(timer)
    }
    const timer = window.setTimeout(() => setProgress((value) => Math.min(100, value + 10)), 120)
    return () => window.clearTimeout(timer)
  }, [phase, progress])

  const downloading = phase === 'downloading'
  const ready = phase === 'ready'
  const error = phase === 'paused' ? '已暂停下载' : ''
  const title = required ? '需要更新片刻' : '发现新版本'
  const notes = note.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)

  function dismiss(skipped: boolean) {
    onDismiss?.(skipped)
    setOpen(false)
    setPhase('idle')
    setProgress(0)
  }
  function reopen() {
    setPhase('idle')
    setProgress(0)
    setOpen(true)
  }
  function startOrResume() {
    onDownload?.()
    if (phase !== 'paused') setProgress(0)
    setPhase('downloading')
  }
  function pause() {
    onPause?.()
    setPhase('paused')
  }
  function install() {
    onInstall?.()
  }
  function exit() {
    onExit?.()
  }

  return (
    <div className="ak-modal-demo">
      <div className={'ak-modal-page' + (open ? ' is-under' : '')} aria-hidden={open || undefined}>
        <h2 className="ak-demo-page-title">应用更新</h2>
        <p className="ak-demo-page-note">当前版本：{currentVersion}</p>
        {!open && (
          <div className="ak-reopen-row">
            <AndroidButton label="打开更新弹窗" icon={false} onPress={reopen} />
          </div>
        )}
        <div className="ak-fake-card" aria-hidden="true">
          <AndroidIcon name="arrowUpDown" size="34px" />
        </div>
      </div>
      {open && (
        <div
          className="ak-scrim is-dialog"
          onClick={(event) => {
            if (!required && event.target === event.currentTarget) dismiss(false)
          }}
        >
          <div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="ak-dialog"
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.stopPropagation()
                if (!required) dismiss(false)
              } else {
                trapTabKey(event)
              }
            }}
          >
            <h2 id={titleId} className="ak-dialog-title">
              {title}
            </h2>
            <div className="ak-dialog-body">
              <div className="ak-dialog-version">
                <span>{currentVersion}</span>
                <AndroidIcon name="arrowRight" size="16px" />
                <span>{version}</span>
                <span className="ak-dialog-sep" aria-hidden="true">
                  ·
                </span>
                <span>{size}</span>
              </div>
              {notes.length > 0 && (
                <div className="ak-dialog-notes">
                  {notes.map((line) => (
                    <p key={line} className="ak-dialog-note">
                      ·&nbsp;&nbsp;{line}
                    </p>
                  ))}
                </div>
              )}
              {downloading && (
                <>
                  <div
                    className="ak-progress"
                    role="progressbar"
                    aria-label="下载进度"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={progress}
                  >
                    <span style={{ width: progress + '%' }} />
                  </div>
                  <p className="ak-dialog-status">
                    {progress === 100 ? '正在校验安装包…' : `正在下载  ${progress}%`}
                  </p>
                </>
              )}
              {ready && <p className="ak-dialog-status">安装包已校验，安装时请按系统提示确认。</p>}
              {error !== '' && <p className="ak-dialog-status">{error}</p>}
              {required && <p className="ak-dialog-status">此版本需要更新后才能继续使用。</p>}
            </div>
            <div className="ak-dialog-actions">
              <div className="ak-dialog-dismiss">
                {required ? (
                  <button type="button" className="ak-text-button is-muted" onClick={exit}>
                    退出
                  </button>
                ) : (
                  <>
                    {!downloading && (
                      <button
                        type="button"
                        className="ak-text-button is-muted is-small"
                        onClick={() => dismiss(true)}
                      >
                        跳过此版
                      </button>
                    )}
                    <button
                      type="button"
                      className="ak-text-button is-muted"
                      onClick={() => dismiss(false)}
                    >
                      {downloading ? '后台下载' : '稍后提醒'}
                    </button>
                  </>
                )}
              </div>
              <div className="ak-dialog-confirm">
                {downloading ? (
                  <button type="button" className="ak-text-button is-accent" onClick={pause}>
                    暂停
                  </button>
                ) : ready ? (
                  <AndroidButton label="立即安装" icon={false} onPress={install} />
                ) : (
                  <AndroidButton
                    label={error !== '' ? '继续下载' : '立即更新'}
                    icon={false}
                    onPress={startOrResume}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
