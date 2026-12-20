import path from 'node:path';
import { existsSync } from 'node:fs';
import { getCutoffDate, defaultModel } from './cutoffs.js';
import { discoverAndParse } from './parsers/index.js';
import { fetchAllInfo } from './registries/index.js';
import { analyze } from './analyzer.js';
import { attachChanges, wantsChanges, githubRateLimited } from './changes/index.js';
import { report } from './reporters/index.js';
import { writeContext } from './reporters/context.js';
import type { Config, Severity } from './types.js';

/** Runs a scan and returns the process exit code: 0 ok, 1 --fail-on threshold hit, 2 usage error. */
export async function run(config: Config): Promise<number> {
  let label = config.model;
  let cutoff: Date | null;
  if (config.cutoff) {
    cutoff = new Date(`${config.cutoff.length === 7 ? `${config.cutoff}-01` : config.cutoff}T00:00:00Z`);
    label = `custom cutoff`;
  } else {
    cutoff = getCutoffDate(config.model);
  }
  if (!cutoff || Number.isNaN(cutoff.getTime())) {
    console.error(`Unknown model "${config.model}". Run "npx llm-dep-drift models" to see the list, or pass --cutoff YYYY-MM-DD.`);
    return 2;
  }

  const dir = path.resolve(config.dir);
  if (!existsSync(dir)) {
    console.error(`Directory not found: ${dir}`);
    return 2;
  }

  // Progress goes to stderr, and only to a terminal, so `-f json | jq` always gets clean JSON.
  const showProgress = !config.verbose && process.stderr.isTTY;
  const deps = await discoverAndParse(dir, config.ecosystem);

  if (deps.length === 0) {
    console.error('No dependencies found. Looked for package.json, requirements.txt, pyproject.toml, Cargo.toml and go.mod.');
    return 0;
  }

  const start = Date.now();
  const infos = await fetchAllInfo(deps, {
    noCache: config.noCache,
    verbose: config.verbose,
    onProgress: showProgress ? (d, t) => process.stderr.write(`\rChecking ${t} dependencies… ${d}/${t}`) : undefined,
  });
  if (showProgress) process.stderr.write(`\r\x1b[2KChecked ${deps.length} dependencies in ${((Date.now() - start) / 1000).toFixed(1)}s\n`);

  const result = analyze(infos, label, cutoff);

  if (config.changes) {
    const n = result.results.filter(wantsChanges).length;
    if (n > 0) {
      if (showProgress) process.stderr.write(`Reading changelogs for ${n} package${n === 1 ? '' : 's'}…`);
      await attachChanges(result, { dir, noCache: config.noCache });
      if (showProgress) process.stderr.write('\r\x1b[2K');
      if (githubRateLimited() && !process.env.GITHUB_TOKEN && !process.env.GH_TOKEN) {
        process.stderr.write('Hit GitHub\'s limit of 60 requests an hour, so some changelogs are missing. Set GITHUB_TOKEN to get them all.\n');
      }
    }
  }
  if (label === defaultModel() && !config.cutoff && config.format === 'terminal') {
    process.stderr.write(`(Using the default model. Pass --model to match the assistant you use.)\n`);
  }
  if (config.write) {
    writeContext(result, path.resolve(config.write));
    const n = result.results.filter((r) => r.status === 'drifted' && r.severity !== 'low').length;
    console.error(`Wrote ${n} package note(s) to ${config.write}`);
  } else {
    report(result, config.format);
  }

  if (config.failOn) {
    const rank: Record<Severity, number> = { none: 0, low: 1, medium: 2, high: 3 };
    const worst = Math.max(0, ...result.results.map((r) => rank[r.severity]));
    if (worst >= rank[config.failOn]) return 1;
  }
  return 0;
}
