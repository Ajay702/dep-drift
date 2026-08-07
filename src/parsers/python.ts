import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { parse as parseTOML } from 'smol-toml';
import type { Dependency } from '../types.js';

export async function parsePython(dir: string): Promise<Dependency[]> {
  const results: Dependency[] = [];

  const reqPath = path.join(dir, 'requirements.txt');
  if (existsSync(reqPath)) {
    results.push(...parseRequirementsTxt(reqPath));
  }

  const pyprojectPath = path.join(dir, 'pyproject.toml');
  if (existsSync(pyprojectPath)) {
    results.push(...parsePyproject(pyprojectPath));
  }

  return results;
}

function parseRequirementsTxt(filePath: string): Dependency[] {
  const raw = readFileSync(filePath, 'utf-8');
  const deps: Dependency[] = [];

  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('-')) continue;

    const match = trimmed.match(/^([a-zA-Z0-9_.-]+)\s*==\s*([^\s;#]+)/);
    if (match) {
      deps.push({
        name: match[1],
        version: match[2],
        ecosystem: 'pypi',
        sourceFile: 'requirements.txt',
      });
    }
  }

  return deps;
}

function parsePyproject(filePath: string): Dependency[] {
  const deps: Dependency[] = [];

  try {
    const raw = readFileSync(filePath, 'utf-8');
    const toml = parseTOML(raw) as Record<string, unknown>;

    const project = toml.project as { dependencies?: string[] } | undefined;
    if (!project?.dependencies) return deps;

    for (const dep of project.dependencies) {
      const match = dep.match(/^([a-zA-Z0-9_.-]+)\s*==\s*([^\s;,]+)/);
      if (match) {
        deps.push({
          name: match[1],
          version: match[2],
          ecosystem: 'pypi',
          sourceFile: 'pyproject.toml',
        });
      }
    }
  } catch {
    // skip malformed pyproject.toml
  }

  return deps;
}
