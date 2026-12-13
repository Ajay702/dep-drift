import { describe, it, expect, vi, afterEach } from 'vitest';
import { parseChangelog, parseItems, selectChanges, clean } from '../src/changes/parse.js';
import { tagVersion, fromNodeModules } from '../src/changes/sources.js';
import { changesFor } from '../src/changes/index.js';
import { parseGithubRepo } from '../src/registries/repo.js';
import { lastKnownVersion } from '../src/analyzer.js';
import { renderContext } from '../src/reporters/context.js';
import { project } from './helpers.js';
import type { DriftReport, DriftResult } from '../src/types.js';

afterEach(() => vi.unstubAllGlobals());

const CHANGESETS = `# ai

## 7.1.0

### Minor Changes

- 1a2b3c4: add \`streamObject\` partial output

## 7.0.0

### Major Changes

- [#6001](https://github.com/vercel/ai/pull/6001) [\`abc1234\`](https://github.com/vercel/ai/commit/abc1234) Thanks [@someone](https://github.com/someone)! - remove \`experimental_StreamData\`, use \`createUIMessageStream\` instead
- 9f8e7d6: rename \`maxTokens\` to \`maxOutputTokens\`

### Patch Changes

- Updated dependencies [abc1234]
  - @ai-sdk/provider@3.0.0

## 6.0.0

### Major Changes

- 0a1b2c3: drop Node 18
- 9f8e7d6: rename \`maxTokens\` to \`maxOutputTokens\`

## 5.0.10

### Patch Changes

- 5a5a5a5: fix a typo
`;

describe('parseChangelog', () => {
  it('reads Changesets files and sorts items into breaking and features', () => {
    const sections = parseChangelog(CHANGESETS);
    expect(sections.map((s) => s.version)).toEqual(['7.1.0', '7.0.0', '6.0.0', '5.0.10']);
    expect(sections[1].items).toEqual([
      { text: 'remove `experimental_StreamData`, use `createUIMessageStream` instead', kind: 'breaking' },
      { text: 'rename `maxTokens` to `maxOutputTokens`', kind: 'breaking' },
    ]);
    expect(sections[0].items[0]).toEqual({ text: 'add `streamObject` partial output', kind: 'feature' });
  });

  it('reads Keep a Changelog headings', () => {
    const sections = parseChangelog(`## [Unreleased]\n\n## [3.0.0] - 2026-02-01\n### Removed\n- The \`legacy\` export\n### Added\n- A \`fast\` option\n\n## [2.4.1] - 2025-10-01\n### Fixed\n- crash on empty input\n`);
    expect(sections.map((s) => s.version)).toEqual(['3.0.0', '2.4.1']);
    expect(sections[0].items).toEqual([
      { text: 'The `legacy` export', kind: 'breaking' },
      { text: 'A `fast` option', kind: 'feature' },
    ]);
  });

  it('reads reStructuredText changelogs', () => {
    const sections = parseChangelog(`Changelog\n=========\n\n13.0.0 (2026-07-01)\n-------------------\n\nBreaking changes\n~~~~~~~~~~~~~~~~\n\nDropped support for Python 3.9 and the old Image.ANTIALIAS constant.\n\n12.1.0 (2025-09-01)\n-------------------\n\n- Added AVIF writing\n`);
    expect(sections.map((s) => s.version)).toEqual(['13.0.0', '12.1.0']);
    expect(sections[0].items[0]).toMatchObject({ kind: 'breaking' });
  });

  it('ignores bullets inside code blocks', () => {
    const sections = parseChangelog('## 2.0.0\n```diff\n- old()\n+ new()\n```\n- BREAKING: `old()` is now `new()`\n');
    expect(sections[0].items).toEqual([{ text: '`old()` is now `new()`', kind: 'breaking' }]);
  });
});

