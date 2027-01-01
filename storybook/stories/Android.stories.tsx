import { useState } from 'react'
import { fn } from 'storybook/test'
import {
  AndroidButton,
  AndroidEmptyLibrary,
  AndroidHomeTabDock,
  AndroidLibraryBackdrop,
  AndroidOptionList,
  AndroidRecentCard,
  AndroidSortSheet,
  AndroidSegments,
  AndroidTextField,
  AndroidTopAppBar,
  AndroidUpdateDialog,
  AndroidWifiDownloadSetting,
} from '../android/components'
import type {
  AndroidButtonProps,
  AndroidEmptyLibraryProps,
  AndroidHomeTabDockProps,
  AndroidOptionListProps,
  AndroidRecentCardProps,
  AndroidSegmentsProps,
  AndroidSortSheetProps,
  AndroidTextFieldProps,
  AndroidTopAppBarProps,
  AndroidUpdateDialogProps,
  AndroidWifiDownloadSettingProps,
} from '../android/components'
import { AndroidStoryFrame } from '../android/StoryFrame'

export default {
  id: '03-android｜移动端组件-components-原生规范',
  title: '03 移动端组件/原生组件',
  parameters: { layout: 'fullscreen' },
}

const log = fn().mockName('交互')

function useAndroidEvent() {
  const [event, setEvent] = useState('等待交互')
  return {
    event,
    emit(label: string) {
      setEvent(label)
      log(label)
    },
  }
}

// Preserve the original export keys, names and section id so existing links,
// the component handbook and deep links continue to resolve.
export const Button = {
  name: '添加影片按钮',
  args: { label: '添加影片', icon: true, primary: true, disabled: false },
  argTypes: {
    label: { name: '文案', control: 'text' },
    icon: { name: '显示图标', control: 'boolean' },
    primary: { name: '主按钮', control: 'boolean' },
    disabled: { name: '禁用', control: 'boolean' },
  },
  render: function ButtonStory(args: AndroidButtonProps) {
    const { event, emit } = useAndroidEvent()
    return (
      <AndroidStoryFrame
        title="添加影片按钮"
        scene="controls"
        file="MainActivity"
        component="Action"
        check="触摸后滑出取消，再轻触一次，检查按压回弹。"
        event={event}
      >
        <div className="ak-demo-pad">
          <div className="ak-demo-row">
            <AndroidButton {...args} onPress={() => emit('点击：' + (args.label ?? '添加影片'))} />
          </div>
        </div>
      </AndroidStoryFrame>
    )
  },
}

export const TextField = {
  name: '影片标题输入框',
  args: { label: '标题 *', placeholder: '输入影片名称', defaultValue: '' },
  argTypes: {
    label: { name: '标签', control: 'text' },
    placeholder: { name: '占位文案', control: 'text' },
    defaultValue: { name: '初始内容', control: 'text' },
  },
  render: function TextFieldStory(args: AndroidTextFieldProps) {
    const { event, emit } = useAndroidEvent()
    return (
      <AndroidStoryFrame
        title="影片标题输入框"
        scene="controls"
        file="Forms"
        component="Field"
        check="输入长片名和中文组合文字，核对软键盘遮挡。"
        event={event}
      >
        <div className="ak-demo-pad">
          <AndroidTextField
            {...args}
            onValueChange={(value) => emit('输入：' + (value === '' ? '（空）' : value))}
          />
        </div>
      </AndroidStoryFrame>
    )
  },
}

export const Checkbox = {
  name: '分段选择',
  args: { defaultIndex: 0 },
  argTypes: {
    defaultIndex: {
      name: '初始选中（0 想看 / 1 在看 / 2 已看完）',
      control: { type: 'inline-radio', options: [0, 1, 2] },
    },
  },
  render: function SegmentsStory(args: AndroidSegmentsProps) {
    const { event, emit } = useAndroidEvent()
    return (
      <AndroidStoryFrame
        title="分段选择"
        scene="controls"
        file="MainActivity"
        component="Segments"
        check="选择想看、在看、已看完，核对单选状态。"
        event={event}
      >
        <div className="ak-demo-pad">
          <AndroidSegments
            {...args}
            onChange={(index, label) => emit(`选择：${label}（${index}）`)}
          />
        </div>
      </AndroidStoryFrame>
    )
  },
}

