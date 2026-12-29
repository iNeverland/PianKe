import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const folder = 'storybook-static'
const read = (name) => readFileSync(join(folder, name), 'utf8')
const entries = Object.values(JSON.parse(read('index.json')).entries)
const groups = ['Overview', 'Foundations', 'Desktop', 'Android', 'Motion', 'Interaction', 'Patterns']
for (const [i, group] of groups.entries()) {
  assert(
    entries.some((e) => e.title.startsWith('0' + i + ' ' + group)),
    'Missing ' + group,
  )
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
