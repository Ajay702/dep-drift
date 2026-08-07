import { describe, it, expect } from 'vitest';
import { getCutoffDate, listModels } from '../src/cutoffs.js';

describe('cutoffs', () => {
  describe('getCutoffDate', () => {
    it('returns a Date for known models', () => {
      const date = getCutoffDate('gpt-4o');
      expect(date).toBeInstanceOf(Date);
      expect(date!.toISOString()).toContain('2024-10-01');
    });

    it('is case-insensitive', () => {
      const lower = getCutoffDate('gpt-4o');
      const upper = getCutoffDate('GPT-4O');
      expect(lower).toEqual(upper);
    });

    it('returns null for unknown models', () => {
      const date = getCutoffDate('nonexistent-model');
      expect(date).toBeNull();
    });

    it('recognizes all supported models', () => {
      const models = ['gpt-4o', 'gpt-4.1', 'claude-3.5-sonnet', 'claude-4-sonnet', 'gemini-2.5-pro', 'cursor-default'];
      for (const m of models) {
        expect(getCutoffDate(m)).toBeInstanceOf(Date);
      }
    });
  });

  describe('listModels', () => {
    it('returns an array of models', () => {
      const models = listModels();
      expect(Array.isArray(models)).toBe(true);
      expect(models.length).toBeGreaterThan(0);
    });

    it('each model has name, provider, and cutoff', () => {
      const models = listModels();
      for (const m of models) {
        expect(m.name).toBeTruthy();
        expect(m.provider).toBeTruthy();
        expect(m.cutoff).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
    });
  });
});