export const Switch = {
  name: '自动下载开关',
  args: { label: 'Wi-Fi 下自动下载', defaultChecked: true },
  argTypes: {
    label: { name: '文案', control: 'text' },
    defaultChecked: { name: '初始开启', control: 'boolean' },
  },
  render: function SwitchStory(args: AndroidWifiDownloadSettingProps) {
    const { event, emit } = useAndroidEvent()
    return (
      <AndroidStoryFrame
        title="自动下载开关"
        scene="controls"
        file="Account"
        component="WifiDownloadSetting"
        check="点击文字和开关，确认每次仅切换一次。"
        event={event}
      >
        <div className="ak-demo-pad">
          <AndroidWifiDownloadSetting
            {...args}
            onChange={(checked) => emit(checked ? '开启自动下载' : '关闭自动下载')}
          />
        </div>
      </AndroidStoryFrame>
    )
  },
}

export const TopAppBar = {
  name: '顶部返回栏',
  args: { title: '影片详情', showBack: true },
  argTypes: {
    title: { name: '标题', control: 'text' },
    showBack: { name: '显示返回', control: 'boolean' },
  },
  render: function TopAppBarStory(args: AndroidTopAppBarProps) {
    const { event, emit } = useAndroidEvent()
    return (
      <AndroidStoryFrame
        title="顶部返回栏"
        scene="controls"
        file="MainActivity"
        component="Bar"
        check="检查返回按钮的触摸范围和标题居中。"
        event={event}
      >
        <div className="ak-demo-pad">
          <AndroidTopAppBar {...args} onBack={() => emit('返回上级页面')} />
        </div>
      </AndroidStoryFrame>
    )
  },
}

function dockArgTypes() {
  return {
    defaultTab: {
      name: '初始选中（0 影院 / 1 追剧 / 2 日记 / 3 我的）',
      control: { type: 'range', min: 0, max: 3, step: 1 },
    },
  }
}

export const BottomNavigation = {
  name: '底部导航',
  args: { defaultTab: 0 },
  argTypes: dockArgTypes(),
  render: function DockStory(args: AndroidHomeTabDockProps) {
    const { event, emit } = useAndroidEvent()
    return (
      <AndroidStoryFrame
        title="底部导航"
        scene="library"
        file="MainActivity"
        component="HomeTabDock"
        check="切换影院、追剧、日记和我的，核对选中图标和触觉。"
        event={event}
      >
        <div className="ak-dock-story">
          <AndroidLibraryBackdrop />
          <AndroidHomeTabDock
            {...args}
            onTab={(index, label) => emit(`切换页面：${label}（${index}）`)}
            onAdd={() => emit('点击：添加影视')}
          />
        </div>
      </AndroidStoryFrame>
    )
  },
}

export const BottomSheet = {
  name: '排序弹层',
  args: { defaultSort: 0 },
  argTypes: {
    defaultSort: {
      name: '初始排序（0 最近添加 / 1 最近观看 / 2 公众评分 / 3 上映年份 / 4 片名排序）',
      control: { type: 'range', min: 0, max: 4, step: 1 },
    },
  },
  render: function SortSheetStory(args: AndroidSortSheetProps) {
    const { event, emit } = useAndroidEvent()
    return (
      <AndroidStoryFrame
        title="排序弹层"
        scene="sort"
        file="Cinema"
        component="SortSheet"
        check="选择排序条件，下滑或返回关闭。"
        event={event}
      >
        <AndroidSortSheet
          {...args}
          onSelect={(index, label) => emit(`选择排序：${label}（${index}）`)}
          onDismiss={() => emit('关闭排序弹层')}
        />
      </AndroidStoryFrame>
    )
  },
}

export const Dialog = {
  name: '更新弹窗',
  args: {
    required: false,
    currentVersion: 'v0.1.9',
    version: '预览版本',
    size: '16.0 MB',
    note: '优化片库加载和观影记录体验',
    startOpen: true,
  },
  argTypes: {
    required: { name: '强制更新', control: 'boolean' },
    currentVersion: { name: '当前版本', control: 'text' },
    version: { name: '新版本', control: 'text' },
    size: { name: '安装包大小', control: 'text' },
    note: { name: '更新内容（可多行）', control: 'text' },
    startOpen: { name: '初始打开', control: 'boolean' },
  },
  render: function DialogStory(args: AndroidUpdateDialogProps) {
    const { event, emit } = useAndroidEvent()
    return (
      <AndroidStoryFrame
        title="更新弹窗"
        scene="dialog"
        file="UpdateDialog"
        component="UpdateDialogContent"
        check="检查稍后提醒、跳过此版和关闭行为。预览不下载安装包。"
        event={event}
      >
        <AndroidUpdateDialog
          {...args}
          onDismiss={(skipped) => emit(skipped ? '跳过此版' : '稍后提醒 / 后台下载')}
          onDownload={() => emit('开始下载（演示进度）')}
          onPause={() => emit('暂停下载')}
          onInstall={() => emit('立即安装（演示不会下载安装包）')}
          onExit={() => emit('退出更新（演示不会关闭页面）')}
        />
      </AndroidStoryFrame>
    )
  },
}

