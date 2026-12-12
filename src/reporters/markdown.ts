import { describe, versionLabel, day } from './describe.js';
import type { DriftReport } from '../types.js';

/** A report for PR comments and job summaries. */
export function reportMarkdown(report: DriftReport): void {
  const { results, summary, model, cutoffDate } = report;
  const drifted = results.filter((r) => r.status === 'drifted');
  const lines = [`### dep-drift: ${model} (knows packages up to ${day(cutoffDate)})`, ''];

  if (drifted.length === 0) {
    lines.push(`✅ All ${summary.safe} checked dependencies are on lines that existed before the cutoff.`);
  } else {
    lines.push('| Severity | Package | Version | Why |', '|---|---|---|---|');
    for (const r of drifted) {
      lines.push(`| ${r.severity} | \`${r.dependency.name}\` | ${versionLabel(r)} | ${describe(r)} |`);
    }
  }
  lines.push('', `${summary.highSeverity} high · ${summary.mediumSeverity} medium · ${summary.lowSeverity} low · ${summary.safe} fine · ${summary.unknown} unknown`);
  console.log(lines.join('\n'));
}
