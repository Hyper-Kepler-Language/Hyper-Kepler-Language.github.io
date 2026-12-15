// Takes screenshots of a running site (`npm run preview`) in a headless browser, in
// light and in dark.
//
//   node scripts/screenshots.mjs [<base url>] [<directory>]
//
// The browser is Edge or Chrome as installed on the machine (playwright-core brings
// no browser of its own); BROWSER_CHANNEL picks one, e.g. `chrome`.

import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const base = process.argv[2] ?? 'http://localhost:4321';
const dir = resolve(process.argv[3] ?? 'screenshots');
mkdirSync(dir, { recursive: true });

const pages = [
  ['home', '/'],
  ['learn-modes', '/learn/modes/'],
  ['reference-passing-modes', '/reference/passing-modes/'],
  ['std-list', '/std/list/'],
];

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? 'msedge', headless: true });
for (const theme of ['light', 'dark']) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, colorScheme: theme, deviceScaleFactor: 1 });
  await context.addInitScript((t) => localStorage.setItem('starlight-theme', t), theme);
  const page = await context.newPage();
  for (const [name, path] of pages) {
    await page.goto(base + path, { waitUntil: 'networkidle' });
    const file = join(dir, `${name}-${theme}.png`);
    await page.screenshot({ path: file, fullPage: name === 'home' });
    console.log(file);
  }
  await context.close();
}
await browser.close();
