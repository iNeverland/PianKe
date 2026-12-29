import { addons } from 'storybook/manager-api'
import { create } from 'storybook/theming'

const dark = window.matchMedia('(prefers-color-scheme: dark)').matches
addons.setConfig({
  theme: create({
    base: dark ? 'dark' : 'light',
    brandTitle: '片刻 · PianKe',
    brandUrl: './',
    brandTarget: '_self',
    colorPrimary: '#EF7800',
    colorSecondary: dark ? '#FFB067' : '#A85400',
    appBg: dark ? '#121210' : '#FAFAF7',
    appBorderRadius: 6,
  }),
  layoutCustomisations: {
    // The lab supplies its own live controls; keep the graph and transport visible.
    showPanel: (state, fallback) => (state.storyId?.startsWith('04-motion') ? false : fallback),
  },
})
