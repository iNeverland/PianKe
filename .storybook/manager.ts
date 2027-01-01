import { addons } from 'storybook/manager-api'
import { create } from 'storybook/theming'
import '@fontsource-variable/geist/wght.css'
import packageJson from '../package.json'
import { localize } from './zh'

// Keep bookmarks to the original bilingual MDX and generated docs working.
const url = new URL(window.location.href)
const path = url.searchParams.get('path')
if (path?.startsWith('/docs/') && path.endsWith('--docs')) {
  const localized = path
    .replace(/^(\/docs\/0\d-)[a-z]+｜(?=[^-]+-\d\d-)/, '$1')
    .replace(/--docs$/, '--使用文档')
  url.searchParams.set('path', localized)
  window.history.replaceState(window.history.state, '', url)
}

localize(document.body)
const dark = window.matchMedia('(prefers-color-scheme: dark)').matches
addons.setConfig({
  theme: create({
    base: dark ? 'dark' : 'light',
    brandTitle: `片刻设计系统 v${packageJson.version}`,
    brandUrl: './',
    brandTarget: '_self',
    colorPrimary: '#EF7800',
    colorSecondary: dark ? '#FFB067' : '#A85400',
    appBg: dark ? '#121210' : '#FAFAF7',
    appBorderRadius: 6,
    fontBase:
      '"Geist Variable", "Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif',
    fontCode: 'ui-monospace, SFMono-Regular, Consolas, monospace',
  }),
  layoutCustomisations: {
    // The lab supplies its own live controls; keep the graph and transport visible.
    showPanel: (state, fallback) => (state.storyId?.startsWith('04-motion') ? false : fallback),
  },
})
