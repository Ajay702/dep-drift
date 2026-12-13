import type { Timeline } from '../types.js';
import { parseGithubRepo } from './repo.js';

export async function fetchPypiTimeline(name: string): Promise<Timeline | null> {
  const url = `https://pypi.org/pypi/${encodeURIComponent(name)}/json`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) return null;

  const data = (await res.json()) as {
    info?: { version?: string; home_page?: string | null; project_urls?: Record<string, string> | null };
    releases?: Record<string, Array<{ upload_time_iso_8601?: string; yanked?: boolean }>>;
  };

  const versions = new Map<string, Date>();
  for (const [v, files] of Object.entries(data.releases ?? {})) {
    // A release's date is its earliest uploaded file. Releases with no files are skipped.
    const times = files
      .map((f) => f.upload_time_iso_8601)
      .filter((t): t is string => !!t)
      .map((t) => new Date(t).getTime());
    if (times.length > 0) versions.set(v, new Date(Math.min(...times)));
  }
  // Prefer links labelled as the source; fall back to any GitHub link the project lists.
  const urls = Object.entries(data.info?.project_urls ?? {});
  const ranked = [
    ...urls.filter(([k]) => /source|repo|code|github/i.test(k)),
    ...urls,
    ['home', data.info?.home_page ?? ''],
  ];
  let repo = null;
  for (const [, u] of ranked) {
    repo = parseGithubRepo(u);
    if (repo) break;
  }
  return { versions, latest: data.info?.version ?? null, repo };
}
