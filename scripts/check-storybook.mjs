import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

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
