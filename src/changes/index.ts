import { getCached, setCached } from '../cache.js';
import { compareVersions } from '../semver.js';
import { selectChanges, type Section } from './parse.js';
import { NetworkTrouble, fromCargo, fromGithubFile, fromGithubReleases, fromJsdelivr, fromNodeModules, type Found } from './sources.js';
import type { ChangeNotes, DriftReport, DriftResult } from '../types.js';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const CONCURRENCY = 6;

interface Options {
  dir: string;
  noCache: boolean;
}

/** Which results get changelog notes: drifted lines the model knew an earlier version of. */
export function wantsChanges(r: DriftResult): boolean {
  return (
    r.status === 'drifted' &&
    r.severity !== 'low' &&
    r.reason !== 'new-package' &&
    !!r.resolvedVersion &&
    !!r.knownVersion &&
    compareVersions(r.resolvedVersion, r.knownVersion) > 0
  );
}

/** Look up what changed for each drifted package and attach it to the report, in place. */
export async function attachChanges(report: DriftReport, opts: Options): Promise<void> {
  const todo = report.results.filter(wantsChanges);
  let next = 0;
  async function worker() {
    while (next < todo.length) {
      const r = todo[next++];
      r.changes = await changesFor(r, opts);
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, todo.length) }, worker));
}

export { githubRateLimited } from './sources.js';

export async function changesFor(r: DriftResult, opts: Options): Promise<ChangeNotes | null> {
  const key = `${r.dependency.ecosystem}/${r.dependency.name}@${r.knownVersion}..${r.resolvedVersion}`;
  if (!opts.noCache) {
    const hit = getCached<ChangeNotes | null>('changes', key, WEEK_MS);
    if (hit !== undefined) return hit;
  }

  const trouble = new NetworkTrouble();
  const notes = await lookup(r, opts.dir, trouble);
  if (!opts.noCache && !trouble.failed) setCached('changes', key, notes);
  return notes;
}

async function lookup(r: DriftResult, dir: string, trouble: NetworkTrouble): Promise<ChangeNotes | null> {
  const installed = r.resolvedVersion!;
  // A source is only useful if it actually covers a release in our range.
  const covers = (sections: Section[]) => selectChanges(sections, r.knownVersion, installed).releases > 0;
  const use = (f: Found | null) => (f && covers(f.sections) ? f : null);

  let found: Found | null = null;
  if (r.dependency.ecosystem === 'npm') {
    found = use(fromNodeModules(r, dir)) ?? use(await fromJsdelivr(r, trouble));
  } else if (r.dependency.ecosystem === 'crates') {
    found = use(fromCargo(r));
  }
  if (!found && r.repo) {
    found = use(await fromGithubFile(r.repo, trouble, covers)) ?? use(await fromGithubReleases(r, r.repo, trouble));
  }
  if (!found) return null;

  const picked = selectChanges(found.sections, r.knownVersion, installed);
  return { source: found.source, url: found.url, ...picked };
}
