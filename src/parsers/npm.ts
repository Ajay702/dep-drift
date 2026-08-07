import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import type { Dependency } from '../types.js';

export async function parseNpm(dir: string): Promise<Dependency[]> {
  const pkgPath = path.join(dir, 'package.json');
  if (!existsSync(pkgPath)) return [];

  const raw = readFileSync(pkgPath, 'utf-8');
  const pkg = JSON.parse(raw);

  const allDeps: Record<string, string> = {
    ...(pkg.dependencies || {}),
    ...(pkg.devDependencies || {}),
  };

  const lockVersions = readLockfile(dir);

  const results: Dependency[] = [];

  for (const [name, range] of Object.entries(allDeps)) {
    const version = lockVersions.get(name) || cleanVersion(range);
    if (!version) continue;

    results.push({
      name,
      version,
      ecosystem: 'npm',
      sourceFile: 'package.json',
    });
  }

  return results;
}

function readLockfile(dir: string): Map<string, string> {
  const versions = new Map<string, string>();

  const lockPath = path.join(dir, 'package-lock.json');
  if (!existsSync(lockPath)) return versions;

  try {
    const raw = readFileSync(lockPath, 'utf-8');
    const lock = JSON.parse(raw);

    // lockfile v3 format (npm 7+)
    if (lock.packages) {
      for (const [key, info] of Object.entries(lock.packages)) {
        if (!key.startsWith('node_modules/')) continue;
        const name = key.replace('node_modules/', '');
        const ver = (info as { version?: string }).version;
        if (ver) versions.set(name, ver);
      }
    }

    // lockfile v1 format fallback
    if (lock.dependencies && versions.size === 0) {
      for (const [name, info] of Object.entries(lock.dependencies)) {
        const ver = (info as { version?: string }).version;
        if (ver) versions.set(name, ver);
      }
    }
  } catch {
    // ignore malformed lockfiles
  }

  return versions;
}

function cleanVersion(range: string): string | null {
  const cleaned = range.replace(/^[\^~>=<\s]+/, '').split(/\s/)[0];
  if (/^\d+\.\d+\.\d+/.test(cleaned)) return cleaned;
  return null;
}
