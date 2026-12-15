// Copies the icon of hkl into the site: the black one for light pages, the white one
// of the VS Code extension for dark pages, and a favicon that follows the system's
// colour scheme.
//
//   node scripts/sync-icon.mjs

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HKL_REPO, SITE_ROOT } from './config.mjs';

const light = readFileSync(join(HKL_REPO, 'icon', 'hkl.svg'), 'utf8');
const dark = readFileSync(join(HKL_REPO, 'lsp', 'vscode', 'images', 'hkl-dark.svg'), 'utf8');
const assets = join(SITE_ROOT, 'src', 'assets');
mkdirSync(assets, { recursive: true });
writeFileSync(join(assets, 'hkl.svg'), light);
writeFileSync(join(assets, 'hkl-dark.svg'), dark);

// CSS outranks the colours written as attributes, so one rule turns the black icon white.
const scheme =
  '<style>@media (prefers-color-scheme: dark) { [fill="#000000"] { fill: #ffffff; } [stroke="#000000"] { stroke: #ffffff; } }</style>';
const favicon = light.replace(/(<svg[^>]*>)/, `$1${scheme}`);
mkdirSync(join(SITE_ROOT, 'public'), { recursive: true });
writeFileSync(join(SITE_ROOT, 'public', 'favicon.svg'), favicon);
console.log('icon: copied from icon/hkl.svg and lsp/vscode/images/hkl-dark.svg');
