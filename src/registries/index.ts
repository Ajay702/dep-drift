import { fetchNpmTimeline } from './npm.js';
import { fetchPypiTimeline } from './pypi.js';
import { fetchGoTimeline } from './go.js';
import { fetchCratesTimeline } from './crates.js';
import { getCachedTimeline, setCachedTimeline } from '../cache.js';
import { compareVersions, isStable, majorLine, minorLine } from '../semver.js';
import type { DepInfo, Dependency, Ecosystem, Timeline } from '../types.js';

interface FetchOptions {
  noCache: boolean;
  verbose: boolean;
  onProgress?: (done: number, total: number) => void;
}

const CONCURRENCY = 8;

const fetchers: Record<Ecosystem, (name: string, pin: string | null) => Promise<Timeline | null>> = {
  npm: fetchNpmTimeline,
  pypi: fetchPypiTimeline,
  crates: fetchCratesTimeline,
  go: fetchGoTimeline,
};

export async function fetchAllInfo(deps: Dependency[], opts: FetchOptions): Promise<DepInfo[]> {
  const results: DepInfo[] = new Array(deps.length);
  let next = 0;
  let done = 0;

  // A small worker pool: one slow package does not hold up a whole batch.
  async function worker() {
    while (next < deps.length) {
      const i = next++;
      results[i] = await infoFor(deps[i], opts);
      done++;
      opts.onProgress?.(done, deps.length);
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, deps.length) }, worker));
  return results;
}

async function getTimeline(dep: Dependency, opts: FetchOptions): Promise<Timeline | null> {
  if (!opts.noCache) {
    const cached = getCachedTimeline(dep.ecosystem, dep.name);
    if (cached !== undefined && (dep.ecosystem !== 'go' || !cached || !dep.version || cached.versions.has(dep.version))) {
      return cached;
    }
  }

  let timeline: Timeline | null = null;
  let failed = false;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      timeline = await fetchers[dep.ecosystem](dep.name, dep.version);
      failed = false;
      break;
    } catch {
      failed = true; // network error: retry once
    }
  }

  // Only cache real answers, never a network failure.
  if (!opts.noCache && !failed) setCachedTimeline(dep.ecosystem, dep.name, timeline);
  return timeline;
}

async function infoFor(dep: Dependency, opts: FetchOptions): Promise<DepInfo> {
  const timeline = await getTimeline(dep, opts);
  const empty: DepInfo = {
    dependency: dep,
    resolvedVersion: dep.version,
    estimated: false,
    publishDate: null,
    packageCreated: null,
    majorLineStart: null,
    minorLineStart: null,
  };
  if (!timeline || timeline.versions.size === 0) return empty;

  let version = dep.version && timeline.versions.has(dep.version) ? dep.version : null;
  let estimated = false;
  if (!version) {
    if (dep.ecosystem === 'go') return empty;
    version = resolveFromSpec(dep, timeline);
    estimated = true;
  }
  if (!version) return { ...empty, resolvedVersion: null };

  const info: DepInfo = {
    dependency: dep,
    resolvedVersion: version,
    estimated,
    publishDate: timeline.versions.get(version) ?? null,
    packageCreated: earliest(timeline, () => true),
    majorLineStart: earliestStableOrSelf(timeline, version, majorLine),
    minorLineStart: earliestStableOrSelf(timeline, version, minorLine),
    timeline,
  };

  if (opts.verbose) {
    const d = info.publishDate?.toISOString().slice(0, 10) ?? '?';
    process.stderr.write(`  ${dep.ecosystem}/${dep.name}@${version}${estimated ? ' (estimated)' : ''} → ${d}\n`);
  }
  return info;
}

function earliest(timeline: Timeline, keep: (v: string) => boolean): Date | null {
  let min: Date | null = null;
  for (const [v, d] of timeline.versions) {
    if (keep(v) && (!min || d < min)) min = d;
  }
  return min;
}

/**
 * When did the line (major or minor) containing `version` first ship?
 * Uses stable releases only: a 5.0.0-beta does not mean the model knows 5.x.
 * If you are on a prerelease of a line with no stable release yet, that prerelease counts.
 */
function earliestStableOrSelf(
  timeline: Timeline,
  version: string,
  line: (v: string) => string | null,
): Date | null {
  const target = line(version);
  if (!target) return timeline.versions.get(version) ?? null;
  const stable = earliest(timeline, (v) => isStable(v) && line(v) === target);
  return stable ?? earliest(timeline, (v) => line(v) === target);
}

/**
 * Best guess at what a fresh install of `spec` would get, for manifests without a lockfile.
 */
export function resolveFromSpec(dep: Dependency, timeline: Timeline): string | null {
  const spec = dep.spec.trim();
  const stable = [...timeline.versions.keys()].filter(isStable).sort(compareVersions);
  const highest = (keep: (v: string) => boolean) => [...stable].reverse().find(keep) ?? null;

  const bound = spec.match(/\d+(?:\.\d+)*/)?.[0] ?? null;
  const latest = timeline.latest && timeline.versions.has(timeline.latest) ? timeline.latest : stable.at(-1) ?? null;

  if (!bound || spec === '*' || spec === 'latest') return latest;

  // Exact pins: npm "1.2.3", pip "==1.2.3", cargo "=1.2.3"
  if (/^(==|=)?\s*\d+(\.\d+)*$/.test(spec) && dep.ecosystem !== 'crates' && timeline.versions.has(bound)) {
    return bound;
  }
  if (/^=\s*\d/.test(spec) && timeline.versions.has(bound)) return bound;

  // Upper-unbounded ranges install the newest release.
  if (/^>=?/.test(spec) && !/</.test(spec)) return latest;

  // Tilde (npm "~1.2.3", pip "~=1.2.3") stays within the minor line.
  if (spec.startsWith('~')) {
    const line = minorLine(bound);
    return highest((v) => minorLine(v) === line) ?? latest;
  }

  // Caret and Cargo's bare "1.2" stay within the major line (minor line for 0.x).
  const line = majorLine(bound);
  return highest((v) => majorLine(v) === line && compareVersions(v, bound) >= 0) ?? latest;
}
