import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const CACHE_DIR = path.join(os.homedir(), '.dep-drift', 'cache');
const TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

interface CacheEntry {
  date: string | null;
  cachedAt: number;
}

function getCachePath(ecosystem: string, name: string, version: string): string {
  return path.join(CACHE_DIR, ecosystem, `${name}@${version}.json`);
}

export function getCache(ecosystem: string, name: string, version: string): Date | null | undefined {
  const filePath = getCachePath(ecosystem, name, version);
  if (!existsSync(filePath)) return undefined;

  try {
    const raw = readFileSync(filePath, 'utf-8');
    const entry: CacheEntry = JSON.parse(raw);

    if (Date.now() - entry.cachedAt > TTL_MS) return undefined;

    return entry.date ? new Date(entry.date) : null;
  } catch {
    return undefined;
  }
}

export function setCache(ecosystem: string, name: string, version: string, date: Date | null): void {
  const filePath = getCachePath(ecosystem, name, version);
  const dir = path.dirname(filePath);

  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }

  const entry: CacheEntry = {
    date: date ? date.toISOString() : null,
    cachedAt: Date.now(),
  };

  writeFileSync(filePath, JSON.stringify(entry));
}
