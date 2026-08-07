import type { Dependency, DriftResult, DriftReport, DriftSummary, Severity } from './types.js';

interface DepWithDate {
  dependency: Dependency;
  publishDate: Date | null;
}

export function analyze(depsWithDates: DepWithDate[], model: string, cutoff: Date): DriftReport {
  const results: DriftResult[] = depsWithDates.map((d) => classifyDep(d, cutoff));

  results.sort((a, b) => {
    const severityOrder: Record<Severity, number> = { high: 0, medium: 1, low: 2, none: 3 };
    return severityOrder[a.severity] - severityOrder[b.severity];
  });

  const summary = buildSummary(results);

  return {
    model,
    cutoffDate: cutoff,
    results,
    summary,
    scannedAt: new Date(),
  };
}

function classifyDep(d: DepWithDate, cutoff: Date): DriftResult {
  if (!d.publishDate) {
    return {
      dependency: d.dependency,
      publishDate: null,
      status: 'unknown',
      driftDays: null,
      severity: 'none',
    };
  }

  const diffMs = d.publishDate.getTime() - cutoff.getTime();
  const driftDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

  if (driftDays <= 0) {
    return {
      dependency: d.dependency,
      publishDate: d.publishDate,
      status: 'safe',
      driftDays: 0,
      severity: 'none',
    };
  }

  return {
    dependency: d.dependency,
    publishDate: d.publishDate,
    status: 'drifted',
    driftDays,
    severity: getSeverity(driftDays),
  };
}

function getSeverity(driftDays: number): Severity {
  if (driftDays > 365) return 'high';
  if (driftDays > 90) return 'medium';
  return 'low';
}

function buildSummary(results: DriftResult[]): DriftSummary {
  return {
    total: results.length,
    safe: results.filter((r) => r.status === 'safe').length,
    drifted: results.filter((r) => r.status === 'drifted').length,
    unknown: results.filter((r) => r.status === 'unknown').length,
    highSeverity: results.filter((r) => r.severity === 'high').length,
    mediumSeverity: results.filter((r) => r.severity === 'medium').length,
    lowSeverity: results.filter((r) => r.severity === 'low').length,
  };
}
