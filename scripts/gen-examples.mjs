// Writes the index of the examples repository, from the examples themselves.
//
//   node scripts/gen-examples.mjs
//
// Each example program starts with a comment that says what it shows; its first
// paragraph is the description here. A directory with an `hkl.toml` is a package and is
// listed by its `main.hkl`. `libraries/` is described by the table in its README.
// A file that no group below names is listed under "More", so none is left out.

import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { CONTENT, GITHUB, HKL_REF, HKL_REPO, generatedNote, submoduleCommit } from './config.mjs';
import { escapeHtml, frontmatter, mapProse } from './lib/markdown.mjs';

const ROOT = join(HKL_REPO, 'examples');
const commit = submoduleCommit('examples');
const blob = (path) => `${GITHUB}/examples/blob/${commit}/${path}`;
const tree = (path) => `${GITHUB}/examples/tree/${commit}/${path}`;

const GROUPS = [
  { title: 'First steps', paths: ['hello.hkl', 'modes.hkl', 'borrow.hkl', 'errors.hkl', 'closures.hkl', 'generics.hkl', 'shapes.hkl', 'components.hkl'] },
  { title: 'Programs of several files', paths: ['modules/main.hkl', 'namespaces/main.hkl', 'packages/app/main.hkl'] },
  { title: 'Tasks', prefix: 'concurrency/' },
  { title: 'Programs', paths: ['tictactoe.hkl', 'http_server.hkl', 'std/wordcount.hkl'] },
];

// The programs: files that are run on their own. A file of a package other than its
// main.hkl, and the files of libraries/, are left out.
function programs(dir) {
  const found = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const rel = relative(ROOT, full).split(sep).join('/');
    if (name.startsWith('.') || name === 'build' || rel === 'libraries') continue;
    if (statSync(full).isDirectory()) found.push(...programs(full));
    else if (name.endsWith('.hkl')) {
      const inPackage = existsSync(join(dir, 'hkl.toml'));
      const imported = !inPackage && rel.includes('/') && !rel.startsWith('concurrency/') && !rel.startsWith('std/');
      if ((inPackage && name !== 'main.hkl') || (imported && name !== 'main.hkl')) continue;
      found.push(rel);
    }
  }
  return found;
}

// The first paragraph of the comment a file starts with, without lines that only say
// how to run it.
function describe(path) {
  const lines = readFileSync(join(ROOT, path), 'utf8').split(/\r?\n/);
  const comment = [];
  for (const line of lines) {
    if (!line.startsWith('//')) break;
    comment.push(line.replace(/^\/\/ ?/, ''));
  }
  const paragraphs = comment.join('\n').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const runLine = (l) => /^\s*hklc /.test(l);
  const prose = paragraphs
    .filter((p) => !p.split('\n').every(runLine))
    .map((p) =>
      p
        .split('\n')
        .filter((l) => !runLine(l))
        .join(' ')
        .replace(/\s*Run it with `hklc run [^`]*`\.?/g, '')
        .replace(/\s+/g, ' ')
        .trim(),
    );
  // a heading-like first paragraph ("Namespaces.") takes the next one along
  let text = '';
  for (const p of prose) {
    text = text ? `${text} ${p}` : p;
    if (text.length >= 60) break;
  }
  // a paragraph that leads into code ("names the dependency:") ends before that sentence
  if (text.endsWith(':')) text = text.slice(0, text.lastIndexOf('. ') + 1) || text;
  return text.trim();
}

function entry(path) {
  const pkg = path.endsWith('/main.hkl') && existsSync(join(ROOT, path.replace(/main\.hkl$/, 'hkl.toml')));
  const shown = path.endsWith('/main.hkl') ? path.replace(/\/main\.hkl$/, '/') : path;
  const link = path.endsWith('/main.hkl') ? tree(path.replace(/\/main\.hkl$/, '')) : blob(path);
  const kind = pkg ? ' (a package)' : path.endsWith('/main.hkl') ? ' (several files)' : '';
  const text = mapProse(describe(path), escapeHtml);
  return `### [\`${shown}\`](${link})\n\n${text}${text ? '\n\n' : ''}\`hklc run ${path}\`${kind}\n`;
}

const all = programs(ROOT);
const listed = new Set();
const sections = [];
for (const group of GROUPS) {
  const paths = group.paths ? group.paths.filter((p) => all.includes(p)) : all.filter((p) => p.startsWith(group.prefix)).sort();
  for (const p of paths) listed.add(p);
  if (paths.length) sections.push(`## ${group.title}\n\n${paths.map(entry).join('\n')}`);
}
const rest = all.filter((p) => !listed.has(p));
if (rest.length) sections.push(`## More\n\n${rest.map(entry).join('\n')}`);

// libraries/: the table of its README, whose rows are `| `ledger/` | text |`
const readme = readFileSync(join(ROOT, 'libraries', 'README.md'), 'utf8');
const rows = [];
let heading = null;
for (const line of readme.split(/\r?\n/)) {
  const m = /^\| \*\*(.+?)\*\* \| \|$/.exec(line);
  if (m) {
    heading = m[1];
    continue;
  }
  const r = /^\| `([^`]+)` \| (.*) \|$/.exec(line);
  if (r) {
    const path = r[1].replace(/\/$/, '');
    const href = r[1].endsWith('/') ? tree(`libraries/${path}`) : blob(`libraries/${path}`);
    rows.push(`| ${heading ?? ''} | [\`${r[1]}\`](${href}) | ${r[2]} |`);
    heading = null;
  }
}
const intro = (readme.split(/\r?\n\r?\n/).find((p) => p.startsWith('The examples here')) ?? '').replace(/\s+/g, ' ').trim();
sections.push(
  `## Libraries\n\n` +
    `[\`libraries/\`](${tree('libraries')}): ${intro} ` +
    `Its scripts \`run.ps1\` and \`run.sh\` build the libraries and the programs that use them; see [Building and loading libraries](/learn/libraries/).\n\n` +
    `| | Example | What it shows |\n|---|---|---|\n${rows.join('\n')}\n`,
);

mkdirSync(join(CONTENT, 'examples'), { recursive: true });
writeFileSync(
  join(CONTENT, 'examples', 'index.md'),
  frontmatter({
    title: 'Examples',
    description: 'The programs of the examples repository, from hello.hkl to a web server, and libraries that C, hkl and Python call.',
    editUrl: `${GITHUB}/examples/edit/main/README.md`,
  }) +
    `${generatedNote('gen-examples.mjs')}\n\n` +
    `The [examples repository](${GITHUB}/examples) holds programs of hkl, from \`hello.hkl\` to a web server. ` +
    `Each file is a program of its own; a directory with an \`hkl.toml\` is a package, run through its \`main.hkl\`. ` +
    `In hkl it is the submodule \`examples/\`, and the tests of the compiler check that it accepts every program there. ` +
    `This list is the one of hkl ${HKL_REF}; the descriptions are the comments the programs start with.\n\n` +
    `Clone it and run any of them:\n\n` +
    '```sh\n' +
    `git clone ${GITHUB}/examples.git\ncd examples\nhklc run hello.hkl\n` +
    '```\n\n' +
    sections.join('\n'),
);
console.log(`examples: ${all.length} programs and ${rows.length} library examples listed`);
