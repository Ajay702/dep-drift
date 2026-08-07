import type { DriftReport } from '../types.js';

export function reportMarkdown(report: DriftReport): void {
  const { results, summary, model, cutoffDate } = report;
  const lines: string[] = [];

  lines.push(`# dep-drift Report`);
  lines.push('');
  lines.push(`**Model:** ${model} | **Cutoff:** ${cutoffDate.toISOString().split('T')[0]}`);
  lines.push('');

  const drifted = results.filter((r) => r.status === 'drifted');

  if (drifted.length === 0) {
    lines.push('All dependencies are within the model\'s training data. No drift detected.');
  } else {
    lines.push(`## Drifted Dependencies (${drifted.length})`);
    lines.push('');
    lines.push('| Package | Version | Published | Drift | Severity |');
    lines.push('|---------|---------|-----------|-------|----------|');

    for (const r of drifted) {
      const published = r.publishDate?.toISOString().split('T')[0] ?? '?';
      const drift = r.driftDays ? `+${r.driftDays}d` : '?';
      lines.push(`| ${r.dependency.ecosystem}/${r.dependency.name} | ${r.dependency.version} | ${published} | ${drift} | ${r.severity} |`);
    }
  }

  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push(`| Metric | Count |`);
  lines.push(`|--------|-------|`);
  lines.push(`| Total | ${summary.total} |`);
  lines.push(`| Safe | ${summary.safe} |`);
  lines.push(`| Drifted | ${summary.drifted} |`);
  lines.push(`| Unknown | ${summary.unknown} |`);
  lines.push('');

  console.log(lines.join('\n'));
}
