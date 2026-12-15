// Copies the TextMate grammar of the VS Code extension into the site, so that code on
// the site is coloured by the same rules as in the editor.
//
//   node scripts/sync-grammar.mjs
//
// From <hkl>/lsp/vscode/syntaxes/hkl.tmLanguage.json to src/grammars/hkl.tmLanguage.json.
// astro.config.mjs hands that copy to Shiki.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HKL_REF, HKL_REPO, SITE_ROOT } from './config.mjs';

const from = join(HKL_REPO, 'lsp', 'vscode', 'syntaxes', 'hkl.tmLanguage.json');
const dir = join(SITE_ROOT, 'src', 'grammars');
const grammar = JSON.parse(readFileSync(from, 'utf8'));
if (grammar.name !== 'hkl' || grammar.scopeName !== 'source.hkl') {
  throw new Error(`${from} is not the grammar of hkl (name ${grammar.name}, scope ${grammar.scopeName})`);
}
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'hkl.tmLanguage.json'), JSON.stringify(grammar, null, 2) + '\n');
writeFileSync(
  join(dir, 'SOURCE'),
  `hkl.tmLanguage.json is a copy of lsp/vscode/syntaxes/hkl.tmLanguage.json of hkl at ${HKL_REF}, made by scripts/sync-grammar.mjs.\n`,
);
console.log(`grammar: copied from ${from}`);
