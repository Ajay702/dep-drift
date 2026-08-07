import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { parse as parseTOML } from 'smol-toml';
import type { Dependency } from '../types.js';

export async function parseRust(dir: string): Promise<Dependency[]> {
  const cargoPath = path.join(dir, 'Cargo.toml');
  if (!existsSync(cargoPath)) return [];

  const results: Dependency[] = [];
  const lockVersions = readCargoLock(dir);

  try {
    const raw = readFileSync(cargoPath, 'utf-8');
    const toml = parseTOML(raw) as Record<string, unknown>;

    const deps = toml.dependencies as Record<string, unknown> | undefined;
    if (!deps) return [];

    for (const [name, value] of Object.entries(deps)) {
      let version: string | null = null;

      if (typeof value === 'string') {
        version = value;
      } else if (typeof value === 'object' && value !== null) {
        version = (value as { version?: string }).version || null;
      }

      const resolved = lockVersions.get(name) || version;
      if (!resolved) continue;

      results.push({
        name,
        version: resolved.replace(/^[\^~>=<\s]+/, ''),
        ecosystem: 'crates',
        sourceFile: 'Cargo.toml',
      });
    }
  } catch {
    // skip malformed Cargo.toml
  }

  return results;
}

function readCargoLock(dir: string): Map<string, string> {
  const versions = new Map<string, string>();
  const lockPath = path.join(dir, 'Cargo.lock');
  if (!existsSync(lockPath)) return versions;

  try {
    const raw = readFileSync(lockPath, 'utf-8');
    const toml = parseTOML(raw) as { package?: Array<{ name: string; version: string }> };

    if (toml.package) {
      for (const pkg of toml.package) {
        versions.set(pkg.name, pkg.version);
      }
    }
  } catch {
    // ignore
  }

  return versions;
}
