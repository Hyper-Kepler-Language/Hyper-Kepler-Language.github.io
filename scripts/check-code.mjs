// Checks every hkl code block of the pages written by hand with the compiler.
//
//   node scripts/check-code.mjs            all pages
//   node scripts/check-code.mjs learn/modes  pages whose path contains this
//
// The generated pages (reference, std, examples, changelog) are left out: their code
// comes from the hkl repository, which tests it.
//
// Every ```hkl block is a whole file and is checked with `hklc check`, which must
// accept it. Words after `hkl` in the fence say more:
//
//   title="app/main.hkl"   the name of the file (also shown above the block)
//   project="name"         the block is one file of a program of several files: every
//                          block of the page with this project, whatever its language
//                          (hkl, toml, c), is written under its title into one
//                          directory before anything is checked
//   run                    `hklc run` it; a ```text output block after it (before the
//                          next hkl block) holds
//                          what it prints, and must be what it prints
//   test                   `hklc test` it; an output block after it is compared too
//   build                  `hklc build` it (with `args`), for a library
//   args="--header"        more words for the command
//   fails                  `hklc check` must reject it; an output block after it holds
//                          the messages; each of its lines must be in what the
//                          compiler says, and it must report no other error
//   exit=1                 the exit code that `run` ends with (default 0)
//   generated="lib/x.h"    (on a block of another language) the file that a block
//                          before it made, such as a header; it must be this block
//
// A block that is only checked may be followed by an output block too: a warning or
// an info that the page shows, each line of which must be in what the compiler says.
//
// It ends with exit code 1 if a block does not do what its page says.

import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { CONTENT, HKL_STD, HKLC, requireCompiler } from './config.mjs';
import { splitFences } from './lib/markdown.mjs';

requireCompiler();
const GENERATED = ['reference/', 'std/', 'examples/', 'community/changelog.md'];
const filter = process.argv[2];

function pages(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...pages(full));
    else if (/\.mdx?$/.test(name)) out.push(full);
  }
  return out;
}

// `title="a b" run exit=2` -> { title: 'a b', run: true, exit: '2' }
function parseMeta(info) {
  const meta = {};
  const re = /([a-z]+)(?:=(?:"([^"]*)"|(\S+)))?/g;
  let m;
  while ((m = re.exec(info))) meta[m[1]] = m[2] ?? m[3] ?? true;
  return meta;
}

function blocksOf(file) {
  const source = readFileSync(file, 'utf8');
  const parts = splitFences(source);
  const blocks = [];
  let line = 1;
  for (const part of parts) {
    if (part.kind === 'code') {
      const [lang, ...rest] = part.info.split(/\s+/);
      const indent = part.indent.length;
      blocks.push({ lang, meta: parseMeta(rest.join(' ')), code: part.lines.map((l) => l.slice(indent)).join('\n') + '\n', line });
      line += part.lines.length + 2;
    } else {
      line += part.lines.length;
    }
  }
  return blocks;
}

function hklc(args, cwd) {
  const r = spawnSync(HKLC, args, { cwd, encoding: 'utf8', env: { ...process.env, HKL_STD }, timeout: 300000 });
  return { code: r.status, out: (r.stdout ?? '').replace(/\r\n/g, '\n'), err: (r.stderr ?? '').replace(/\r\n/g, '\n') };
}

const norm = (text) =>
  text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.replace(/\s+$/, ''))
    .join('\n')
    .replace(/\n+$/, '');

const work = mkdtempSync(join(tmpdir(), 'hkl-site-check-'));
const results = { pass: 0, fail: 0, byMode: {} };
const failures = [];

