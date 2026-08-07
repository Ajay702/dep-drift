import chalk from 'chalk';
import Table from 'cli-table3';
import type { DriftReport, DriftResult, Severity } from '../types.js';

const severityColors: Record<Severity, (s: string) => string> = {
  high: chalk.red,
  medium: chalk.yellow,
  low: chalk.cyan,
  none: chalk.green,
};

const severityIcons: Record<Severity, string> = {
  high: '●',
  medium: '◐',
  low: '○',
  none: '✓',
};

export function reportTerminal(report: DriftReport): void {
  const { results, summary, model, cutoffDate } = report;

  console.log('');
  console.log(chalk.bold(`dep-drift report`));
  console.log(chalk.gray(`Model: ${model} | Cutoff: ${cutoffDate.toISOString().split('T')[0]}`));
  console.log('');

  const drifted = results.filter((r) => r.status === 'drifted');
  const unknown = results.filter((r) => r.status === 'unknown');
  const safe = results.filter((r) => r.status === 'safe');

  if (drifted.length === 0 && unknown.length === 0) {
    console.log(chalk.green(`  ✓ All ${safe.length} dependencies are within your model's training data. No drift detected.`));
    console.log('');
    return;
  }

  if (drifted.length > 0) {
    const table = new Table({
      head: ['', 'Package', 'Version', 'Published', 'Drift', 'Severity'],
      style: { head: ['dim'] },
    });

    for (const r of drifted) {
      table.push(formatRow(r));
    }

    console.log(table.toString());
    console.log('');
  }

  if (unknown.length > 0) {
    console.log(chalk.gray(`  ? Could not check ${unknown.length} package(s):`));
    for (const r of unknown) {
      console.log(chalk.gray(`    - ${r.dependency.ecosystem}/${r.dependency.name}@${r.dependency.version}`));
    }
    console.log('');
  }

  // Summary bar
  const bar = buildBar(summary.safe, summary.drifted, summary.unknown);
  console.log(`  ${bar}`);
  console.log('');
  console.log(
    `  ${chalk.green(`${summary.safe} safe`)}  ${chalk.yellow(`${summary.drifted} drifted`)}  ${chalk.gray(`${summary.unknown} unknown`)}  ${chalk.dim(`(${summary.total} total)`)}`
  );

  if (summary.highSeverity > 0) {
    console.log('');
    console.log(chalk.red(`  ⚠ ${summary.highSeverity} package(s) with HIGH drift — your AI will likely hallucinate about these`));
  }
  if (summary.mediumSeverity > 0 && summary.highSeverity === 0) {
    console.log('');
    console.log(chalk.yellow(`  ⚡ ${summary.mediumSeverity} package(s) with MEDIUM drift — AI may have partial/outdated knowledge`));
  }

  console.log('');
}

function formatRow(r: DriftResult): string[] {
  const color = severityColors[r.severity];
  const icon = severityIcons[r.severity];
  const published = r.publishDate ? r.publishDate.toISOString().split('T')[0] : '?';
  const drift = r.driftDays ? `+${r.driftDays}d` : '?';

  return [
    color(icon),
    `${r.dependency.ecosystem}/${r.dependency.name}`,
    r.dependency.version,
    published,
    drift,
    color(r.severity),
  ];
}

function buildBar(safe: number, drifted: number, unknown: number): string {
  const total = safe + drifted + unknown;
  const width = 30;
  const safeW = Math.round((safe / total) * width);
  const driftedW = Math.round((drifted / total) * width);
  const unknownW = width - safeW - driftedW;

  return (
    chalk.green('█'.repeat(safeW)) +
    chalk.yellow('█'.repeat(driftedW)) +
    chalk.gray('░'.repeat(unknownW))
  );
}
