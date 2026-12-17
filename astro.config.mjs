// @ts-check
import { readFileSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightLinksValidator from 'starlight-links-validator';

// The grammar of the VS Code extension, copied by scripts/sync-grammar.mjs. Shiki
// colours hkl with it, as the editor does.
const hkl = JSON.parse(readFileSync(new URL('./src/grammars/hkl.tmLanguage.json', import.meta.url), 'utf8'));

// Where the site is served. GitHub Pages of the organisation serves it at the root;
// SITE_URL changes that, e.g. for a preview elsewhere.
const site = process.env.SITE_URL ?? 'https://hkl.sh';
// The repository of this site, for "Edit page" on the pages written by hand. Generated
// pages link to their source in hkl, hkl-stdlib or examples instead.
const siteRepo = process.env.SITE_REPO ?? 'https://github.com/Hyper-Kepler-Language/Hyper-Kepler-Language.github.io';

export default defineConfig({
  site,
  trailingSlash: 'always',
  // Sections of SPEC.md that were merged into others or renamed: their old pages lead
  // to where the rules are now.
  redirects: {
    '/reference/provisional-syntax-chosen-while-writing-the-parser/': '/reference/lexical-rules/',
    '/reference/provisional-rules-chosen-while-writing-name-resolution/': '/reference/passing-modes/',
    '/reference/provisional-rules-chosen-while-writing-the-type-checker/': '/reference/functions-and-blocks/',
    '/reference/interfaces-and-generics-rules-as-implemented/': '/reference/interfaces-and-generics-in-detail/',
    '/reference/open-questions/': '/community/contributing/',
  },
  integrations: [
    starlight({
      title: 'hkl',
      description:
        'hkl is a compiled, statically typed systems programming language: it should feel like C, with the memory model and ideas that made Rust successful.',
      logo: {
        light: './src/assets/hkl.svg',
        dark: './src/assets/hkl-dark.svg',
        alt: 'hkl',
      },
      favicon: '/favicon.svg',
      social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/Hyper-Kepler-Language/hkl' }],
      editLink: { baseUrl: `${siteRepo}/edit/main/` },
      lastUpdated: false,
      customCss: ['./src/styles/hkl.css'],
      expressiveCode: {
        themes: ['github-dark', 'github-light'],
        shiki: { langs: [hkl] },
        styleOverrides: { borderRadius: '0.4rem', codeFontSize: '0.875rem' },
      },
      sidebar: [
        {
          label: 'Learn',
          items: [
            'learn/install',
            'learn/packages',
            'learn/types',
            'learn/modes',
            'learn/borrowing',
            'learn/generics',
            'learn/compile-time',
            'learn/annotations',
            'learn/json',
            'learn/tasks',
            'learn/unsafe',
            'learn/libraries',
            'learn/targets',
            'learn/bindings',
          ],
        },
        {
          label: 'Tooling',
          items: ['tooling/hklc', 'tooling/hkl-toml', 'tooling/editor', 'tooling/environment'],
        },
        { label: 'Reference', collapsed: true, items: [{ autogenerate: { directory: 'reference' } }] },
        { label: 'Standard library', collapsed: true, items: [{ autogenerate: { directory: 'std' } }] },
        { label: 'Examples', link: '/examples/' },
        { label: 'Community', items: [{ autogenerate: { directory: 'community' } }] },
      ],
      plugins: [starlightLinksValidator({ errorOnInvalidHashes: true, errorOnLocalLinks: true })],
    }),
  ],
});
