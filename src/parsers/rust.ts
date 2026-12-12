import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { parse as parseTOML } from 'smol-toml';
import type { Dependency } from '../types.js';

export async function parseRust(dir: string): Promise<Dependency[]> {
  const cargoPath = path.join(dir, 'Cargo.toml');
  if (!existsSync(cargoPath)) return [];

  const locked = readCargoLock(dir);
  const results = new Map<string, Dependency>();

  try {
    const toml = parseTOML(readFileSync(cargoPath, 'utf-8')) as Record<string, any>;
    const tables = [
      toml.dependencies,
      toml['dev-dependencies'],
      toml['build-dependencies'],
      toml.workspace?.dependencies,
    ];

    for (const table of tables) {
      for (const [key, value] of Object.entries((table ?? {}) as Record<string, unknown>)) {
        let spec: string | null = null;
        let name = key;
        if (typeof value === 'string') {
          spec = value;
        } else if (value && typeof value === 'object') {
          const v = value as { version?: string; package?: string; path?: string; git?: string; workspace?: boolean };
          if (v.path || v.git) continue; // not from crates.io
          name = v.package ?? key;
          spec = v.version ?? (v.workspace ? '*' : null);
        }
        if (!spec || results.has(name)) continue;
        results.set(name, {
          name,
          version: locked.get(name) ?? null,
          spec,
          ecosystem: 'crates',
          sourceFile: 'Cargo.toml',
        });
      }
    }
  } catch {
    // skip malformed Cargo.toml
  }

  return [...results.values()];
}

function readCargoLock(dir: string): Map<string, string> {
  const versions = new Map<string, string>();
  const lockPath = path.join(dir, 'Cargo.lock');
  if (!existsSync(lockPath)) return versions;
  try {
    const toml = parseTOML(readFileSync(lockPath, 'utf-8')) as {
      package?: Array<{ name: string; version: string; source?: string }>;
    };
    for (const pkg of toml.package ?? []) {
      // Several versions of one crate can be locked; keep the newest registry one.
      if (!pkg.source?.startsWith('registry+')) continue;
      const prev = versions.get(pkg.name);
      if (!prev || prev.localeCompare(pkg.version, undefined, { numeric: true }) < 0) {
        versions.set(pkg.name, pkg.version);
      }
    }
  } catch {
    // ignore
  }
  return versions;
}
