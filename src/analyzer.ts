import { compareVersions, isStable } from './semver.js';
import type { DepInfo, Timeline, DriftReason, DriftResult, DriftReport, DriftSummary, Severity } from './types.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export function analyze(infos: DepInfo[], model: string, cutoff: Date): DriftReport {
  const results = infos.map((i) => classify(i, cutoff));

  const order: Record<Severity, number> = { high: 0, medium: 1, low: 2, none: 3 };
  results.sort(
    (a, b) =>
      order[a.severity] - order[b.severity] ||
      (b.driftDays ?? 0) - (a.driftDays ?? 0) ||
      a.dependency.name.localeCompare(b.dependency.name),
  );

  return { model, cutoffDate: cutoff, results, summary: buildSummary(results), scannedAt: new Date() };
}

/**
 * A patch release after the cutoff rarely changes an API, so it does not count as drift.
 * What matters is whether the model could have seen the package, the major line, or the
 * minor line you are on.
 */
export function classify(info: DepInfo, cutoff: Date): DriftResult {
  const base = {
    dependency: info.dependency,
    resolvedVersion: info.resolvedVersion,
    estimated: info.estimated,
    publishDate: info.publishDate,
    knownVersion: info.timeline ? lastKnownVersion(info.timeline, cutoff) : null,
    repo: info.timeline?.repo ?? null,
  };

  if (!info.resolvedVersion || !info.packageCreated) {
    return { ...base, status: 'unknown', reason: null, since: null, driftDays: null, severity: 'none' };
  }

  const after = (d: Date | null) => !!d && d.getTime() > cutoff.getTime();
  const days = (d: Date) => Math.ceil((d.getTime() - cutoff.getTime()) / DAY_MS);

  let reason: DriftReason | null = null;
  let since: Date | null = null;
  // The Go proxy lists releases for /v2 and later under a separate module path.
  const majorPath = info.dependency.ecosystem === 'go' && /\/v(?:[2-9]|\d{2,})$/.test(info.dependency.name);
  if (!majorPath && after(info.packageCreated)) {
    reason = 'new-package';
    since = info.packageCreated;
  } else if (after(info.majorLineStart)) {
    reason = 'new-major';
    since = info.majorLineStart;
  } else if (after(info.minorLineStart)) {
    reason = 'new-minor';
    since = info.minorLineStart;
  }

  if (!reason || !since) {
    return { ...base, status: 'safe', reason: null, since: null, driftDays: 0, severity: 'none' };
  }

  const driftDays = days(since);
  return { ...base, status: 'drifted', reason, since, driftDays, severity: severityFor(reason, driftDays) };
}

/** The newest stable release published on or before the cutoff. */
export function lastKnownVersion(timeline: Timeline, cutoff: Date): string | null {
  let best: string | null = null;
  for (const [v, d] of timeline.versions) {
    if (d.getTime() > cutoff.getTime() || !isStable(v)) continue;
    if (!best || compareVersions(v, best) > 0) best = v;
  }
  return best;
}

export function severityFor(reason: DriftReason, driftDays: number): Severity {
  if (reason === 'new-package' || reason === 'new-major') return 'high';
  return driftDays > 90 ? 'medium' : 'low';
}

function buildSummary(results: DriftResult[]): DriftSummary {
  const count = (f: (r: DriftResult) => boolean) => results.filter(f).length;
  return {
    total: results.length,
    safe: count((r) => r.status === 'safe'),
    drifted: count((r) => r.status === 'drifted'),
    unknown: count((r) => r.status === 'unknown'),
    highSeverity: count((r) => r.severity === 'high'),
    mediumSeverity: count((r) => r.severity === 'medium'),
    lowSeverity: count((r) => r.severity === 'low'),
  };
}
