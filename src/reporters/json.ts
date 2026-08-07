import type { DriftReport } from '../types.js';

export function reportJson(report: DriftReport): void {
  const output = {
    model: report.model,
    cutoffDate: report.cutoffDate.toISOString().split('T')[0],
    scannedAt: report.scannedAt.toISOString(),
    summary: report.summary,
    results: report.results.map((r) => ({
      name: r.dependency.name,
      version: r.dependency.version,
      ecosystem: r.dependency.ecosystem,
      sourceFile: r.dependency.sourceFile,
      publishDate: r.publishDate?.toISOString().split('T')[0] ?? null,
      status: r.status,
      driftDays: r.driftDays,
      severity: r.severity,
    })),
  };

  console.log(JSON.stringify(output, null, 2));
}
