import type { Platform } from './types';
import { webPlatform } from './web';

const bridge = typeof window === 'undefined' ? undefined : window.electronAPI;
export const platform: Platform = bridge ? { ...bridge, name: 'electron' } : webPlatform;
