import { Command } from 'commander';
import { run } from './run.js';
import { listModels } from './cutoffs.js';
import type { Config, OutputFormat, Ecosystem } from './types.js';

const program = new Command();

program
  .name('dep-drift')
  .description('AI Knowledge Gap Scanner — flags dependencies your AI might hallucinate about')
  .version('0.1.0')
  .option('-m, --model <name>', 'LLM model to check against', 'cursor-default')
  .option('-f, --format <type>', 'output format: terminal, json, markdown', 'terminal')
  .option('-d, --dir <path>', 'directory to scan', '.')
  .option('-e, --ecosystem <type>', 'ecosystem filter: npm, pypi, crates, all', 'all')
  .option('--no-cache', 'skip local cache')
  .option('--verbose', 'show detailed progress', false)
  .option('--fail-on <severity>', 'exit with code 1 if drift meets threshold: low, medium, high', '')
  .action(async (opts) => {
    const config: Config = {
      model: opts.model,
      format: opts.format as OutputFormat,
      dir: opts.dir,
      ecosystem: opts.ecosystem as Ecosystem | 'all',
      noCache: !opts.cache,
      verbose: opts.verbose,
      failOn: opts.failOn || null,
    };
    await run(config);
  });

program
  .command('models')
  .description('list all known LLM models and their training cutoff dates')
  .action(() => {
    const models = listModels();
    console.log('\nKnown model training cutoffs:\n');
    for (const m of models) {
      console.log(`  ${m.name.padEnd(22)} ${m.provider.padEnd(12)} ${m.cutoff}`);
    }
    console.log('');
  });

export function startCli() {
  program.parse();
}
