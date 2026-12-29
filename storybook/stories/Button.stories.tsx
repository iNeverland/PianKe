import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import ActionButton from '@/components/common/ActionButton'
import AppIcon from '@/components/common/AppIcon'

const meta = {
  title: '02 Desktop｜桌面端组件/Button 按钮',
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
    className: {
      options: ['btn btn-primary', 'btn btn-secondary', 'btn btn-danger', 'btn btn-primary btn-sm'],
      control: 'select',
      description: '外观与尺寸',
    },
    children: { control: 'text', description: '按钮文案' },
    loading: { control: 'boolean' },
    disabled: { control: 'boolean' },
    icon: {
      options: ['无', '添加', '搜索'],
      mapping: { 无: undefined, 添加: <AppIcon name="add" />, 搜索: <AppIcon name="search" /> },
      control: 'select',
    },
  },
} satisfies Meta<typeof ActionButton>
export default meta
type Story = StoryObj<typeof meta>
export const Default: Story = {}
export const Disabled: Story = { args: { disabled: true } }
export const Loading: Story = { args: { loading: true, children: '正在保存' } }
export const Danger: Story = { args: { className: 'btn btn-danger', children: '删除记录' } }
export const Focused: Story = { play: async ({ canvas }) => canvas.getByRole('button').focus() }