describe('noise and structure', () => {
  it('folds a nested list into the item that introduces it', () => {
    const [section] = parseChangelog('## 2.0.0\n### Breaking\n- Removed long-deprecated APIs:\n  - `page.accessibility`\n  - `locator.ariaRef()`\n');
    expect(section.items).toEqual([{ text: 'Removed long-deprecated APIs: `page.accessibility`, `locator.ariaRef()`', kind: 'breaking' }]);
  });

  it('skips contributor lists, prerelease markers and "breaking early" false alarms', () => {
    const items = parseItems(
      '## Features\n* Start v7 pre-release\n* Improve iteration, breaking early when done\n## New Contributors\n* @g4lb made their first contribution in https://github.com/o/r/pull/1',
    );
    expect(items).toEqual([{ text: 'Improve iteration, breaking early when done', kind: 'feature' }]);
  });

  it('puts removals and renames ahead of other breaking changes', () => {
    const picked = selectChanges(parseChangelog('## 2.0.0\n### Major Changes\n- make telemetry stable\n- remove `legacy()`\n'), '1.0.0', '2.0.0');
    expect(picked.breaking).toEqual(['remove `legacy()`', 'make telemetry stable']);
  });
});

describe('selectChanges', () => {
  it('keeps releases after the known version up to the installed one, without duplicates', () => {
    const picked = selectChanges(parseChangelog(CHANGESETS), '5.0.10', '7.0.0');
    expect(picked.releases).toBe(2);
    expect(picked.breaking).toEqual([
      'remove `experimental_StreamData`, use `createUIMessageStream` instead',
      'rename `maxTokens` to `maxOutputTokens`',
      'drop Node 18',
    ]);
    expect(picked.features).toEqual([]); // 7.1.0 is newer than what is installed
  });
});

describe('clean', () => {
  it('strips GitHub generated release note noise', () => {
    expect(clean('feat!: drop CommonJS build by @dev in https://github.com/o/r/pull/12')).toBe('feat!: drop CommonJS build');
    expect(clean('fix(v4)!: require seconds with an offset by @colinhacks')).toBe('fix(v4)!: require seconds with an offset');
    expect(clean('**BREAKING:** `parse()` now returns a Promise (#88)')).toBe('`parse()` now returns a Promise');
  });

  it('marks conventional-commit "!" items in release bodies as breaking', () => {
    expect(parseItems("## What's Changed\n* feat!: drop CommonJS build by @dev in https://github.com/o/r/pull/12\n* fix: typo")).toEqual([
      { text: 'feat!: drop CommonJS build', kind: 'breaking' },
      { text: 'fix: typo', kind: 'other' },
    ]);
  });
});

describe('tagVersion', () => {
  it('matches plain and per-package tags, and skips other packages in a monorepo', () => {
    expect(tagVersion('v7.0.0', 'ai')).toBe('7.0.0');
    expect(tagVersion('ai@7.0.0', 'ai')).toBe('7.0.0');
    expect(tagVersion('@ai-sdk/react@2.0.0', '@ai-sdk/react')).toBe('2.0.0');
    expect(tagVersion('@ai-sdk/react@2.0.0', 'ai')).toBeNull();
    expect(tagVersion('tokio-1.40.0', 'tokio')).toBe('1.40.0');
    expect(tagVersion('tokio-util-0.7.0', 'tokio')).toBeNull();
  });
});

describe('parseGithubRepo', () => {
  it('understands the ways registries write repository links', () => {
    expect(parseGithubRepo('git+https://github.com/vercel/ai.git', 'packages/ai')).toEqual({ owner: 'vercel', name: 'ai', directory: 'packages/ai' });
    expect(parseGithubRepo('git@github.com:colinhacks/zod.git')).toEqual({ owner: 'colinhacks', name: 'zod', directory: null });
    expect(parseGithubRepo('https://github.com/python-pillow/Pillow/tree/main/src/PIL')).toEqual({ owner: 'python-pillow', name: 'Pillow', directory: 'src/PIL' });
    expect(parseGithubRepo('expressjs/express', null, true)).toEqual({ owner: 'expressjs', name: 'express', directory: null });
    expect(parseGithubRepo('https://gitlab.com/a/b')).toBeNull();
  });
});

