// Storybook 11 embeds these labels in its manager and documentation controls.
// Match whole labels only. Never rewrite source, story previews or editable values.
const labels: Record<string, string> = {
  'Find components': '搜索组件',
  'Search for components': '搜索组件',
  'Type to find...': '输入关键词搜索…',
  'Search...': '搜索…',
  'Recently opened': '最近打开',
  'Clear recently opened items': '清空最近打开的项目',
  Recent: '最近访问',
  'Clear history': '清空历史记录',
  'No components found': '未找到组件',
  'Find components by name or path.': '可按名称或路径搜索组件。',
  'No results are available.': '没有可用的搜索结果。',
  'Open context menu': '打开快捷菜单',
  'Open in editor': '在编辑器中打开',
  'Show modified stories': '显示已修改的示例',
  'Show modified stories since last commit': '显示上次提交后修改的示例',
  'Setup controls': '配置控件',
  'This story has no controls': '此示例没有可调控件',
  "Storybook couldn't find or generate any controls for this story. Define": '若要添加控件，请定义',
  or: '或',
  ', or configure docgen to let Storybook generate controls automatically.': '，也可以配置文档生成器来自动创建控件。',
  'No results found': '未找到结果',
  Settings: '设置',
  'Tag filters': '标签筛选',
  'Select all': '全选',
  'Deselect all': '取消全选',
  Exclude: '排除',
  Include: '包含',
  Play: '交互测试',
  New: '新增',
  Modified: '已修改',
  Related: '相关',
  'Learn how to add tags': '了解如何添加标签',
  Stories: '示例',
  Story: '示例',
  Expand: '展开',
  Collapse: '收起',
  Docs: '文档',
  Toolbar: '工具栏',
  'Main preview area': '主预览区',
  'Skip to content': '跳转到内容',
  'Skip to sidebar': '跳转到侧边栏',
  'Sidebar resize handle': '调整侧边栏宽度',
  'Reload story': '重新加载示例',
  'Measure tool': '测量工具',
  'Outline tool': '轮廓工具',
  'Viewport size': '视口大小',
  'Reset viewport': '重置视口',
  'Small mobile': '小屏手机',
  'Large mobile': '大屏手机',
  Tablet: '平板电脑',
  Desktop: '桌面端',
  'Vision filter': '视觉模拟',
  'Reset color filter': '重置颜色滤镜',
  'Blurred vision': '视力模糊',
  'Reduced contrast': '低对比度',
  Deuteranopia: '绿色盲',
  Protanopia: '红色盲',
  Tritanopia: '蓝色盲',
  'Tritanopia (inaccurate)': '蓝色盲（近似）',
  Achromatopsia: '全色盲',
  Grayscale: '灰度',
  'Open in isolation mode': '在独立窗口打开',
  'Change zoom level': '调整缩放比例',
  'Zoom in': '放大',
  'Zoom out': '缩小',
  'Reset zoom': '重置缩放',
  'Enter full screen': '进入全屏',
  'Exit full screen': '退出全屏',
  'Addon panel resize handle': '调整插件面板大小',
  'Move addon panel to right': '将面板移至右侧',
  'Move addon panel to bottom': '将面板移至底部',
  'Hide addon panel': '隐藏插件面板',
  'Show addon panel': '显示插件面板',
  'Available addons': '可用插件',
  'Addon panel': '插件面板',
  Controls: '控件',
  Actions: '操作记录',
  Interactions: '交互测试',
  Accessibility: '无障碍',
  Code: '代码',
  Name: '名称',
  Description: '说明',
  Default: '默认值',
  Control: '控件',
  'Set string': '设置文本',
  'Set object': '设置对象',
  'Set boolean': '设置开关',
  False: '否',
  True: '是',
  'Choose option...': '请选择…',
  'Reset controls': '重置控件',
  'Edit string...': '编辑文本…',
  Clear: '清空',
  Copy: '复制',
  Copied: '已复制',
  'Copied!': '已复制',
  'Show code': '显示代码',
  'Hide code': '收起代码',
  'Copy code': '复制代码',
  'Copy heading URL to address bar': '将标题链接复制到地址栏',
  Required: '必填',
  'Component test playback controls': '组件测试播放控件',
  'Story status: Pass': '示例状态：通过',
  'Go to start': '跳到开头',
  'Go back': '上一步',
  'Go forward': '下一步',
  'Go to end': '跳到结尾',
  Rerun: '重新运行',
  'Highlight elements with accessibility test results': '高亮显示无障碍检查结果',
  'Collapse all results': '收起所有结果',
  'Expand all results': '展开所有结果',
  'Rerun accessibility scan': '重新检查无障碍',
  Violations: '未通过',
  Passes: '已通过',
  Inconclusive: '需人工确认',
  'No accessibility violations found.': '未发现无障碍问题。',
  'No results': '没有结果',
  PASS: '通过',
  Pass: '通过',
  Fail: '失败',
  FAIL: '失败',
  'Scroll to end': '滚动到底部',
  'Interaction steps': '交互步骤',
  "Interactions allow you to verify the functional aspects of UIs. Write a play function for your story and you'll see it run here.":
    '通过交互测试验证界面功能。为示例添加 play 函数后，即可在这里查看运行过程。',
  'Read docs': '阅读文档',
  'About your Storybook': '关于此设计系统',
  'Keyboard shortcuts': '键盘快捷键',
  'Show sidebar': '显示侧边栏',
  'Show toolbar': '显示工具栏',
  'Show addons panel': '显示插件面板',
  'Previous component or page': '上一个组件或页面',
  'Next component or page': '下一个组件或页面',
  'Previous story': '上一个示例',
  'Next story': '下一个示例',
  'Collapse all': '全部收起',
  'Expand all': '全部展开',
  Documentation: '文档',
  'Show new stories': '显示新示例',
  "What's new in Storybook 11": 'Storybook 11 新功能',
  "Learn what's new": '了解新功能',
  'Component test is rendering.': '正在渲染组件测试。',
  'Component test completed successfully.': '组件测试已通过。',
  'Component test failed.': '组件测试失败。',
  Close: '关闭',
  Cancel: '取消',
  Save: '保存',
  Reset: '重置',
  Back: '返回',
}

