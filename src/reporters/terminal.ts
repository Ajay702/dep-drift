import chalk from 'chalk';
import Table from 'cli-table3';
import { describe, versionLabel, knownLabel, day } from './describe.js';
import type { DriftReport, Severity } from '../types.js';

const color: Record<Severity, (s: string) => string> = {
  high: chalk.red,
  medium: chalk.yellow,
  low: chalk.cyan,
  none: chalk.green,
};

export function reportTerminal(report: DriftReport): void {
  const { results, summary, model, cutoffDate } = report;
  const out: string[] = [''];
  out.push(chalk.bold('dep-drift') + chalk.gray(`  ${model} · knows packages up to ${day(cutoffDate)}`));
  out.push('');

  const drifted = results.filter((r) => r.status === 'drifted');
  const unknown = results.filter((r) => r.status === 'unknown');

  if (drifted.length === 0) {
    out.push(chalk.green(`  ✓ All ${summary.safe} checked dependencies are on lines that existed before the cutoff.`));
  } else {
    const table = new Table({ head: ['Severity', 'Package', 'Version', 'Model knows', 'Why'], style: { head: ['dim'], compact: true } });
    for (const r of drifted) {
      table.push([
        color[r.severity](r.severity),
        `${r.dependency.name}${chalk.dim(r.dependency.ecosystem === 'npm' ? '' : ` (${r.dependency.ecosystem})`)}`,
        versionLabel(r),
        chalk.dim(knownLabel(r)),
        describe(r) + breakingNote(r.changes?.breaking.length ?? 0),
      ]);
    }
    out.push(table.toString());
  }

  if (unknown.length > 0) {
    out.push('');
    out.push(chalk.gray(`  Could not check ${unknown.length}: ${unknown.map((r) => r.dependency.name).join(', ')}`));
  }

  out.push('');
  out.push(
    `  ${chalk.red(`${summary.highSeverity} high`)}  ${chalk.yellow(`${summary.mediumSeverity} medium`)}  ${chalk.cyan(`${summary.lowSeverity} low`)}  ${chalk.green(`${summary.safe} fine`)}  ${chalk.dim(`(${summary.total} total)`)}`,
  );
  if (summary.highSeverity > 0) {
    out.push('');
    out.push(chalk.red(`  High = the model has never seen this package or this major version. Expect made-up APIs.`));
    out.push(chalk.gray(`  Tip: npx llm-dep-drift -w AGENTS.md  gives your assistant these packages and their breaking changes.`));
  }
  out.push('');
  console.log(out.join('\n'));
}

function breakingNote(n: number): string {
  return n ? chalk.red(` · ${n} breaking change${n === 1 ? '' : 's'}`) : '';
}
