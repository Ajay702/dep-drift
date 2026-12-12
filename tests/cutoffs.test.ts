import { describe, it, expect } from 'vitest';
import { defaultModel, findModel, getCutoffDate, listModels } from '../src/cutoffs.js';

describe('model cutoff data', () => {
  it('every model has a valid date and an official https source', () => {
    for (const m of listModels()) {
      expect(m.cutoff, m.name).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isNaN(new Date(m.cutoff).getTime()), m.name).toBe(false);
      expect(m.source, m.name).toMatch(/^https:\/\/(platform\.claude\.com|developers\.openai\.com|ai\.google\.dev)\//);
    }
  });

  it('names and aliases are unique', () => {
    const all = listModels().flatMap((m) => [m.name, ...(m.aliases ?? [])].map((n) => n.toLowerCase()));
    expect(new Set(all).size).toBe(all.length);
  });

  it('the default model exists', () => {
    expect(findModel(defaultModel())).not.toBeNull();
  });

  it('looks up by name or alias, case-insensitively', () => {
    expect(getCutoffDate('GPT-4o')?.toISOString().slice(0, 10)).toBe('2023-10-01');
    expect(findModel('sonnet-5.5')?.name).toBe('claude-sonnet-5-5');
    expect(getCutoffDate('nope')).toBeNull();
  });
});
