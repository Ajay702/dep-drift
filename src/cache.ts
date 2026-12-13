import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import type { RepoRef, Timeline } from './types.js';

// Release timelines change only when a package publishes, so a day-old copy is fine.
const CACHE_DIR = process.env.DEP_DRIFT_CACHE_DIR || path.join(os.homedir(), '.cache', 'dep-drift');
const TTL_MS = 24 * 60 * 60 * 1000;

interface CacheEntry {
  cachedAt: number;
  latest: string | null;
  versions: Record<string, string> | null; // null = package not found
  repo?: RepoRef | null;
}

function cachePath(ecosystem: string, name: string): string {
  return path.join(CACHE_DIR, ecosystem, `${encodeURIComponent(name)}.json`);
}

/** undefined = not cached; null = cached "not found". */
export function getCachedTimeline(ecosystem: string, name: string): Timeline | null | undefined {
  const file = cachePath(ecosystem, name);
  if (!existsSync(file)) return undefined;
  try {
    const entry = JSON.parse(readFileSync(file, 'utf-8')) as CacheEntry;
    if (Date.now() - entry.cachedAt > TTL_MS) return undefined;
    if (!entry.versions) return null;
    if (!('repo' in entry)) return undefined; // written by 0.1.x, before repos were recorded
    const versions = new Map(Object.entries(entry.versions).map(([v, t]) => [v, new Date(t)] as const));
    return { versions, latest: entry.latest, repo: entry.repo ?? null };
  } catch {
    return undefined;
  }
}

export function setCachedTimeline(ecosystem: string, name: string, timeline: Timeline | null): void {
  try {
    const file = cachePath(ecosystem, name);
    mkdirSync(path.dirname(file), { recursive: true });
    const entry: CacheEntry = {
      cachedAt: Date.now(),
      latest: timeline?.latest ?? null,
      versions: timeline
        ? Object.fromEntries([...timeline.versions].map(([v, d]) => [v, d.toISOString()]))
        : null,
      repo: timeline?.repo ?? null,
    };
    writeFileSync(file, JSON.stringify(entry));
  } catch {
    // A read-only home directory (some CI runners) must not break the scan.
  }
}

/** A small JSON cache for anything else (changelog lookups). undefined = not cached. */
export function getCached<T>(kind: string, key: string, ttlMs: number): T | undefined {
  try {
    const file = path.join(CACHE_DIR, kind, `${encodeURIComponent(key)}.json`);
    if (!existsSync(file)) return undefined;
    const entry = JSON.parse(readFileSync(file, 'utf-8')) as { cachedAt: number; value: T };
    return Date.now() - entry.cachedAt > ttlMs ? undefined : entry.value;
  } catch {
    return undefined;
  }
}

export function setCached<T>(kind: string, key: string, value: T): void {
  try {
    const file = path.join(CACHE_DIR, kind, `${encodeURIComponent(key)}.json`);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify({ cachedAt: Date.now(), value }));
  } catch {
    // Caching is best-effort.
  }
}
