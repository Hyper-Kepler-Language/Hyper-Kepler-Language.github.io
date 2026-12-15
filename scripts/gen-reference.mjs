// Writes the Reference: SPEC.md of hkl, one page for each `##` section.
//
//   node scripts/gen-reference.mjs
//
// The words of the spec are not changed. What is done to them:
// - each `##` section becomes src/content/docs/reference/<slug>.md, where <slug> is the
//   anchor GitHub gives the heading in SPEC.md, so `SPEC.md#passing-modes` and
//   `/reference/passing-modes/` name the same thing; `###` headings keep their anchors;
// - code blocks without a language get one (hkl, toml, c, sh or text), so that they are
//   highlighted;
// - `<` outside code is escaped, since a page is HTML;
// - a quoted section name ("Zero", "Borrow checking") becomes a link to its page.

import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONTENT, GITHUB, HKL_REF, HKL_REPO, VERSION, generatedNote } from './config.mjs';
import { escapeHtml, fence, firstSentence, frontmatter, guessLanguage, mapProse, slug, splitFences } from './lib/markdown.mjs';

const OUT = join(CONTENT, 'reference');
const spec = readFileSync(join(HKL_REPO, 'SPEC.md'), 'utf8');
const specUrl = `${GITHUB}/hkl/blob/${HKL_REF}/SPEC.md`;
const editUrl = `${GITHUB}/hkl/edit/main/SPEC.md`;

// Sections, split at `##` outside code.
const parts = splitFences(spec);
const sections = [{ title: null, parts: [] }];
for (const part of parts) {
  if (part.kind === 'code') {
    sections.at(-1).parts.push(part);
    continue;
  }
  let text = [];
  for (const line of part.lines) {
    const m = /^## (.*)$/.exec(line);
    if (m) {
      if (text.length) sections.at(-1).parts.push({ kind: 'text', lines: text });
      text = [];
      sections.push({ title: m[1].trim(), parts: [] });
    } else {
      text.push(line);
    }
  }
  if (text.length) sections.at(-1).parts.push({ kind: 'text', lines: text });
}

const intro = sections.shift();
for (const s of sections) s.slug = slug(s.title);
const seen = new Set();
for (const s of sections) {
  if (seen.has(s.slug)) throw new Error(`two sections of SPEC.md have the anchor ${s.slug}`);
  seen.add(s.slug);
}

// Where each heading is: `##` on its own page, `###` on its section's page.
const targets = new Map();
for (const s of sections) {
  for (const part of s.parts) {
    if (part.kind !== 'text') continue;
    for (const line of part.lines) {
      const m = /^### (.*)$/.exec(line);
      if (m && !targets.has(m[1].trim())) targets.set(m[1].trim(), { page: s.slug, anchor: slug(m[1].trim()) });
    }
  }
}
for (const s of sections) targets.set(s.title, { page: s.slug, anchor: null });

function link(fromPage, title) {
  const t = targets.get(title);
  if (!t) return null;
  if (t.page === fromPage) return t.anchor ? `#${t.anchor}` : null;
  return t.anchor ? `/reference/${t.page}/#${t.anchor}` : `/reference/${t.page}/`;
}

// A quoted section name becomes a link. Titles with backticks in them are quoted
// with their backticks, which `mapProse` keeps out of prose: they are found in the
// raw text first.
function linkSections(text, page) {
  // titles that hold inline code, like "Functions that need `unsafe`"
  for (const title of targets.keys()) {
    if (!title.includes('`')) continue;
    const quoted = `"${title}"`;
    const href = link(page, title);
    if (href && text.includes(quoted)) text = text.split(quoted).join(`[${quoted}](${href})`);
  }
  return mapProse(text, (prose) =>
    escapeHtml(prose).replace(/"([A-Z][^"\n`]{1,80})"/g, (all, title) => {
      if (prose.includes(`[${all}](`)) return all;
      const href = link(page, title);
      return href ? `[${all}](${href})` : all;
    }),
  );
}

function render(partsOf, page) {
  const out = [];
  for (const part of partsOf) {
    if (part.kind === 'code') {
      const lang = part.info || guessLanguage(part.lines);
      out.push(...fence(lang, part.lines, part.indent));
    } else {
      // paragraphs are handled whole, as inline code may run over lines
      const paragraphs = part.lines.join('\n').split(/\n(?=\s*\n)/);
      out.push(paragraphs.map((p) => linkSections(p, page)).join('\n'));
    }
  }
  return out.join('\n').replace(/^\n+/, '').replace(/\n+$/, '') + '\n';
}

function plain(title) {
  return title.replace(/`/g, '');
}

function description(partsOf) {
  const text = partsOf.find((p) => p.kind === 'text' && p.lines.some((l) => l.trim() && !l.startsWith('#')));
  if (!text) return undefined;
  const para = text.lines.join('\n').split(/\n\s*\n/).find((p) => p.trim() && !p.trim().startsWith('#'));
  return para ? firstSentence(para.replace(/^[-*]\s+/gm, '').replace(/`/g, '')) : undefined;
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

sections.forEach((s, i) => {
  const head = frontmatter({
    title: plain(s.title),
    description: description(s.parts),
    editUrl,
    sidebar: { order: i + 1 },
  });
  const source = `> Section ${i + 1} of [SPEC.md](${specUrl}#${s.slug}), hkl ${VERSION}.`;
  writeFileSync(join(OUT, `${s.slug}.md`), `${head}${generatedNote('gen-reference.mjs')}\n\n${source}\n\n${render(s.parts, s.slug)}`);
});

// The overview: what the spec says before its first section, and the sections.
const introParts = intro.parts.map((p) =>
  p.kind === 'text' ? { ...p, lines: p.lines.filter((l) => !/^# /.test(l)) } : p,
);
const heading = (/^# (.*)$/m.exec(spec) ?? [, 'hkl language specification'])[1];
const list = sections.map((s, i) => `${i + 1}. [${s.title}](/reference/${s.slug}/)`).join('\n');
writeFileSync(
  join(OUT, 'index.md'),
  frontmatter({
    title: 'Reference',
    description: 'The specification of hkl, one page for each section.',
    editUrl,
    sidebar: { order: 0, label: 'Overview' },
  }) +
    `${generatedNote('gen-reference.mjs')}\n\n` +
    `The reference is [SPEC.md](${specUrl}), the specification of hkl, as it is at ${VERSION}: ` +
    `*${heading}*. Each section is a page of its own, and the address of a page is the anchor ` +
    `of its section in SPEC.md: \`SPEC.md#passing-modes\` is [Passing modes](/reference/passing-modes/).\n\n` +
    render(introParts, null) +
    `\n## Sections\n\n${list}\n`,
);

console.log(`reference: ${sections.length} sections of SPEC.md (${HKL_REF}) written to ${OUT}`);
