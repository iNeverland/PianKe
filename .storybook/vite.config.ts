import { defineConfig } from 'vite'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'

// Do not import the application's Vite config. It writes preload files and launches Electron.
export default defineConfig({
  publicDir: false,
  define: { __APP_VERSION__: JSON.stringify(JSON.parse(readFileSync('package.json', 'utf8')).version) },
  resolve: {
    alias: [
      { find: '@shared', replacement: resolve('shared') },
      { find: '@', replacement: resolve('src') },
    ],
    dedupe: ['react', 'react-dom'],
  },
})
