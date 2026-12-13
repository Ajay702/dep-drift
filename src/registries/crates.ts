import type { Timeline } from '../types.js';
import { USER_AGENT } from '../version.js';
import { parseGithubRepo } from './repo.js';

export async function fetchCratesTimeline(name: string): Promise<Timeline | null> {
  const url = `https://crates.io/api/v1/crates/${encodeURIComponent(name)}`;
  // crates.io requires a descriptive User-Agent.
  const res = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': USER_AGENT } });
  if (!res.ok) return null;

  const data = (await res.json()) as {
    crate?: { max_stable_version?: string; max_version?: string; repository?: string | null };
    versions?: Array<{ num: string; created_at: string; yanked?: boolean }>;
  };

  const versions = new Map<string, Date>();
  for (const v of data.versions ?? []) {
    if (!v.yanked) versions.set(v.num, new Date(v.created_at));
  }
  return {
    versions,
    latest: data.crate?.max_stable_version ?? data.crate?.max_version ?? null,
    repo: parseGithubRepo(data.crate?.repository),
  };
}
