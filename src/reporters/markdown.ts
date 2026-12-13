import { describe, versionLabel, knownLabel, day } from './describe.js';
import type { DriftReport } from '../types.js';

const MAX_BREAKING = 15;

/** A report for PR comments and job summaries. */
export function reportMarkdown(report: DriftReport): void {
  const { results, summary, model, cutoffDate } = report;
  const drifted = results.filter((r) => r.status === 'drifted');
  const lines = [`### dep-drift: ${model} (knows packages up to ${day(cutoffDate)})`, ''];

  if (drifted.length === 0) {
    lines.push(`✅ All ${summary.safe} checked dependencies are on lines that existed before the cutoff.`);
  } else {
    lines.push('| Severity | Package | Version | Model knows | Why |', '|---|---|---|---|---|');
    for (const r of drifted) {
      const n = r.changes?.breaking.length ?? 0;
      const why = describe(r) + (n ? ` · ${n} breaking change${n === 1 ? '' : 's'}` : '');
      lines.push(`| ${r.severity} | \`${r.dependency.name}\` | ${versionLabel(r)} | ${knownLabel(r)} | ${why} |`);
    }
    for (const r of drifted) {
      const c = r.changes;
      if (!c || c.breaking.length === 0) continue;
      lines.push('', `<details><summary><code>${r.dependency.name}</code>: breaking changes since ${r.knownVersion}</summary>`, '');
      for (const b of c.breaking.slice(0, MAX_BREAKING)) lines.push(`- ${b}`);
      if (c.breaking.length > MAX_BREAKING) lines.push(`- …and ${c.breaking.length - MAX_BREAKING} more`);
      if (c.url) lines.push('', `[Full changelog](${c.url})`);
      lines.push('', '</details>');
    }
  }
  lines.push('', `${summary.highSeverity} high · ${summary.mediumSeverity} medium · ${summary.lowSeverity} low · ${summary.safe} fine · ${summary.unknown} unknown`);
  console.log(lines.join('\n'));
}
