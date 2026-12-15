// Helpers for turning the Markdown of the hkl repository into pages of the site,
// without changing its words.

import GithubSlugger from 'github-slugger';

export function slug(text) {
  return new GithubSlugger().slug(text);
}

// Splits Markdown into fenced code blocks and the text between them. A fence may be
// indented (inside a list item); the indent is kept.
export function splitFences(source) {
  const lines = source.split(/\r?\n/);
  const parts = [];
  let text = [];
  let fence = null;
  for (const line of lines) {
    const m = /^(\s*)(`{3,})(.*)$/.exec(line);
    if (fence === null && m) {
      if (text.length) parts.push({ kind: 'text', lines: text });
      text = [];
      fence = { kind: 'code', indent: m[1], ticks: m[2], info: m[3].trim(), lines: [] };
    } else if (fence !== null && m && m[2].length >= fence.ticks.length && m[3].trim() === '') {
      parts.push(fence);
      fence = null;
    } else if (fence !== null) {
      fence.lines.push(line);
    } else {
      text.push(line);
    }
  }
  if (fence) parts.push(fence);
  if (text.length) parts.push({ kind: 'text', lines: text });
  return parts;
}

// The language of a block that says none. The spec and the library write their
// blocks without one; most are hkl.
export function guessLanguage(lines) {
  const body = lines.map((l) => l.trim()).filter(Boolean);
  const first = body[0] ?? '';
  if (/^#include|^#ifndef/.test(first) || (first.startsWith('/*') && body.some((l) => l.startsWith('#ifndef')))) return 'c';
  if (/^\[[a-z]+\]$/.test(first) || /^# .*\.toml/.test(first) || /^# /.test(first) || /^[a-z_]+ = ["\[{]/.test(first)) return 'toml';
  if (/^(hklc|\.\/|sh |git |HKL_[A-Z_]+=)/.test(first)) return 'sh';
  if (/^hkl: /.test(first)) return 'text';
  return 'hkl';
}

// Applies `fn` to the parts of a text that are not inline code, so that `<` can be
// escaped and links added without touching code. Code spans may run over several
// lines of one paragraph.
export function mapProse(text, fn) {
  let out = '';
  let i = 0;
  let prose = '';
  while (i < text.length) {
    if (text[i] === '`') {
      let n = 0;
      while (text[i + n] === '`') n++;
      const ticks = '`'.repeat(n);
      // the closing run has exactly n backticks
      let j = i + n;
      let close = -1;
      while (j < text.length) {
        const k = text.indexOf(ticks, j);
        if (k < 0) break;
        if (text[k + n] !== '`' && text[k - 1] !== '`') {
          close = k;
          break;
        }
        j = k + 1;
        while (text[j] === '`') j++;
      }
      if (close < 0) {
        prose += ticks;
        i += n;
        continue;
      }
      out += fn(prose) + text.slice(i, close + n);
      prose = '';
      i = close + n;
    } else {
      prose += text[i];
      i++;
    }
  }
  return out + fn(prose);
}

export function escapeHtml(prose) {
  return prose.replace(/</g, '&lt;');
}

// A heading whose text has `<` (as `List<T>.new`) is put in backticks, which shows
// it as code and keeps the slug that the plain text would get.
export function codeHeading(line) {
  const m = /^(#{1,6})\s+(.*)$/.exec(line);
  if (!m) return line;
  const text = m[2].trim();
  if (text.includes('`') || !/[<>]/.test(text)) return line;
  return `${m[1]} \`${text}\``;
}

export function fence(lang, lines, indent = '', meta = '') {
  const info = meta ? `${lang} ${meta}` : lang;
  return [`${indent}\`\`\`${info}`, ...lines, `${indent}\`\`\``];
}

// YAML front matter. Values are written as JSON strings, which YAML reads.
export function frontmatter(fields) {
  const lines = ['---'];
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    if (value !== null && typeof value === 'object') {
      lines.push(`${key}:`);
      for (const [k, v] of Object.entries(value)) {
        if (v !== undefined) lines.push(`  ${k}: ${JSON.stringify(v)}`);
      }
    } else {
      lines.push(`${key}: ${JSON.stringify(value)}`);
    }
  }
  lines.push('---', '');
  return lines.join('\n');
}

// The first sentence of a paragraph, as a description for search engines.
export function firstSentence(text) {
  const flat = text.replace(/\s+/g, ' ').trim();
  const m = /^(.*?[.:])(\s|$)/.exec(flat);
  return (m ? m[1] : flat).slice(0, 200);
}

// Indented code blocks (four spaces after a blank line, outside a list) become fenced
// blocks, so that they get a language and are highlighted. Returns new parts.
export function fenceIndented(parts) {
  const out = [];
  for (const part of parts) {
    if (part.kind !== 'text') {
      out.push(part);
      continue;
    }
    let text = [];
    const lines = part.lines;
    let i = 0;
    let inList = false;
    while (i < lines.length) {
      const line = lines[i];
      if (/^\s*([-*+]|\d+\.)\s/.test(line)) inList = true;
      else if (line.trim() === '') {
        // a list ends at a blank line followed by a line that is not indented
        if (i + 1 < lines.length && !/^\s/.test(lines[i + 1]) && lines[i + 1].trim() !== '') inList = false;
      }
      const startsBlock = !inList && /^ {4}\S/.test(line) && (i === 0 || lines[i - 1].trim() === '');
      if (!startsBlock) {
        text.push(line);
        i++;
        continue;
      }
      let j = i;
      while (j < lines.length && (lines[j].trim() === '' || /^ {4}/.test(lines[j]))) j++;
      let end = j;
      while (end > i && lines[end - 1].trim() === '') end--;
      if (text.length) out.push({ kind: 'text', lines: text });
      text = [];
      const code = lines.slice(i, end).map((l) => l.slice(4));
      out.push({ kind: 'code', indent: '', ticks: '```', info: guessLanguage(code), lines: code });
      text = lines.slice(end, j);
      i = j;
    }
    if (text.length) out.push({ kind: 'text', lines: text });
  }
  return out;
}
