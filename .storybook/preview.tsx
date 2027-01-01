import '@arco-design/web-react/es/_util/react-19-adapter'
import '@fontsource-variable/geist/wght.css'
import '../src/index.css'
import '../storybook/catalog.css'
import '../storybook/docs/docs.css'
import { useLayoutEffect } from 'react'
import { definePreview } from '@storybook/react-vite'
import addonA11y from '@storybook/addon-a11y'
import addonDocs from '@storybook/addon-docs'
import { localize } from './zh'
import { create } from 'storybook/theming'
import tokens from '../storybook/generated/tokens.json'

if (typeof document !== 'undefined') {
  const docs = document.getElementById('storybook-docs')
  if (docs) localize(docs)
}

export default definePreview({
  addons: [addonA11y(), addonDocs()],
  globalTypes: {
    theme: {
      name: '主题',
      toolbar: {
        icon: 'mirror',
        dynamicTitle: true,
        items: [
          { value: 'light', title: '浅色' },
          { value: 'dark', title: '深色' },
          { value: 'system', title: '跟随系统' },
        ],
      },
    },
  },
  initialGlobals: {
    theme: 'light',
    // The headless suite runs its own axe scan after interaction and transition completion.
    a11y: { manual: new URLSearchParams(globalThis.location?.search).has('catalogTest') },
  },
  decorators: [
    (Story, context) => {
      const theme = context.globals.theme
      useLayoutEffect(() => {
        const root = document.documentElement
        const query = matchMedia('(prefers-color-scheme: dark)')
        const update = () => {
          const dark = theme === 'dark' || (theme === 'system' && query.matches)
          root.dataset.theme = dark ? 'dark' : 'light'
          root.classList.toggle('dark', dark)
          root.style.colorScheme = root.dataset.theme
          document.body.toggleAttribute('arco-theme', dark)
          if (dark) document.body.setAttribute('arco-theme', 'dark')
        }
        update()
        query.addEventListener('change', update)
        return () => query.removeEventListener('change', update)
      }, [theme])
      return <Story />
    },
  ],
  parameters: {
    layout: 'fullscreen',
    docs: { theme: create({ base: 'light', fontBase: tokens.type.family }) },
    options: { storySort: { method: 'alphabetical' } },
    backgrounds: { disable: true },
    controls: { expanded: true, matchers: { color: /(background|color)$/i } },
  },
})
