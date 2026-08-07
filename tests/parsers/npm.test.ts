import { describe, it, expect } from 'vitest';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseNpm } from '../../src/parsers/npm.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturesDir = path.resolve(__dirname, '..', 'fixtures', 'npm-project');

describe('parseNpm', () => {
  it('parses dependencies from package.json', async () => {
    const deps = await parseNpm(fixturesDir);

    expect(deps.length).toBe(7);
    expect(deps.every((d) => d.ecosystem === 'npm')).toBe(true);
    expect(deps.every((d) => d.sourceFile === 'package.json')).toBe(true);
  });

  it('extracts package names correctly', async () => {
    const deps = await parseNpm(fixturesDir);
    const names = deps.map((d) => d.name);

    expect(names).toContain('express');
    expect(names).toContain('zod');
    expect(names).toContain('hono');
    expect(names).toContain('@ai-sdk/openai');
    expect(names).toContain('typescript');
  });

  it('cleans version ranges to semver', async () => {
    const deps = await parseNpm(fixturesDir);

    for (const dep of deps) {
      expect(dep.version).toMatch(/^\d+\.\d+\.\d+/);
      expect(dep.version).not.toContain('^');
      expect(dep.version).not.toContain('~');
    }
  });

  it('returns empty array for non-existent directory', async () => {
    const deps = await parseNpm('/tmp/nonexistent-project-xyz');
    expect(deps).toEqual([]);
  });
});
