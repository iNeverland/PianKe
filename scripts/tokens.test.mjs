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

test('the app and Storybook ship the same offline Chinese and Latin faces', () => {
  const css = readFileSync('public/fonts/ui.css', 'utf8')
  const tokens = JSON.parse(readFileSync('tokens/semantic.json', 'utf8'))
  assert.match(tokens.semantic.type.family.value, /^'Geist Variable', 'PianKe UI',/)
  const android = 'android/app/src/main/'
  const type = readFileSync(android + 'java/com/pianke/app/CinemaDesign.kt', 'utf8')
  for (const style of ['regular', 'semibold', 'bold']) {
    const name = 'pianke_ui_' + style
    assert(css.includes(name + '.woff2'))
    assert(type.includes('R.font.' + name))
    assert.equal(readFileSync('public/fonts/' + name + '.woff2').toString('ascii', 0, 4), 'wOF2')
    assert.equal(readFileSync(android + 'res/font/' + name + '.ttf').readUInt32BE(), 0x10000)
  }
  for (const font of ['sarasa', 'geist']) {
    const license = font + '-LICENSE.txt'
    assert.equal(
      readFileSync(android + 'assets/' + license, 'utf8').replaceAll('\r', ''),
      readFileSync('public/fonts/' + license, 'utf8').replaceAll('\r', ''),
    )
  }
})
