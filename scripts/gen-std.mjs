// Writes the pages of the standard library with `hklc doc`, which makes a Markdown page
// for each module from the comments in its source.
//
//   node scripts/gen-std.mjs
//
// `hklc doc std -o <tmp>` with HKL_STD set to the `std` of the checkout; then, for each
// module, src/content/docs/std/<module>.md. What is done to the pages of `hklc doc`:
// the `# std::x` heading becomes the title of the page, headings like `List<T>.new` are
// shown as code, code blocks are marked as hkl, `<` outside code is escaped, and the
// links between pages point at the pages of the site.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CONTENT, GITHUB, HKL_REF, HKL_STD, VERSION, generatedNote, requireCompiler, submoduleCommit } from './config.mjs';
import { codeHeading, escapeHtml, fence, fenceIndented, firstSentence, frontmatter, guessLanguage, mapProse, splitFences } from './lib/markdown.mjs';

const OUT = join(CONTENT, 'std');
const hklc = requireCompiler();
const tmp = mkdtempSync(join(tmpdir(), 'hkl-doc-'));
execFileSync(hklc, ['doc', 'std', '-o', tmp], { env: { ...process.env, HKL_STD }, stdio: ['ignore', 'pipe', 'inherit'] });

const stdCommit = submoduleCommit('std');
const pageOf = (file) => file.replace(/^std\./, '').replace(/\.md$/, '');

function convert(markdown, linkFix) {
  const out = [];
  for (const part of fenceIndented(splitFences(markdown))) {
    if (part.kind === 'code') {
      out.push(...fence(part.info || guessLanguage(part.lines), part.lines, part.indent));
      continue;
    }
    // a method (`List<T>.new`) goes under its type (`List`): `###` under `##`
    const text = part.lines
      .map((l) => (/^## \S+\.\S+$/.test(l) ? `#${l}` : l))
      .map(codeHeading)
      .join('\n');
    out.push(
      text
        .split(/\n(?=\s*\n)/)
        .map((p) => mapProse(p, (prose) => linkFix(escapeHtml(prose))))
        .join('\n'),
    );
  }
  return out.join('\n').replace(/^\n+/, '').replace(/\n+$/, '') + '\n';
}

// `(std.list.md)` and `(std.list.md#list)` to the page of the site
const fixLinks = (prefix) => (text) =>
  text.replace(/\]\(std\.([a-z_]+)\.md(#[^)]*)?\)/g, (all, mod, hash) => `](${prefix}${mod}/${hash ?? ''})`);

const index = readFileSync(join(tmp, 'index.md'), 'utf8');
const order = [...index.matchAll(/\]\(std\.([a-z_]+)\.md\)/g)].map((m) => m[1]);

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

let count = 0;
const summaries = new Map();
for (const file of readdirSync(tmp)) {
  if (file === 'index.md') continue;
  const mod = pageOf(file);
  const source = readFileSync(join(tmp, file), 'utf8');
  const title = (/^# (.*)$/m.exec(source) ?? [, `std::${mod}`])[1].trim();
  const body = source.replace(/^# .*\r?\n/, '');
  // the first sentence of the comment the module starts with, without `std::list`:
  const first = body.trim().split(/\n\s*\n/)[0].replace(/^`[^`]+`:\s*/, '');
  const summary = firstSentence(first.replace(/`/g, ''));
  summaries.set(mod, firstSentence(first));
  const src = `${GITHUB}/hkl-stdlib/blob/${stdCommit}/${mod}.hkl`;
  writeFileSync(
    join(OUT, `${mod}.md`),
    frontmatter({
      title,
      description: summary,
      editUrl: `${GITHUB}/hkl-stdlib/edit/main/${mod}.hkl`,
      sidebar: { order: order.indexOf(mod) + 1 || 99 },
    }) +
      `${generatedNote('gen-std.mjs')}\n\n` +
      `> \`import ${title};\` · written by \`hklc doc\` from [${mod}.hkl](${src}), hkl ${VERSION}.\n\n` +
      convert(body, fixLinks('/std/')),
  );
  count++;
}

const list = order.map((mod) => `- [std::${mod}](/std/${mod}/): ${escapeHtml(summaries.get(mod) ?? '')}`).join('\n');
writeFileSync(
  join(OUT, 'index.md'),
  frontmatter({
    title: 'Standard library',
    description: 'The modules of the hkl standard library, from the comments in their source.',
    editUrl: `${GITHUB}/hkl-stdlib/edit/main/README.md`,
    sidebar: { order: 0, label: 'Overview' },
  }) +
    `${generatedNote('gen-std.mjs')}\n\n` +
    `The standard library comes with the compiler: \`import std::text;\` needs nothing installed. ` +
    `There is no prelude, so a program imports each module it uses (see [Modules and packages](/reference/modules-and-packages/)). ` +
    `These pages are written by \`hklc doc std\` from the comments in [hkl-stdlib](${GITHUB}/hkl-stdlib) at ${VERSION}; ` +
    `what is built into the language without an import is in [\`builtin.hkl\`](${GITHUB}/hkl-stdlib/blob/${stdCommit}/builtin.hkl).\n\n` +
    `## Modules\n\n` +
    list + '\n',
);

rmSync(tmp, { recursive: true, force: true });
console.log(`std: ${count} modules written to ${OUT}`);