for (const file of pages(CONTENT)) {
  const rel = relative(CONTENT, file).split(sep).join('/');
  if (GENERATED.some((g) => rel.startsWith(g))) continue;
  if (filter && !rel.includes(filter)) continue;
  const blocks = blocksOf(file);
  const pageDir = join(work, rel.replace(/[/.]/g, '_'));

  // the files of programs of several files, written before anything is checked
  for (const b of blocks) {
    if (!b.meta.project || b.meta.generated) continue;
    if (!b.meta.title) throw new Error(`${rel}:${b.line}: a block of project "${b.meta.project}" needs a title, the name of its file`);
    const path = join(pageDir, b.meta.project, b.meta.title);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, b.code);
  }

  blocks.forEach((b, i) => {
    // a file that a block before made (a header of a library): the page shows it whole
    if (b.lang !== 'hkl' && b.meta.generated) {
      results.byMode.generated = (results.byMode.generated ?? 0) + 1;
      const where = `${rel}:${b.line}`;
      let made = null;
      try {
        made = norm(readFileSync(join(pageDir, b.meta.project ?? '', b.meta.generated), 'utf8'));
      } catch {}
      if (made === norm(b.code)) results.pass++;
      else {
        results.fail++;
        failures.push(`${where} (generated): ${made === null ? `${b.meta.generated} was not made` : `${b.meta.generated} is:\n${made}`}`);
        console.log(`FAILED ${where} (generated)`);
      }
      return;
    }
    if (b.lang !== 'hkl') return;
    const where = `${rel}:${b.line}`;
    let dir;
    let name;
    if (b.meta.project) {
      dir = join(pageDir, b.meta.project);
      name = b.meta.title;
    } else {
      dir = join(pageDir, `block${i}`);
      name = b.meta.title ?? 'main.hkl';
      mkdirSync(dirname(join(dir, name)), { recursive: true });
      writeFileSync(join(dir, name), b.code);
    }
    const extra = typeof b.meta.args === 'string' ? b.meta.args.split(/\s+/) : [];
    // the output block: the first one after this block, before the next hkl block
    let output = null;
    for (let k = i + 1; k < blocks.length && blocks[k].lang !== 'hkl'; k++) {
      if ((blocks[k].lang === 'text' || blocks[k].lang === 'txt') && blocks[k].meta.output) {
        output = norm(blocks[k].code);
        break;
      }
    }
    const mode = b.meta.fails ? 'fails' : b.meta.run ? 'run' : b.meta.test ? 'test' : b.meta.build ? 'build' : 'check';
    results.byMode[mode] = (results.byMode[mode] ?? 0) + 1;
    const problems = [];
    let r;
    if (mode === 'run') {
      r = hklc(['run', name, ...extra], dir);
      const want = Number(b.meta.exit ?? 0);
      if (r.code !== want) problems.push(`ended with ${r.code}, not ${want}`);
      if (output === null) problems.push('a block that is run needs a ```text output block after it');
      else if (norm(r.out) !== output) problems.push(`printed:\n${norm(r.out)}\n--- the page says:\n${output}`);
    } else if (mode === 'test') {
      r = hklc(['test', name, ...extra], dir);
      if (r.code !== 0) problems.push(`hklc test ended with ${r.code}`);
      if (output !== null && norm(r.out + r.err).indexOf(output) < 0 && !output.split('\n').every((l) => (r.out + r.err).includes(l))) {
        problems.push(`printed:\n${norm(r.out + r.err)}\n--- the page says:\n${output}`);
      }
    } else if (mode === 'build') {
      r = hklc(['build', name, ...extra], dir);
      if (r.code !== 0) problems.push(`hklc build ended with ${r.code}`);
    } else if (mode === 'fails') {
      r = hklc(['check', name, ...extra], dir);
      const said = r.out + r.err;
      if (r.code === 0) problems.push('hklc check accepted it, but the page says it is rejected');
      if (output === null) problems.push('a block that fails needs a ```text output block after it with the message');
      else {
        for (const l of output.split('\n')) if (l.trim() && !said.includes(l.trim())) problems.push(`the compiler does not say: ${l.trim()}`);
        // it fails for what the page shows and nothing else
        const errors = said.split('\n').filter((l) => /: error: /.test(l)).length;
        const shown = output.split('\n').filter((l) => /error: /.test(l)).length;
        if (errors !== shown) problems.push(`the compiler reports ${errors} errors, the page shows ${shown}`);
      }
    } else {
      r = hklc(['check', name, ...extra], dir);
      if (r.code !== 0) problems.push(`hklc check ended with ${r.code}`);
      // a warning or an info that the page shows must be what the compiler says
      if (output !== null) for (const l of output.split('\n')) if (l.trim() && !(r.out + r.err).includes(l.trim())) problems.push(`the compiler does not say: ${l.trim()}`);
    }
    if (problems.length) {
      results.fail++;
      failures.push(`${where} (${mode}): ${problems.join('\n')}\n${norm(r.out + r.err)}`);
      console.log(`FAILED ${where} (${mode})`);
    } else {
      results.pass++;
      if (process.env.VERBOSE) console.log(`ok     ${where} (${mode})`);
    }
  });
}

rmSync(work, { recursive: true, force: true });
for (const f of failures) console.log(`\n${f}`);
const modes = Object.entries(results.byMode)
  .map(([k, v]) => `${v} ${k}`)
  .join(', ');
console.log(`\ncode blocks: ${results.pass + results.fail} checked (${modes}); ${results.pass} pass, ${results.fail} fail`);
process.exit(results.fail ? 1 : 0);