const attributes = ['aria-label', 'placeholder', 'title']
const skip =
  'pre, code, samp, kbd, script, style, [contenteditable], option[value], .docs-story, #storybook-root'
function translate(value: string) {
  const key = value.trim()
  if (Object.hasOwn(labels, key)) return value.replace(key, labels[key])
  return value
    .replace(/^([\d.]+%) of users$/, '占用户的 $1')
    .replace(/\. Press (.+) for more actions$/, '，按 $1 查看更多操作')
}

function update(node: Node) {
  if (node instanceof Text) {
    if (node.parentElement instanceof HTMLTextAreaElement) return
    const text = translate(node.data)
    if (node.data === text) return
    // An option without a value uses its text as the value. Preserve the reset sentinel.
    const parent = node.parentElement
    if (parent instanceof HTMLOptionElement) parent.setAttribute('value', parent.value)
    node.data = text
  } else if (node instanceof Element) {
    for (const attr of attributes) {
      const value = node.getAttribute(attr)
      if (!value) continue
      const next = translate(value)
      if (value !== next) node.setAttribute(attr, next)
    }
  }
}

function visit(node: Node) {
  if (node instanceof Element && node.matches(skip)) return
  update(node)
  node.childNodes.forEach(visit)
}

export function localize(root: HTMLElement) {
  document.documentElement.lang = 'zh-CN'
  if (root.dataset.localized) return
  root.dataset.localized = 'zh-CN'
  visit(root)
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      const target = record.target
      const element = target instanceof Element ? target : target.parentElement
      if (!element || element.closest(skip)) continue
      if (record.type === 'childList') record.addedNodes.forEach(visit)
      else update(target)
    }
  })
  observer.observe(root, { subtree: true, childList: true, characterData: true, attributeFilter: attributes })
}
