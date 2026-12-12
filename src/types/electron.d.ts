import type { Platform } from '@/platform/types';

declare global {
  interface Window {
    readonly electronAPI?: Omit<Platform, 'name'>;
  }
}
