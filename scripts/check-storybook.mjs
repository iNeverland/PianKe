import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

// A service boundary may supply data, but the UI must come from the production tree.
const source = (path) => readFileSync(path, 'utf8')
const desktop = source('storybook/stories/Desktop.stories.tsx')
const shared = [
  ['MovieFormControls', 'MovieForm', ['MovieTitleField', 'EpisodeToggle', 'DiscardMovieDialog']],
  ['PosterCornerSetting', 'Settings', ['PosterCornerSetting']],
  ['WatchStatusSwitcher', 'MovieDetail', ['WatchStatusSwitcher']],
  ['PinButton', 'Watchlist', ['PinButton']],
]
for (const [module, page, components] of shared) {
  const app = source('src/pages/' + page + '/index.tsx')
  for (const view of [app, desktop]) {
    assert(view.includes("from '@/components/movie/" + module + "'"), 'Missing shared import: ' + module)
    for (const component of components) assert(view.includes('<' + component), 'Missing usage: ' + component)
  }
}
assert(desktop.includes("from '@/pages/Home'") && desktop.includes("from '@/components/layout/Sidebar'"))
assert(!/Arco\.|<button\b|<input\b|参考示例/.test(desktop))
assert(!readdirSync('storybook/mocks').some((name) => name.endsWith('.tsx')), 'No substitute UI modules')
const mobile = source('storybook/stories/Android.stories.tsx')
assert(!/mobile-sim|phone-action|<input\b|role="(?:dialog|switch)"/.test(mobile))
assert(!/mobile-sim|phone-action/.test(source('storybook/catalog.css')))
assert(mobile.includes("from '../android/components'"), 'Android stories must use the shared web replicas')
assert(mobile.includes("from '../android/StoryFrame'"), 'Android stories must keep the native reference frame')
for (const name of [
  'AndroidButton',
  'AndroidTextField',
  'AndroidSegments',
  'AndroidWifiDownloadSetting',
  'AndroidTopAppBar',
  'AndroidHomeTabDock',
  'AndroidSortSheet',
  'AndroidUpdateDialog',
  'AndroidEmptyLibrary',
  'AndroidOptionList',
  'AndroidRecentCard',
]) {
  assert(mobile.includes('<' + name), 'Missing interactive Android preview: ' + name)
}
assert(
  source('storybook/android/StoryFrame.tsx').includes('native-preview') &&
    source('storybook/android/StoryFrame.tsx').includes('import.meta.glob'),
  'Android native screenshots must stay available as a reference',
)
const folder = 'storybook-static'
const read = (name) => readFileSync(join(folder, name), 'utf8')
const entries = Object.values(JSON.parse(read('index.json')).entries)
const groups = ['概览', '基础规范', '桌面端组件', '移动端组件', '动效', '交互规范', '设计模式']
for (const [i, group] of groups.entries()) {
  assert(
    entries.some((e) => e.title.startsWith('0' + i + ' ' + group)),
    'Missing ' + group,
  )
}
for (const entry of entries) {
  assert(!/[a-z]/i.test(entry.title), 'Untranslated title: ' + entry.title)
  assert(!/[a-z]/i.test(entry.name), 'Untranslated entry: ' + entry.name)
}
const hosts = readFileSync('src/lib/pocketbase.ts', 'utf8').match(/https:\/\/[\w.-]+/g) || []
for (const path of readdirSync(folder, { recursive: true })) {
  if (!/\.(html|js|json|map)$/.test(path)) continue
  const text = read(path)
  for (const value of [...hosts, 'tmdb-proxy.json', 'electron/preload/main.cjs']) {
    assert(!text.includes(value), 'Unexpected app dependency in ' + path)
  }
}
console.log('Verified 7 groups and', entries.length, 'entries')
