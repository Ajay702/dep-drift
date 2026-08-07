import path from 'node:path';
import { getCutoffDate } from './cutoffs.js';
import { discoverAndParse } from './parsers/index.js';
import { fetchAllPublishDates } from './registries/index.js';
import { analyze } from './analyzer.js';
import { report } from './reporters/index.js';
import type { Config } from './types.js';

export async function run(config: Config) {
  const cutoff = getCutoffDate(config.model);
  if (!cutoff) {
    console.error(`Unknown model: "${config.model}". Run "dep-drift models" to see available models.`);
    process.exit(1);
    return;
  }

  const dir = path.resolve(config.dir);
  const startTime = Date.now();

  if (config.verbose) {
    console.log(`Scanning: ${dir}`);
    console.log(`Model: ${config.model} (cutoff: ${cutoff.toISOString().split('T')[0]})`);
  }

  const deps = await discoverAndParse(dir, config.ecosystem);

  if (deps.length === 0) {
    console.log('No dependencies found to scan.');
    console.log('');
    console.log('Looked for: package.json, requirements.txt, pyproject.toml, Cargo.toml');
    process.exit(0);
    return;
  }

  if (config.verbose) {
    console.log(`Found ${deps.length} dependencies. Checking publish dates...\n`);
  } else {
    process.stdout.write(`Checking ${deps.length} dependencies...`);
  }

  const depsWithDates = await fetchAllPublishDates(deps, {
    noCache: config.noCache,
    verbose: config.verbose,
    onProgress: config.verbose
      ? undefined
      : (done, total) => {
          process.stdout.write(`\rChecking ${deps.length} dependencies... ${done}/${total}`);
        },
  });

  if (!config.verbose) {
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    process.stdout.write(`\rChecked ${deps.length} dependencies in ${elapsed}s            \n`);
  }

  const driftReport = analyze(depsWithDates, config.model, cutoff);
  report(driftReport, config.format);

  // CI exit code: fail if drift meets threshold
  if (config.failOn) {
    const severityRank = { low: 1, medium: 2, high: 3, none: 0 };
    const threshold = severityRank[config.failOn] || 0;
    const worstSeverity = Math.max(
      ...driftReport.results.map((r) => severityRank[r.severity] || 0)
    );
    if (worstSeverity >= threshold && threshold > 0) {
      process.exit(1);
    }
  }
}
