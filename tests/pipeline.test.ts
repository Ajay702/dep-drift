import { describe, it, expect, vi, afterEach } from 'vitest';
import { fetchAllInfo } from '../src/registries/index.js';
import { analyze } from '../src/analyzer.js';
import type { Dependency } from '../src/types.js';

// End to end through the real registry code, with the network replaced by canned npm responses.
const registry: Record<string, unknown> = {
  'old-lib': {
    'dist-tags': { latest: '2.1.3' },
    time: { created: '2019-01-01', modified: '2025-06-01', '2.0.0': '2019-01-01', '2.1.0': '2020-01-01', '2.1.3': '2025-06-01' },
  },
  'fresh-major': {
    'dist-tags': { latest: '5.0.1' },
    time: { '4.0.0': '2021-01-01', '5.0.0-beta.1': '2024-11-01', '5.0.0': '2025-03-01', '5.0.1': '2025-04-01' },
  },
  '@new/pkg': { 'dist-tags': { latest: '1.0.0' }, time: { '1.0.0': '2025-05-01' } },
};

afterEach(() => vi.unstubAllGlobals());

describe('scan pipeline', () => {
  it('fetches timelines, resolves versions and classifies drift', async () => {
    const seen: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      seen.push(url);
      const name = decodeURIComponent(url.replace('https://registry.npmjs.org/', ''));
      const body = registry[name];
      return { ok: !!body, json: async () => body } as Response;
    });

    const deps: Dependency[] = [
      { name: 'old-lib', version: '2.1.3', spec: '^2.1.0', ecosystem: 'npm', sourceFile: 'package.json' },
      { name: 'fresh-major', version: null, spec: '^5.0.0', ecosystem: 'npm', sourceFile: 'package.json' },
      { name: '@new/pkg', version: '1.0.0', spec: '1.0.0', ecosystem: 'npm', sourceFile: 'package.json' },
      { name: 'missing', version: '1.0.0', spec: '1.0.0', ecosystem: 'npm', sourceFile: 'package.json' },
    ];
    const infos = await fetchAllInfo(deps, { noCache: true, verbose: false });
    const report = analyze(infos, 'test', new Date('2025-01-01T00:00:00Z'));
    const r = Object.fromEntries(report.results.map((x) => [x.dependency.name, x]));

    expect(seen).toContain('https://registry.npmjs.org/@new%2fpkg');
    expect(r['old-lib']).toMatchObject({ status: 'safe' }); // only a patch after the cutoff
    expect(r['fresh-major']).toMatchObject({ resolvedVersion: '5.0.1', estimated: true, reason: 'new-major', severity: 'high' });
    expect(r['@new/pkg']).toMatchObject({ reason: 'new-package', severity: 'high' });
    expect(r.missing.status).toBe('unknown');
  });
});

describe('Go module proxy', () => {
  const dep: Dependency = {
    ecosystem: 'go', name: 'github.com/Example/Lib/v2', spec: 'v2.1.0', version: 'v2.1.0', sourceFile: 'go.mod',
  };
  const opts = { noCache: true, verbose: false };

  it('escapes uppercase paths and reports a new major line instead of a new package', async () => {
    const base = 'https://proxy.golang.org/github.com/!example/!lib/v2/@v/';
    const responses: Record<string, string> = {
      list: 'v2.1.0\nv2.0.0\n',
      'v2.0.0.info': '{"Time":"2024-02-01T00:00:00Z"}',
      'v2.1.0.info': '{"Time":"2025-03-01T00:00:00Z"}',
    };
    vi.stubGlobal('fetch', async (url: string) => new Response(responses[url.replace(base, '')]));
    const infos = await fetchAllInfo([dep], opts);
    expect(infos[0].publishDate).toEqual(new Date('2025-03-01'));
    expect(infos[0].timeline?.latest).toBe('v2.1.0');
    expect(analyze(infos, 'test', new Date('2024-01-01')).results[0].reason).toBe('new-major');
    expect(analyze(infos, 'test', new Date('2025-01-01')).results[0].reason).toBe('new-minor');
  });

  it('looks up unlisted pseudo-versions and never substitutes an unrelated release', async () => {
    const pin = 'v2.0.1-0.20240501000000-123456abcdef';
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.endsWith('/list')) return new Response('v2.0.0\n');
      if (url.endsWith('v2.1.0.info')) return new Response(null, { status: 404 });
      return Response.json({ Time: '2024-05-01T00:00:00Z' });
    });
    const [pseudo, missing] = await fetchAllInfo([{ ...dep, version: pin, spec: pin }, dep], opts);
    expect(pseudo.publishDate).toEqual(new Date('2024-05-01'));
    expect(missing.publishDate).toBeNull();
    expect(missing.resolvedVersion).toBe('v2.1.0');
  });
});
