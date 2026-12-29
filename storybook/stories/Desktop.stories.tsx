import { useState } from 'react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import * as Arco from '@arco-design/web-react'
import { fn } from 'storybook/test'
import Button from '@/components/common/ActionButton'
import PasswordInput from '@/components/common/PasswordInput'
import CustomSelect from '@/components/common/CustomSelect'
import Modal from '@/components/common/Modal'
import Menu from '@/components/common/ContextMenu'
import Notifications, { showToast, showErrorToast } from '@/components/common/Toast'
import Navigation from '@/components/layout/Sidebar'
import TitleBar from '@/components/layout/TitleBar'

export default {
  title: '02 Desktop｜桌面端组件/Controls 控件',
  parameters: { layout: 'centered', docs: { story: { inline: false, height: '400px' } } },
  tags: ['autodocs'],
}
const log = fn().mockName('交互')
const reference = <p className="pk-kicker">Arco 参考示例 · 待确认</p>
export const Input = {
  args: { placeholder: '片名或年份', disabled: false, error: false },
  render: (args: { placeholder: string; disabled: boolean; error: boolean }) => (
    <Arco.Input aria-label="片名" className="form-input" {...args} onChange={log} />
  ),
}
export const Password = {
  args: { invalid: false },
  render: function Field({ invalid }: { invalid: boolean }) {
    const [value, set] = useState('')
    return <PasswordInput value={value} placeholder="密码" invalid={invalid} onChange={set} />
  },
}
export const Select = {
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
  args: { title: '保存日记', width: '420px' },
  render: function Confirm(args: { title: string; width: string }) {
    const [open, set] = useState(false)
    const close = () => {
      log('取消')
      set(false)
    }
    return (
      <>
        <div className="app-shell" style={{ height: 'auto' }}>
          <section className="form-section-card">
            <strong>观影日记</strong>
            <p>已填写本次观影记录。</p>
            <Button className="btn btn-primary" onClick={() => set(true)}>
              打开弹窗
            </Button>
          </section>
        </div>
        <Modal {...args} open={open} onClose={close}>
          <p>将这次观影记录保存到日记？</p>
          <div className="pk-row" style={{ marginTop: 20 }}>
            <Button className="btn btn-secondary" onClick={close}>
              取消
            </Button>
            <Button
              className="btn btn-primary"
              onClick={() => {
                log('保存')
                set(false)
              }}
            >
              保存
            </Button>
          </div>
        </Modal>
      </>
    )
  },
}
export const Toast = {
  render: () => (
    <div className="pk-row">
      <Notifications />
      <Button className="btn btn-primary" onClick={() => showToast('已保存到观影日记')}>
        保存成功
      </Button>
      <Button className="btn btn-secondary" onClick={() => showErrorToast('保存失败，请稍后重试')}>
        模拟失败
      </Button>
    </div>
  ),
}
export const ContextMenu = {
  render: function Surface() {
    const [position, set] = useState<{ x: number; y: number }>()
    return (
      <>
        <button
          className="pk-control"
          onContextMenu={(e) => {
            e.preventDefault()
            set({ x: e.clientX, y: e.clientY })
          }}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            set({ x: r.left, y: r.bottom })
          }}
        >
          右键或点击查看影片操作
        </button>
        {position && (
          <Menu
            position={position}
            onClose={() => set(undefined)}
            items={['编辑', '加入想看', '删除'].map((label) => ({
              label,
              danger: label === '删除',
              onClick: () => log(label),
            }))}
          />
        )}
      </>
    )
  },
}
function Route() {
  return <output>当前路径 {useLocation().pathname}</output>
}
export const Sidebar = {
  parameters: { layout: 'fullscreen' },
  render: () => (
    <MemoryRouter>
      <div className="app-shell">
        <Navigation />
        <main className="main-content">
          <Route />
        </main>
      </div>
    </MemoryRouter>
  ),
}
export const WindowControls = {
  name: 'Window Controls',
  parameters: { layout: 'fullscreen' },
  render: () => (
    <>
      <TitleBar />
      <p className="pk">模拟 Windows 窗口 · 在 Actions 查看操作，关闭不会退出浏览器。</p>
    </>
  ),
}
export const Radio = {
  render: function PosterCorners() {
    const [value, select] = useState('rounded')
    return (
      <div className="theme-switcher" role="radiogroup" aria-label="海报圆角">
        {['rounded', 'square'].map((v) => (
          <label key={v} className={'theme-option' + (value === v ? ' active' : '')}>
            <input
              className="sr-only"
              type="radio"
              name="home-poster-corners"
              value={v}
              checked={v === value}
              onChange={() => {
                select(v)
                log(v)
              }}
            />
            <span className={'poster-corner-icon ' + v} aria-hidden="true" />
            <span className="control-text">{v === 'rounded' ? '圆角' : '直角'}</span>
          </label>
        ))}
      </div>
    )
  },
}
export const Checkbox = {
  args: { disabled: false },
  render: (a: { disabled: boolean }) => (
    <>
      {reference}
      <Arco.Checkbox {...a} onChange={log}>
        仅看已收藏
      </Arco.Checkbox>
    </>
  ),
}
export const Switch = {
  args: { disabled: false },
  render: (a: { disabled: boolean }) => (
    <>
      {reference}
      <Arco.Switch {...a} aria-label="仅显示在看" onChange={log} /> 仅显示在看
    </>
  ),
}
export const Tooltip = {
  render: () => (
    <>
      {reference}
      <Arco.Tooltip content="保存本次观看进度">
        <Button className="btn btn-secondary">更新进度</Button>
      </Arco.Tooltip>
    </>
  ),
}
export const Dropdown = {
  render: () => (
    <>
      {reference}
      <Arco.Dropdown
        droplist={
          <Arco.Menu onClickMenuItem={log}>
            <Arco.Menu.Item key="edit">编辑</Arco.Menu.Item>
            <Arco.Menu.Item key="share">分享</Arco.Menu.Item>
          </Arco.Menu>
        }
        trigger="click"
      >
        <button className="pk-control">更多操作</button>
      </Arco.Dropdown>
    </>
  ),
}
export const Tabs = {
  render: () => (
    <>
      {reference}
      <Arco.Tabs
        onChange={log}
        renderTabHeader={(props, Header) => (
          <div role="tablist" aria-label="观看状态">
            <Header {...props} />
          </div>
        )}
      >
        {['想看', '在看', '看过'].map((v) => (
          <Arco.Tabs.TabPane key={v} title={v}>
            {v}的影片
          </Arco.Tabs.TabPane>
        ))}
      </Arco.Tabs>
    </>
  ),
}
