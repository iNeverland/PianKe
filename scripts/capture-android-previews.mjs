import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const serial = process.argv[2]
if (!/^emulator-\d+$/.test(serial ?? '')) throw Error('请指定专用 Android 模拟器，如 emulator-5584')
const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT
const adb = sdk ? join(sdk, 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb') : 'adb'
const run = (...args) => execFileSync(adb, ['-s', serial, ...args], { maxBuffer: 16000000, timeout: 45000 })
const activity = 'com.pianke.app.debug/com.pianke.app.DesignPreviewActivity'
const folder = 'storybook/generated/android'
mkdirSync(folder, { recursive: true })
const images = new Map()
function verifyForeground() {
  const line = run('shell', 'dumpsys', 'window')
    .toString()
    .split('\n')
    .find((s) => s.includes('mCurrentFocus='))
  if (!line?.includes(activity)) throw Error('预览不在前台，停止截取。' + (line || ''))
}
for (const scene of ['controls', 'library', 'empty', 'sort', 'dialog']) {
  for (const theme of ['light', 'dark']) {
    const key = scene + '-' + theme
    console.log(key)
    const launch = run(
      'shell',
      'am',
      'start',
      '-W',
      '-S',
      '-n',
      activity,
      '--es',
      'scene',
      scene,
      '--ez',
      'dark',
      String(theme === 'dark'),
    )
    if (!launch.toString().includes('Status: ok')) throw Error(launch.toString())
    await delay(2400)
    verifyForeground()
    const png = run('exec-out', 'screencap', '-p')
    verifyForeground()
    if (png.toString('ascii', 1, 4) !== 'PNG') throw Error('无效的 Android 截图')
    images.set(key, png)
  }
}
for (const [key, png] of images) writeFileSync(join(folder, key + '.png'), png)
