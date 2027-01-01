import { defineMain } from '@storybook/react-vite/node'
import { resolve } from 'node:path'

export default defineMain({
  stories: ['../storybook/**/*.mdx', '../storybook/**/*.stories.tsx'],
  staticDirs: [{ from: '../public/fonts', to: '/fonts' }],
  addons: ['@storybook/addon-a11y', '@storybook/addon-docs'],
  framework: {
    name: '@storybook/react-vite',
    options: { builder: { viteConfigPath: resolve('.storybook/vite.config.ts') } },
  },
  docs: { defaultName: '使用文档' },
  core: { disableTelemetry: true },
  features: { sidebarOnboardingChecklist: false },
})
