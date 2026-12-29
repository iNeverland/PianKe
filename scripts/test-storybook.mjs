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
    if (story.title.startsWith('04 ')) {
      await button('循环').click()
      await button('重播').click()
      await button('暂停').click()
      const timeline=page.getByLabel('时间轴')
      const value=await timeline.inputValue()
      await page.waitForTimeout(60)
      assert.equal(await timeline.inputValue(),value)
      await button('播放').click()
      await button('重置').click()
      if(story.name==='Bezier') {
        const handle=page.locator('.lab-handle').first()
        await handle.scrollIntoViewIfNeeded()
        const rect=await handle.boundingBox()
        const x=rect.x+rect.width/2,y=rect.y+rect.height/2
        await page.mouse.move(x,y)
        await page.mouse.down()
        await page.mouse.move(x+40,y+25,{steps:5})
        await page.mouse.up()
        assert(Number(await page.getByRole('spinbutton',{name:'X1'}).inputValue())>.2)
      }
      if(story.name==='Spring'){
        await page.getByRole('spinbutton',{name:'质量 m'}).fill('2')
        assert((await page.locator('.lab pre').innerText()).includes('stiffness = 190f'))
      }
      if(story.name==='Transition') await button('抽屉').click()
    }
    if(process.env.CATALOG_SHOTS && ['Bezier','Spring','Color','Dialog'].includes(story.name)){
      await page.screenshot({path:'output/playwright/catalog-'+story.name+'.png',fullPage:true})
    }
    if (story.title.startsWith('03 ')) {
      await page.getByText(/WEB 模拟/).waitFor()
      await button('深色预览').click()
    }
    if (story.name === 'Dialog' && story.title.startsWith('02 ')) {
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
  const docs = Object.values(JSON.parse(readFileSync('storybook-static/index.json','utf8')).entries).filter(x=>x.type==='docs')
  for (const entry of docs) {
    console.log(entry.id)
    await page.goto(base+'/iframe.html?viewMode=docs&id='+entry.id)
    await page.locator('#storybook-docs h1').first().waitFor({timeout:15000}).catch(async e=>{
      console.log((await page.locator('body').innerText()).slice(0,500));throw e
    })
  }
  console.log(JSON.stringify({errors,issues}))
  assert.deepEqual(errors,[])
  assert.deepEqual(issues.filter(([,vs])=>vs.some(([level])=>['critical','serious'].includes(level))),[])
  console.log(stories.length,'stories checked')
} finally {
  await browser.close()
  await server.close()
}
