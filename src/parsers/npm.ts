import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import type { Dependency } from '../types.js';

// Specs that do not point at a version on the public registry.
const NON_REGISTRY = /^(workspace:|file:|link:|portal:|patch:|git\+|git:|github:|https?:|[\w.-]+\/[\w.-]+(#.*)?$)/;

export async function parseNpm(dir: string): Promise<Dependency[]> {
  const pkgPath = path.join(dir, 'package.json');
  if (!existsSync(pkgPath)) return [];

  const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));
  const all: Record<string, string> = {
    ...(pkg.optionalDependencies || {}),
    ...(pkg.devDependencies || {}),
    ...(pkg.dependencies || {}),
  };

  const locked = readLockfiles(dir);
  const results: Dependency[] = [];

  for (const [key, rawSpec] of Object.entries(all)) {
    if (typeof rawSpec !== 'string') continue;
    let name = key;
    let spec = rawSpec.trim();

    // Aliases: "my-react": "npm:react@^18"
    const alias = spec.match(/^npm:((?:@[^/]+\/)?[^@]+)(?:@(.*))?$/);
    if (alias) {
      name = alias[1];
      spec = alias[2] || 'latest';
    }
    if (NON_REGISTRY.test(spec)) continue;

    const version = installedVersion(dir, key) ?? locked.get(key) ?? exactVersion(spec);
    results.push({ name, version, spec, ecosystem: 'npm', sourceFile: 'package.json' });
  }

  return results;
}

/** The version actually on disk wins: it is what the code runs against. */
function installedVersion(dir: string, name: string): string | null {
  const p = path.join(dir, 'node_modules', name, 'package.json');
  if (!existsSync(p)) return null;
  try {
    return (JSON.parse(readFileSync(p, 'utf-8')) as { version?: string }).version ?? null;
  } catch {
    return null;
  }
}

function exactVersion(spec: string): string | null {
  return /^\d+\.\d+\.\d+(-[\w.]+)?$/.test(spec) ? spec : null;
}

function readLockfiles(dir: string): Map<string, string> {
  const versions = new Map<string, string>();
  const read = (f: string) => {
    const p = path.join(dir, f);
    return existsSync(p) ? readFileSync(p, 'utf-8') : null;
  };

  // npm: package-lock.json (v2/v3 "packages", v1 "dependencies")
  const npmLock = read('package-lock.json');
  if (npmLock) {
    try {
      const lock = JSON.parse(npmLock);
      for (const [key, info] of Object.entries(lock.packages ?? {})) {
        if (!key.startsWith('node_modules/') || key.lastIndexOf('node_modules/') !== 0) continue;
        const ver = (info as { version?: string }).version;
        if (ver) versions.set(key.slice('node_modules/'.length), ver);
      }
      if (versions.size === 0) {
        for (const [name, info] of Object.entries(lock.dependencies ?? {})) {
          const ver = (info as { version?: string }).version;
          if (ver) versions.set(name, ver);
        }
      }
    } catch {
      // ignore malformed lockfiles
    }
  }

  // pnpm v6–v9+: "name:\n  specifier: ...\n  version: 1.2.3(peer@x)". v6 puts these at the top
  // level (2 spaces), v9 under importers['.'] (6 spaces), so match any indentation.
  const pnpmLock = read('pnpm-lock.yaml');
  if (pnpmLock) {
    const re = /^( +)'?([^'\s:][^'\n]*?)'?:\n\1 {2}specifier: .*\n\1 {2}version: ([^\s(]+)/gm;
    for (const m of pnpmLock.matchAll(re)) {
      if (!versions.has(m[2]) && /^\d/.test(m[3])) versions.set(m[2], m[3]);
    }
  }

  // yarn: v1 `"name@^1.0.0":\n  version "1.2.3"`, berry `"name@npm:^1.0.0":\n  version: 1.2.3`
  const yarnLock = read('yarn.lock');
  if (yarnLock) {
    const re = /^"?((?:@[^/@\s]+\/)?[^@\s"]+)@[^\n]*:\n\s+version:? "?([^"\s]+)"?/gm;
    for (const m of yarnLock.matchAll(re)) {
      if (!versions.has(m[1])) versions.set(m[1], m[2]);
    }
  }

  return versions;
}
