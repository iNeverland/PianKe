import { useState } from 'react'

// Each entry pairs an actual Storybook route with its scenario and boundary.
const desktop = [
  ['default', '按钮', '提交表单', '不承担导航', '禁用或加载时不重复提交', 'ActionButton'],
  [
    'input',
    '输入框',
    '录入片名',
    '敏感字段改用密码框',
    '失焦后保留输入，错误状态可识别',
    'Arco Input + form-input',
  ],
  ['password', '密码框', '输入账户密码', '不记录明文事件', '显隐切换不丢失内容', 'PasswordInput'],
  ['checkbox', '复选框', '勾选多个条件', '互斥选项改用单选', '再次激活可取消', 'Arco Checkbox · 参考'],
  ['radio', '单选框', '选择海报圆角', '不表达多选', '方向键切换后只有一个选中值', 'Settings · theme-option'],
  ['switch', '开关', '立即切换偏好', '不用于需确认的操作', '开与关的状态能被读屏识别', 'Arco Switch · 参考'],
  [
    'select',
    '选择器',
    '提交一个类别',
    '不用于执行命令',
    '退出不改变原值，重新展开定位到选中项',
    'CustomSelect',
  ],
  [
    'dropdown',
    '下拉菜单',
    '展开次要命令',
    '不替代字段选择',
    '选择一项只派发一次操作',
    'Arco Dropdown · 参考',
  ],
  [
    'tooltip',
    '文字提示',
    '解释控件含义',
    '重要信息不能仅靠悬停',
    '移开后收起，不拦截原操作',
    'Arco Tooltip · 参考',
  ],
  [
    'dialog',
    '弹窗',
    '核对即将保存的数据',
    '普通通知改用轻提示',
    'Esc 只关闭顶层，焦点返回到触发控件',
    'Modal',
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
  ['tabs', '标签页', '切换同级内容', '不建立深层页面栈', '切换后仅一个面板激活', 'Arco Tabs · 参考'],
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
  ['button', '按钮', '添加影片', '不代替开关', '取消按压不触发提交', 'Action'],
  ['text-field', '输入框', '输入标题', '不用于枚举选择', '软键盘不会遮挡当前输入', 'Field'],
  ['checkbox', '复选框', '组合多个筛选项', '不表达互斥关系', '每项独立切换', 'Material 3 参考'],
  ['switch', '开关', '更改网络偏好', '不能触发立即安装', '点击整行只切换一次', 'Account.kt'],
  ['top-app-bar', '顶部栏', '返回上级页面', '不代替全局导航', '返回键与系统手势目的地相同', 'Bar'],
  [
    'bottom-navigation',
    '底部导航',
    '切换一级入口',
    '不放一次性命令',
    '选中状态不被系统栏遮挡',
    'HomeTabDock',
  ],
  ['bottom-sheet', '底部弹层', '选择排序', '长表单优先独立页面', '核对拖拽、取消与底部安全区', 'PianKeSheet'],
  ['dialog', '对话框', '提示更新', '不用于静默成功提示', '核对强制和普通更新的返回策略', 'UpdateDialog'],
  ['snackbar', '消息提示', '短时确认结果', '不保留必须阅读的信息', '检查超时与读屏播报', 'Material 3 参考'],
  ['list', '列表', '滚动浏览内容', '不承载固定导航栏', '返回后复核列表位置', 'LazyColumn'],
  ['card', '卡片', '打开影片信息', '不嵌套重复入口', '缺失海报时标题仍可读', 'HomeRecentCard'],
  [
    'floating-action-button',
    '悬浮按钮',
    '提供主操作',
    '不放次要操作组',
    '核对手势区和可访问名称',
    'Material 3 参考',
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
    ['视觉规范', android ? 'PianKeTheme，尺寸按 dp，字号按 sp' : '继承应用 CSS，浅色和深色分别核对'],
    ['状态', '默认、激活与取消。禁用、加载和错误以示例实际支持为准'],
    ['触发', android ? '触摸或无障碍操作' : '指针或键盘。右键菜单支持右键与按钮入口'],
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
        ? 'Web 只示意状态，原生手势和系统栏在设备验收'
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
