import { chromium } from 'playwright'
import { preview } from 'vite'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
const stories = Object.values(JSON.parse(readFileSync('storybook-static/index.json', 'utf8')).entries).filter(
  (e) => e.type === 'story',
)
assert(
  stories.some((x) => x.name === '放弃修改弹窗'),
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
  // Check what the UI would copy without modifying the user's clipboard.
  await page.addInitScript(() => {
    navigator.clipboard.writeText = async (value) => {
      window.copiedSource = value
    }
  })
  async function checkCopy(button, pre, fragment) {
    // Storybook refreshes generated source asynchronously after a control changes.
    const source = pre.filter({ hasText: fragment })
    await source.waitFor()
    const code = await source.innerText()
    await button.click()
    await page.waitForFunction(() => typeof window.copiedSource === 'string')
    assert.equal(await page.evaluate(() => window.copiedSource), code)
  }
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
      if (story.name === '贝塞尔曲线') {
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
      if (story.name === '弹簧响应') {
        await page.getByRole('spinbutton', { name: '质量 m' }).fill('2')
        assert((await page.locator('.lab pre').innerText()).includes('stiffness = 190f'))
      }
      if (story.name === '转场动画') {
        await button('展开收起').click()
        assert((await page.locator('.lab pre').innerText()).includes('145px'))
        // Audit the fully expanded hold frame, independent of the screen's frame rate.
        await timeline.click()
        await button('播放').waitFor()
        assert.equal(
          await page.locator('.lab-scene .app-panel').evaluate((el) => getComputedStyle(el).opacity),
          '1',
        )
      }
      if (story.name === '弹簧响应') {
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
    if (
      process.env.CATALOG_SHOTS &&
      ['贝塞尔曲线', '弹簧响应', '色彩与主题', '放弃修改弹窗'].includes(story.name)
    ) {
      await page.screenshot({ path: 'output/playwright/catalog-' + story.name + '.png', fullPage: true })
    }
    if (story.title.startsWith('03 ')) {
      await page.getByText(/原生渲染/).waitFor()
      const screenshots = page.locator('.native-preview img')
      assert.equal(await screenshots.count(), 2)
      for (const image of await screenshots.all()) {
        await image.evaluate((el) => el.decode())
        assert(await image.evaluate((el) => el.naturalWidth > 300 && el.naturalHeight > 400))
      }
      assert(await screenshots.first().isVisible())
      await page.locator('html').evaluate((el) => {
        el.dataset.theme = 'dark'
      })
      assert(await screenshots.last().isVisible())
      assert(!(await screenshots.first().isVisible()))
      await page.locator('html').evaluate((el) => {
        el.dataset.theme = 'light'
      })
      const eventText = (text) => page.locator('.ak-event').filter({ hasText: text }).waitFor()
      if (story.name === '添加影片按钮') {
        await button('添加影片').click()
        await eventText('点击：添加影片')
      }
      if (story.name === '影片标题输入框') {
        const field = page.getByLabel('标题 *', { exact: true })
        await field.fill('远方来信')
        assert.equal(await field.inputValue(), '远方来信')
        await eventText('输入：远方来信')
      }
      if (story.name === '分段选择') {
        const chosen = page.getByRole('radio', { name: '已看完', exact: true })
        await chosen.click()
        assert.equal(await chosen.getAttribute('aria-checked'), 'true')
        assert.equal(
          await page.getByRole('radio', { name: '想看', exact: true }).getAttribute('aria-checked'),
          'false',
        )
        await eventText('选择：已看完')
      }
      if (story.name === '自动下载开关') {
        const toggle = page.getByRole('switch', { name: 'Wi-Fi 下自动下载', exact: true })
        assert.equal(await toggle.getAttribute('aria-checked'), 'true')
        await toggle.click()
        assert.equal(await toggle.getAttribute('aria-checked'), 'false')
        await eventText('关闭自动下载')
        await toggle.click()
        assert.equal(await toggle.getAttribute('aria-checked'), 'true')
      }
      if (story.name === '顶部返回栏') {
        await button('返回').click()
        await eventText('返回上级页面')
      }
      if (story.name === '底部导航') {
        const tab = page.getByRole('tab', { name: '追剧', exact: true })
        await tab.click()
        assert.equal(await tab.getAttribute('aria-selected'), 'true')
        assert.equal(
          await page.getByRole('tab', { name: '影院', exact: true }).getAttribute('aria-selected'),
          'false',
        )
        await eventText('切换页面：追剧')
        await button('添加影视').click()
        await eventText('点击：添加影视')
      }
      if (story.name === '底部添加按钮') {
        await button('添加影视').click()
        await eventText('点击：添加影视')
      }
      if (story.name === '排序弹层') {
        const dialog = page.getByRole('dialog', { name: '排序方式' })
        await dialog.waitFor()
        await page.getByRole('radio', { name: '公众评分', exact: true }).click()
        await dialog.waitFor({ state: 'detached' })
        await eventText('选择排序：公众评分')
        const trigger = button('排序')
        await trigger.click()
        await dialog.waitFor()
        assert.equal(
          await page.getByRole('radio', { name: '公众评分', exact: true }).getAttribute('aria-checked'),
          'true',
        )
        await page.keyboard.press('Escape')
        await dialog.waitFor({ state: 'detached' })
        assert(await trigger.evaluate((el) => el === document.activeElement))
        await trigger.click()
        await dialog.waitFor()
      }
      if (story.name === '更新弹窗') {
        const dialog = page.getByRole('dialog', { name: '发现新版本' })
        await dialog.waitFor()
        await button('立即更新').click()
        await button('暂停').waitFor()
        await button('暂停').click()
        await button('继续下载').waitFor()
        await page.getByText('已暂停下载', { exact: true }).waitFor()
        await button('继续下载').click()
        await button('立即安装').waitFor({ timeout: 8000 })
        await button('立即安装').click()
        await eventText('立即安装')
        await button('稍后提醒').click()
        await dialog.waitFor({ state: 'detached' })
        await button('打开更新弹窗').click()
        await dialog.waitFor()
      }
      if (story.name === '空片库') {
        await button('添加第一部影视').click()
        await eventText('点击：添加第一部影视')
      }
      if (story.name === '个人中心列表项') {
        await button('观影日记').click()
        await eventText('打开：观影日记')
      }
      if (story.name === '最近观看卡片') {
        await page.getByRole('button', { name: /远方来信/ }).click()
        await eventText('打开影片：远方来信')
      }
    }
    if (story.title.startsWith('02 ') && story.name === '影片标题输入框') {
      const field = page.locator('#form-title')
      await field.fill('片刻')
      assert.equal(await field.inputValue(), '片刻')
    }
    if (story.name === '海报圆角单选') {
      await page.getByText('直角', { exact: true }).click()
      assert(await page.getByRole('radio', { name: '直角' }).isChecked())
    }
    if (story.name === '按集记录进度' || story.name === '想看置顶') {
      const toggle = page.locator('button[aria-pressed]').first()
      await toggle.click()
      assert.equal(await toggle.getAttribute('aria-pressed'), 'true')
      await toggle.click()
      assert.equal(await toggle.getAttribute('aria-pressed'), 'false')
    }
    if (story.name === '观看状态切换') {
      await button('已看完').click()
      assert.equal(await button('已看完').getAttribute('aria-pressed'), 'true')
    }
    if (story.name === '侧栏悬停提示') {
      await button('日记').hover()
      await page.waitForFunction(
        () =>
          getComputedStyle(document.querySelector('button[aria-label="日记"] .nav-tooltip')).opacity === '1',
      )
      await page.mouse.move(500, 300)
    }
    if (story.name === '侧边栏') {
      await button('个人中心').click()
      await page.locator('#profile-name').waitFor()
      await page.keyboard.press('Escape')
      await page.getByRole('dialog').waitFor({ state: 'detached' })
    }
    if (story.name === '首页筛选与排序') {
      await button('排序').click()
      await button('最新上映').click()
      assert.equal(await button('排序').getAttribute('aria-expanded'), 'false')
      await button('筛选').click()
      await button('剧集').click()
      await page.keyboard.press('Escape')
      assert.equal(await page.locator('.movie-card').count(), 1)
      assert(await button('筛选').evaluate((el) => el === document.activeElement))
    }
    if (story.name === '影片右键菜单') {
      await page.locator('.movie-card').first().click({ button: 'right' })
      await page.getByText('标记看完', { exact: true }).first().waitFor()
      await page.keyboard.press('Escape')
    }
    if (story.name === '片库状态') {
      await button('搜索').click()
      await page.getByLabel('搜索影视').fill('山间')
      await page.waitForFunction(() => document.querySelectorAll('.movie-card').length === 1)
      await button('添加').click()
      await page.locator('#form-title').fill('片刻')
      await button('按集记录进度').click()
      await button('首页').click()
      await page.getByRole('dialog').waitFor()
      await button('放弃修改').click()
      await page.locator('.movie-card').first().waitFor()
    }
    if (story.name === '放弃修改弹窗') {
      await button('打开弹窗').click()
      await page.getByRole('dialog').waitFor()
      await page.keyboard.press('Escape')
      await page.getByRole('dialog').waitFor({ state: 'detached' })
      assert(await button('打开弹窗').evaluate((el) => el === document.activeElement))
    }
    if (story.name === '窗口控制') {
      await button('最大化').click()
      await button('还原').click()
      await button('关闭').click()
    }
    if (story.name === '默认' && story.title.includes('按钮')) {
      const control = button('添加影片')
      await control.hover()
      await page.mouse.down()
      assert(await control.evaluate((el) => el.matches(':active')))
      await page.mouse.up()
      assert.equal(await control.evaluate((el) => getComputedStyle(el).fontSize), '14px')
    }
    if (story.name === '密码框') {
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
  const probe = stories.find((e) => e.name === '贝塞尔曲线')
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
    if (entry.title.endsWith('输入与反馈') || entry.title.endsWith('规范模板 · 弹窗')) {
      const rows = page.locator('#storybook-docs table tbody tr')
      await rows.first().waitFor()
      assert.equal(await rows.count(), entry.title.endsWith('输入与反馈') ? 10 : 15)
    }
    if (entry.title.endsWith('规范模板 · 弹窗')) {
      await page
        .locator('#storybook-docs button')
        .filter({ hasText: /显示代码/ })
        .first()
        .click()
      const tags = page.locator('#storybook-docs pre .token.tag')
      await tags.first().waitFor()
      assert(
        await tags.evaluateAll((nodes) =>
          nodes.every((node) => {
            const style = getComputedStyle(node)
            return (
              style.backgroundColor === 'rgba(0, 0, 0, 0)' &&
              style.padding === '0px' &&
              style.display === 'inline'
            )
          }),
        ),
        'JSX syntax tokens must not inherit movie tag styling',
      )
      await checkCopy(
        page.getByText('复制代码', { exact: true }).first(),
        page.locator('#storybook-docs pre').first(),
        '<DiscardMovieDialog',
      )
    }
    if (entry.title.endsWith('00 组件来源') || entry.title.endsWith('00 原生验收')) {
      const desktop = entry.title.startsWith('02')
      const handbook = page.locator('.ds-handbook')
      const search = handbook.getByRole('searchbox', { name: '搜索组件' })
      await search.waitFor()
      const items = handbook.locator('nav[aria-label="组件目录"] button')
      const count = desktop ? 15 : 12
      assert.equal(await items.count(), count)
      const frame = handbook.frameLocator('iframe')
      const action = frame.getByRole('button', { name: '添加影片' })
      await action.waitFor()
      await handbook.getByRole('button', { name: '深色' }).click()
      await frame.locator('html[data-theme="dark"]').waitFor()
      await action.waitFor()
      if (desktop) {
        const variants = handbook.getByLabel('按钮状态')
        for (const slug of ['disabled', 'loading', 'danger', 'focused', 'default']) {
          await variants.selectOption(slug)
          const id = new URL(await handbook.locator('iframe').getAttribute('src'), base).searchParams.get(
            'id',
          )
          assert(id.endsWith('--' + slug) && stories.some((story) => story.id === id))
          assert.equal(
            await handbook.getByRole('link', { name: /打开完整示例/ }).getAttribute('href'),
            './?path=/story/' + encodeURIComponent(id),
          )
          await frame.getByRole('button').first().waitFor()
          if (slug === 'disabled') assert(await action.isDisabled())
        }
      }
      await items.first().focus()
      await page.keyboard.press('ArrowDown')
      assert(await items.nth(1).evaluate((el) => el === document.activeElement))
      const tabs = handbook.getByRole('tab')
      await tabs.nth(1).click()
      const ids = new Set()
      for (let index = 0; index < count; index++) {
        await items.nth(index).click()
        const link = handbook.getByRole('link', { name: /打开完整示例/ })
        const href = await link.getAttribute('href')
        const id = decodeURIComponent(href.split('/story/')[1])
        assert(
          stories.some((x) => x.id === id),
          href,
        )
        const file = await handbook.locator('.hb-file code').last().innerText()
        assert(existsSync(file), file)
        ids.add(id)
        const previewUrl = new URL(await handbook.locator('iframe').getAttribute('src'), base)
        assert.equal(previewUrl.searchParams.get('id'), id)
        await frame.locator('#storybook-root > *').first().waitFor()
      }
      assert.equal(ids.size, count)
      await search.fill(desktop ? 'movietitlefield' : '影片标题')
      assert.equal(await items.count(), 1)
      const field = frame.getByRole('textbox').first()
      await field.fill('片刻')
      await handbook.getByRole('button', { name: '重置示例' }).click()
      await field.waitFor()
      assert.equal(await field.inputValue(), '')
      await tabs.first().click()
      await page.keyboard.press('ArrowRight')
      assert.equal(await tabs.nth(1).getAttribute('aria-selected'), 'true')
      assert.match(await handbook.getByRole('tabpanel').innerText(), desktop ? /MovieTitleField/ : /Forms.kt/)
      await checkCopy(
        handbook.getByRole('button', { name: '复制路径' }),
        handbook.locator('.hb-file code').last(),
        desktop ? 'MovieFormControls' : 'Forms.kt',
      )
      await tabs.last().click()
      assert.match(await handbook.getByRole('tabpanel').innerText(), /验收标准/)
      await search.fill('无此组件')
      await handbook.getByText('没有找到匹配的组件').waitFor()
      await handbook.getByRole('button', { name: '清空搜索' }).click()
      assert.equal(await items.count(), count)
      await page.setViewportSize({ width: 375, height: 810 })
      await handbook.getByLabel('选择组件').selectOption('dialog')
      assert.equal(await handbook.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), true)
      assert((await handbook.locator('iframe').getAttribute('title')).includes('弹窗'))
      await page.setViewportSize({ width: 1280, height: 720 })
    }
    if (entry.title.endsWith('00 片刻设计系统')) {
      await page.locator('#storybook-docs .ds-hero-title').waitFor()
      const chapters = page.locator('#storybook-docs .ds-chapter')
      assert.equal(await chapters.count(), 6)
      assert.equal(await page.locator('#storybook-docs .ds-hero-title').innerText(), '片刻设计系统')
      for (const link of await chapters.all()) {
        assert((await link.getAttribute('href')).startsWith('./?path=/docs/'))
      }
    }
    if (entry.title.endsWith('00 颜色与排版')) {
      await page.locator('#storybook-docs .ds-foundations').waitFor()
      assert.equal(await page.locator('#storybook-docs .ds-table tbody tr').count(), 7)
      assert.equal(await page.locator('#storybook-docs .ds-motion-card').count(), 3)
      assert.equal(await page.locator('#storybook-docs .ds-swatch-card').count(), 7)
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
  const guide = docs.find((e) => e.title.endsWith('00 组件来源'))
  await page.goto(base + '/?path=/docs/' + encodeURIComponent(guide.id))
  const guidePage = page.frameLocator('#storybook-preview-iframe')
  await guidePage.locator('.hb-preview').waitFor()
  for (const label of [page.getByPlaceholder('搜索组件'), guidePage.locator('.ds-title')]) {
    const loaded = await label.evaluate(async (element) => {
      const family = getComputedStyle(element).fontFamily
      const faces = await Promise.all(
        [400, 600, 700].map((weight) => document.fonts.load(weight + ' 16px ' + family, '片刻 PianKe 2026')),
      )
      return faces.map((row) => row.map((face) => face.family.replace(/["']/g, '')))
    })
    for (const row of loaded) {
      assert(row.includes('PianKe UI'), 'Missing Chinese font: ' + row)
      assert(row.includes('Geist Variable'), 'Missing Latin font: ' + row)
    }
  }
  await page.getByRole('button', { name: '浅色' }).click()
  await page.getByText('深色', { exact: true }).click()
  await guidePage.frameLocator('.hb-preview iframe').locator('html[data-theme="dark"]').waitFor()
  await guidePage.getByRole('link', { name: '打开完整示例 · 按钮' }).click()
  await guidePage.getByRole('button', { name: '添加影片' }).waitFor()
  const legacyDocs = '05-interaction｜交互规范-02-规范模板-·-弹窗--docs'
  await page.goto(base + '/?path=/docs/' + encodeURIComponent(legacyDocs))
  await page.frameLocator('#storybook-preview-iframe').getByRole('heading', { name: '确认弹窗' }).waitFor()
  const example = stories.find((e) => e.id.endsWith('--default'))
  await page.goto(base + '/?path=/story/' + encodeURIComponent(example.id))
  await page.getByPlaceholder('搜索组件').waitFor()
  await page.getByRole('button', { name: '视口大小' }).waitFor()
  for (const name of [/控件/, '操作记录', '交互测试', '无障碍']) {
    await page.getByRole('tab', { name }).waitFor()
  }
  const status = page.locator('#control-status')
  assert.equal(await status.locator('option:disabled').innerText(), '请选择…')
  const resetOption = page.locator('#control-className option').first()
  assert.equal(await resetOption.innerText(), '请选择…')
  assert.equal(await resetOption.getAttribute('value'), 'Choose option...')
  await status.selectOption({ label: '警告' })
  await page.frameLocator('#storybook-preview-iframe').locator('.arco-btn-status-warning').waitFor()
  await page.getByRole('tab', { name: '代码' }).click()
  await checkCopy(
    page.getByText('复制', { exact: true }).first(),
    page.locator('pre').first(),
    'status="warning"',
  )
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
