import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import ActionButton from '@/components/common/ActionButton'
import AppIcon from '@/components/common/AppIcon'

const buttonTypes = { type: 'select', labels: { button: '普通按钮', reset: '重置', submit: '提交' } } as const
const meta = {
  id: '02-desktop｜桌面端组件-button-按钮',
  title: '02 桌面端组件/按钮',
  component: ActionButton,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          '正式组件 · 使用 btn-primary 提交，btn-secondary 取消，btn-danger 执行破坏性操作。加载时防止重复提交。',
      },
    },
  },
  args: {
    children: '添加影片',
    className: 'btn btn-primary',
    disabled: false,
    loading: false,
    onClick: fn(),
  },
  argTypes: {
    style: { name: '自定义样式' },
    status: {
      name: '状态',
      control: {
        type: 'select',
        labels: { warning: '警告', danger: '危险', success: '成功', default: '默认' },
      },
    },
    size: {
      name: '尺寸',
      control: { type: 'select', labels: { mini: '迷你', small: '小', default: '默认', large: '大' } },
    },
    shape: {
      name: '形状',
      control: { type: 'select', labels: { circle: '圆形', round: '胶囊形', square: '方形' } },
    },
    href: { name: '链接地址' },
    target: { name: '打开方式' },
    anchorProps: { name: '链接属性' },
    loadingFixedWidth: { name: '加载时固定宽度' },
    iconOnly: { name: '仅图标' },
    long: { name: '占满宽度' },
    type: { name: '按钮类型', control: buttonTypes },
    htmlType: { name: '原生类型', control: buttonTypes },
    className: {
      name: '外观',
      options: ['btn btn-primary', 'btn btn-secondary', 'btn btn-danger', 'btn btn-primary btn-sm'],
      control: {
        type: 'select',
        labels: {
          'btn btn-primary': '主要按钮',
          'btn btn-secondary': '次要按钮',
          'btn btn-danger': '危险按钮',
          'btn btn-primary btn-sm': '小号主要按钮',
        },
      },
      description: '外观与尺寸',
    },
    onClick: { name: '点击事件', control: false },
    children: { name: '文案', control: 'text', description: '按钮文案' },
    loading: { name: '加载中', control: 'boolean' },
    disabled: { name: '禁用', control: 'boolean' },
    icon: {
      name: '图标',
      options: ['无', '添加', '搜索'],
      mapping: { 无: undefined, 添加: <AppIcon name="add" />, 搜索: <AppIcon name="search" /> },
      control: 'select',
    },
  },
} satisfies Meta<typeof ActionButton>
export default meta
type Story = StoryObj<typeof meta>
export const Default: Story = { name: '默认' }
export const Disabled: Story = { name: '禁用', args: { disabled: true } }
export const Loading: Story = { name: '加载中', args: { loading: true, children: '正在保存' } }
export const Danger: Story = { name: '危险操作', args: { className: 'btn btn-danger', children: '删除记录' } }
export const Focused: Story = { name: '聚焦', play: async ({ canvas }) => canvas.getByRole('button').focus() }
