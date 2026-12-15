// Writes the changelog: what each release of hkl brought.
//
//   node scripts/gen-changelog.mjs             the page, from the files below
//   node scripts/gen-changelog.mjs --refresh   fetch the releases with `gh` first
//
// Two files of src/data, both kept in the repository, so that a build needs neither
// `gh` nor the network:
//
// - changelog.json is written by hand: for each tag a `summary` and `sections`, each a
//   title and its points in Markdown (features, fixes, breaking changes). This is what
//   the page shows. Write an entry for a new release from its notes and its commits;
//   leave out what only concerns the build, the tests or the release workflow.
// - releases.json is the cache of the releases on GitHub: their dates, pages and
//   notes, and the commits since the release before (to write the entries from).
//   `--refresh` fetches it again.
//
// A release without an entry in changelog.json shows its release notes instead.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONTENT, GITHUB, HKL_REPO, ORG, SITE_ROOT } from './config.mjs';
import { escapeHtml, fence, frontmatter, guessLanguage, mapProse, splitFences } from './lib/markdown.mjs';

const CACHE = join(SITE_ROOT, 'src', 'data', 'releases.json');
const CURATED = join(SITE_ROOT, 'src', 'data', 'changelog.json');
const REPO = `${ORG}/hkl`;

function gh(args) {
  return JSON.parse(execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
}

// The commits since the release before, without merges. From the checkout of hkl, as
// GitHub's compare refuses ranges whose diff is large; from GitHub if the checkout
// lacks a tag (a shallow clone, as in the workflow); none if GitHub refuses too. They
// only help to write entries of changelog.json: the page does not show them.
function commitsBetween(from, to) {
  try {
    return commitsFrom(from, to);
  } catch {
    console.log(`changelog: no commits for ${from}..${to}: GitHub could not compare them`);
    return [];
  }
}

function commitsFrom(from, to) {
  try {
    const log = execFileSync('git', ['-C', HKL_REPO, 'log', '--no-merges', '--reverse', '--format=%H%x09%s', `${from}..${to}`], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return log
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => {
        const [sha, ...subject] = line.split('\t');
        return { sha, subject: subject.join('\t') };
      });
  } catch {
    const compare = gh(['api', `repos/${REPO}/compare/${from}...${to}`]);
    return compare.commits
      .filter((c) => c.parents.length === 1)
      .map((c) => ({ sha: c.sha, subject: c.commit.message.split('\n')[0] }));
  }
}

function refresh() {
  const list = gh(['release', 'list', '-R', REPO, '--limit', '200', '--json', 'tagName,name,publishedAt,isPrerelease,isLatest,isDraft']);
  const releases = list
    .filter((r) => !r.isDraft)
    .sort((a, b) => a.publishedAt.localeCompare(b.publishedAt));
  let previous = null;
  const out = [];
  for (const r of releases) {
    const view = gh(['release', 'view', r.tagName, '-R', REPO, '--json', 'body,url,assets']);
    const commits = previous ? commitsBetween(previous, r.tagName) : [];
    out.push({
      tag: r.tagName,
      name: r.name,
      date: r.publishedAt,
      prerelease: r.isPrerelease,
      latest: r.isLatest,
      url: view.url,
      body: view.body,
      assets: view.assets.map((a) => a.name).sort(),
      commits,
    });
    previous = r.tagName;
  }
  mkdirSync(join(SITE_ROOT, 'src', 'data'), { recursive: true });
  writeFileSync(CACHE, JSON.stringify({ fetched: new Date().toISOString(), repo: REPO, releases: out }, null, 2) + '\n');
  console.log(`changelog: ${out.length} releases fetched into ${CACHE}`);
}

if (process.argv.includes('--refresh') || !existsSync(CACHE)) refresh();

const { releases } = JSON.parse(readFileSync(CACHE, 'utf8'));
const curated = existsSync(CURATED) ? JSON.parse(readFileSync(CURATED, 'utf8')).releases ?? {} : {};
const prose = (text) => mapProse(text, escapeHtml);

// The notes GitHub writes by itself end with a link to the full diff; the page links
// to the release instead.
function notes(body) {
  const text = (body ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/^\*\*Full Changelog\*\*:.*$/gm, '')
    .trim();
  const lines = [];
  // the headings of the notes go under the heading of the release
  for (const part of splitFences(text)) {
    if (part.kind === 'code') lines.push(...fence(part.info || guessLanguage(part.lines), part.lines, part.indent));
    else lines.push(prose(part.lines.join('\n').replace(/^(#{1,4}) /gm, '$1## ')));
  }
  return lines;
}

const fromNotes = [];
const parts = [...releases].reverse().map((r) => {
  const date = r.date.slice(0, 10);
  const marks = [r.latest ? 'latest' : null, r.prerelease ? 'pre-release' : null].filter(Boolean);
  const lines = [`## ${r.name}`, '', `${date}${marks.length ? ` · ${marks.join(' · ')}` : ''} · [downloads and notes](${r.url})`, ''];
  const entry = curated[r.tag];
  if (entry) {
    if (entry.summary) lines.push(prose(entry.summary), '');
    for (const section of entry.sections ?? []) {
      lines.push(`### ${section.title}`, '');
      for (const item of section.items) lines.push(`- ${prose(item)}`);
      lines.push('');
    }
  } else {
    fromNotes.push(r.tag);
    const body = notes(r.body);
    if (body.join('').trim()) lines.push(...body, '');
  }
  return lines.join('\n');
});

mkdirSync(join(CONTENT, 'community'), { recursive: true });
writeFileSync(
  join(CONTENT, 'community', 'changelog.md'),
  frontmatter({
    title: 'Changelog',
    description: 'Every release of hkl and what it brought.',
    editUrl: false,
    sidebar: { order: 3 },
  }) +
    `<!-- Generated by scripts/gen-changelog.mjs from src/data/changelog.json and the releases of ${REPO} on GitHub. Edit src/data/changelog.json and run \`npm run sync:changelog\`. -->\n\n` +
    `The releases of hkl, newest first. Their archives are on [GitHub](${GITHUB}/hkl/releases).\n\n` +
    parts.join('\n'),
);
const note = fromNotes.length ? `; from the release notes, as changelog.json has no entry: ${fromNotes.join(', ')}` : '';
console.log(`changelog: ${releases.length} releases written${note}`);
