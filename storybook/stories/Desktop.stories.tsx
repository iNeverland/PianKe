import { useState } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { fn } from 'storybook/test'
import Button from '@/components/common/ActionButton'
import Panel from '@/components/common/Panel'
import PasswordInput from '@/components/common/PasswordInput'
import CustomSelect from '@/components/common/CustomSelect'
import { MovieTitleField, EpisodeToggle, DiscardMovieDialog } from '@/components/movie/MovieFormControls'
import WatchStatusSwitcher from '@/components/movie/WatchStatusSwitcher'
import PinButton from '@/components/movie/PinButton'
import PosterCornerSetting from '@/components/movie/PosterCornerSetting'
import Notifications, { showToast, showErrorToast } from '@/components/common/Toast'
import Navigation from '@/components/layout/Sidebar'
import TitleBar from '@/components/layout/TitleBar'
import Home from '@/pages/Home'
import { LibraryFrame } from './LibraryFrame'
import type { WatchStatus } from '@shared/types/index'
import type { HomePosterCorners } from '@/lib/homePosterCorners'

export default {
  id: '02-desktop｜桌面端组件-controls-控件',
  title: '02 桌面端组件/控件',
  parameters: { layout: 'centered', docs: { story: { inline: false, height: '400px' } } },
  tags: ['autodocs'],
}
const log = fn().mockName('交互')

export const Input = {
  name: '影片标题输入框',
  render: function Title() {
    const [value, set] = useState('')
    return <MovieTitleField value={value} onChange={set} />
  },
}
export const Password = {
  name: '密码框',
  argTypes: { invalid: { name: '校验失败' } },
  args: { invalid: false },
  render: function Field({ invalid }: { invalid: boolean }) {
    const [value, set] = useState('')
    return <PasswordInput value={value} placeholder="密码" invalid={invalid} onChange={set} />
  },
}
export const Select = {
  name: '选择器',
  render: function Choose() {
    const [value, set] = useState('电影')
    return (
      <CustomSelect
        ariaLabel="类别"
        options={['电影', '剧集', '综艺'].map((label) => ({ label, value: label }))}
        value={value}
        onChange={(v) => {
          set(v)
          log(v)
        }}
      />
    )
  },
}

export const Dialog = {
  name: '放弃修改弹窗',
  args: { saving: false },
  argTypes: { saving: { name: '保存中' } },
  render: function Discard({ saving }: { saving: boolean }) {
    const [open, setOpen] = useState(false)
    return (
      <div className="app-shell" style={{ height: 'auto' }}>
        <Panel className="form-section-card">
          <Button className="btn btn-secondary" onClick={() => setOpen(true)}>
            打开弹窗
          </Button>
        </Panel>
        {open && (
          <DiscardMovieDialog
            saving={saving}
            onCancel={() => setOpen(false)}
            onDiscard={() => {
              log('放弃修改')
              setOpen(false)
            }}
          />
        )}
      </div>
    )
  },
}
export const Toast = {
  name: '轻提示',
  render: () => (
    <div className="pk-row">
      <Notifications />
      <Button className="btn btn-primary" onClick={() => showToast('已保存到观影日记')}>
        保存成功
      </Button>
      <Button className="btn btn-secondary" onClick={() => showErrorToast('保存失败，请稍后重试')}>
        保存失败
      </Button>
    </div>
  ),
}

export const ContextMenu = {
  name: '影片右键菜单',
  parameters: { layout: 'fullscreen' },
  render: () => (
    <LibraryFrame>
      <Home />
    </LibraryFrame>
  ),
}
function SidebarPreview() {
  return (
    <MemoryRouter>
      <div className="app-shell">
        <div className="app-body">
          <Navigation />
          <Notifications />
        </div>
      </div>
    </MemoryRouter>
  )
}
export const Sidebar = {
  name: '侧边栏',
  parameters: { layout: 'fullscreen' },
  render: SidebarPreview,
}
export const WindowControls = {
  name: '窗口控制',
  parameters: { layout: 'fullscreen' },
  render: () => <TitleBar />,
}
export const Radio = {
  name: '海报圆角单选',
  render: function Corners() {
    const [value, set] = useState<HomePosterCorners>('rounded')
    return <PosterCornerSetting value={value} onChange={set} />
  },
}
export const Checkbox = {
  name: '按集记录进度',
  render: function Progress() {
    const [checked, set] = useState(false)
    return <EpisodeToggle checked={checked} onToggle={() => set(!checked)} />
  },
}
export const Switch = {
  name: '想看置顶',
  render: function Pin() {
    const [pinned, set] = useState(false)
    return (
      <div className="quick-actions">
        <PinButton isPinned={pinned} onToggle={() => set(!pinned)} />
      </div>
    )
  },
}
export const Tooltip = {
  name: '侧栏悬停提示',
  parameters: { layout: 'fullscreen' },
  render: SidebarPreview,
}
export const Dropdown = {
  name: '首页筛选与排序',
  parameters: { layout: 'fullscreen' },
  render: () => (
    <LibraryFrame>
      <Home />
    </LibraryFrame>
  ),
}
export const Tabs = {
  name: '观看状态切换',
  render: function Status() {
    const [status, set] = useState<WatchStatus>('在看')
    return <WatchStatusSwitcher status={status} onChange={set} />
  },
}
