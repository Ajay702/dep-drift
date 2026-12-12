import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import type { ModelInfo } from './types.js';

const dataPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'cutoffs.json');

interface CutoffData {
  updated: string;
  default: string;
  models: ModelInfo[];
}

let cached: CutoffData | null = null;

function load(): CutoffData {
  cached ??= JSON.parse(readFileSync(dataPath, 'utf-8')) as CutoffData;
  return cached;
}

export function findModel(name: string): ModelInfo | null {
  const n = name.trim().toLowerCase();
  return (
    load().models.find((m) => m.name.toLowerCase() === n || m.aliases?.some((a) => a.toLowerCase() === n)) ?? null
  );
}

export function getCutoffDate(name: string): Date | null {
  const m = findModel(name);
  return m ? new Date(`${m.cutoff}T00:00:00Z`) : null;
}

export function listModels(): ModelInfo[] {
  return load().models;
}

export function defaultModel(): string {
  return load().default;
}

export function dataUpdated(): string {
  return load().updated;
}
