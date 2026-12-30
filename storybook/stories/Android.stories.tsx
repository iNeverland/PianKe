import { useState, type CSSProperties, type ReactNode } from 'react'
import { Copy } from '../motion/Studio'
import tokens from '../generated/tokens.json'

export default { id: '03-android｜移动端组件-components-原生规范', title: '03 移动端组件/原生规范' }

function Device({
  name,
  source,
  code,
  check,
  children,
}: {
  name: string
  source?: string
  code: string
  check: string
  children: ReactNode
}) {
  const [dark, theme] = useState(false)
  const a = tokens.android
  const background = dark ? a.surfaceDark : a.pageLight
  const brand = dark ? a.brandDark : a.brandLight
  return (
    <main className="pk">
      <small>03 / 移动端　·　网页模拟</small>
      <h1>{name}</h1>
      <p>网页仅演示交互。动画、布局、触觉及无障碍以 Android 原生验收为准。</p>
      <div className="pk-grid" style={{ marginTop: 28 }}>
        <section>
          <button className="pk-control" aria-pressed={dark} onClick={() => theme(!dark)}>
            深色预览
          </button>
          <div
            className="mobile-sim"
            style={
              {
                background,
                color: dark ? '#DCDCDC' : '#262626',
                '--phone-brand': brand,
                '--phone-card': dark ? '#272727' : '#FFF',
              } as CSSProperties
            }
          >
            {children}
          </div>
        </section>
        <section>
          <h2>{source ? '项目实现' : 'Material 3 参考 · 待确认'}</h2>
          <p>{source || '未发现独立的正式实现。以下示例用于讨论。'}</p>
          <h2>Kotlin 用法</h2>
          <pre>{code}</pre>
          <Copy text={code} />
          <h2>原生验收</h2>
          <p>{check}</p>
          <p>验收状态 · 待设备复核</p>
        </section>
      </div>
    </main>
  )
}
export const Button = { name: '按钮', render: ButtonDemo }
function ButtonDemo() {
  const [done, set] = useState(false)
  return (
    <Device
      name="按钮"
      source="MainActivity.kt · Action，PressFeedback.kt · 按压反馈"
      code={'Action("添加影片", enabled = !saved) { saved = true }'}
      check="按住并滑出取消，确认未保存。松开时只触发一次，回弹不改变布局。"
    >
      <button className="phone-action" onClick={() => set(!done)}>
        {done ? '已添加 · 撤销' : '添加影片'}
      </button>
    </Device>
  )
}
export const TextField = { name: '输入框', render: TextFieldDemo }
function TextFieldDemo() {
  return (
    <Device
      name="输入框"
      source="Forms.kt · Field"
      code={'Field("标题 *", title) { title = it }'}
      check="检查软键盘、输入法组合文字、长标题和 1.4 倍字体。"
    >
      <label>
        标题 *<input placeholder="输入影片名称" />
      </label>
    </Device>
  )
}
export const Checkbox = { name: '复选框', render: CheckboxDemo }
function CheckboxDemo() {
  return (
    <Device
      name="复选框"
      code="Checkbox(checked, onCheckedChange = { checked = it })"
      check="勾选两项后取消一项，TalkBack 能独立读出两项状态。"
    >
      {['电影', '剧集'].map((v) => (
        <label key={v}>
          <input type="checkbox" /> {v}
        </label>
      ))}
    </Device>
  )
}
export const Switch = { name: '开关', render: SwitchDemo }
function SwitchDemo() {
  const [checked, set] = useState(true)
  return (
    <Device
      name="开关"
      source="Account.kt · 自动下载设置。正式端由整行处理 toggleable。"
      code={
        'Row(Modifier.toggleable(checked, role = Role.Switch, onValueChange = { checked = it })) {\n  Label("Wi-Fi 下自动下载")\n  Switch(checked, onCheckedChange = null)\n}'
      }
      check="点击文字或开关都只切换一次，读屏识别为一个开关。"
    >
      <button role="switch" aria-checked={checked} onClick={() => set(!checked)}>
        Wi-Fi 下自动下载　{checked ? '开启' : '关闭'}
      </button>
    </Device>
  )
}
export const TopAppBar = { name: '顶部导航栏', render: TopAppBarDemo }
function TopAppBarDemo() {
  const [detail, set] = useState(true)
  return (
    <Device
      name="顶部导航栏"
      source="MainActivity.kt · Bar，依赖原生页面栈"
      code={'Bar("影片详情", onBack = { vm.back() })'}
      check="返回按钮、系统返回与手势返回的目的地一致，长标题不遮挡操作。"
    >
      <button onClick={() => set(!detail)}>{detail ? '← 返回　　影片详情' : '打开影片详情 →'}</button>
    </Device>
  )
}
export const BottomNavigation = { name: '底部导航', render: BottomNavigationDemo }
function BottomNavigationDemo() {
  const [tab, set] = useState('影院')
  return (
    <Device
      name="底部导航"
      source="MainActivity.kt · HomeTabDock，网页节选部分状态"
      code={'// MainTabs 内的 BoxScope\nHomeTabDock(vm, tabs, icons, view, dark)'}
      check="切换选中状态，核对图标反馈、底部手势区和列表位置。"
    >
      <p>{tab}</p>
      <nav className="pk-row">
        {['影院', '日记', '我的'].map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => set(t)}>
            {t}
          </button>
        ))}
      </nav>
    </Device>
  )
}
function Overlay({ sheet }: { sheet: boolean }) {
  const [open, set] = useState(false)
  return (
    <Device
      name={sheet ? '底部弹层' : '对话框'}
      source={sheet ? 'SheetDesign.kt · PianKeSheet' : 'UpdateDialog.kt · UpdateDialog，需 AppUpdates 状态'}
      code={
        sheet ? 'PianKeSheet(onDismissRequest = { open = false }) { Label("排序") }' : 'UpdateDialog(updates)'
      }
      check={
        sheet
          ? '上滑、下拉和系统返回，检查底部导航栏留白与拖动取消。'
          : '验证强制更新与可取消更新的返回策略。网页只演示普通关闭。'
      }
    >
      <button className="phone-action" onClick={() => set(true)}>
        打开{sheet ? '排序' : '更新提示'}
      </button>
      {open && (
        <div
          role="dialog"
          aria-label={sheet ? '排序' : '更新提示'}
          style={sheet ? { position: 'absolute', bottom: 12, width: '90%' } : {}}
        >
          <p>{sheet ? '按添加时间排序' : '发现新版本'}</p>
          <button onClick={() => set(false)}>关闭</button>
        </div>
      )}
    </Device>
  )
}
export const BottomSheet = { name: '底部弹层', render: BottomSheetDemo }
function BottomSheetDemo() {
  return <Overlay sheet />
}
export const Dialog = { name: '弹窗', render: DialogDemo }
function DialogDemo() {
  return <Overlay sheet={false} />
}
export const Snackbar = { name: '消息提示', render: SnackbarDemo }
function SnackbarDemo() {
  const [show, set] = useState(false)
  return (
    <Device
      name="消息提示"
      code={'scope.launch { snackbarHostState.showSnackbar("已保存") }'}
      check="提示不能遮挡底部操作，检查读屏播报、超时和重复消息。"
    >
      <button onClick={() => set(true)}>保存</button>
      {show && (
        <div role="status">
          已保存　<button onClick={() => set(false)}>关闭</button>
        </div>
      )}
    </Device>
  )
}
export const List = { name: '列表', render: ListDemo }
function ListDemo() {
  return (
    <Device
      name="列表"
      source="Cinema.kt · HomeContent，使用 LazyColumn"
      code={'LazyColumn(contentPadding = mainPad) { items(titles) { Label(it) } }'}
      check="快速滚动后返回，确保位置和当前条目稳定。"
    >
      <ol style={{ maxHeight: 200, overflow: 'auto' }} tabIndex={0}>
        {Array.from({ length: 18 }, (_, i) => (
          <li key={i}>第 {i + 1} 次观影</li>
        ))}
      </ol>
    </Device>
  )
}
export const Card = { name: '卡片', render: CardDemo }
function CardDemo() {
  const [open, set] = useState(false)
  return (
    <Device
      name="卡片"
      source="HomeDesign.kt · HomeRecentCard"
      code={'HomeRecentCard(film, image) { openFilm(film) }'}
      check="确认海报缺失的回退、长标题和网格触摸范围。"
    >
      <button onClick={() => set(!open)}>
        远方来信
        <br />
        {open ? '2026 · 已看 · 收起' : '查看详情'}
      </button>
    </Device>
  )
}
export const FloatingActionButton = { name: '悬浮按钮', render: FloatingActionButtonDemo }
function FloatingActionButtonDemo() {
  const [show, set] = useState(false)
  return (
    <Device
      name="悬浮按钮"
      code={'FloatingActionButton(onClick = onAdd) { Text("+") }'}
      check="检查系统手势区和键盘遮挡。按钮需包含可读操作名。"
    >
      {show && (
        <label>
          影片名称
          <input />
        </label>
      )}
      <button
        className="phone-action"
        aria-label="添加影片"
        style={{ borderRadius: 18, fontSize: 24 }}
        onClick={() => set(!show)}
      >
        ＋
      </button>
    </Device>
  )
}
