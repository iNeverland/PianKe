import { chromium } from 'playwright'
import { preview } from 'vite'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
const stories = Object.values(JSON.parse(readFileSync('storybook-static/index.json','utf8')).entries)
  .filter(e => e.type === 'story')
assert(stories.some(x=>x.name === 'Dialog'), 'Missing dialog story')
const server = await preview({ configFile:false, publicDir:false, build:{outDir:'storybook-static'}, preview:{host:'127.0.0.1',port:6160} })
const base = new URL(server.resolvedUrls.local[0]).origin
const browser = await chromium.launch({channel:process.env.CHROME_CHANNEL || undefined})
const errors = [], issues = []
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(7000)
  page.on('pageerror', e => errors.push(e.message))
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin === base || !url.protocol.startsWith('http')) return route.continue()
    errors.push('External request ' + url.hostname)
    return route.abort()
  })
  for (const story of stories) {
    console.log(story.id)
    await page.goto(base+'/iframe.html?viewMode=story&id='+story.id)
    await page.locator('#storybook-root > *').first().waitFor()
    const button = name => page.getByRole('button',{name, exact:true})
    if (story.name === 'Dialog') {
      await button('打开弹窗').click()
      await page.getByRole('dialog').waitFor()
      await page.keyboard.press('Escape')
      await page.getByRole('dialog').waitFor({state:'detached'})
      assert(await button('打开弹窗').evaluate(el=>el === document.activeElement))
    }
    if (story.name === 'Window Controls') {
      await button('最大化').click()
      await button('还原').click()
      await button('关闭').click()
    }
    if (story.name === 'Password') {
      await button('显示密码').click()
      await button('隐藏密码').click()
    }
    await page.addScriptTag({path:createRequire(import.meta.url).resolve('axe-core/axe.min.js')})
    const violations = await page.evaluate(async () => (await window.axe.run('#storybook-root')).violations
      .map(v=>[v.impact,v.id,v.nodes[0].target]))
    if (violations.length) issues.push([story.id,violations])
  }
  console.log(JSON.stringify({errors,issues}))
  assert.deepEqual(errors,[])
  assert.deepEqual(issues.filter(([,vs])=>vs.some(([level])=>['critical','serious'].includes(level))),[])
  console.log(stories.length,'stories checked')
} finally {
  await browser.close()
  await server.close()
}
