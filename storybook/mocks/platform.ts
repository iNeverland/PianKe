import { webPlatform } from '@/platform/web'
import type { Platform } from '@/platform/types'
import { fn } from 'storybook/test'

let maximized = false
const observers = new Set<(value: boolean) => void>()
export const platform: Platform = {
  ...webPlatform,
  name: 'electron',
  platform: 'win32',
  window: {
    minimize: fn(async () => {}).mockName('minimize'),
    close: fn(async () => {}).mockName('close'),
    maximize: fn(async () => {
      maximized = !maximized
      observers.forEach((listener) => listener(maximized))
    }).mockName('maximize'),
    isMaximized: async () => maximized,
    onMaximizeChange(listener) {
      observers.add(listener)
      return () => {
        observers.delete(listener)
        if (!observers.size) maximized = false
      }
    },
  },
}
