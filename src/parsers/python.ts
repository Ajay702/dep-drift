import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { parse as parseTOML } from 'smol-toml';
import type { Dependency } from '../types.js';

/** PEP 503 name normalisation, so "Python_Dotenv" matches "python-dotenv" in lockfiles. */
export function normalizeName(name: string): string {
  return name.toLowerCase().replace(/[-_.]+/g, '-');
}

export async function parsePython(dir: string): Promise<Dependency[]> {
  const locked = readLockfiles(dir);
  const found = new Map<string, Dependency>();

  const add = (requirement: string, sourceFile: string) => {
    const parsed = parseRequirement(requirement);
    if (!parsed) return;
    const key = normalizeName(parsed.name);
    if (found.has(key)) return;
    const pinned = parsed.spec.match(/^===?\s*([^\s,;]+)$/)?.[1] ?? null;
    found.set(key, {
      name: parsed.name,
      version: locked.get(key) ?? pinned,
      spec: parsed.spec,
      ecosystem: 'pypi',
      sourceFile,
    });
  };

  const reqPath = path.join(dir, 'requirements.txt');
  if (existsSync(reqPath)) {
    for (const line of readFileSync(reqPath, 'utf-8').split('\n')) add(line, 'requirements.txt');
  }

  const pyprojectPath = path.join(dir, 'pyproject.toml');
  if (existsSync(pyprojectPath)) {
    try {
      const toml = parseTOML(readFileSync(pyprojectPath, 'utf-8')) as Record<string, any>;
      const lists: unknown[] = [
        toml.project?.dependencies,
        ...Object.values(toml.project?.['optional-dependencies'] ?? {}),
        ...Object.values(toml['dependency-groups'] ?? {}),
      ];
      for (const list of lists) {
        if (Array.isArray(list)) for (const r of list) if (typeof r === 'string') add(r, 'pyproject.toml');
      }
      // Poetry: [tool.poetry.dependencies] name = "^1.2" | { version = "^1.2" }
      const poetry = { ...(toml.tool?.poetry?.dependencies ?? {}), ...(toml.tool?.poetry?.group?.dev?.dependencies ?? {}) };
      for (const [name, v] of Object.entries(poetry)) {
        if (name === 'python') continue;
        const spec = typeof v === 'string' ? v : (v as { version?: string })?.version;
        if (spec) add(`${name} ${spec === '*' ? '' : spec}`, 'pyproject.toml');
      }
    } catch {
      // skip malformed pyproject.toml
    }
  }

  return [...found.values()];
}

/** "requests[socks]>=2.31,<3 ; python_version>'3.8'" → { name: "requests", spec: ">=2.31,<3" } */
export function parseRequirement(line: string): { name: string; spec: string } | null {
  const trimmed = line.split(' #')[0].trim();
  if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('-')) return null;
  if (/^(git\+|https?:|file:|\.|\/)/.test(trimmed) || trimmed.includes(' @ ')) return null;

  const m = trimmed.split(';')[0].match(/^([A-Za-z0-9][A-Za-z0-9._-]*)\s*(\[[^\]]*\])?\s*(.*)$/);
  if (!m) return null;
  return { name: m[1], spec: m[3].trim().replace(/^\((.*)\)$/, '$1') };
}

function readLockfiles(dir: string): Map<string, string> {
  const versions = new Map<string, string>();
  // uv.lock and poetry.lock both use [[package]] tables with name and version.
  for (const file of ['uv.lock', 'poetry.lock', 'pdm.lock']) {
    const p = path.join(dir, file);
    if (!existsSync(p)) continue;
    try {
      const toml = parseTOML(readFileSync(p, 'utf-8')) as { package?: Array<{ name: string; version: string }> };
      for (const pkg of toml.package ?? []) {
        if (pkg.name && pkg.version) versions.set(normalizeName(pkg.name), pkg.version);
      }
    } catch {
      // ignore malformed lockfiles
    }
  }
  return versions;
}
