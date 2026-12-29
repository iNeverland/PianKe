import { defineConfig } from 'vite'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'

// Do not import the application's Vite config. It writes preload files and launches Electron.
export default defineConfig({
  publicDir: false,
  define: { __APP_VERSION__: JSON.stringify(JSON.parse(readFileSync('package.json', 'utf8')).version) },
  resolve: {
    alias: [
      { find: /^@\/platform$/, replacement: resolve('storybook/mocks/platform.ts') },
      { find: /^@\/pages\/Profile$/, replacement: resolve('storybook/mocks/Profile.tsx') },
      { find: /^@\/lib\/(pocketbase|cloudApi)$/, replacement: resolve('storybook/mocks/account.ts') },
      { find: '@shared', replacement: resolve('shared') },
      { find: '@', replacement: resolve('src') },
    ],
    dedupe: ['react', 'react-dom'],
  },
})
