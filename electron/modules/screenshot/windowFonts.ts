import { app } from 'electron';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// These windows render inline HTML. Give relative font URLs a local base in dev and in app.asar.
export function screenshotPageOptions() {
  return {
    baseURLForDataURL: pathToFileURL(path.join(app.getAppPath(), app.isPackaged ? 'dist' : 'public', 'index.html')).href,
  };
}

export const screenshotFontSheet = '<link rel="stylesheet" href="./fonts/ui.css">';
