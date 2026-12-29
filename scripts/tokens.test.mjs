import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
test('existing desktop and Android themes retain distinct colors and motion', () => {
  const css = readFileSync('src/generated/tokens.css', 'utf8')
  const kt = readFileSync('android/app/src/main/java/com/pianke/app/DesignTokens.kt', 'utf8')
  assert.match(css, /--bg-primary: #fafaf7;/i)
  assert.equal(css.match(/--bg-primary: #121210;/gi)?.length, 2)
  assert.equal(css.match(/--accent: #EF7800;/gi)?.length, 3)
  assert.match(css, /--motion-enter: 180ms var\(--ease-out\);/)
  assert.match(kt, /0xFFFF912A/)
  assert.match(kt, /0xFFEFEFF1/)
  assert.match(kt, /fastSpatialStiffness = 800f/)
  assert(!css.includes('{primitive.'))
})
