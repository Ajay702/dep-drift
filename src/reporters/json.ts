import type { DriftReport } from '../types.js';

export function reportJson(report: DriftReport): void {
  const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
  const output = {
    model: report.model,
    cutoffDate: day(report.cutoffDate),
    scannedAt: report.scannedAt.toISOString(),
    summary: report.summary,
    results: report.results.map((r) => ({
      name: r.dependency.name,
      ecosystem: r.dependency.ecosystem,
      spec: r.dependency.spec,
      version: r.resolvedVersion,
      versionEstimated: r.estimated,
      sourceFile: r.dependency.sourceFile,
      publishDate: day(r.publishDate),
      status: r.status,
      reason: r.reason,
      since: day(r.since),
      driftDays: r.driftDays,
      severity: r.severity,
      knownVersion: r.knownVersion,
      repository: r.repo ? `https://github.com/${r.repo.owner}/${r.repo.name}` : null,
      changes: r.changes ?? null,
    })),
  };
  console.log(JSON.stringify(output, null, 2));
}
