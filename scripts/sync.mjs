// Makes every generated part of the site from the checkout of hkl (see config.mjs):
// the grammar, the reference, the standard library, the examples and the changelog
// (from its cache). `npm run dev` and `npm run build` run this first.

import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { HKL_REF, HKL_REPO, SITE_ROOT } from './config.mjs';

console.log(`sync: hkl at ${HKL_REPO} (${HKL_REF})`);
for (const script of ['sync-grammar.mjs', 'sync-icon.mjs', 'gen-reference.mjs', 'gen-std.mjs', 'gen-examples.mjs', 'gen-changelog.mjs']) {
  execFileSync(process.execPath, [join(SITE_ROOT, 'scripts', script)], { stdio: 'inherit' });
}
