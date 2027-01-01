import { useState } from 'react'

// Each entry pairs an actual Storybook route with its scenario and boundary.
const desktop = [
  ['default', '按钮', '提交表单', '不承担导航', '禁用或加载时不重复提交', 'ActionButton'],
  ['input', '输入框', '录入片名', '敏感字段改用密码框', '失焦后保留输入，错误状态可识别', 'MovieTitleField'],
  ['password', '密码框', '输入账户密码', '不记录明文事件', '显隐切换不丢失内容', 'PasswordInput'],
  ['checkbox', '按集记录进度', '开启剧集进度记录', '互斥选项改用单选', '再次激活可取消', 'EpisodeToggle'],
  [
    'radio',
    '海报圆角单选',
    '选择海报圆角',
    '不表达多选',
    '方向键切换后只有一个选中值',
    'PosterCornerSetting',
  ],
  ['switch', '想看置顶', '置顶或取消置顶', '不用于需确认的操作', '开与关的状态能被读屏识别', 'PinButton'],
  [
    'select',
    '选择器',
    '提交一个类别',
    '不用于执行命令',
    '退出不改变原值，重新展开定位到选中项',
    'CustomSelect',
  ],
  ['dropdown', '首页筛选与排序', '筛选或排序影视', '不替代字段选择', '选择一项只派发一次操作', 'Home'],
  ['tooltip', '侧栏悬停提示', '解释控件含义', '重要信息不能仅靠悬停', '移开后收起，不拦截原操作', 'Sidebar'],
  [
    'dialog',
    '放弃修改弹窗',
    '离开前确认是否放弃修改',
    '普通通知改用轻提示',
    'Esc 只关闭顶层，焦点返回到触发控件',
    'DiscardMovieDialog',
  ],
  ['toast', '轻提示', '告知保存结果', '不承载强制决策', '普通提示礼貌播报，错误立即播报', 'Toast'],
  [
    'sidebar',
    '侧边栏',
    '切换片库模块',
    '不放页面内的表单选项',
    '路由切换后当前页面高亮',
    'Sidebar + MemoryRouter',
  ],
  ['tabs', '观看状态切换', '改变观看状态', '不建立深层页面栈', '切换后仅一个状态激活', 'WatchStatusSwitcher'],
  [
    'context-menu',
    '右键菜单',
    '操作当前影片',
    '不作为唯一操作入口',
    '菜单贴近边缘时仍可见，Esc 还原焦点',
    'ContextMenu',
  ],
  [
    'window-controls',
    '窗口控制',
    '管理 Windows 窗口',
    '不在 macOS 复用该组按键',
    '最大化和还原切换，模拟关闭不退出浏览器',
    'TitleBar + 内存窗口',
  ],
]
const mobile = [
  [
    'button',
    '添加影片按钮',
    '提交表单',
    '不替代开关',
    '触摸后滑出取消，再轻触一次，检查按压回弹。',
    'MainActivity.kt · Action',
  ],
  [
    'text-field',
    '影片标题输入框',
    '录入片名',
    '不用于枚举选项',
    '输入长片名和中文组合文字，核对软键盘遮挡。',
    'Forms.kt · Field',
  ],
  [
    'checkbox',
    '分段选择',
    '切换状态',
    '不用于多选',
    '选择想看、在看、已看完，核对单选状态。',
    'MainActivity.kt · Segments',
  ],
  [
    'switch',
    '自动下载开关',
    '控制自动下载',
    '不触发立即安装',
    '点击文字和开关，确认每次仅切换一次。',
    'Account.kt · WifiDownloadSetting',
  ],
  [
    'top-app-bar',
    '顶部返回栏',
    '返回上级页面',
    '不替代全局导航',
    '检查返回按钮的触摸范围和标题居中。',
    'MainActivity.kt · Bar',
  ],
  [
    'bottom-navigation',
    '底部导航',
    '切换一级页面',
    '不承载二级返回',
    '切换影院、追剧、日记和我的，核对选中图标和触觉。',
    'MainActivity.kt · HomeTabDock',
  ],
  [
    'bottom-sheet',
    '排序弹层',
    '选择排序条件',
    '不用于长表单',
    '选择排序条件，下滑或返回关闭。',
    'Cinema.kt · SortSheet',
  ],
  [
    'dialog',
    '更新弹窗',
    '提示应用更新',
    '不用于普通成功通知',
    '检查稍后提醒、跳过此版和关闭行为。预览不下载安装包。',
    'UpdateDialog.kt · UpdateDialogContent',
  ],
  [
    'snackbar',
    '空片库',
    '引导首次添加',
    '不用于加载失败',
    '检查空片库文案、字号缩放和添加入口。',
    'HomeDesign.kt · HomeEmptyLibrary',
  ],
  [
    'list',
    '个人中心列表项',
    '打开设置或清单',
    '不用于多选',
    '核对列表项间距、图标和整行点击范围。',
    'Account.kt · Option',
  ],
  [
    'card',
    '最近观看卡片',
    '查看最近观看',
    '不替代播放页',
    '检查无海报时的占位和观看进度。',
    'HomeDesign.kt · HomeRecentCard',
  ],
  [
    'floating-action-button',
    '底部添加按钮',
    '添加影视',
    '不用于次要操作',
    '检查底部添加按钮位置、按压回弹和系统手势区。',
    'MainActivity.kt · HomeTabDock',
  ],
]
export function Handbook({ android = false }: { android?: boolean }) {
  const rows = android ? mobile : desktop
  const [i, select] = useState(0)
  const [slug, title, use, avoid, check, source] = rows[i]
  const section = android
    ? '03-android｜移动端组件-components-原生规范'
    : i
      ? '02-desktop｜桌面端组件-controls-控件'
      : '02-desktop｜桌面端组件-button-按钮'
  const href = './?path=/story/' + encodeURIComponent(section + '--' + slug)
  const fields = [
    ['功能定义', title + ' · ' + source],
    ['使用场景', use],
    ['不适用场景', avoid],
    [
      '视觉规范',
      android
        ? 'PianKeTheme，尺寸按 dp，字号按 sp；网页演示复用 tokens.json 的 Android 值'
        : '继承应用 CSS，浅色和深色分别核对',
    ],
    ['状态', '默认、激活与取消。禁用、加载和错误以示例实际支持为准'],
    [
      '触发',
      android
        ? '触摸或无障碍操作；网页演示可用指针与键盘复演'
        : '指针或键盘。影片菜单支持右键与组合键',
    ],
    ['行为与反馈', check],
    [
      '动效',
      android
        ? '核对 CinemaMotion 和 PressFeedback，未定义参数待确认'
        : '浮层参考进入 180 ms、退出 120 ms，具体以组件样式为准',
    ],
    ['触觉', android ? '待设备验证与设计确认' : '无'],
    ['异常和边界', '检查快速重复、操作中断、长文案及窄视口'],
    [
      '平台差异',
      android
        ? '网页为 React 交互演示，原生画面以模拟器截图为准；原生手势和系统栏在设备验收'
        : '浏览器无系统窗口权限，桌面行为需在 Electron 验证',
    ],
    [
      '交互演示',
      <a href={href} target="_top">
        打开{title}示例
      </a>,
    ],
    ['实现代码', source + (android ? ' · 示例页提供 Kotlin 片段' : ' · 从示例代码面板查看调用')],
    ['验收标准', check],
    ['Figma 设计稿', '待确认'],
  ]
  return (
    <section>
      <label>
        选择组件　
        <select className="pk-control" value={i} onChange={(e) => select(+e.target.value)}>
          {rows.map((row, j) => (
            <option key={row[0]} value={j}>
              {row[1]}
            </option>
          ))}
        </select>
      </label>
      <table>
        <tbody>
          {fields.map(([label, value]) => (
            <tr key={String(label)}>
              <th scope="row">{label}</th>
              <td>{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
