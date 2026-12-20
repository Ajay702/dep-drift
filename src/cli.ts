import { Command, Option } from 'commander';
import { run } from './run.js';
import { listModels, defaultModel, dataUpdated } from './cutoffs.js';
import { VERSION } from './version.js';
import type { Config, OutputFormat, Ecosystem, Severity } from './types.js';

const program = new Command();

program
  .name('dep-drift')
  .description('Find the dependencies your AI coding assistant is too old to know about')
  .version(VERSION)
  // Usage errors exit 2, so CI can tell them apart from "drift found" (exit 1).
  .exitOverride((err) => process.exit(err.exitCode === 0 ? 0 : 2))
  .option('-m, --model <name>', `model to check against (see "npx llm-dep-drift models")`, defaultModel())
  .option('-c, --cutoff <date>', 'use your own training cutoff instead of a model, e.g. 2025-06-01')
  .addOption(
    new Option('-f, --format <type>', 'output format').choices(['terminal', 'json', 'markdown', 'context']).default('terminal'),
  )
  .option('-d, --dir <path>', 'directory to scan', '.')
  .addOption(new Option('-e, --ecosystem <type>', 'only scan one ecosystem').choices(['npm', 'pypi', 'crates', 'go', 'all']).default('all'))
  .addOption(new Option('--fail-on <severity>', 'exit with code 1 if any dependency reaches this severity').choices(['low', 'medium', 'high']))
  .option('-w, --write <file>', 'write the AI note (-f context) into this file, e.g. AGENTS.md, replacing any earlier one')
  .option('--no-changes', "don't look up changelogs for drifted packages")
  .option('--no-cache', 'always ask the registries (skip the local cache)')
  .option('--verbose', 'show each dependency as it is checked', false)
  .action(async (opts) => {
    if (opts.write) opts.format = 'context';
    if (opts.cutoff && !/^\d{4}-\d{2}(-\d{2})?$/.test(opts.cutoff)) {
      program.error(`--cutoff must look like 2025-06-01 or 2025-06, got "${opts.cutoff}"`);
    }
    const config: Config = {
      model: opts.model,
      cutoff: opts.cutoff ?? null,
      format: opts.format as OutputFormat,
      dir: opts.dir,
      ecosystem: opts.ecosystem as Ecosystem | 'all',
      noCache: !opts.cache,
      verbose: opts.verbose,
      failOn: (opts.failOn as Severity | undefined) ?? null,
      write: opts.write ?? null,
      changes: opts.changes !== false,
    };
    process.exitCode = await run(config);
  });

program
  .command('models')
  .description('list known models, their training cutoffs, and where each date comes from')
  .action(() => {
    console.log(`\nKnown training cutoffs (data updated ${dataUpdated()}):\n`);
    for (const m of listModels()) {
      console.log(`  ${m.name.padEnd(20)} ${m.provider.padEnd(10)} ${m.cutoff}  ${m.source}`);
    }
    console.log(`\nMissing a model? Pass --cutoff YYYY-MM-DD, or open a PR with an official source.\n`);
  });

export function startCli() {
  program.parseAsync().catch((err) => {
    console.error(`dep-drift: ${err instanceof Error ? err.message : err}`);
    process.exit(2);
  });
}
