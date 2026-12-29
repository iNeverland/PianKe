import { chromium } from 'playwright'
import { preview } from 'vite'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
const stories = Object.values(JSON.parse(readFileSync('storybook-static/index.json', 'utf8')).entries).filter(
  (e) => e.type === 'story',
)
assert(
  stories.some((x) => x.name === 'Dialog'),
  'Missing dialog story',
)
const server = await preview({
  configFile: false,
  publicDir: false,
  build: { outDir: 'storybook-static' },
  preview: { host: '127.0.0.1', port: 6160 },
})
const base = new URL(server.resolvedUrls.local[0]).origin
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined })
const errors = [],
  issues = []
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(7000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin === base || !url.protocol.startsWith('http')) return route.continue()
    errors.push('External request ' + url.hostname)
    return route.abort()
  })
  for (const story of stories) {
    console.log(story.id)
    // Only the Playwright run takes ownership of axe. The interactive addon stays automatic.
    await page.goto(base + '/iframe.html?viewMode=story&catalogTest=1&id=' + story.id)
    await page.locator('#storybook-root > *').first().waitFor()
    const button = (name) => page.getByRole('button', { name, exact: true })
    if (story.title.startsWith('04 ')) {
      await button('循环').click()
      await button('重播').click()
      await button('暂停').click()
      const timeline = page.getByLabel('时间轴')
      const value = await timeline.inputValue()
      await page.waitForTimeout(60)
      assert.equal(await timeline.inputValue(), value)
      await button('播放').click()
      await button('重置').click()
      if (story.name === 'Bezier') {
        const handle = page.locator('.lab-handle').first()
        await handle.scrollIntoViewIfNeeded()
        const rect = await handle.boundingBox()
        const x = rect.x + rect.width / 2,
          y = rect.y + rect.height / 2
        await page.mouse.move(x, y)
        await page.mouse.down()
        await page.mouse.move(x + 40, y + 25, { steps: 5 })
        await page.mouse.up()
        assert(Number(await page.getByRole('spinbutton', { name: 'X1' }).inputValue()) > 0.2)
      }
      if (story.name === 'Spring') {
        await page.getByRole('spinbutton', { name: '质量 m' }).fill('2')
        assert((await page.locator('.lab pre').innerText()).includes('stiffness = 190f'))
      }
      if (story.name === 'Transition') {
        await button('展开收起').click()
        assert((await page.locator('.lab pre').innerText()).includes('145px'))
      }
      if (story.name === 'Spring') {
        await button('重置').click()
        await page.waitForTimeout(120)
        assert.equal(await timeline.inputValue(), '0', 'Reset must stay paused')
        for (const [name, value] of [
          ['刚度 k', '10'],
          ['质量 m', '6'],
          ['阻尼 c', '0.01'],
          ['初始速度 /s', '800'],
          ['位移', '40'],
        ]) {
          await page.getByRole('spinbutton', { name }).fill(value)
        }
        assert(
          await page
            .locator('.lab-graph polyline')
            .first()
            .evaluate((el) => {
              const b = el.getBBox(),
                v = el.ownerSVGElement.viewBox.baseVal
              return b.y >= v.y && b.y + b.height <= v.y + v.height
            }),
        )
      }
    }
    if (process.env.CATALOG_SHOTS && ['Bezier', 'Spring', 'Color', 'Dialog'].includes(story.name)) {
      await page.screenshot({ path: 'output/playwright/catalog-' + story.name + '.png', fullPage: true })
    }
    if (story.title.startsWith('03 ')) {
      await page.getByText(/WEB 模拟/).waitFor()
      await button('深色预览').click()
    }
    if (story.name === 'Dialog' && story.title.startsWith('02 ')) {
      await button('打开弹窗').click()
      await page.getByRole('dialog').waitFor()
      await page.keyboard.press('Escape')
      await page.getByRole('dialog').waitFor({ state: 'detached' })
      assert(await button('打开弹窗').evaluate((el) => el === document.activeElement))
    }
    if (story.name === 'Window Controls') {
      await button('最大化').click()
      await button('还原').click()
      await button('关闭').click()
    }
    if (story.name === 'Default' && story.title.includes('Button')) {
      const control = button('添加影片')
      await control.hover()
      await page.mouse.down()
      assert(await control.evaluate((el) => el.matches(':active')))
      await page.mouse.up()
      assert.equal(await control.evaluate((el) => getComputedStyle(el).fontSize), '14px')
    }
    if (story.name === 'Password') {
      await button('显示密码').click()
      await button('隐藏密码').click()
    }
    // A returning pointer can restart a 250ms hover transition as the portal unmounts.
    await page.evaluate(async () => {
      await document.fonts.ready
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      await Promise.allSettled(
        document
          .getAnimations()
          .filter((a) => a instanceof CSSTransition)
          .map((a) => a.finished),
      )
    })
    await page.addScriptTag({ path: createRequire(import.meta.url).resolve('axe-core/axe.min.js') })
    const violations = await page.evaluate(async () =>
      (await window.axe.run('#storybook-root')).violations.map((v) => [
        v.impact,
        v.id,
        v.nodes[0].target,
        v.nodes[0].failureSummary,
      ]),
    )
    if (violations.length) issues.push([story.id, violations])
  }
  const probe = stories.find((e) => e.name === 'Bezier')
  await page.setViewportSize({ width: 375, height: 760 })
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' })
  await page.goto(base + '/iframe.html?viewMode=story&catalogTest=1&globals=theme:system&id=' + probe.id)
  await page.locator('.lab').waitFor()
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark')
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.setViewportSize({ width: 1280, height: 800 })
  const docs = Object.values(JSON.parse(readFileSync('storybook-static/index.json', 'utf8')).entries).filter(
    (x) => x.type === 'docs',
  )
  for (const entry of docs) {
    console.log(entry.id)
    await page.goto(base + '/iframe.html?viewMode=docs&id=' + entry.id)
    if (entry.title.endsWith('00 组件来源') || entry.title.endsWith('00 原生验收')) {
      const picker = page.getByLabel('选择组件')
      await picker.waitFor()
      const count = await picker.locator('option').count()
      assert.equal(count, entry.title.startsWith('02') ? 15 : 12)
      for (let index = 0; index < count; index++) {
        await picker.selectOption({ index })
        const href = await page.getByRole('link', { name: /打开.+示例/ }).getAttribute('href')
        assert(
          stories.some((x) => x.id === decodeURIComponent(href.split('/story/')[1])),
          href,
        )
      }
    }
    await page
      .locator('#storybook-docs h1')
      .first()
      .waitFor({ timeout: 15000 })
      .catch(async (e) => {
        console.log((await page.locator('body').innerText()).slice(0, 500))
        throw e
      })
  }
  console.log(JSON.stringify({ errors, issues }))
  assert.deepEqual(errors, [])
  assert.deepEqual(
    issues.filter(([, vs]) => vs.some(([level]) => ['critical', 'serious'].includes(level))),
    [],
  )
  console.log(stories.length, 'stories checked')
} finally {
  await browser.close()
  await server.close()
}
