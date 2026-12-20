import { existsSync } from 'node:fs';
import path from 'node:path';
import { parseNpm } from './npm.js';
import { parsePython } from './python.js';
import { parseGo } from './go.js';
import { parseRust } from './rust.js';
import type { Dependency, Ecosystem } from '../types.js';

interface ParserEntry {
  ecosystem: Ecosystem;
  files: string[];
  parse: (dir: string) => Promise<Dependency[]>;
}

const parsers: ParserEntry[] = [
  { ecosystem: 'npm', files: ['package.json'], parse: parseNpm },
  { ecosystem: 'pypi', files: ['requirements.txt', 'pyproject.toml'], parse: parsePython },
  { ecosystem: 'go', files: ['go.mod'], parse: parseGo },
  { ecosystem: 'crates', files: ['Cargo.toml'], parse: parseRust },
];

export async function discoverAndParse(dir: string, ecosystem: Ecosystem | 'all'): Promise<Dependency[]> {
  const results: Dependency[] = [];

  for (const parser of parsers) {
    if (ecosystem !== 'all' && parser.ecosystem !== ecosystem) continue;

    const hasFile = parser.files.some((f) => existsSync(path.join(dir, f)));
    if (!hasFile) continue;

    const deps = await parser.parse(dir);
    results.push(...deps);
  }

  return results;
}
