import { describe, it, expect } from 'vitest';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parsePython } from '../../src/parsers/python.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturesDir = path.resolve(__dirname, '..', 'fixtures', 'python-project');

describe('parsePython', () => {
  it('parses pinned dependencies from requirements.txt', async () => {
    const deps = await parsePython(fixturesDir);

    expect(deps.length).toBe(9);
    expect(deps.every((d) => d.ecosystem === 'pypi')).toBe(true);
    expect(deps.every((d) => d.sourceFile === 'requirements.txt')).toBe(true);
  });

  it('extracts package names correctly', async () => {
    const deps = await parsePython(fixturesDir);
    const names = deps.map((d) => d.name);

    expect(names).toContain('fastapi');
    expect(names).toContain('uvicorn');
    expect(names).toContain('openai');
    expect(names).toContain('langchain');
    expect(names).toContain('python-dotenv');
  });

  it('extracts exact versions (== pinning)', async () => {
    const deps = await parsePython(fixturesDir);
    const fastapi = deps.find((d) => d.name === 'fastapi');

    expect(fastapi?.version).toBe('0.115.0');
  });

  it('skips comments and blank lines', async () => {
    const deps = await parsePython(fixturesDir);
    const names = deps.map((d) => d.name);

    expect(names).not.toContain('#');
    expect(names).not.toContain('');
    expect(names.every((n) => !n.startsWith('#'))).toBe(true);
  });

  it('returns empty array for non-existent directory', async () => {
    const deps = await parsePython('/tmp/nonexistent-project-xyz');
    expect(deps).toEqual([]);
  });
});
