import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Dependency } from '../types.js';

export async function parseGo(dir: string): Promise<Dependency[]> {
  const text = await readFile(path.join(dir, 'go.mod'), 'utf8').catch(() => '');
  const deps = new Map<string, Dependency>();
  const replaced = new Set<string>();
  let block = '';

  for (const raw of text.split('\n')) {
    const line = raw.split('//')[0].trim();
    if (!line) continue;
    if (line === ')') {
      block = '';
      continue;
    }
    const fields = line.split(/\s+/);
    if (fields[1] === '(') {
      block = fields[0];
      continue;
    }
    const directive = block || fields.shift();
    const [name, version, arrow] = fields.map((s) => s.replace(/^"(.+)"$/, '$1'));
    if (directive === 'replace') {
      if (version === '=>') replaced.add(name);
      else if (arrow === '=>') replaced.add(name + '@' + version);
    }
    if (directive !== 'require' || fields.length !== 2 || !/^v\d+\.\d+\.\d+/.test(version)) continue;
    if (!/^[\w.-]+\.[\w.-]+(?:\/[\w.~+-]+)+$/.test(name) || name.split('/').some((s) => s.startsWith('.'))) continue;
    // go.sum may contain checksums for several older releases of this same module.
    deps.set(name, { name, version, spec: version, ecosystem: 'go', sourceFile: 'go.mod' });
  }

  return [...deps.values()].filter((d) => !replaced.has(d.name) && !replaced.has(d.name + '@' + d.version));
}