export const Snackbar = {
  name: '空片库',
  args: {
    title: '影院里还没有影视',
    subtitle: '把想看和看过的作品收藏在这里',
    actionLabel: '添加第一部影视',
  },
  argTypes: {
    title: { name: '标题', control: 'text' },
    subtitle: { name: '说明', control: 'text' },
    actionLabel: { name: '按钮文案', control: 'text' },
  },
  render: function EmptyStory(args: AndroidEmptyLibraryProps) {
    const { event, emit } = useAndroidEvent()
    return (
      <AndroidStoryFrame
        title="空片库"
        scene="empty"
        file="HomeDesign"
        component="HomeEmptyLibrary"
        check="检查空片库文案、字号缩放和添加入口。"
        event={event}
      >
        <AndroidEmptyLibrary
          {...args}
          onAdd={() => emit('点击：' + (args.actionLabel ?? '添加第一部影视'))}
        />
      </AndroidStoryFrame>
    )
  },
}

export const List = {
  name: '个人中心列表项',
  args: { hint: '' },
  argTypes: { hint: { name: '第一项提示（可留空）', control: 'text' } },
  render: function ListStory(args: AndroidOptionListProps) {
    const { event, emit } = useAndroidEvent()
    return (
      <AndroidStoryFrame
        title="个人中心列表项"
        scene="controls"
        file="Account"
        component="Option"
        check="核对列表项间距、图标和整行点击范围。"
        event={event}
      >
        <div className="ak-demo-pad">
          <AndroidOptionList {...args} onSelect={(title) => emit('打开：' + title)} />
        </div>
      </AndroidStoryFrame>
    )
  },
}

export const Card = {
  name: '最近观看卡片',
  args: { title: '远方来信', ep: 3, total: 12, status: '在看', type: '剧集' },
  argTypes: {
    title: { name: '片名', control: 'text' },
    ep: { name: '已看集数', control: { type: 'number', min: 0, step: 1 } },
    total: { name: '总集数', control: { type: 'number', min: 0, step: 1 } },
    status: {
      name: '状态',
      control: { type: 'select' },
      options: ['想看', '在看', '已看完'],
    },
    type: {
      name: '类型',
      control: { type: 'select' },
      options: ['电影', '剧集', '综艺', '动画', '纪录片'],
    },
  },
  render: function CardStory(args: AndroidRecentCardProps) {
    const { event, emit } = useAndroidEvent()
    return (
      <AndroidStoryFrame
        title="最近观看卡片"
        scene="library"
        file="HomeDesign"
        component="HomeRecentCard"
        check="检查无海报时的占位和观看进度。"
        event={event}
      >
        <div className="ak-demo-pad">
          <div className="ak-card-demo">
            <AndroidRecentCard
              {...args}
              onOpen={() => emit('打开影片：' + (args.title ?? '远方来信'))}
            />
          </div>
        </div>
      </AndroidStoryFrame>
    )
  },
}

export const FloatingActionButton = {
  name: '底部添加按钮',
  args: { defaultTab: 0 },
  argTypes: dockArgTypes(),
  render: function FloatingActionButtonStory(args: AndroidHomeTabDockProps) {
    const { event, emit } = useAndroidEvent()
    return (
      <AndroidStoryFrame
        title="底部添加按钮"
        scene="library"
        file="MainActivity"
        component="HomeTabDock"
        check="检查底部添加按钮位置、按压回弹和系统手势区。"
        event={event}
      >
        <div className="ak-dock-story">
          <AndroidLibraryBackdrop />
          <AndroidHomeTabDock
            {...args}
            onTab={(index, label) => emit(`切换页面：${label}（${index}）`)}
            onAdd={() => emit('点击：添加影视')}
          />
        </div>
      </AndroidStoryFrame>
    )
  },
}
