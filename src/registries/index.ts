import { fetchNpmDate } from './npm.js';
import { fetchPypiDate } from './pypi.js';
import { fetchCratesDate } from './crates.js';
import { getCache, setCache } from '../cache.js';
import type { Dependency } from '../types.js';

interface FetchOptions {
  noCache: boolean;
  verbose: boolean;
  onProgress?: (done: number, total: number) => void;
}

export interface DepWithDate {
  dependency: Dependency;
  publishDate: Date | null;
}

const CONCURRENCY = 10;

export async function fetchAllPublishDates(
  deps: Dependency[],
  opts: FetchOptions
): Promise<DepWithDate[]> {
  const results: DepWithDate[] = [];
  const batches = chunk(deps, CONCURRENCY);
  let completed = 0;

  for (const batch of batches) {
    const promises = batch.map(async (dep) => {
      const result = await fetchOne(dep, opts);
      completed++;
      opts.onProgress?.(completed, deps.length);
      return result;
    });
    const batchResults = await Promise.all(promises);
    results.push(...batchResults);
  }

  return results;
}

async function fetchOne(dep: Dependency, opts: FetchOptions): Promise<DepWithDate> {
  if (!opts.noCache) {
    const cached = getCache(dep.ecosystem, dep.name, dep.version);
    if (cached !== undefined) {
      if (opts.verbose) {
        const dateStr = cached ? cached.toISOString().split('T')[0] : 'unknown';
        console.log(`  ${dep.ecosystem}/${dep.name}@${dep.version} → ${dateStr} (cached)`);
      }
      return { dependency: dep, publishDate: cached };
    }
  }

  let publishDate: Date | null = null;

  try {
    switch (dep.ecosystem) {
      case 'npm':
        publishDate = await fetchNpmDate(dep.name, dep.version);
        break;
      case 'pypi':
        publishDate = await fetchPypiDate(dep.name, dep.version);
        break;
      case 'crates':
        publishDate = await fetchCratesDate(dep.name, dep.version);
        break;
    }
  } catch {
    publishDate = null;
  }

  if (!opts.noCache) {
    setCache(dep.ecosystem, dep.name, dep.version, publishDate);
  }

  if (opts.verbose) {
    const dateStr = publishDate ? publishDate.toISOString().split('T')[0] : 'unknown';
    console.log(`  ${dep.ecosystem}/${dep.name}@${dep.version} → ${dateStr}`);
  }

  return { dependency: dep, publishDate };
}

function chunk<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}
