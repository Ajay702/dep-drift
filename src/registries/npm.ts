import type { Timeline } from '../types.js';
import { parseGithubRepo } from './repo.js';

export async function fetchNpmTimeline(name: string): Promise<Timeline | null> {
  // Scoped names must keep the "@" and encode the "/": @scope%2fname
  const url = `https://registry.npmjs.org/${name.replace('/', '%2f')}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) return null;

  const data = (await res.json()) as {
    time?: Record<string, string>;
    'dist-tags'?: Record<string, string>;
    repository?: string | { url?: string; directory?: string };
  };
  if (!data.time) return null;

  const versions = new Map<string, Date>();
  for (const [v, t] of Object.entries(data.time)) {
    if (v === 'created' || v === 'modified') continue;
    versions.set(v, new Date(t));
  }
  const r = data.repository;
  const repo = typeof r === 'string' ? parseGithubRepo(r, null, true) : parseGithubRepo(r?.url, r?.directory, true);
  return { versions, latest: data['dist-tags']?.latest ?? null, repo };
}