describe('lastKnownVersion', () => {
  it('is the newest stable release out before the cutoff', () => {
    const versions = new Map(
      Object.entries({ '4.2.0': '2025-01-10', '5.0.0-beta.1': '2025-02-01', '4.3.1': '2025-03-01', '3.9.9': '2025-04-01', '5.0.0': '2025-07-01' }).map(
        ([v, d]) => [v, new Date(d)] as const,
      ),
    );
    expect(lastKnownVersion({ versions, latest: '5.0.0' }, new Date('2025-06-01'))).toBe('4.3.1');
  });
});

function drifted(over: Partial<DriftResult> = {}): DriftResult {
  return {
    dependency: { name: 'ai', version: '7.0.0', spec: '^7.0.0', ecosystem: 'npm', sourceFile: 'package.json' },
    resolvedVersion: '7.0.0',
    estimated: false,
    publishDate: new Date('2026-06-25'),
    status: 'drifted',
    reason: 'new-major',
    since: new Date('2026-06-25'),
    driftDays: 206,
    severity: 'high',
    knownVersion: '5.0.10',
    repo: null,
    ...over,
  };
}

describe('changelog sources', () => {
  it('reads the changelog shipped inside node_modules, looking up parent folders', () => {
    const root = project({ 'node_modules/ai/CHANGELOG.md': CHANGESETS, 'apps/web/package.json': '{}' });
    const found = fromNodeModules(drifted(), `${root}/apps/web`);
    expect(found?.source).toBe('node_modules');
    expect(found?.sections).toHaveLength(4);
  });

  it('falls back to the published package on jsDelivr', async () => {
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.startsWith('https://data.jsdelivr.com/v1/packages/npm/ai@7.0.0')) {
        return new Response(JSON.stringify({ files: [{ name: '/package.json' }, { name: '/CHANGELOG.md' }, { name: '/dist/index.js' }] }));
      }
      if (url === 'https://cdn.jsdelivr.net/npm/ai@7.0.0/CHANGELOG.md') return new Response(CHANGESETS);
      return new Response('', { status: 404 });
    });
    const notes = await changesFor(drifted(), { dir: project({}), noCache: true });
    expect(notes).toMatchObject({ source: 'jsdelivr', releases: 2, url: 'https://cdn.jsdelivr.net/npm/ai@7.0.0/CHANGELOG.md' });
    expect(notes?.breaking).toHaveLength(3);
  });

  it('uses GitHub release notes when there is no changelog file', async () => {
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.startsWith('https://api.github.com/repos/o/r/releases')) {
        return new Response(
          JSON.stringify([
            { tag_name: 'v3.0.0', body: "## What's Changed\n* feat!: remove `legacy()` by @a in https://github.com/o/r/pull/9" },
            { tag_name: 'v2.0.0', body: '* first' },
          ]),
        );
      }
      return new Response('', { status: 404 });
    });
    const r = drifted({
      dependency: { name: 'lib', version: '3.0.0', spec: '3.0.0', ecosystem: 'pypi', sourceFile: 'pyproject.toml' },
      resolvedVersion: '3.0.0',
      knownVersion: '2.0.0',
      repo: { owner: 'o', name: 'r', directory: null },
    });
    expect(await changesFor(r, { dir: project({}), noCache: true })).toEqual({
      source: 'github-releases',
      url: 'https://github.com/o/r/releases',
      releases: 1,
      breaking: ['feat!: remove `legacy()`'],
      features: [],
    });
  });
});

describe('AGENTS.md note', () => {
  it('lists the breaking changes under each package', () => {
    const r = drifted({ changes: { source: 'jsdelivr', url: 'https://example.com/CHANGELOG.md', releases: 2, breaking: ['drop Node 18'], features: [] } });
    const report: DriftReport = {
      model: 'gpt-5.5',
      cutoffDate: new Date('2025-12-01'),
      results: [r],
      summary: { total: 1, safe: 0, drifted: 1, unknown: 0, highSeverity: 1, mediumSeverity: 0, lowSeverity: 0 },
      scannedAt: new Date('2026-12-13'),
    };
    const note = renderContext(report);
    expect(note).toContain('`ai@7.0.0`: v7 line first released 2026-06-25. You probably know 5.0.10; 2 releases since then.');
    expect(note).toContain('  - drop Node 18');
    expect(note).toContain('  Full changelog: https://example.com/CHANGELOG.md');
  });
});
